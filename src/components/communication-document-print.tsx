import Image from "next/image";
import { capitalizeWords } from "@/lib/capitalize-words";
import { schoolLogoSource } from "@/lib/school-logo";

const labels: Record<string, string> = {
  letter: "FORMAL LETTER",
  announcement: "SCHOOL ANNOUNCEMENT",
  meeting_notice: "MEETING NOTICE",
  circular: "SCHOOL CIRCULAR",
  memo: "INTERNAL MEMORANDUM",
  invitation: "SCHOOL INVITATION",
  other: "SCHOOL COMMUNICATION",
};

const audiences: Record<string, string> = {
  all: "Whole school",
  staff: "Staff",
  students: "Students",
  parents: "Parents and guardians",
};

type CommunicationDocument = {
  category: string;
  title: string;
  subject: string;
  referenceNumber: string;
  issueDate: string | Date;
  audience: string;
  recipientName: string | null;
  recipientDetails: string | null;
  eventDate: string | null;
  eventTime: string | null;
  eventLocation: string | null;
  body: string;
  footerNote: string | null;
  signerOneName: string | null;
  signerOneTitle: string | null;
  signerTwoName: string | null;
  signerTwoTitle: string | null;
  signerThreeName: string | null;
  signerThreeTitle: string | null;
};

type SchoolIdentity = {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  logoUrl: string | null;
};

function displayDate(value: string | Date, timezone: string) {
  const date = value instanceof Date ? value : new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: timezone }).format(date);
}

