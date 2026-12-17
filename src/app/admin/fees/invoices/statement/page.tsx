import Link from "next/link";
import { and, asc, eq, inArray, sql, sum } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { SchoolPrintLetterhead } from "@/components/school-print-letterhead";
import { db } from "@/db";
import {
  academicTerms,
  academicYears,
  classLevels,
  classSections,
  feeGroups,
  feePayments,
  feeStructures,
  feeTypes,
  schoolBranches,
  schools,
  studentEnrollments,
  studentFeeInvoiceItems,
  studentFeeInvoices,
  students,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { calculateFineMinorUnits, feeDisplayName, feeInvoiceStatus, parseMoneyToMinorUnits } from "@/lib/fees-policy";
import { formatCalendarDateLabel } from "@/lib/school-date";

type SearchParams = { studentId?: string | string[] };

function parseId(value: string | string[] | undefined): number | null {
  return typeof value === "string" && /^\d+$/.test(value) && Number.isSafeInteger(Number(value))
    ? Number(value)
    : null;
}

function todayInTimezone(timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function money(minorUnits: number): string {
  return (minorUnits / 100).toFixed(2);
}

export default async function StudentFeeStatementPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [context, params] = await Promise.all([
    requireSchoolPermission(["payments.record", "fees.manage"]),
    searchParams,
  ]);
  const studentId = parseId(params.studentId);
  if (!studentId || typeof params.studentId !== "string") notFound();

  const [school, student] = await Promise.all([
    db.select({ name: schools.name, motto: schools.motto, logoUrl: schools.logoUrl, email: schools.email, phone: schools.phone, address: schools.address, timezone: schools.timezone })
      .from(schools).where(eq(schools.id, context.schoolId)).limit(1).then((rows) => rows[0]),
    db.select({
      id: students.id,
      firstName: students.firstName,
      lastName: students.lastName,
      admissionNumber: students.admissionNumber,
      guardianName: students.guardianName,
      guardianPhone: students.guardianPhone,
      guardianAddress: students.guardianAddress,
    }).from(students).where(and(
      eq(students.id, studentId),
      eq(students.schoolId, context.schoolId),
    )).limit(1).then((rows) => rows[0]),
  ]);
  if (!school || !student) notFound();

  const invoices = await db.select({
    id: studentFeeInvoices.id,
    invoiceNumber: studentFeeInvoices.invoiceNumber,
    currency: studentFeeInvoices.currency,
    amount: studentFeeInvoices.amount,
    discountAmount: studentFeeInvoices.discountAmount,
    fineType: studentFeeInvoices.fineType,
    fineValue: studentFeeInvoices.fineValue,
    dueDate: studentFeeInvoices.dueDate,
    createdAt: studentFeeInvoices.createdAt,
    yearName: academicYears.name,
    termName: academicTerms.name,
    branchName: schoolBranches.name,
    className: classLevels.name,
    sectionName: classSections.name,
    groupName: feeGroups.name,
    typeName: feeTypes.name,
  }).from(studentFeeInvoices)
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
    .innerJoin(academicYears, and(
      eq(academicYears.id, feeStructures.academicYearId),
      eq(academicYears.schoolId, context.schoolId),
    ))
    .leftJoin(academicTerms, and(
      eq(academicTerms.id, feeStructures.academicTermId),
      eq(academicTerms.schoolId, context.schoolId),
    ))
    .innerJoin(feeGroups, and(
      eq(feeGroups.id, feeStructures.feeGroupId),
      eq(feeGroups.schoolId, context.schoolId),
    ))
    .innerJoin(feeTypes, and(
      eq(feeTypes.id, feeStructures.feeTypeId),
      eq(feeTypes.schoolId, context.schoolId),
    ))
    .where(and(
      eq(studentFeeInvoices.schoolId, context.schoolId),
      eq(studentFeeInvoices.studentId, student.id),
    ))
    .orderBy(asc(academicYears.startDate), asc(academicTerms.startDate), asc(studentFeeInvoices.dueDate), asc(studentFeeInvoices.invoiceNumber));

  const today = todayInTimezone(school.timezone);
  const feeItemRows = invoices.length ? await db.select({
    invoiceId: studentFeeInvoiceItems.invoiceId,
    description: studentFeeInvoiceItems.description,
  }).from(studentFeeInvoiceItems).where(and(
    eq(studentFeeInvoiceItems.schoolId, context.schoolId),
    inArray(studentFeeInvoiceItems.invoiceId, invoices.map((invoice) => invoice.id)),
  )).orderBy(asc(studentFeeInvoiceItems.id)) : [];
  const feeNamesByInvoice = new Map<number, string[]>();
  for (const item of feeItemRows) {
    const descriptions = feeNamesByInvoice.get(item.invoiceId) ?? [];
    descriptions.push(item.description);
    feeNamesByInvoice.set(item.invoiceId, descriptions);
  }
  const paymentTotals = invoices.length ? await db.select({
    invoiceId: feePayments.invoiceId,
    paid: sum(sql`${feePayments.amount} - ${feePayments.reversedAmount}`),
  }).from(feePayments).where(and(
    eq(feePayments.schoolId, context.schoolId),
    inArray(feePayments.invoiceId, invoices.map((invoice) => invoice.id)),
  )).groupBy(feePayments.invoiceId) : [];
  const paidByInvoice = new Map(paymentTotals.map((row) => [
    row.invoiceId,
    parseMoneyToMinorUnits(row.paid ?? "0") ?? 0,
  ]));
  const currencyTotals = new Map<string, { amount: number; discount: number; fine: number; paid: number; balance: number }>();
  const statementLines = invoices.map((invoice) => {
    const amount = parseMoneyToMinorUnits(invoice.amount) ?? 0;
    const discount = parseMoneyToMinorUnits(invoice.discountAmount) ?? 0;
    const fine = today > invoice.dueDate
      ? calculateFineMinorUnits(amount - discount, invoice.fineType, invoice.fineValue) ?? 0
      : 0;
    const totalDue = Math.max(0, amount - discount + fine);
    const paid = paidByInvoice.get(invoice.id) ?? 0;
    const balance = Math.max(0, totalDue - paid);
    const currency = currencyTotals.get(invoice.currency) ?? { amount: 0, discount: 0, fine: 0, paid: 0, balance: 0 };
    currency.amount += amount;
    currency.discount += discount;
    currency.fine += fine;
    currency.paid += paid;
    currency.balance += balance;
    currencyTotals.set(invoice.currency, currency);
    const feeNames = feeNamesByInvoice.get(invoice.id);
    return {
      ...invoice,
      feeNames: feeNames?.join(", ") || `${feeDisplayName(invoice.groupName)} · ${feeDisplayName(invoice.typeName)}`,
      amount,
      discount,
      fine,
      totalDue,
      paid,
      balance,
      status: feeInvoiceStatus(totalDue, paid) ?? "unpaid",
    };
  });

  return (
    <main data-print-self-contained-letterhead="true" className="fee-invoice-page mx-auto max-w-5xl space-y-5 p-6 text-slate-900 print:max-w-none print:p-0">
      <header className="fee-invoice-overview flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 print:hidden">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-violet-700">Finance · Student account</p>
          <h1 className="mt-1 text-2xl font-bold">Consolidated fee statement</h1>
        </div>
        <div className="flex items-center gap-3 print:hidden">
          <Link href="/admin/fees/collection" className="text-sm font-semibold text-violet-700">Back to fee collection</Link>
          <PrintButton label="Print fee statement" disabled={statementLines.length === 0} />
        </div>
      </header>

      {statementLines.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 print:hidden">This student has no generated fee invoices to include in a statement.</p>
      ) : (
        <article className="fee-statement-card space-y-4 rounded-2xl border border-violet-100 bg-white p-4 shadow-sm sm:space-y-5 sm:p-6">
          <SchoolPrintLetterhead schoolName={school.name} motto={school.motto} logoUrl={school.logoUrl} address={school.address} phone={school.phone} email={school.email} />
          <header className="fee-invoice-title-row flex flex-wrap items-start justify-between gap-4 border-b-2 border-violet-200 pb-4">
            <div>
              <p className="fee-invoice-eyebrow">Official student fee statement</p>
              <h2 className="fee-invoice-title">CONSOLIDATED STATEMENT</h2>
            </div>
            <div className="fee-invoice-number-block text-sm">
              <span>STATEMENT DATE</span>
              <strong>{formatCalendarDateLabel(today)}</strong>
              <span>{statementLines.length} invoices included</span>
            </div>
          </header>

          <section className="fee-invoice-parties grid gap-5 sm:grid-cols-2">
            <div>
              <h3>STUDENT</h3>
              <p className="font-semibold">{student.firstName} {student.lastName}</p>
              <p>Admission No. {student.admissionNumber || "—"}</p>
            </div>
            <div>
              <h3>BILL TO</h3>
              <p className="font-semibold">{student.guardianName || `Admission No. ${student.admissionNumber || "—"}`}</p>
              {student.guardianPhone && <p>{student.guardianPhone}</p>}
              {student.guardianAddress && <p>{student.guardianAddress}</p>}
            </div>
          </section>

          <section className="fee-statement-balance flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-100 bg-violet-50 px-4 py-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-violet-800">Outstanding balance</p>
              <p className="mt-1 text-xs text-slate-600">Current balance across included invoices</p>
            </div>
            <div className="flex flex-wrap justify-end gap-x-5 gap-y-1 text-right">
              {[...currencyTotals].map(([currency, totals]) => (
                <p key={currency} className="font-bold text-slate-950">{currency} {money(totals.balance)}</p>
              ))}
            </div>
          </section>

          <div className="overflow-x-auto">
            <table className="fee-invoice-items fee-statement-items w-full min-w-[800px] border-collapse text-left text-sm">
              <thead><tr><th>Invoice / due</th><th>Academic period</th><th>Fee</th><th className="text-right">Amount</th><th className="text-right">Discount</th><th className="text-right">Paid</th><th className="text-right">Balance</th><th>Status</th></tr></thead>
              <tbody>{statementLines.map((line) => (
                <tr key={line.id}>
                  <td><span className="font-semibold">{line.invoiceNumber}</span><span className="block text-xs text-slate-500">Due {formatCalendarDateLabel(line.dueDate)}</span></td>
                  <td>{line.yearName}<span className="block text-xs text-slate-500">{line.termName ?? "Full year"} · {line.branchName} · {line.className} ({line.sectionName})</span></td>
                  <td>{line.feeNames}<span className="block text-xs text-slate-500">{line.fine > 0 ? `late fine ${line.currency} ${money(line.fine)}` : ""}</span></td>
                  <td className="text-right">{line.currency} {money(line.amount)}</td>
                  <td className="text-right">{line.currency} {money(line.discount)}</td>
                  <td className="text-right">{line.currency} {money(line.paid)}</td>
                  <td className="text-right font-semibold">{line.currency} {money(line.balance)}</td>
                  <td><span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold capitalize ${line.status === "paid" ? "bg-emerald-50 text-emerald-700" : line.status === "partial" ? "bg-amber-50 text-amber-800" : "bg-violet-50 text-violet-800"}`}>{line.status}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>

          <section aria-label="Statement totals by currency" className="fee-statement-totals ml-auto grid w-full max-w-xl gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
            {[...currencyTotals].map(([currency, totals]) => (
              <div key={currency} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{currency} totals</h3>
                <dl className="mt-2 space-y-1.5 text-sm">
                  <div className="flex justify-between gap-3"><dt className="text-slate-600">Invoiced</dt><dd className="font-medium">{currency} {money(Math.max(0, totals.amount - totals.discount + totals.fine))}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-slate-600">Paid</dt><dd className="font-medium">{currency} {money(totals.paid)}</dd></div>
                  <div className="flex justify-between gap-3 border-t border-slate-200 pt-1.5"><dt className="font-semibold text-slate-900">Balance due</dt><dd className="font-bold text-violet-800">{currency} {money(totals.balance)}</dd></div>
                </dl>
              </div>
            ))}
          </section>
        </article>
      )}
    </main>
  );
}
