import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { schoolPrintHeadings } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { PrintHeadingForm } from "../../print-forms";

export const dynamic = "force-dynamic";

export default async function EditPrintHeadingPage({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const [context, { publicId }] = await Promise.all([
    requireSchoolPermission("school.settings.manage"),
    params,
  ]);
  const [heading] = await db.select({
    publicId: schoolPrintHeadings.publicId,
    title: schoolPrintHeadings.title,
    subtitle: schoolPrintHeadings.subtitle,
    isDefault: schoolPrintHeadings.isDefault,
  }).from(schoolPrintHeadings)
    .where(and(
      eq(schoolPrintHeadings.schoolId, context.schoolId),
      eq(schoolPrintHeadings.publicId, publicId),
    )).limit(1);
  if (!heading) notFound();

  return (
    <main className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href="/admin/tools/print-headings" className="text-sm font-semibold text-violet-700">← Print Headings</Link>
        <h1 className="mt-4 text-3xl font-bold text-slate-950">Edit Print Heading</h1>
      </header>
      <PrintHeadingForm heading={heading} />
    </main>
  );
}