export function CommunicationDocumentPrint({
  document,
  school,
  timezone,
  id,
  className = "",
}: {
  document: CommunicationDocument;
  school: SchoolIdentity;
  timezone: string;
  id: string;
  className?: string;
}) {
  const logo = schoolLogoSource(school.logoUrl);
  const signers = [
    [document.signerOneName, document.signerOneTitle],
    [document.signerTwoName, document.signerTwoTitle],
    [document.signerThreeName, document.signerThreeTitle],
  ].filter(([name, title]) => name || title);
  const category = document.category;
  const title = capitalizeWords(document.title);
  const subject = capitalizeWords(document.subject);

  return (
    <article id={id} data-print-self-contained-letterhead="true"
      className={`communication-document communication-document-${category} mx-auto bg-white text-slate-900 ${className}`}>
      <header className="border-b-2 border-slate-800 pb-4 text-center">
        {logo && <Image src={logo} alt={`${school.name} logo`} width={92} height={92} unoptimized className="mx-auto mb-2 h-20 w-20 object-contain" />}
        <h2 className="text-xl font-bold sm:text-2xl">{school.name}</h2>
        {[school.address, [school.phone, school.email].filter(Boolean).join(" · ")]
          .filter(Boolean).map((line, index) => <p key={index} className="mt-1 text-sm">{line}</p>)}
      </header>

      {category === "memo" ? (
        <>
          <div className="mt-6 border-y-2 border-slate-800 py-3 text-center">
            <p className="text-xs font-bold tracking-[0.2em]">{labels.memo}</p>
            <h1 className="mt-2 text-xl font-bold sm:text-2xl">{title}</h1>
          </div>
          <section className="mt-5 grid gap-2 border-b border-slate-300 pb-4 text-sm sm:grid-cols-[5rem_1fr]">
            <span className="font-semibold">To</span><span>{document.recipientName ?? audiences[document.audience] ?? "School staff"}</span>
            {document.recipientDetails && <><span className="font-semibold">Details</span><span className="whitespace-pre-line">{document.recipientDetails}</span></>}
            <span className="font-semibold">Date</span><span>{displayDate(document.issueDate, timezone)}</span>
            <span className="font-semibold">Reference</span><span>{document.referenceNumber}</span>
            <span className="font-semibold">Subject</span><span className="font-semibold">{subject}</span>
          </section>
        </>
      ) : category === "announcement" ? (
        <>
          <div className="mt-6 rounded-xl border-l-4 border-amber-500 bg-amber-50 px-5 py-4">
            <p className="text-xs font-bold tracking-[0.16em] text-amber-900">{labels.announcement}</p>
            <h1 className="mt-2 text-left text-2xl font-bold text-slate-950 sm:text-3xl">{title}</h1>
            <p className="mt-2 text-sm text-slate-700">{subject}</p>
          </div>
          <DocumentMeta document={document} timezone={timezone} />
        </>
      ) : category === "circular" ? (
        <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-y-2 border-violet-800 py-3">
            <div><p className="text-xs font-bold tracking-[0.16em] text-violet-800">{labels.circular}</p><h1 className="mt-1 text-xl font-bold sm:text-2xl">{title}</h1></div>
            <span className="rounded-full border border-violet-800 px-4 py-2 text-xs font-bold tracking-wide text-violet-900">CIRCULAR</span>
          </div>
          <DocumentMeta document={document} timezone={timezone} />
          <p className="mt-5 border-l-2 border-violet-300 pl-3 text-sm font-semibold">Subject: {subject}</p>
        </>
      ) : category === "invitation" ? (
        <>
          <div className="mt-6 border border-violet-300 bg-violet-50/60 px-6 py-7 text-center">
            <p className="text-xs font-bold tracking-[0.2em] text-violet-800">{labels.invitation}</p>
            <p className="mt-3 font-serif text-lg italic text-slate-700">You are invited</p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{title}</h1>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-700">{subject}</p>
          </div>
          <DocumentMeta document={document} timezone={timezone} />
        </>
      ) : category === "meeting_notice" ? (
        <>
          <div className="mt-6 text-center">
            <p className="text-xs font-bold tracking-[0.18em] text-violet-800">{labels.meeting_notice}</p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{title}</h1>
          </div>
          <section className="mt-5 grid overflow-hidden rounded-xl border border-violet-200 bg-violet-50 sm:grid-cols-3">
            <MeetingDetail label="Meeting date" value={document.eventDate ? displayDate(document.eventDate, timezone) : "To be confirmed"} />
            <MeetingDetail label="Time" value={document.eventTime ?? "To be confirmed"} />
            <MeetingDetail label="Venue" value={document.eventLocation ?? "To be confirmed"} />
          </section>
          <p className="mt-4 text-center text-sm font-semibold">{subject}</p>
          <DocumentMeta document={document} timezone={timezone} />
        </>
      ) : (
        <>
          <div className="mt-6 text-center">
            <p className="text-xs font-bold tracking-[0.18em] text-slate-600">{labels[category] ?? labels.other}</p>
            <h1 className="mt-2 text-xl font-bold sm:text-2xl">{title}</h1>
          </div>
          <DocumentMeta document={document} timezone={timezone} />
          <p className="mt-4 text-sm"><span className="font-semibold">Subject:</span> {subject}</p>
        </>
      )}

      {document.recipientName && category !== "memo" && <section className="mt-5 text-sm leading-6">
        <p><span className="font-semibold">To:</span> {document.recipientName}</p>
        {document.recipientDetails && <p className="whitespace-pre-line">{document.recipientDetails}</p>}
      </section>}
      {category !== "memo" && category !== "meeting_notice" && <p className="mt-2 text-xs text-slate-600">Audience: {audiences[document.audience] ?? "Whole school"}</p>}

      <div className={`mt-5 whitespace-pre-wrap break-words text-sm leading-7 ${category === "invitation" ? "rounded-lg border border-violet-100 bg-white px-6 py-5 text-center" : category === "announcement" ? "rounded-lg bg-amber-50/60 px-5 py-4" : "text-justify"}`}>
        {document.body}
      </div>

      {signers.length > 0 && <section className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-3 print:grid-cols-3 print:gap-5">
        {signers.map(([name, role], index) => <div key={index} className="min-w-0 text-center text-sm">
          <div className="h-12" aria-hidden="true" />
          <div className="border-t border-slate-700 pt-2">
            {name && <p className="font-semibold">{name}</p>}
            {role && <p className="mt-0.5 text-xs">{role}</p>}
            <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-500">Signature and date</p>
          </div>
        </div>)}
      </section>}

      {document.footerNote && <footer className="mt-10 border-t border-slate-300 pt-3 text-center text-xs leading-5 text-slate-600">{document.footerNote}</footer>}
    </article>
  );
}

function DocumentMeta({ document, timezone, omitDate = false }: {
  document: CommunicationDocument;
  timezone: string;
  omitDate?: boolean;
}) {
  return <div className="mt-4 flex flex-wrap items-start justify-between gap-3 text-xs text-slate-600">
    <p>Reference: {document.referenceNumber}</p>
    {!omitDate && <p>Issued: {displayDate(document.issueDate, timezone)}</p>}
  </div>;
}

function MeetingDetail({ label, value }: { label: string; value: string }) {
  return <div className="border-b border-violet-200 px-4 py-3 text-center last:border-0 sm:border-b-0 sm:border-r sm:last:border-0">
    <p className="text-[10px] font-bold tracking-[0.12em] text-violet-800">{label}</p>
    <p className="mt-1 text-sm font-semibold text-slate-900">{value}</p>
  </div>;
}
