import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { db } from "@/db";
import { schoolPrintFormats, schoolPrintHeadings } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import {
  printDocumentTypeSchema,
  printOrientationSchema,
  printPageSizeSchema,
  type PrintDocumentType,
} from "@/lib/tools-policy";
import { PrintFormatForm } from "../../print-forms";

export const dynamic = "force-dynamic";

const documentTypeLabels: Record<PrintDocumentType, string> = {
  generic: "General printouts",
  "fee-receipt": "Fee receipts",
  "fee-structure": "Fee structures",
  "fee-invoice": "Fee invoices",
  "fee-support-register": "Scholarship and discount registers",
  "student-id": "Student ID cards",
  "class-roster": "Class rosters",
  "school-events": "School events reports and details",
};

export default async function EditPrintFormatPage({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const [context, { publicId }] = await Promise.all([
    requireSchoolPermission("school.settings.manage"),
    params,
  ]);
  const [format] = await db.select({
    publicId: schoolPrintFormats.publicId,
    name: schoolPrintFormats.name,
    documentType: schoolPrintFormats.documentType,
    pageSize: schoolPrintFormats.pageSize,
    orientation: schoolPrintFormats.orientation,
    marginMm: schoolPrintFormats.marginMm,
    headingId: schoolPrintFormats.headingId,
    showSchoolLogo: schoolPrintFormats.showSchoolLogo,
    footerText: schoolPrintFormats.footerText,
    showFooterLogo: schoolPrintFormats.showFooterLogo,
  }).from(schoolPrintFormats)
    .where(and(
      eq(schoolPrintFormats.schoolId, context.schoolId),
      eq(schoolPrintFormats.publicId, publicId),
      eq(schoolPrintFormats.status, "active"),
    )).limit(1);
  if (!format) notFound();

  const [headings, heading] = await Promise.all([
    db.select({
      id: schoolPrintHeadings.id,
      title: schoolPrintHeadings.title,
    }).from(schoolPrintHeadings)
      .where(eq(schoolPrintHeadings.schoolId, context.schoolId))
      .orderBy(asc(schoolPrintHeadings.title)),
    format.headingId
      ? db.select({
        title: schoolPrintHeadings.title,
        subtitle: schoolPrintHeadings.subtitle,
      }).from(schoolPrintHeadings)
        .where(and(
          eq(schoolPrintHeadings.id, format.headingId),
          eq(schoolPrintHeadings.schoolId, context.schoolId),
        )).limit(1).then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
  ]);
  const documentType = printDocumentTypeSchema.parse(format.documentType);
  const pageSize = printPageSizeSchema.parse(format.pageSize);
  const orientation = printOrientationSchema.parse(format.orientation);

  return (
    <main className="space-y-6">
      <header>
        <Link href="/admin/tools/print-formats" className="text-sm font-semibold text-violet-700">← Print Format Builder</Link>
        <p className="mt-4 text-sm font-medium text-violet-700">Tools · Printing</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">{format.name}</h1>
        <p className="mt-2 text-sm text-slate-600">Applies to {documentTypeLabels[documentType]}.</p>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(22rem,0.9fr)]">
        <PrintFormatForm
          headings={headings}
          format={{
            ...format,
            documentType,
            pageSize,
            orientation,
          }}
        />
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Sample preview</h2>
              <p className="mt-1 text-sm text-slate-500">A sample only; real records keep their existing content.</p>
            </div>
            <PrintButton
              label="Print preview"
              targetId="print-format-preview"
              pageSize={pageSize}
              pageOrientation={orientation}
              pageMargin={`${format.marginMm}mm`}
              includeQrCode={false}
            />
          </div>
          <article id="print-format-preview" data-print-type={documentType}
            className="print-report-content space-y-4 border border-slate-200 p-5 text-slate-900">
            {heading && (
              <header className="print:hidden text-center">
                <h2 className="text-xl font-bold">{heading.title}</h2>
                {heading.subtitle && <p className="mt-1 text-sm text-slate-600">{heading.subtitle}</p>}
              </header>
            )}
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Kamlytics SchoolOS · Sample preview</p>
              <h2 className="mt-1 text-lg font-bold">{format.name}</h2>
            </div>
            <table className="w-full border-collapse text-sm">
              <thead><tr><th className="border border-slate-200 p-2 text-left">Field</th><th className="border border-slate-200 p-2 text-left">Sample value</th></tr></thead>
              <tbody>
                {[
                  ["School", "Example School"],
                  ["Reference", "SAMPLE-0001"],
                  ["Date", "2026-01-15"],
                  ["Record", documentTypeLabels[documentType]],
                ].map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row" className="border border-slate-200 p-2 text-left font-semibold">{label}</th>
                    <td className="border border-slate-200 p-2">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
        </section>
      </div>
    </main>
  );
}
