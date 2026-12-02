import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { AdminDataTable, type AdminTableRow } from "@/components/admin-data-table";
import { db } from "@/db";
import { schoolPrintHeadings } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { PrintHeadingForm } from "../print-forms";
import { setDefaultPrintHeading } from "../actions";

export const dynamic = "force-dynamic";

export default async function PrintHeadingsPage() {
  const context = await requireSchoolPermission("school.settings.manage");
  const headings = await db.select({
    publicId: schoolPrintHeadings.publicId,
    title: schoolPrintHeadings.title,
    subtitle: schoolPrintHeadings.subtitle,
    isDefault: schoolPrintHeadings.isDefault,
  }).from(schoolPrintHeadings)
    .where(eq(schoolPrintHeadings.schoolId, context.schoolId))
    .orderBy(asc(schoolPrintHeadings.title));

  const rows: AdminTableRow[] = headings.map((heading) => ({
    id: heading.publicId,
    values: {
      title: heading.title,
      subtitle: heading.subtitle || "—",
      default: heading.isDefault ? "Default" : "—",
    },
    searchableText: `${heading.title} ${heading.subtitle}`,
    actions: (
      <div className="flex flex-wrap gap-2">
        <Link href={`/admin/tools/print-headings/${heading.publicId}`}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50">
          Edit
        </Link>
        {!heading.isDefault && (
          <form action={setDefaultPrintHeading}>
            <input type="hidden" name="publicId" value={heading.publicId} />
            <button type="submit" className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Set default
            </button>
          </form>
        )}
      </div>
    ),
  }));

  return (
    <main className="space-y-6">
      <header>
        <Link href="/admin/tools" className="text-sm font-semibold text-violet-700">← Tools</Link>
        <p className="mt-4 text-sm font-medium text-violet-700">Tools · Printing</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Print Headings</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Save school headings and subtitles to reuse on printable documents.
        </p>
      </header>
      <PrintHeadingForm />
      <AdminDataTable
        title="Saved print headings"
        columns={[
          { key: "title", label: "Heading" },
          { key: "subtitle", label: "Subtitle" },
          { key: "default", label: "Default" },
        ]}
        rows={rows}
        emptyMessage="No print headings have been created."
        showRowNumber={false}
      />
    </main>
  );
}
