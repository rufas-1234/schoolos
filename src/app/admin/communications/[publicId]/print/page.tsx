import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { CommunicationDocumentPrint } from "@/components/communication-document-print";
import { db } from "@/db";
import { schoolCommunications, schools } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { capitalizeWords } from "@/lib/capitalize-words";

export default async function CommunicationPrintPage({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const context = await requireSchoolPermission(["communications.manage", "school.settings.manage", "roles.manage"]);
  const { publicId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(publicId)) notFound();
  const [record] = await db.select({
    communication: schoolCommunications,
    school: {
      name: schools.name,
      motto: schools.motto,
      address: schools.address,
      phone: schools.phone,
      email: schools.email,
      logoUrl: schools.logoUrl,
    },
  }).from(schoolCommunications)
    .innerJoin(schools, eq(schools.id, schoolCommunications.schoolId))
    .where(and(
      eq(schoolCommunications.publicId, publicId),
      eq(schoolCommunications.schoolId, context.schoolId),
    )).limit(1);
  if (!record) notFound();

  const document = record.communication;

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-3 py-5 sm:px-6 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <p className="text-sm font-semibold text-violet-700">{document.referenceNumber}</p>
          <h1 className="text-xl font-bold text-slate-900">{capitalizeWords(document.title)}</h1>
        </div>
        <PrintButton label="Print / Save PDF" targetId="school-communication-print" pageSize="A4" pageOrientation="portrait" pageMargin="14mm" />
      </div>

      <CommunicationDocumentPrint
        id="school-communication-print"
        document={document}
        school={record.school}
        timezone={context.schoolTimezone}
        className="min-h-[10in] px-8 py-8 shadow-sm sm:px-12 sm:py-10 print:min-h-0 print:w-full print:p-0 print:shadow-none"
      />
      {document.status !== "published" && <p className="text-center text-xs font-semibold uppercase tracking-wider text-amber-700 print:hidden">Draft · Not an official published communication</p>}
    </main>
  );
}
