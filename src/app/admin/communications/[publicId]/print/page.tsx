import Image from "next/image";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { db } from "@/db";
import { schoolCommunications, schools } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { schoolLogoSource } from "@/lib/school-logo";
import { capitalizeWords } from "@/lib/capitalize-words";

const categoryLabels: Record<string, string> = {
  letter: "FORMAL LETTER",
  announcement: "Announcement",
  meeting_notice: "Meeting notice",
  circular: "Circular",
  memo: "Internal memo",
  invitation: "Invitation",
  other: "School communication",
};
const audienceLabels: Record<string, string> = {
  all: "Whole school",
  staff: "Staff",
  students: "Students",
  parents: "Parents and guardians",
};

function formatDate(value: string | Date, timezone: string) {
  const date = value instanceof Date ? value : new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: timezone }).format(date);
}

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
  const logo = schoolLogoSource(record.school.logoUrl);
  const signers = [
    [document.signerOneName, document.signerOneTitle],
    [document.signerTwoName, document.signerTwoTitle],
    [document.signerThreeName, document.signerThreeTitle],
  ].filter(([name, title]) => name || title);
  if (!signers.length) signers.push(["", ""]);

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-3 py-5 sm:px-6 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <p className="text-sm font-semibold text-violet-700">{document.referenceNumber}</p>
          <h1 className="text-xl font-bold text-slate-900">{capitalizeWords(document.title)}</h1>
        </div>
        <PrintButton label="Print / Save PDF" targetId="school-communication-print" pageSize="A4" pageOrientation="portrait" pageMargin="14mm" />
      </div>

      <article id="school-communication-print" data-print-self-contained-letterhead="true" className="mx-auto min-h-[10in] bg-white px-8 py-8 text-slate-900 shadow-sm sm:px-12 sm:py-10 print:min-h-0 print:w-full print:p-0 print:shadow-none">
        <header className="border-b-2 border-slate-800 pb-4 text-center">
          {logo && <Image src={logo} alt={`${record.school.name} logo`} width={92} height={92} unoptimized className="mx-auto mb-2 h-20 w-20 object-contain" />}
          <h2 className="text-xl font-bold sm:text-2xl">{record.school.name}</h2>
          {[record.school.address, [record.school.phone, record.school.email].filter(Boolean).join(" · ")]
            .filter(Boolean).map((line, index) => <p key={index} className="mt-1 text-sm">{line}</p>)}
        </header>

        <div className="mt-6 flex flex-wrap items-start justify-between gap-3 text-sm">
          <p><span className="font-semibold">Reference:</span> {document.referenceNumber}</p>
          <p><span className="font-semibold">Date:</span> {formatDate(document.issueDate, context.schoolTimezone)}</p>
        </div>
        <div className="mt-6 text-center">
          <p className="text-xs font-semibold tracking-wide text-slate-600">{categoryLabels[document.category] ?? "School communication"}</p>
          <h1 className="mt-2 text-xl font-bold sm:text-2xl">{capitalizeWords(document.title)}</h1>
        </div>

        {(document.recipientName || document.recipientDetails) && <section className="mt-6 text-sm leading-6">
          {document.recipientName && <p className="font-semibold">{document.recipientName}</p>}
          {document.recipientDetails && <p className="whitespace-pre-line">{document.recipientDetails}</p>}
        </section>}

        <p className="mt-6 text-sm"><span className="font-semibold">Subject:</span> {capitalizeWords(document.subject)}</p>
        <p className="mt-1 text-sm"><span className="font-semibold">Audience:</span> {audienceLabels[document.audience] ?? "Whole school"}</p>
        {document.category === "meeting_notice" && <section className="mt-4 rounded-lg border border-slate-300 p-3 text-sm leading-6">
          <p><span className="font-semibold">Meeting date:</span> {document.eventDate ? formatDate(document.eventDate, context.schoolTimezone) : "To be confirmed"}</p>
          {document.eventTime && <p><span className="font-semibold">Time:</span> {document.eventTime}</p>}
          {document.eventLocation && <p><span className="font-semibold">Venue:</span> {document.eventLocation}</p>}
        </section>}

        <div className="mt-5 whitespace-pre-wrap break-words text-justify text-sm leading-7">{document.body}</div>

        {signers.length > 0 && <section className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-3 print:grid-cols-3 print:gap-5">
          {signers.map(([name, title], index) => <div key={index} className="min-w-0 text-center text-sm">
            <div className="h-12" aria-hidden="true" />
            <div className="border-t border-slate-700 pt-2">
              {name && <p className="font-semibold">{name}</p>}
              {title && <p className="mt-0.5 text-xs">{title}</p>}
              <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-500">Signature and date</p>
            </div>
          </div>)}
        </section>}

        {document.footerNote && <footer className="mt-10 border-t border-slate-300 pt-3 text-center text-xs leading-5 text-slate-600">{document.footerNote}</footer>}
      </article>
      {document.status !== "published" && <p className="text-center text-xs font-semibold uppercase tracking-wider text-amber-700 print:hidden">Draft · Not an official published communication</p>}
    </main>
  );
}
