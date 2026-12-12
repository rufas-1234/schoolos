import { randomUUID } from "node:crypto";
import { and, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import {
  academicYears,
  auditLogs,
  classLevels,
  classSections,
  feeDiscounts,
  feeStructures,
  studentEnrollments,
  studentFeeDiscounts,
  studentFeeInvoices,
  students,
} from "@/db/schema";
import {
  calculateDiscountMinorUnits,
  parseMoneyToMinorUnits,
  resolveFeeDiscountTerms,
} from "@/lib/fees-policy";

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

  const structures = await tx.select({
    id: feeStructures.id,
    feeTypeId: feeStructures.feeTypeId,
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
  if (structures.length === 0) {
    return { created: 0, skippedReason: "No fee structures match this student’s class and academic year, so no invoice was generated." };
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

  let created = 0;
  const usedDiscounts = new Set<number>();
  for (const structure of structures) {
    const [existing] = await tx.select({ id: studentFeeInvoices.id }).from(studentFeeInvoices)
      .where(and(
        eq(studentFeeInvoices.schoolId, input.schoolId),
        eq(studentFeeInvoices.enrollmentId, enrollment.id),
        eq(studentFeeInvoices.feeStructureId, structure.id),
      ))
      .limit(1);
    if (existing) continue;

    const amountMinor = parseMoneyToMinorUnits(structure.amount);
    if (amountMinor === null || amountMinor <= 0) {
      return { created, skippedReason: "A fee structure has an invalid amount; review fee setup before billing." };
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
        return { created, skippedReason: "A student discount is invalid; review the discount before billing." };
      }
      if (discountTerms.discountType === "fixed" && structure.discountCurrency !== structure.currency) {
        return { created, skippedReason: "A student’s fixed discount uses a different currency from a fee; review the discount before billing." };
      }
      const oneTimeOrYearly = structure.discountFrequency === "one_time" || structure.discountFrequency === "yearly";
      if (oneTimeOrYearly && usedDiscounts.has(discountId)) {
        discountId = null;
      } else {
        const calculated = calculateDiscountMinorUnits(amountMinor, discountTerms.discountType, discountTerms.value);
        if (calculated === null) {
          return { created, skippedReason: "A student discount is invalid; review the discount before billing." };
        }
        discountMinor = calculated;
        if (oneTimeOrYearly) usedDiscounts.add(discountId);
      }
    }

    // Preserve one-time/yearly discount limits when this student already has
    // an invoice for the same fee type from an earlier enrollment.
    if (discountId !== null && (structure.discountFrequency === "one_time" || structure.discountFrequency === "yearly")) {
      const [priorUse] = await tx.select({ id: studentFeeInvoices.id }).from(studentFeeInvoices)
        .innerJoin(feeStructures, and(
          eq(feeStructures.id, studentFeeInvoices.feeStructureId),
          eq(feeStructures.schoolId, input.schoolId),
          eq(feeStructures.feeTypeId, structure.feeTypeId),
          ...(structure.discountFrequency === "yearly"
            ? [eq(feeStructures.academicYearId, enrollment.academicYearId)]
            : []),
        ))
        .where(and(
          eq(studentFeeInvoices.schoolId, input.schoolId),
          eq(studentFeeInvoices.studentId, enrollment.studentId),
          eq(studentFeeInvoices.discountId, discountId),
        ))
        .limit(1);
      if (priorUse) {
        discountId = null;
        discountMinor = 0;
      }
    }

    const publicId = randomUUID();
    await tx.insert(studentFeeInvoices).values({
      publicId,
      schoolId: input.schoolId,
      invoiceNumber: `INV-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`,
      studentId: enrollment.studentId,
      enrollmentId: enrollment.id,
      feeStructureId: structure.id,
      discountId,
      amount: (amountMinor / 100).toFixed(2),
      currency: structure.currency,
      discountAmount: (discountMinor / 100).toFixed(2),
      fineType: structure.fineType,
      fineValue: structure.fineValue,
      dueDate: structure.dueDate,
      status: discountMinor === amountMinor && structure.fineType === "none" ? "paid" : "unpaid",
      generatedBy: input.actorUserId,
    });
    await tx.insert(auditLogs).values({
      schoolId: input.schoolId,
      actorUserId: input.actorUserId,
      action: "fee_invoice.generated_on_enrollment",
      resourceType: "student_fee_invoice",
      resourcePublicId: publicId,
      changedFields: ["studentId", "feeStructureId", "amount", "discountAmount", "dueDate"],
    });
    created += 1;
  }

  return { created };
}
