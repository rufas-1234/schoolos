import Link from "next/link";
import { and, asc, eq, isNull } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { SchoolPrintLetterhead } from "@/components/school-print-letterhead";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { db } from "@/db";
import { feeDiscounts, feeTypes, schools, studentFeeDiscounts, students } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { feeDisplayName, scholarshipCategories, scholarshipCategoryLabel } from "@/lib/fees-policy";

type SearchParams = { category?: string | string[] };
const printCategories = ["all", ...scholarshipCategories, "discount"] as const;

export default async function ScholarshipPrintPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [context, params] = await Promise.all([
    requireSchoolPermission("fees.manage"),
    searchParams,
  ]);
  if (params.category !== undefined &&
      (typeof params.category !== "string" ||
       (params.category !== "" && !printCategories.some((valid) => valid === params.category)))) {
    notFound();
  }
  const category = params.category || "all";
  const categoryCondition = category === "all"
    ? undefined
    : category === "discount"
      ? isNull(feeDiscounts.scholarshipCategory)
      : eq(feeDiscounts.scholarshipCategory, category);
  const [school, rows] = await Promise.all([
    db.select({
      name: schools.name,
      motto: schools.motto,
      logoUrl: schools.logoUrl,
      address: schools.address,
      email: schools.email,
      phone: schools.phone,
    }).from(schools).where(eq(schools.id, context.schoolId)).limit(1).then((result) => result[0]),
    db.select({
      id: studentFeeDiscounts.id,
      studentName: students.firstName,
      studentLastName: students.lastName,
      admissionNumber: students.admissionNumber,
      feeTypeName: feeTypes.name,
      scholarshipName: feeDiscounts.name,
      scholarshipCategory: feeDiscounts.scholarshipCategory,
      discountType: feeDiscounts.discountType,
      value: feeDiscounts.value,
      currency: feeDiscounts.currency,
      frequency: feeDiscounts.frequency,
      note: studentFeeDiscounts.note,
    })
      .from(studentFeeDiscounts)
      .innerJoin(students, and(
        eq(students.id, studentFeeDiscounts.studentId),
        eq(students.schoolId, context.schoolId),
      ))
      .innerJoin(feeTypes, and(
        eq(feeTypes.id, studentFeeDiscounts.feeTypeId),
        eq(feeTypes.schoolId, context.schoolId),
      ))
      .innerJoin(feeDiscounts, and(
        eq(feeDiscounts.id, studentFeeDiscounts.discountId),
        eq(feeDiscounts.schoolId, context.schoolId),
      ))
      .where(and(
        eq(studentFeeDiscounts.schoolId, context.schoolId),
        categoryCondition,
      ))
      .orderBy(
        asc(feeDiscounts.scholarshipCategory),
        asc(students.lastName),
        asc(students.firstName),
        asc(feeTypes.name),
      )
      .limit(2001),
  ]);

  const tooMany = rows.length > 2000;
  const printableRows = tooMany ? [] : rows;
  const title = category === "all"
    ? "All scholarships and discounts"
    : category === "discount"
      ? "Discount only"
      : scholarshipCategoryLabel(category);

  return (
    <main className="fee-scholarship-print-page mx-auto max-w-6xl space-y-6 p-5 text-slate-900 print:max-w-none print:p-0">
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 print:hidden sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-violet-700">Finance · Student support</p>
          <h1 className="mt-1 text-2xl font-bold">Printable scholarships and discounts</h1>
          <p className="mt-2 text-sm text-slate-600">Choose a category to print its assigned students.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/admin/fees?section=discounts" className="text-sm font-semibold text-violet-700">Back to discounts</Link>
          <PrintButton label="Print list" targetId="fee-scholarship-print-document" disabled={tooMany || printableRows.length === 0} pageOrientation="landscape" pageMargin="12mm" />
        </div>
      </header>

      <SmartFilterForm method="get" action="/admin/fees/scholarships/print" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 print:hidden sm:grid-cols-2">
        <label className="text-sm font-medium">Category
          <select name="category" defaultValue={category} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
            <option value="all">All scholarships and discounts</option>
            <option value="full">Full scholarship</option>
            <option value="partial">Partial scholarship</option>
            <option value="discount">Discount only</option>
          </select>
        </label>
      </SmartFilterForm>

      {tooMany ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950 print:hidden">More than 2,000 assignments match this category. Choose a narrower category before printing.</p>
      ) : printableRows.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 print:hidden">No students are assigned to scholarships or discounts in this category.</p>
      ) : (
        <section id="fee-scholarship-print-document" data-print-self-contained-letterhead="true" data-print-type="fee-support-register" className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 print:border-0 print:p-0">
          <SchoolPrintLetterhead schoolName={school?.name ?? "School"} motto={school?.motto} logoUrl={school?.logoUrl} address={school?.address} phone={school?.phone} email={school?.email} />
          <header className="border-b-2 border-violet-800 pb-4 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-700">Official scholarship and discount register</p>
            <h2 className="mt-2 text-lg font-bold">{title}</h2>
            <p className="mt-1 text-sm text-slate-600">{printableRows.length} assigned fee item{printableRows.length === 1 ? "" : "s"}</p>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-2 border-slate-300">
                  <th className="px-2 py-2">#</th>
                  <th className="px-2 py-2">Student</th>
                  <th className="px-2 py-2">Admission no.</th>
                  <th className="px-2 py-2">Category</th>
                  <th className="px-2 py-2">Scholarship / discount</th>
                  <th className="px-2 py-2">Fee item</th>
                  <th className="px-2 py-2">Discount method / value</th>
                  <th className="px-2 py-2">Frequency</th>
                  <th className="px-2 py-2">Note</th>
                </tr>
              </thead>
              <tbody>
                {printableRows.map((row, index) => (
                  <tr key={row.id} className="border-b border-slate-200">
                    <td className="px-2 py-2">{index + 1}</td>
                    <td className="px-2 py-2 font-medium">{row.studentName} {row.studentLastName}</td>
                    <td className="px-2 py-2">{row.admissionNumber || "—"}</td>
                    <td className="px-2 py-2">{scholarshipCategoryLabel(row.scholarshipCategory)}</td>
                    <td className="px-2 py-2">{feeDisplayName(row.scholarshipName)}</td>
                    <td className="px-2 py-2">{feeDisplayName(row.feeTypeName)}</td>
                    <td className="px-2 py-2">
                      {row.discountType === "percentage" ? `${row.value}%` : `${row.currency} ${row.value}`}
                    </td>
                    <td className="px-2 py-2 capitalize">{row.frequency.replace("_", " ")}</td>
                    <td className="px-2 py-2">{row.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
