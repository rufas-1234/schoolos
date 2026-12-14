import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { AdminDataTable, type AdminTableRow } from "@/components/admin-data-table";
import { db } from "@/db";
import { schoolPrintFormats, schoolPrintHeadings } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { printDocumentTypeSchema, type PrintDocumentType } from "@/lib/tools-policy";
import { PrintFormatForm } from "../print-forms";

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

export default async function PrintFormatsPage() {
  const context = await requireSchoolPermission("school.settings.manage");
  const [formats, headings] = await Promise.all([
    db.select({
      publicId: schoolPrintFormats.publicId,
      name: schoolPrintFormats.name,
      documentType: schoolPrintFormats.documentType,
      pageSize: schoolPrintFormats.pageSize,
      orientation: schoolPrintFormats.orientation,
      status: schoolPrintFormats.status,
    }).from(schoolPrintFormats)
      .where(eq(schoolPrintFormats.schoolId, context.schoolId))
      .orderBy(asc(schoolPrintFormats.name)),
    db.select({
      id: schoolPrintHeadings.id,
      title: schoolPrintHeadings.title,
    }).from(schoolPrintHeadings)
      .where(eq(schoolPrintHeadings.schoolId, context.schoolId))
      .orderBy(asc(schoolPrintHeadings.title)),
  ]);
  const rows: AdminTableRow[] = formats.map((format) => ({
    id: format.publicId,
    values: {
      name: format.name,
      documentType: documentTypeLabels[printDocumentTypeSchema.parse(format.documentType)],
      page: `${format.pageSize} · ${format.orientation}`,
      status: format.status,
    },
    searchableText: `${format.name} ${format.documentType} ${format.pageSize} ${format.orientation}`,
    actions: (
      <Link href={`/admin/tools/print-formats/${format.publicId}`}
        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50">
        Edit / preview
      </Link>
    ),
  }));

  return (
    <main className="space-y-6">
      <header>
        <Link href="/admin/tools" className="text-sm font-semibold text-violet-700">← Tools</Link>
        <p className="mt-4 text-sm font-medium text-violet-700">Tools · Printing</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Print Format Builder</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Build reusable page layouts for general printouts, school events, fee documents, and student records. One format can be assigned to each document type, and formats can override the default print settings.
        </p>
        <p className="mt-2 max-w-3xl text-xs leading-5 text-slate-500">
          Student ID cards keep their CR80 / ID-1 paper size; their format controls the heading and logo.
        </p>
      </header>
      <PrintFormatForm headings={headings} />
      <AdminDataTable
        title="Saved print formats"
        columns={[
          { key: "name", label: "Format" },
          { key: "documentType", label: "Applies to" },
          { key: "page", label: "Paper / orientation" },
          { key: "status", label: "Status" },
        ]}
        rows={rows}
        emptyMessage="No print formats have been created."
        showRowNumber={false}
      />
    </main>
  );
}
