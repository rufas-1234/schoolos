import Image from "next/image";
import { and, desc, eq, inArray } from "drizzle-orm";
import { CalendarDays, LayoutDashboard, Megaphone, UsersRound } from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { db } from "@/db";
import { schoolCommunications, staffMembers, userStudentLinks } from "@/db/schema";
import { requireSchoolMember } from "@/lib/access-control";
import { schoolLogoSource } from "@/lib/school-logo";
import { PortalShell } from "@/components/portal-shell";
import { capitalizeWords } from "@/lib/capitalize-words";

const categoryLabels: Record<string, string> = {
  letter: "FORMAL LETTER",
  announcement: "Announcement",
  meeting_notice: "Meeting notice",
  circular: "Circular",
  memo: "Memo",
  invitation: "Invitation",
  other: "School communication",
};

function displayDate(date: string, timezone: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: timezone })
    .format(new Date(`${date}T12:00:00`));
}

export default async function PortalCommunicationsPage() {
  const context = await requireSchoolMember();
  const [links, staff] = await Promise.all([
    db.select({ accessType: userStudentLinks.accessType }).from(userStudentLinks).where(and(
      eq(userStudentLinks.schoolId, context.schoolId),
      eq(userStudentLinks.userId, context.user.id),
    )),
    db.select({ id: staffMembers.id }).from(staffMembers).where(and(
      eq(staffMembers.schoolId, context.schoolId),
      eq(staffMembers.linkedUserId, context.user.id),
    )).limit(1),
  ]);
  const audiences = [
    "all",
    ...(staff.length ? ["staff"] : []),
    ...(links.some((link) => link.accessType === "student") ? ["students"] : []),
    ...(links.some((link) => link.accessType === "parent") ? ["parents"] : []),
  ];
  const navigation = [
    { href: "/portal/communications", label: "School notices", icon: Megaphone },
    ...(links.some((link) => link.accessType === "student")
      ? [{ href: "/portal/student", label: "Student portal", icon: LayoutDashboard }]
      : []),
    ...(links.some((link) => link.accessType === "parent")
      ? [{ href: "/portal/parent", label: "Parent portal", icon: UsersRound }]
      : []),
    ...(staff.length
      ? [{ href: "/portal/teacher", label: "Staff portal", icon: CalendarDays }]
      : []),
  ];
  const documents = await db.select().from(schoolCommunications).where(and(
    eq(schoolCommunications.schoolId, context.schoolId),
    eq(schoolCommunications.status, "published"),
    inArray(schoolCommunications.audience, audiences),
  )).orderBy(desc(schoolCommunications.issueDate), desc(schoolCommunications.publishedAt)).limit(100);
  const logo = schoolLogoSource(context.schoolLogoUrl);

  return (
    <PortalShell
      schoolName={context.schoolName}
      schoolLogoUrl={context.schoolLogoUrl}
      schoolAddress={context.schoolAddress}
      schoolPhone={context.schoolPhone}
      schoolEmail={context.schoolEmail}
      userName={context.user.name}
      portalLabel="School notices"
      navigation={navigation}
      schoolChoices={context.schoolChoices}
      currentSchoolPublicId={context.schoolPublicId}
    >
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <header>
          <p className="text-sm font-semibold text-violet-700">{context.schoolName}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">School letters and notices</h1>
          <p className="mt-2 text-sm text-slate-600">Official published messages for your school community.</p>
        </header>
        {documents.length ? <div className="space-y-5">
          {documents.map((document) => <article key={document.publicId} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3 print:hidden">
              <div>
                <p className="text-xs font-semibold tracking-wide text-violet-700">{categoryLabels[document.category] ?? "School communication"} · {displayDate(document.issueDate, context.schoolTimezone)}</p>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">{capitalizeWords(document.title)}</h2>
              </div>
              <PrintButton label="Print / Save PDF" targetId={`portal-communication-${document.publicId}`} />
            </div>
            <div id={`portal-communication-${document.publicId}`} data-print-self-contained-letterhead="true" className="mx-auto max-w-3xl bg-white text-slate-900 print:p-0">
              <header className="border-b-2 border-slate-800 pb-3 text-center">
                {logo && <Image src={logo} alt={`${context.schoolName} logo`} width={72} height={72} unoptimized className="mx-auto mb-1 h-16 w-16 object-contain" />}
                <h3 className="text-lg font-bold">{context.schoolName}</h3>
                {[context.schoolAddress, [context.schoolPhone, context.schoolEmail].filter(Boolean).join(" · ")].filter(Boolean)
                  .map((line, index) => <p key={index} className="text-xs">{line}</p>)}
              </header>
              <div className="mt-4 flex flex-wrap justify-between gap-2 text-xs">
                <span>{document.referenceNumber}</span><span>{displayDate(document.issueDate, context.schoolTimezone)}</span>
              </div>
              <h2 className="mt-4 text-center text-xl font-bold">{capitalizeWords(document.title)}</h2>
              <p className="mt-2 text-sm"><strong>Subject:</strong> {capitalizeWords(document.subject)}</p>
              {document.recipientName && <p className="mt-2 text-sm"><strong>To:</strong> {document.recipientName}</p>}
              {document.category === "meeting_notice" && <div className="mt-3 rounded border border-slate-300 p-3 text-sm leading-6">
                {document.eventDate && <p><strong>Meeting date:</strong> {displayDate(document.eventDate, context.schoolTimezone)}</p>}
                {document.eventTime && <p><strong>Time:</strong> {document.eventTime}</p>}
                {document.eventLocation && <p><strong>Venue:</strong> {document.eventLocation}</p>}
              </div>}
              <div className="mt-4 whitespace-pre-wrap break-words text-justify text-sm leading-7">{document.body}</div>
              {document.signerOneName || document.signerTwoName || document.signerThreeName ? <div className="mt-10 grid grid-cols-3 gap-4 text-center text-xs">
                {[[document.signerOneName, document.signerOneTitle], [document.signerTwoName, document.signerTwoTitle], [document.signerThreeName, document.signerThreeTitle]]
                  .filter(([name, title]) => name || title).map(([name, title], index) => <div key={index} className="border-t border-slate-700 pt-2">
                    <p className="font-semibold">{name}</p><p>{title}</p><p className="mt-1 text-[9px] uppercase">Signature and date</p>
                  </div>)}
              </div> : null}
              {document.footerNote && <footer className="mt-8 border-t border-slate-300 pt-2 text-center text-xs">{document.footerNote}</footer>}
            </div>
          </article>)}
        </div> : <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <Megaphone className="mx-auto text-slate-400" size={30} />
          <h2 className="mt-3 font-semibold text-slate-900">No published notices</h2>
          <p className="mt-1 text-sm text-slate-600">School announcements and notices for your audience will appear here.</p>
        </section>}
      </main>
    </PortalShell>
  );
}
