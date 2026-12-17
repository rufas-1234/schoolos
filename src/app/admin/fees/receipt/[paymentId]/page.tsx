import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { db } from "@/db";
import {
  classLevels,
  classSections,
  feeGroups,
  feePayments,
  feePaymentReversals,
  feeStructures,
  feeTypes,
  schools,
  schoolBranches,
  studentEnrollments,
  studentFeeInvoiceItems,
  studentFeeInvoices,
  students,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { ReceiptActions } from "../../receipt-actions";
import { FeeEmailAction } from "../../fee-email-action";
import { FeePaymentReversalForm } from "../../fee-forms";
import { SchoolPrintLetterhead } from "@/components/school-print-letterhead";
import { feeDisplayName, parseMoneyToMinorUnits } from "@/lib/fees-policy";
import { getCurrentFeeInvoiceBalance } from "@/lib/current-fee-invoice-balance";
import { feeTypeNameFromDescription } from "@/lib/consolidated-fee-invoicing";

export default async function FeeReceiptPage({
  params,
}: {
  params: Promise<{ paymentId: string }>;
}) {
  const context = await requireSchoolPermission(["payments.record", "fees.manage"]);
  const { paymentId } = await params;
  const [receipt] = await db.select({
    id: feePayments.id,
    publicId: feePayments.publicId,
    receiptNumber: feePayments.receiptNumber,
    amount: feePayments.amount,
    reversedAmount: feePayments.reversedAmount,
    fineAmount: feePayments.fineAmount,
    invoiceItemId: feePayments.invoiceItemId,
    paymentMethod: feePayments.paymentMethod,
    reference: feePayments.reference,
    notes: feePayments.notes,
    paidAt: feePayments.paidAt,
    invoiceId: feePayments.invoiceId,
    invoiceNumber: studentFeeInvoices.invoiceNumber,
    dueDate: studentFeeInvoices.dueDate,
    studentName: students.firstName,
    studentLastName: students.lastName,
    admissionNumber: students.admissionNumber,
    rollNumber: studentEnrollments.rollNumber,
    branchName: schoolBranches.name,
    className: classLevels.name,
    sectionName: classSections.name,
    groupName: feeGroups.name,
    feeTypeName: feeTypes.name,
    currency: studentFeeInvoices.currency,
    schoolName: schools.name,
    schoolMotto: schools.motto,
    schoolLogoUrl: schools.logoUrl,
    schoolAddress: schools.address,
    schoolPhone: schools.phone,
    schoolEmail: schools.email,
    timezone: schools.timezone,
  })
    .from(feePayments)
    .innerJoin(studentFeeInvoices, and(
      eq(studentFeeInvoices.id, feePayments.invoiceId),
      eq(studentFeeInvoices.schoolId, context.schoolId),
    ))
    .innerJoin(students, and(
      eq(students.id, studentFeeInvoices.studentId),
      eq(students.schoolId, context.schoolId),
    ))
    .innerJoin(studentEnrollments, and(
      eq(studentEnrollments.id, studentFeeInvoices.enrollmentId),
      eq(studentEnrollments.schoolId, context.schoolId),
    ))
    .innerJoin(classSections, and(
      eq(classSections.id, studentEnrollments.classSectionId),
      eq(classSections.schoolId, context.schoolId),
    ))
    .innerJoin(classLevels, and(
      eq(classLevels.id, classSections.classLevelId),
      eq(classLevels.schoolId, context.schoolId),
    ))
    .innerJoin(schoolBranches, and(
      eq(schoolBranches.id, classLevels.branchId),
      eq(schoolBranches.schoolId, context.schoolId),
    ))
    .innerJoin(feeStructures, and(
      eq(feeStructures.id, studentFeeInvoices.feeStructureId),
      eq(feeStructures.schoolId, context.schoolId),
    ))
    .innerJoin(feeGroups, and(
      eq(feeGroups.id, feeStructures.feeGroupId),
      eq(feeGroups.schoolId, context.schoolId),
    ))
    .innerJoin(feeTypes, and(
      eq(feeTypes.id, feeStructures.feeTypeId),
      eq(feeTypes.schoolId, context.schoolId),
    ))
    .innerJoin(schools, eq(schools.id, context.schoolId))
    .where(and(
      eq(feePayments.publicId, paymentId),
      eq(feePayments.schoolId, context.schoolId),
    ))
    .limit(1);
  if (!receipt) notFound();
  const invoiceItems = await db.select({
    id: studentFeeInvoiceItems.id,
    description: studentFeeInvoiceItems.description,
    amount: studentFeeInvoiceItems.amount,
    discountAmount: studentFeeInvoiceItems.discountAmount,
  }).from(studentFeeInvoiceItems).where(and(
    eq(studentFeeInvoiceItems.schoolId, context.schoolId),
    eq(studentFeeInvoiceItems.invoiceId, receipt.invoiceId),
  )).orderBy(studentFeeInvoiceItems.id);
  const selectedItem = invoiceItems.find((item) => item.id === receipt.invoiceItemId);
  const feeLabel = feeDisplayName(receipt.groupName);
  const currentBalanceMinor = await getCurrentFeeInvoiceBalance(
    context.schoolId,
    receipt.invoiceId,
    receipt.timezone,
  );
  const reversals = await db.select({
    amount: feePaymentReversals.amount,
    reversalType: feePaymentReversals.reversalType,
    reason: feePaymentReversals.reason,
    reference: feePaymentReversals.reference,
    createdAt: feePaymentReversals.createdAt,
  }).from(feePaymentReversals)
    .where(and(
      eq(feePaymentReversals.paymentId, receipt.id),
      eq(feePaymentReversals.schoolId, context.schoolId),
    ))
    .orderBy(feePaymentReversals.createdAt);
  const originalAmount = parseMoneyToMinorUnits(receipt.amount);
  const reversedAmount = parseMoneyToMinorUnits(receipt.reversedAmount);
  if (originalAmount === null || reversedAmount === null) throw new Error("Stored receipt amount is invalid.");
  const netAmount = (originalAmount - reversedAmount) / 100;

  return (
    <main
      className="fee-receipt-page mx-auto max-w-2xl space-y-6 rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 print:border-0 print:p-0"
      data-print-qr-document
      data-print-item-count={reversals.length}
      data-print-self-contained-letterhead="true"
      data-print-type="fee-receipt"
    >
      <SchoolPrintLetterhead schoolName={receipt.schoolName} motto={receipt.schoolMotto} logoUrl={receipt.schoolLogoUrl} address={receipt.schoolAddress} phone={receipt.schoolPhone} email={receipt.schoolEmail} />
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5" data-print-qr-header>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Official payment receipt</p>
          <h2 className="mt-1 text-xl font-bold">Receipt no. {receipt.receiptNumber}</h2>
        </div>
        <div className="flex items-center gap-3 print:hidden">
          <FeeEmailAction documentType="receipt" publicId={receipt.publicId} />
          <ReceiptActions />
        </div>
      </header>
      <section className="fee-receipt-total rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Amount received</p>
        <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
          {receipt.currency} {receipt.amount}
        </p>
        <p className="mt-2 text-sm text-slate-600">
          Payment recorded on {receipt.paidAt.toISOString().replace("T", " ").slice(0, 16)}
        </p>
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        <ReceiptField label="Admission number" value={receipt.admissionNumber || "—"} />
        <ReceiptField label="Fee" value={feeLabel} />
        {selectedItem && invoiceItems.length > 1 && (
          <ReceiptField label="Paid toward" value={feeTypeNameFromDescription(selectedItem.description)} />
        )}
        <ReceiptField label="Invoice" value={receipt.invoiceNumber} />
        <ReceiptField label="Payment date" value={receipt.paidAt.toISOString().replace("T", " ").slice(0, 16)} />
        <ReceiptField label="Payment method" value={receipt.paymentMethod.replace("_", " ")} />
        <ReceiptField label="Reference" value={receipt.reference || "—"} />
      </section>
      {invoiceItems.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Fee items</h2>
          <table data-print-no-numbers className="fee-receipt-items w-full table-fixed border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3 font-medium">Description</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {invoiceItems.map((item) => (
                <tr key={item.id} className="border-b border-slate-100">
                  <td className="py-2 pr-3">{feeTypeNameFromDescription(item.description)}</td>
                  <td className="py-2 text-right font-medium">
                    {receipt.currency} {item.amount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section className="space-y-3 rounded-xl bg-slate-50 p-5">
        <div className="flex justify-between gap-4 text-sm">
          <span>Payment amount</span><strong>{receipt.currency} {receipt.amount}</strong>
        </div>
        <div className="flex justify-between gap-4 text-sm">
          <span>Reversed / refunded</span><strong>{receipt.currency} {(reversedAmount / 100).toFixed(2)}</strong>
        </div>
        <div className="flex justify-between gap-4 text-sm">
          <span>Net payment retained</span><strong>{receipt.currency} {netAmount.toFixed(2)}</strong>
        </div>
        <div className="flex justify-between gap-4 text-sm">
          <span>Late fine included</span><strong>{receipt.currency} {receipt.fineAmount}</strong>
        </div>
        <div className="flex justify-between gap-4 border-t border-slate-200 pt-3 text-sm font-semibold">
          <span>Current invoice balance</span>
          <strong>{receipt.currency} {(currentBalanceMinor / 100).toFixed(2)}</strong>
        </div>
        <p className="text-xs text-slate-500">Reflects all payments and reversals recorded on this invoice to date.</p>
      </section>
      {receipt.notes && (
        <div>
          <h2 className="text-sm font-semibold">Notes</h2>
          <p className="mt-1 text-sm text-slate-600">{receipt.notes}</p>
        </div>
      )}
      {reversals.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold">Reversals and refunds</h2>
          <ul className="mt-2 space-y-2 text-sm text-slate-600">
            {reversals.map((reversal, index) => (
              <li key={`${reversal.createdAt.toISOString()}-${index}`}>
                {reversal.reversalType} · {receipt.currency} {reversal.amount} · {reversal.reason}
                {reversal.reference ? ` · Ref ${reversal.reference}` : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="border-t border-slate-200 pt-4 text-xs text-slate-500">
        Invoice due date: {receipt.dueDate}
      </p>
      {netAmount > 0 && (
        <div className="print:hidden">
          <FeePaymentReversalForm
            paymentId={receipt.id}
            amount={netAmount.toFixed(2)}
            currency={receipt.currency}
            idempotencyKey={randomUUID()}
          />
        </div>
      )}
    </main>
  );
}

function ReceiptField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-medium">{value}</p>
    </div>
  );
}
