import { randomUUID } from "node:crypto";
import { and, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import {
  academicYears,
  auditLogs,
  classLevels,
  classSections,
  feeDiscounts,
  feeGroups,
  feeStructures,
  feeTypes,
  studentEnrollments,
  studentFeeDiscounts,
  studentFeeInvoiceItems,
  studentFeeInvoices,
  students,
} from "@/db/schema";
import {
  calculateDiscountMinorUnits,
  feeDisplayName,
  parseMoneyToMinorUnits,
  resolveFeeDiscountTerms,
} from "@/lib/fees-policy";
import { selectApplicableFeeStructures } from "@/lib/fee-structure-targeting";
import { groupConsolidatedFeeLines } from "@/lib/consolidated-fee-invoicing";

type FeeInvoiceTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Creates invoices for the fee structures that apply to one active enrollment. */
export async function createEnrollmentFeeInvoices(
  tx: FeeInvoiceTransaction,
  input: { schoolId: number; actorUserId: string; enrollmentId: number },
): Promise<{ created: number; skippedReason?: string }> {
  const [enrollment] = await tx.select({
    id: studentEnrollments.id,
    studentId: students.id,
    studentStatus: students.status,
    academicYearId: studentEnrollments.academicYearId,
    billingCategory: studentEnrollments.billingCategory,
    classLevelId: classSections.classLevelId,
    branchId: classLevels.branchId,
  }).from(studentEnrollments)
    .innerJoin(students, and(
      eq(students.id, studentEnrollments.studentId),
      eq(students.schoolId, input.schoolId),
    ))
    .innerJoin(classSections, and(
      eq(classSections.id, studentEnrollments.classSectionId),
      eq(classSections.schoolId, input.schoolId),
    ))
    .innerJoin(classLevels, and(
      eq(classLevels.id, classSections.classLevelId),
      eq(classLevels.schoolId, input.schoolId),
    ))
    .innerJoin(academicYears, and(
      eq(academicYears.id, studentEnrollments.academicYearId),
      eq(academicYears.schoolId, input.schoolId),
    ))
    .where(and(
      eq(studentEnrollments.id, input.enrollmentId),
      eq(studentEnrollments.schoolId, input.schoolId),
      eq(studentEnrollments.status, "enrolled"),
      or(eq(students.status, "admitted"), eq(students.status, "active")),
    ))
    .for("update")
    .limit(1);
  if (!enrollment) return { created: 0 };

  const matchingStructures = await tx.select({
    id: feeStructures.id,
    studentId: feeStructures.studentId,
    classLevelId: feeStructures.classLevelId,
    billingCategory: feeStructures.billingCategory,
    academicTermId: feeStructures.academicTermId,
    feeTypeId: feeStructures.feeTypeId,
    groupName: feeGroups.name,
    typeName: feeTypes.name,
    amount: feeStructures.amount,
    currency: feeStructures.currency,
    dueDate: feeStructures.dueDate,
    fineType: feeStructures.fineType,
    fineValue: feeStructures.fineValue,
    discountId: studentFeeDiscounts.discountId,
    scholarshipCategory: feeDiscounts.scholarshipCategory,
    discountType: feeDiscounts.discountType,
    discountValue: feeDiscounts.value,
    discountCurrency: feeDiscounts.currency,
    discountFrequency: feeDiscounts.frequency,
  }).from(feeStructures)
    .innerJoin(feeGroups, and(
      eq(feeGroups.id, feeStructures.feeGroupId),
      eq(feeGroups.schoolId, input.schoolId),
    ))
    .innerJoin(feeTypes, and(
      eq(feeTypes.id, feeStructures.feeTypeId),
      eq(feeTypes.schoolId, input.schoolId),
    ))
    .leftJoin(studentFeeDiscounts, and(
      eq(studentFeeDiscounts.schoolId, input.schoolId),
      eq(studentFeeDiscounts.studentId, enrollment.studentId),
      eq(studentFeeDiscounts.feeTypeId, feeStructures.feeTypeId),
    ))
    .leftJoin(feeDiscounts, and(
      eq(feeDiscounts.id, studentFeeDiscounts.discountId),
      eq(feeDiscounts.schoolId, input.schoolId),
    ))
    .where(and(
      eq(feeStructures.schoolId, input.schoolId),
      eq(feeStructures.academicYearId, enrollment.academicYearId),
      eq(feeStructures.classLevelId, enrollment.classLevelId),
      eq(feeStructures.branchId, enrollment.branchId),
      or(isNull(feeStructures.studentId), eq(feeStructures.studentId, enrollment.studentId)),
    ))
    .orderBy(feeStructures.dueDate, feeStructures.id);
  const structures = selectApplicableFeeStructures(
    matchingStructures,
    enrollment.studentId,
    enrollment.billingCategory,
  );
  if (structures.length === 0) {
    return { created: 0, skippedReason: "No fee structures match this student’s billing category, class, and academic year, so no invoice was generated." };
  }

  for (const structure of structures) {
    const amount = parseMoneyToMinorUnits(structure.amount);
    if (amount === null || amount <= 0) {
      return { created: 0, skippedReason: "A fee structure has an invalid amount; review fee setup before billing." };
    }
    if (structure.discountId !== null && structure.discountType && structure.discountValue !== null) {
      const discountTerms = resolveFeeDiscountTerms({
        scholarshipCategory: structure.scholarshipCategory,
        discountType: structure.discountType,
        value: structure.discountValue,
      });
      if (!discountTerms) {
        return { created: 0, skippedReason: "A student discount is invalid; review the discount before billing." };
      }
      if (discountTerms.discountType === "fixed" && structure.discountCurrency !== structure.currency) {
        return { created: 0, skippedReason: "A student’s fixed discount uses a different currency from a fee; review the discount before billing." };
      }
      if (calculateDiscountMinorUnits(amount, discountTerms.discountType, discountTerms.value) === null) {
        return { created: 0, skippedReason: "A student discount is invalid; review the discount before billing." };
      }
    }
  }

  const candidates: Array<{
    structure: typeof structures[number];
    discountId: number | null;
    amountMinor: number;
    discountMinor: number;
  }> = [];
  const usedDiscounts = new Set<number>();
  for (const structure of structures) {
    const [existing] = await tx.select({ id: studentFeeInvoices.id }).from(studentFeeInvoices)
      .innerJoin(studentFeeInvoiceItems, and(
        eq(studentFeeInvoiceItems.invoiceId, studentFeeInvoices.id),
        eq(studentFeeInvoiceItems.schoolId, input.schoolId),
      ))
      .innerJoin(feeStructures, and(
        eq(feeStructures.id, studentFeeInvoiceItems.feeStructureId),
        eq(feeStructures.schoolId, input.schoolId),
      ))
      .where(and(
        eq(studentFeeInvoices.schoolId, input.schoolId),
        eq(studentFeeInvoices.enrollmentId, enrollment.id),
        eq(feeStructures.academicYearId, enrollment.academicYearId),
        eq(feeStructures.classLevelId, enrollment.classLevelId),
        eq(feeStructures.feeTypeId, structure.feeTypeId),
        structure.academicTermId === null
          ? isNull(feeStructures.academicTermId)
          : eq(feeStructures.academicTermId, structure.academicTermId),
      ))
      .limit(1);
    if (existing) continue;

    const amountMinor = parseMoneyToMinorUnits(structure.amount);
    if (amountMinor === null || amountMinor <= 0) {
      return { created: 0, skippedReason: "A fee structure has an invalid amount; review fee setup before billing." };
    }
    let discountId = structure.discountId;
    let discountMinor = 0;
    if (discountId !== null && structure.discountType && structure.discountValue !== null && structure.discountFrequency) {
      const discountTerms = resolveFeeDiscountTerms({
        scholarshipCategory: structure.scholarshipCategory,
        discountType: structure.discountType,
        value: structure.discountValue,
      });
      if (!discountTerms) {
        return { created: 0, skippedReason: "A student discount is invalid; review the discount before billing." };
      }
      if (discountTerms.discountType === "fixed" && structure.discountCurrency !== structure.currency) {
        return { created: 0, skippedReason: "A student’s fixed discount uses a different currency from a fee; review the discount before billing." };
      }
      const oneTimeOrYearly = structure.discountFrequency === "one_time" || structure.discountFrequency === "yearly";
      if (oneTimeOrYearly && usedDiscounts.has(discountId)) {
        discountId = null;
      } else {
        const calculated = calculateDiscountMinorUnits(amountMinor, discountTerms.discountType, discountTerms.value);
        if (calculated === null) {
          return { created: 0, skippedReason: "A student discount is invalid; review the discount before billing." };
        }
        discountMinor = calculated;
        if (oneTimeOrYearly) usedDiscounts.add(discountId);
      }
    }

    // Preserve one-time/yearly discount limits when this student already has
    // an invoice for the same fee type from an earlier enrollment.
    if (discountId !== null && (structure.discountFrequency === "one_time" || structure.discountFrequency === "yearly")) {
      const [priorUse] = await tx.select({ id: studentFeeInvoices.id }).from(studentFeeInvoices)
        .innerJoin(studentFeeInvoiceItems, and(
          eq(studentFeeInvoiceItems.invoiceId, studentFeeInvoices.id),
          eq(studentFeeInvoiceItems.schoolId, input.schoolId),
        ))
        .innerJoin(feeStructures, and(
          eq(feeStructures.id, studentFeeInvoiceItems.feeStructureId),
          eq(feeStructures.schoolId, input.schoolId),
          eq(feeStructures.feeTypeId, structure.feeTypeId),
          ...(structure.discountFrequency === "yearly"
            ? [eq(feeStructures.academicYearId, enrollment.academicYearId)]
            : []),
        ))
        .where(and(
          eq(studentFeeInvoices.schoolId, input.schoolId),
          eq(studentFeeInvoices.studentId, enrollment.studentId),
          eq(studentFeeInvoiceItems.discountId, discountId),
        ))
        .limit(1);
      if (priorUse) {
        discountId = null;
        discountMinor = 0;
      }
    }

    candidates.push({ structure, discountId, amountMinor, discountMinor });
  }

  const groups = groupConsolidatedFeeLines(candidates.map(({ structure, discountId, amountMinor, discountMinor }) => ({
    feeStructureId: structure.id,
    description: `${feeDisplayName(structure.groupName)} · ${feeDisplayName(structure.typeName)}`,
    academicTermId: structure.academicTermId,
    currency: structure.currency,
    dueDate: structure.dueDate,
    amountMinor,
    discountMinor,
    discountId,
    fineType: structure.fineType,
    fineValue: structure.fineValue,
  })));
  const candidateByStructureId = new Map(candidates.map((candidate) => [
    candidate.structure.id,
    candidate,
  ]));
  for (const group of groups) {
    const publicId = randomUUID();
    const discountIds = new Set(group.lines.map((line) => line.discountId));
    await tx.insert(studentFeeInvoices).values({
      publicId,
      schoolId: input.schoolId,
      invoiceNumber: `INV-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`,
      studentId: enrollment.studentId,
      enrollmentId: enrollment.id,
      feeStructureId: group.lines[0].feeStructureId,
      discountId: discountIds.size === 1 ? group.lines[0].discountId : null,
      amount: (group.amountMinor / 100).toFixed(2),
      currency: group.currency,
      discountAmount: (group.discountMinor / 100).toFixed(2),
      fineType: group.fineMinor > 0 ? "fixed" : "none",
      fineValue: (group.fineMinor / 100).toFixed(2),
      dueDate: group.dueDate,
      status: group.amountMinor === group.discountMinor && group.fineMinor === 0 ? "paid" : "unpaid",
      generatedBy: input.actorUserId,
    });
    const [invoice] = await tx.select({ id: studentFeeInvoices.id }).from(studentFeeInvoices)
      .where(and(
        eq(studentFeeInvoices.schoolId, input.schoolId),
        eq(studentFeeInvoices.publicId, publicId),
      ))
      .limit(1);
    if (!invoice) throw new Error("Automatically generated invoice could not be loaded.");
    await tx.insert(studentFeeInvoiceItems).values(group.lines.map((line) => {
      const candidate = candidateByStructureId.get(line.feeStructureId);
      if (!candidate) throw new Error("Automatic invoice item could not be matched.");
      return {
        schoolId: input.schoolId,
        invoiceId: invoice.id,
        feeStructureId: line.feeStructureId,
        discountId: line.discountId,
        description: line.description,
        amount: (line.amountMinor / 100).toFixed(2),
        discountAmount: (line.discountMinor / 100).toFixed(2),
        fineType: candidate.structure.fineType,
        fineValue: candidate.structure.fineValue,
        dueDate: group.dueDate,
      };
    }));
    await tx.insert(auditLogs).values({
      schoolId: input.schoolId,
      actorUserId: input.actorUserId,
      action: "fee_invoice.generated_on_enrollment",
      resourceType: "student_fee_invoice",
      resourcePublicId: publicId,
      changedFields: ["studentId", "feeStructureId", "amount", "discountAmount", "dueDate"],
    });
  }

  return { created: groups.length };
}
