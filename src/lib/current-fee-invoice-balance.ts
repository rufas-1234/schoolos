import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  feePayments,
  studentFeeInvoiceItems,
  studentFeeInvoices,
} from "@/db/schema";
import { calculateFineMinorUnits, parseMoneyToMinorUnits } from "@/lib/fees-policy";
import { todayInTimezone } from "@/lib/school-date";
import { allocateConsolidatedPayments } from "@/lib/consolidated-fee-invoicing";

export async function getCurrentFeeInvoiceBalance(
  schoolId: number,
  invoiceId: number,
  timezone: string,
): Promise<number> {
  const [invoice] = await db.select({
    amount: studentFeeInvoices.amount,
    discountAmount: studentFeeInvoices.discountAmount,
    fineType: studentFeeInvoices.fineType,
    fineValue: studentFeeInvoices.fineValue,
    dueDate: studentFeeInvoices.dueDate,
  }).from(studentFeeInvoices).where(and(
    eq(studentFeeInvoices.id, invoiceId),
    eq(studentFeeInvoices.schoolId, schoolId),
  )).limit(1);
  if (!invoice) throw new Error("Fee invoice was not found while calculating its balance.");

  const itemRows = await db.select({
    id: studentFeeInvoiceItems.id,
    amount: studentFeeInvoiceItems.amount,
    discountAmount: studentFeeInvoiceItems.discountAmount,
    fineType: studentFeeInvoiceItems.fineType,
    fineValue: studentFeeInvoiceItems.fineValue,
    dueDate: studentFeeInvoiceItems.dueDate,
  }).from(studentFeeInvoiceItems).where(and(
    eq(studentFeeInvoiceItems.schoolId, schoolId),
    eq(studentFeeInvoiceItems.invoiceId, invoiceId),
  )).orderBy(asc(studentFeeInvoiceItems.dueDate), asc(studentFeeInvoiceItems.id));
  const today = todayInTimezone(timezone);
  const items = itemRows.length
    ? itemRows
    : [{
      id: 0,
      amount: invoice.amount,
      discountAmount: invoice.discountAmount,
      fineType: invoice.fineType,
      fineValue: invoice.fineValue,
      dueDate: invoice.dueDate,
    }];
  const lines = items.map((item) => {
    const amountMinor = parseMoneyToMinorUnits(item.amount);
    const discountMinor = parseMoneyToMinorUnits(item.discountAmount);
    if (amountMinor === null || discountMinor === null) {
      throw new Error("Stored invoice item amount is invalid.");
    }
    const fineMinor = today > item.dueDate
      ? calculateFineMinorUnits(amountMinor - discountMinor, item.fineType, item.fineValue)
      : 0;
    if (fineMinor === null) throw new Error("Stored invoice item fine is invalid.");
    return { id: item.id, amountMinor, discountMinor, fineMinor };
  });
  const paymentRows = await db.select({
    invoiceItemId: feePayments.invoiceItemId,
    amount: feePayments.amount,
    reversedAmount: feePayments.reversedAmount,
  }).from(feePayments).where(and(
    eq(feePayments.schoolId, schoolId),
    eq(feePayments.invoiceId, invoiceId),
  )).orderBy(asc(feePayments.paidAt), asc(feePayments.id));
  const payments = paymentRows.map((payment) => {
    const amountMinor = parseMoneyToMinorUnits(payment.amount);
    const reversedMinor = parseMoneyToMinorUnits(payment.reversedAmount);
    if (amountMinor === null || reversedMinor === null) {
      throw new Error("Stored invoice payment amount is invalid.");
    }
    return { amountMinor, reversedMinor, invoiceItemId: payment.invoiceItemId };
  });
  return allocateConsolidatedPayments(lines, payments)
    .reduce((total, item) => total + item.balanceMinor, 0);
}
