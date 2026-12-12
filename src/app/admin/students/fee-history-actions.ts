"use server";

import { and, desc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import {
  academicTerms,
  academicYears,
  feePayments,
  feeStructures,
  feeTypes,
  studentFeeInvoiceItems,
  studentFeeInvoices,
  students,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";

const studentPublicIdSchema = z.string().uuid();

export async function getStudentProfileFeeHistory(rawStudentPublicId: string) {
  const parsed = studentPublicIdSchema.safeParse(rawStudentPublicId);
  if (!parsed.success) notFound();

  const context = await requireSchoolPermission(["fees.manage", "payments.record"]);
  const [student] = await db.select({ id: students.id })
    .from(students)
    .where(and(
      eq(students.schoolId, context.schoolId),
      eq(students.publicId, parsed.data),
    ))
    .limit(1);
  if (!student) notFound();

  const [invoices, payments] = await Promise.all([
    db.select({
      id: studentFeeInvoices.id,
      publicId: studentFeeInvoices.publicId,
      invoiceNumber: studentFeeInvoices.invoiceNumber,
      amount: studentFeeInvoices.amount,
      discountAmount: studentFeeInvoices.discountAmount,
      currency: studentFeeInvoices.currency,
      dueDate: studentFeeInvoices.dueDate,
      status: studentFeeInvoices.status,
      feeTypeName: feeTypes.name,
      academicYearName: academicYears.name,
      termName: academicTerms.name,
    }).from(studentFeeInvoices)
      .innerJoin(feeStructures, and(
        eq(feeStructures.id, studentFeeInvoices.feeStructureId),
        eq(feeStructures.schoolId, context.schoolId),
      ))
      .innerJoin(feeTypes, and(
        eq(feeTypes.id, feeStructures.feeTypeId),
        eq(feeTypes.schoolId, context.schoolId),
      ))
      .innerJoin(academicYears, and(
        eq(academicYears.id, feeStructures.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
      ))
      .leftJoin(academicTerms, and(
        eq(academicTerms.id, feeStructures.academicTermId!),
        eq(academicTerms.schoolId, context.schoolId),
      ))
      .where(and(
        eq(studentFeeInvoices.schoolId, context.schoolId),
        eq(studentFeeInvoices.studentId, student.id),
      ))
      .orderBy(desc(studentFeeInvoices.dueDate), desc(studentFeeInvoices.id)),
    db.select({
      publicId: feePayments.publicId,
      receiptNumber: feePayments.receiptNumber,
      invoicePublicId: studentFeeInvoices.publicId,
      invoiceNumber: studentFeeInvoices.invoiceNumber,
      currency: studentFeeInvoices.currency,
      amount: feePayments.amount,
      fineAmount: feePayments.fineAmount,
      reversedAmount: feePayments.reversedAmount,
      paymentMethod: feePayments.paymentMethod,
      reference: feePayments.reference,
      notes: feePayments.notes,
      paidAt: feePayments.paidAt,
    }).from(feePayments)
      .innerJoin(studentFeeInvoices, and(
        eq(studentFeeInvoices.id, feePayments.invoiceId),
        eq(studentFeeInvoices.schoolId, context.schoolId),
        eq(studentFeeInvoices.studentId, student.id),
      ))
      .where(eq(feePayments.schoolId, context.schoolId))
      .orderBy(desc(feePayments.paidAt), desc(feePayments.id)),
  ]);
  const invoiceItems = invoices.length ? await db.select({
    invoiceId: studentFeeInvoiceItems.invoiceId,
    description: studentFeeInvoiceItems.description,
  }).from(studentFeeInvoiceItems).where(and(
    eq(studentFeeInvoiceItems.schoolId, context.schoolId),
    inArray(studentFeeInvoiceItems.invoiceId, invoices.map((invoice) => invoice.id)),
  )) : [];
  const feeNamesByInvoice = new Map<number, string[]>();
  for (const item of invoiceItems) {
    const descriptions = feeNamesByInvoice.get(item.invoiceId) ?? [];
    descriptions.push(item.description);
    feeNamesByInvoice.set(item.invoiceId, descriptions);
  }

  return {
    studentId: student.id,
    invoices: invoices.map((invoice) => ({
      ...invoice,
      feeTypeName: feeNamesByInvoice.get(invoice.id)?.join(", ") || invoice.feeTypeName,
    })),
    payments: payments.map((payment) => ({
      ...payment,
      paidAt: payment.paidAt.toISOString(),
    })),
  };
}
