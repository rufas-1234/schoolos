import Image from "next/image";
import { capitalizeWords } from "@/lib/capitalize-words";
import { schoolLogoSource } from "@/lib/school-logo";

const labels: Record<string, string> = {
  letter: "Formal letter",
  announcement: "School announcement",
  meeting_notice: "Meeting notice",
  circular: "School circular",
  memo: "Internal memorandum",
  invitation: "School invitation",
  other: "School communication",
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
  signerOneSignatureFilePublicId: string | null;
  signerTwoName: string | null;
  signerTwoTitle: string | null;
  signerTwoSignatureFilePublicId: string | null;
  signerThreeName: string | null;
  signerThreeTitle: string | null;
  signerThreeSignatureFilePublicId: string | null;
};

type SchoolIdentity = {
  name: string;
  motto: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  logoUrl: string | null;
};

function displayDate(value: string | Date, timezone: string) {
  const date = value instanceof Date ? value : new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: timezone }).format(date);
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
    [document.signerOneName, document.signerOneTitle, document.signerOneSignatureFilePublicId],
    [document.signerTwoName, document.signerTwoTitle, document.signerTwoSignatureFilePublicId],
    [document.signerThreeName, document.signerThreeTitle, document.signerThreeSignatureFilePublicId],
  ].filter(([name, title, signature]) => name || title || signature);
  const eventDetails = [
    document.eventDate ? ["Date", displayDate(document.eventDate, timezone)] : null,
    document.eventTime ? ["Time", document.eventTime] : null,
    document.eventLocation ? ["Venue", document.eventLocation] : null,
  ].filter((detail): detail is [string, string] => detail !== null);

  return (
    <article
      id={id}
      data-print-self-contained-letterhead="true"
      className={`communication-document mx-auto bg-white text-black ${className}`}
    >
      <header className="border-b border-black pb-4 text-center">
        {logo && (
          <Image
            src={logo}
            alt={`${school.name} logo`}
            width={72}
            height={72}
            unoptimized
            className="mx-auto mb-2 h-16 w-16 object-contain"
          />
        )}
        <h2 className="text-xl font-bold sm:text-2xl">{school.name}</h2>
        {school.motto && <p className="communication-school-motto mt-1 text-sm font-semibold italic text-slate-700">{school.motto}</p>}
        {[school.address, [school.phone, school.email].filter(Boolean).join(" · ")]
          .filter(Boolean)
          .map((line, index) => <p key={index} className="mt-1 text-sm">{line}</p>)}
      </header>

      <section className="mt-6 space-y-3">
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <p>Reference: {document.referenceNumber}</p>
          <p>Date: {displayDate(document.issueDate, timezone)}</p>
        </div>
        <p className="text-xs font-semibold uppercase">{labels[document.category] ?? labels.other}</p>
        <h1 className="text-xl font-bold sm:text-2xl">{capitalizeWords(document.title)}</h1>
        <p className="text-sm"><span className="font-semibold">Subject:</span> {capitalizeWords(document.subject)}</p>
      </section>

      <section className="mt-5 space-y-1 text-sm leading-6">
        <p><span className="font-semibold">To:</span> {document.recipientName ?? audiences[document.audience] ?? "Whole school"}</p>
        {document.recipientDetails && <p><span className="font-semibold">Details:</span> <span className="whitespace-pre-line">{document.recipientDetails}</span></p>}
      </section>

      {eventDetails.length > 0 && (
        <dl className="mt-4 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[5rem_1fr]">
          {eventDetails.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="font-semibold">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-5 whitespace-pre-wrap break-words text-sm leading-7">{document.body}</div>

      {signers.length > 0 && (
        <section className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-3 print:grid-cols-3 print:gap-5">
          {signers.map(([name, role, signatureId], index) => (
            <div key={index} className="min-w-0 text-center text-sm">
              <div className="flex h-12 items-end justify-center">
                {signatureId && (
                  <Image
                    src={`/api/communications/signatures/${signatureId}`}
                    alt={`${name || role || "Signatory"} signature`}
                    width={240}
                    height={48}
                    unoptimized
                    className="communication-signature-image max-h-12 max-w-full object-contain"
                  />
                )}
              </div>
              <div className="border-t border-black pt-2">
                {name && <p className="font-semibold">{name}</p>}
                {role && <p className="mt-0.5 text-xs">{role}</p>}
                <p className="mt-1 text-[10px] uppercase">Signature and date</p>
              </div>
            </div>
          ))}
        </section>
      )}

      {document.footerNote && (
        <footer className="mt-10 border-t border-black pt-3 text-center text-xs leading-5">
          {document.footerNote}
        </footer>
      )}
    </article>
  );
}
