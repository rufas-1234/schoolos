import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { schoolPrintSettings } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import {
  defaultReportCardTemplate,
  printOrientationSchema,
  printPageSizeSchema,
  reportCardTemplateSchema,
} from "@/lib/tools-policy";
import { PrintSettingsForm } from "../print-forms";

export const dynamic = "force-dynamic";

export default async function PrintSettingsPage() {
  const context = await requireSchoolPermission("school.settings.manage");
  const [settings] = await db.select({
    pageSize: schoolPrintSettings.pageSize,
    orientation: schoolPrintSettings.orientation,
    reportCardTemplate: schoolPrintSettings.reportCardTemplate,
    marginMm: schoolPrintSettings.marginMm,
    showSchoolLogo: schoolPrintSettings.showSchoolLogo,
    footerText: schoolPrintSettings.footerText,
    showFooterLogo: schoolPrintSettings.showFooterLogo,
  }).from(schoolPrintSettings)
    .where(eq(schoolPrintSettings.schoolId, context.schoolId))
    .limit(1);

  return (
    <main className="space-y-6">
      <header>
        <Link href="/admin/tools" className="text-sm font-semibold text-violet-700">← Tools</Link>
        <p className="mt-4 text-sm font-medium text-violet-700">Tools · Printing</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Print Settings</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Set the default print layout used by school reports and printable records. Document-specific formats can override these defaults.
        </p>
      </header>
      <PrintSettingsForm settings={{
        pageSize: printPageSizeSchema.parse(settings?.pageSize ?? "A4"),
        orientation: printOrientationSchema.parse(settings?.orientation ?? "portrait"),
        reportCardTemplate: reportCardTemplateSchema.parse(
          settings?.reportCardTemplate ?? defaultReportCardTemplate,
        ),
        marginMm: settings?.marginMm ?? 12,
        showSchoolLogo: settings?.showSchoolLogo ?? true,
        footerText: settings?.footerText ?? "",
        showFooterLogo: settings?.showFooterLogo ?? false,
      }} />
      <p className="text-xs leading-5 text-slate-500">
        ID cards keep their CR80 / ID-1 paper size. Refresh an already-open print page after changing these defaults.
      </p>
    </main>
  );
}
