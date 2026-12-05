import Link from "next/link";
import { and, asc, desc, eq, inArray, like, lt, or, sql, sum } from "drizzle-orm";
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
  schools,
  schoolCurrencies,
  schoolBranches,
  studentEnrollments,
  studentFeeInvoices,
  students,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { calculateFineMinorUnits, feeDisplayName, feeInvoiceStatus, parseMoneyToMinorUnits } from "@/lib/fees-policy";
import { resolveBranchFilterId } from "@/lib/branch-selection-policy";

type SearchParams = {
  invoiceId?: string | string[];
  studentId?: string | string[];
  search?: string | string[];
  status?: string | string[];
  overdue?: string | string[];
  branchId?: string | string[];
  classLevelId?: string | string[];
  sectionId?: string | string[];
  currency?: string | string[];
  sort?: string | string[];
};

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

export default async function FeeInvoicePrintPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const context = await requireSchoolPermission(["payments.record", "fees.manage"]);
  const params = await searchParams;
  const invoiceId = typeof params.invoiceId === "string" && params.invoiceId.length <= 36
    ? params.invoiceId
    : null;
  const studentId = parseId(params.studentId);
  const search = typeof params.search === "string" ? params.search.trim().slice(0, 100) : "";
  const status = typeof params.status === "string" &&
    ["unpaid", "partial", "paid", "outstanding"].includes(params.status) ? params.status : "";
  const overdueOnly = params.overdue === "true";
  const requestedBranchId = parseId(params.branchId);
  const classLevelId = parseId(params.classLevelId);
  const sectionId = parseId(params.sectionId);
  const requestedCurrency = typeof params.currency === "string" ? params.currency : "";
  const sort = typeof params.sort === "string" &&
    ["fee-type-asc", "fee-type-desc"].includes(params.sort)
    ? params.sort
    : "recent";
  const invalidDirectSelector =
    (params.invoiceId !== undefined && (!invoiceId || params.studentId !== undefined ||
      params.search !== undefined || params.status !== undefined || params.overdue !== undefined || params.branchId !== undefined ||
      params.classLevelId !== undefined || params.sectionId !== undefined)) ||
    (params.studentId !== undefined && (!studentId || params.invoiceId !== undefined ||
      params.search !== undefined || params.status !== undefined || params.overdue !== undefined || params.branchId !== undefined ||
      params.classLevelId !== undefined || params.sectionId !== undefined));
  if (
    invalidDirectSelector ||
    (params.search !== undefined && typeof params.search !== "string") ||
    (params.status !== undefined && (typeof params.status !== "string" ||
      !["unpaid", "partial", "paid", "outstanding"].includes(params.status))) ||
    (params.overdue !== undefined && params.overdue !== "true") ||
    (params.branchId !== undefined && params.branchId !== "" && !requestedBranchId) ||
    (params.classLevelId !== undefined && !classLevelId) ||
    (params.sectionId !== undefined && !sectionId)
  ) notFound();

  const [school] = await db.select({
    name: schools.name,
    logoUrl: schools.logoUrl,
    email: schools.email,
    phone: schools.phone,
    address: schools.address,
    currency: schools.currency,
    timezone: schools.timezone,
  })
    .from(schools).where(eq(schools.id, context.schoolId)).limit(1);
  if (!school) notFound();
  const branches = await db.select({ id: schoolBranches.id, name: schoolBranches.name })
    .from(schoolBranches).where(eq(schoolBranches.schoolId, context.schoolId))
    .orderBy(asc(schoolBranches.name));
  const branchId = invoiceId || studentId
    ? null
    : resolveBranchFilterId(branches, typeof params.branchId === "string" ? params.branchId : undefined);
  if (requestedCurrency) {
    const [configuredCurrency] = await db.select({ code: schoolCurrencies.code })
      .from(schoolCurrencies).where(and(
        eq(schoolCurrencies.schoolId, context.schoolId),
        eq(schoolCurrencies.code, requestedCurrency),
      )).limit(1);
    if (!configuredCurrency) notFound();
  }
  const today = todayInTimezone(school.timezone);
  const paymentTotalsForFilter = db.select({
    invoiceId: feePayments.invoiceId,
    paid: sql<string>`COALESCE(SUM(${feePayments.amount} - ${feePayments.reversedAmount}), 0)`.as("paid"),
  }).from(feePayments)
    .where(eq(feePayments.schoolId, context.schoolId))
    .groupBy(feePayments.invoiceId)
    .as("invoice_filter_payment_totals");
  const filterFine = sql`CASE
    WHEN ${studentFeeInvoices.fineType} = 'none' OR ${studentFeeInvoices.dueDate} >= ${today} THEN 0
    WHEN ${studentFeeInvoices.fineType} = 'fixed' THEN ${studentFeeInvoices.fineValue}
    WHEN ${studentFeeInvoices.fineType} = 'percentage'
      THEN ROUND((${studentFeeInvoices.amount} - ${studentFeeInvoices.discountAmount}) * ${studentFeeInvoices.fineValue} / 100, 2)
    ELSE 0
  END`;
  const filterTotalDue = sql`(${studentFeeInvoices.amount} - ${studentFeeInvoices.discountAmount} + ${filterFine})`;
  const filterPaid = sql<string>`COALESCE(${paymentTotalsForFilter.paid}, 0)`;
  const filterStatus = sql<string>`CASE
    WHEN ${filterPaid} < 0 OR ${filterTotalDue} < 0 OR ${filterPaid} > ${filterTotalDue} THEN 'unpaid'
    WHEN ${filterPaid} = ${filterTotalDue} THEN 'paid'
    WHEN ${filterPaid} = 0 THEN 'unpaid'
    ELSE 'partial'
  END`;
  const invoices = await db.select({
    id: studentFeeInvoices.id,
    publicId: studentFeeInvoices.publicId,
    invoiceNumber: studentFeeInvoices.invoiceNumber,
    currency: studentFeeInvoices.currency,
    amount: studentFeeInvoices.amount,
    discountAmount: studentFeeInvoices.discountAmount,
    fineType: studentFeeInvoices.fineType,
    fineValue: studentFeeInvoices.fineValue,
    dueDate: studentFeeInvoices.dueDate,
    createdAt: studentFeeInvoices.createdAt,
    studentId: students.id,
    studentName: students.firstName,
    studentLastName: students.lastName,
    admissionNumber: students.admissionNumber,
    guardianName: students.guardianName,
    guardianAddress: students.guardianAddress,
    guardianPhone: students.guardianPhone,
    fatherName: students.fatherName,
    fatherPhone: students.fatherPhone,
    rollNumber: studentEnrollments.rollNumber,
    branchName: schoolBranches.name,
    className: classLevels.name,
    sectionName: classSections.name,
    yearName: academicYears.name,
    termName: academicTerms.name,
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
    .leftJoin(paymentTotalsForFilter, eq(paymentTotalsForFilter.invoiceId, studentFeeInvoices.id))
    .where(and(
      eq(studentFeeInvoices.schoolId, context.schoolId),
      ...(overdueOnly ? [lt(studentFeeInvoices.dueDate, today)] : []),
      ...(requestedCurrency ? [eq(studentFeeInvoices.currency, requestedCurrency)] : []),
      ...(invoiceId ? [eq(studentFeeInvoices.publicId, invoiceId)] : []),
      ...(studentId ? [eq(students.id, studentId)] : []),
      ...(branchId ? [eq(schoolBranches.id, branchId)] : []),
      ...(classLevelId ? [eq(classLevels.id, classLevelId)] : []),
      ...(sectionId ? [eq(classSections.id, sectionId)] : []),
      ...(search ? [or(
        like(sql`lower(${studentFeeInvoices.invoiceNumber})`, `%${search.toLocaleLowerCase()}%`),
        like(students.firstName, `%${search}%`),
        like(students.lastName, `%${search}%`),
        like(sql`lower(concat(${students.firstName}, ' ', ${students.lastName}))`, `%${search.toLocaleLowerCase()}%`),
        like(students.admissionNumber, `%${search}%`),
        like(studentEnrollments.rollNumber, `%${search}%`),
        like(students.phone, `%${search}%`),
        like(students.publicId, `%${search}%`),
      )!] : []),
      ...(status === "outstanding"
        ? [inArray(filterStatus, ["unpaid", "partial"])]
        : status
          ? [eq(filterStatus, status)]
          : []),
    ))
    .orderBy(
      ...(sort === "fee-type-asc"
        ? [asc(feeTypes.name), asc(feeGroups.name)]
        : sort === "fee-type-desc"
          ? [desc(feeTypes.name), desc(feeGroups.name)]
          : []),
      asc(students.lastName),
      asc(students.firstName),
      asc(studentFeeInvoices.dueDate),
    )
    .limit(501);
  const tooManyInvoices = invoices.length > 500;
  const printableInvoices = tooManyInvoices ? [] : invoices;

  const paymentTotals = printableInvoices.length ? await db.select({
    invoiceId: feePayments.invoiceId,
    paid: sum(sql`${feePayments.amount} - ${feePayments.reversedAmount}`),
  }).from(feePayments)
    .where(and(
      eq(feePayments.schoolId, context.schoolId),
      inArray(feePayments.invoiceId, printableInvoices.map((invoice) => invoice.id)),
    ))
    .groupBy(feePayments.invoiceId) : [];
  const paidByInvoice = new Map(paymentTotals.map((row) => [
    row.invoiceId,
    parseMoneyToMinorUnits(row.paid ?? "0") ?? 0,
  ]));
  const outstandingByCurrency = new Map<string, number>();
  for (const invoice of printableInvoices) {
    const amount = parseMoneyToMinorUnits(invoice.amount) ?? 0;
    const discount = parseMoneyToMinorUnits(invoice.discountAmount) ?? 0;
    const fine = today > invoice.dueDate
      ? calculateFineMinorUnits(amount - discount, invoice.fineType, invoice.fineValue) ?? 0
      : 0;
    const total = (outstandingByCurrency.get(invoice.currency) ?? 0) +
      Math.max(0, amount - discount + fine - (paidByInvoice.get(invoice.id) ?? 0));
    if (!Number.isSafeInteger(total)) throw new Error("Invoice balance total exceeds the supported range.");
    outstandingByCurrency.set(invoice.currency, total);
  }
  const totalOutstanding = [...outstandingByCurrency]
    .map(([currency, amount]) => `${currency} ${money(amount)}`)
    .join(" · ") || `${requestedCurrency || school.currency} 0.00`;

  return (
    <main id="fee-invoice-print-document" data-print-self-contained-letterhead="true" className="fee-invoice-page mx-auto max-w-2xl space-y-6 p-6 text-slate-900 print:max-w-none print:p-0">
      <header className="fee-invoice-overview flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 print:hidden">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-violet-700">Finances</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Fee invoice{printableInvoices.length === 1 ? "" : "s"}</h1>
          <p className="mt-2 text-sm text-slate-600">
            {tooManyInvoices
              ? "More than 500 invoices match these filters. Narrow the search before printing."
              : `${printableInvoices.length} invoice${printableInvoices.length === 1 ? "" : "s"} · Total outstanding ${totalOutstanding}`}
          </p>
        </div>
        <div className="flex items-center gap-3 print:hidden">
          <Link href="/admin/fees/collection" className="text-sm font-semibold text-violet-700">Back to collection</Link>
          <PrintButton label="Print invoices" targetId="fee-invoice-print-document" disabled={tooManyInvoices || printableInvoices.length === 0} />
        </div>
      </header>
      {!tooManyInvoices && !printableInvoices.length && (
        <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 print:hidden">
          No invoices match the selected search filters.
        </p>
      )}
      {printableInvoices.map((invoice) => {
        const amount = parseMoneyToMinorUnits(invoice.amount) ?? 0;
        const discount = parseMoneyToMinorUnits(invoice.discountAmount) ?? 0;
        const paid = paidByInvoice.get(invoice.id) ?? 0;
        const fine = today > invoice.dueDate
          ? calculateFineMinorUnits(amount - discount, invoice.fineType, invoice.fineValue) ?? 0
          : 0;
        const total = amount - discount + fine;
        const balance = Math.max(0, total - paid);
        const status = feeInvoiceStatus(total, paid) ?? "unpaid";
        const billToName = invoice.guardianName || invoice.fatherName || `${invoice.studentName} ${invoice.studentLastName}`;
        const billToPhone = invoice.guardianPhone || invoice.fatherPhone;
        return (
          <article
            key={invoice.id}
            data-print-qr-document
            data-print-item-count={1 + Number(discount > 0) + Number(fine > 0)}
            data-print-type="fee-invoice"
            className="fee-invoice-card space-y-5 rounded-2xl border border-slate-200 bg-white p-6"
          >
            <div className="fee-invoice-print-receipt fee-receipt-page hidden" data-print-self-contained-letterhead="true">
              <SchoolPrintLetterhead schoolName={school.name} logoUrl={school.logoUrl} address={school.address} phone={school.phone} email={school.email} />
              <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5" data-print-qr-header>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Official fee invoice</p>
                  <h2 className="mt-1 text-xl font-bold">Invoice no. {invoice.invoiceNumber}</h2>
                </div>
                <div className="text-sm font-semibold">Date: {invoice.createdAt.toISOString().slice(0, 10)}</div>
              </header>
              <section className="fee-receipt-total rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Balance due</p>
                <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{invoice.currency} {money(balance)}</p>
                <p className="mt-2 text-sm text-slate-600">Due date: {invoice.dueDate} · Status: {status}</p>
              </section>
              <section className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Bill to</p>
                  <p className="mt-1 text-sm font-medium">{billToName}</p>
                  {invoice.guardianAddress && <p className="mt-1 text-sm">{invoice.guardianAddress}</p>}
                  {billToPhone && <p className="mt-1 text-sm">{billToPhone}</p>}
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Student</p>
                  <p className="mt-1 text-sm font-medium">{invoice.studentName} {invoice.studentLastName}</p>
                  <p className="mt-1 text-sm">Admission / roll: {invoice.admissionNumber || "—"} / {invoice.rollNumber || "—"}</p>
                  <p className="mt-1 text-sm">{invoice.branchName} / {invoice.className} / {invoice.sectionName}</p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Academic year / term</p>
                  <p className="mt-1 text-sm font-medium">{invoice.yearName} / {invoice.termName || "—"}</p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Fee</p>
                  <p className="mt-1 text-sm font-medium">{feeDisplayName(invoice.typeName)}</p>
                </div>
              </section>
              <section className="space-y-3 rounded-xl bg-slate-50 p-5">
                <div className="flex justify-between gap-4 text-sm"><span>Amount</span><strong>{invoice.currency} {money(amount)}</strong></div>
                {discount > 0 && <div className="flex justify-between gap-4 text-sm"><span>Discount</span><strong>− {invoice.currency} {money(discount)}</strong></div>}
                {fine > 0 && <div className="flex justify-between gap-4 text-sm"><span>Late fine</span><strong>{invoice.currency} {money(fine)}</strong></div>}
                <div className="flex justify-between gap-4 text-sm"><span>Total</span><strong>{invoice.currency} {money(total)}</strong></div>
                <div className="flex justify-between gap-4 text-sm"><span>Amount paid</span><strong>{invoice.currency} {money(paid)}</strong></div>
                <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 text-sm"><span>Balance due</span><strong>{invoice.currency} {money(balance)}</strong></div>
              </section>
              <p className="border-t border-slate-200 pt-4 text-xs text-slate-500">Please use invoice number {invoice.invoiceNumber} as your payment reference.</p>
            </div>
            <SchoolPrintLetterhead schoolName={school.name} logoUrl={school.logoUrl} address={school.address} phone={school.phone} email={school.email} />
            <header className="fee-invoice-title-row flex flex-wrap items-start justify-between gap-5" data-print-qr-header>
              <div>
                <p className="fee-invoice-eyebrow">Official fee invoice</p>
                <h2 className="fee-invoice-title">INVOICE</h2>
              </div>
              <div className="fee-invoice-number-block">
                <span>Invoice #</span>
                <strong>{invoice.invoiceNumber}</strong>
              </div>
            </header>

            <section className="fee-invoice-parties grid gap-5 sm:grid-cols-2">
              <div>
                <h3>BILL TO</h3>
                <p className="font-semibold">{billToName}</p>
                {invoice.guardianAddress && <p>{invoice.guardianAddress}</p>}
                {billToPhone && <p>{billToPhone}</p>}
                {invoice.guardianName && <p>Parent / guardian of {invoice.studentName} {invoice.studentLastName}</p>}
              </div>
              <div>
                <h3>STUDENT</h3>
                <p className="font-semibold">{invoice.studentName} {invoice.studentLastName}</p>
                <p>Admission No. {invoice.admissionNumber || "—"} · Roll {invoice.rollNumber || "—"}</p>
                <p>{invoice.branchName} · {invoice.className} ({invoice.sectionName})</p>
              </div>
            </section>

            <dl className="fee-invoice-meta grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-4">
              <div><dt>Invoice date</dt><dd>{invoice.createdAt.toISOString().slice(0, 10)}</dd></div>
              <div><dt>Academic year</dt><dd>{invoice.yearName}</dd></div>
              <div><dt>Term</dt><dd>{invoice.termName || "—"}</dd></div>
              <div><dt>Due date</dt><dd>{invoice.dueDate}</dd></div>
            </dl>

            <section className="fee-invoice-due flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-100 bg-violet-50 p-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-violet-800">Balance due</p>
                <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{invoice.currency} {money(balance)}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${status === "paid" ? "bg-emerald-100 text-emerald-800" : status === "partial" ? "bg-amber-100 text-amber-800" : "bg-violet-100 text-violet-900"}`}>
                {status}
              </span>
            </section>

            <div className="fee-invoice-divider" aria-hidden="true" />

            <table data-print-no-numbers className="fee-invoice-items w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th>Qty</th>
                  <th>Description</th>
                  <th className="text-right">Unit price</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>1</td>
                  <td>{feeDisplayName(invoice.typeName)}</td>
                  <td className="text-right">{invoice.currency} {money(amount)}</td>
                  <td className="text-right">{invoice.currency} {money(amount)}</td>
                </tr>
                {discount > 0 && <tr><td></td><td>Discount</td><td></td><td className="text-right">− {invoice.currency} {money(discount)}</td></tr>}
                {fine > 0 && <tr><td></td><td>Late fine</td><td></td><td className="text-right">{invoice.currency} {money(fine)}</td></tr>}
              </tbody>
            </table>

            <div className="fee-invoice-totals ml-auto grid max-w-sm grid-cols-2 gap-x-6 gap-y-2 text-right text-sm">
              <span>Subtotal</span><strong>{invoice.currency} {money(amount)}</strong>
              {discount > 0 && <><span>Discount</span><strong>− {invoice.currency} {money(discount)}</strong></>}
              {fine > 0 && <><span>Late fine</span><strong>{invoice.currency} {money(fine)}</strong></>}
              <span className="fee-invoice-total-label">Total</span><strong className="fee-invoice-total-amount">{invoice.currency} {money(total)}</strong>
              <span>Amount paid</span><strong>{invoice.currency} {money(paid)}</strong>
              <span className="font-semibold">Amount due</span><strong className="fee-invoice-balance">{invoice.currency} {money(balance)}</strong>
              <span>Payment status</span><strong className="fee-invoice-status capitalize">{status}</strong>
            </div>

            <footer className="fee-invoice-footer grid gap-5 border-t border-slate-200 pt-5 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <p className="fee-invoice-thank-you">Thank you</p>
                <p className="mt-1 text-sm text-slate-600">We appreciate your timely payment.</p>
              </div>
              <div className="sm:text-right">
                <h3>PAYMENT INFORMATION</h3>
                <p>Use invoice number <strong>{invoice.invoiceNumber}</strong> as your payment reference.</p>
                <p>Please keep this invoice for your records.</p>
              </div>
            </footer>
          </article>
        );
      })}
    </main>
  );
}
