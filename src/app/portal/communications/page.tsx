import { and, desc, eq, inArray } from "drizzle-orm";
import { Megaphone } from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { db } from "@/db";
import { schoolCommunications, staffMembers, userStudentLinks } from "@/db/schema";
import { requireSchoolMember } from "@/lib/access-control";
import { PortalShell, type PortalNavigationItem } from "@/components/portal-shell";
import { capitalizeWords } from "@/lib/capitalize-words";
import { CommunicationDocumentPrint } from "@/components/communication-document-print";
import { TeacherPortalShell } from "@/app/portal/teacher/teacher-portal-shell";
import { getTeacherPortalAccess } from "@/app/portal/teacher/teacher-portal-access";
import { getTeacherPortalHomeHref } from "@/app/portal/teacher/teacher-portal-navigation";
import { getVisibleNoticeAudiences } from "@/lib/notification-policy";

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
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: timezone })
    .format(new Date(`${date}T12:00:00`));
}

export default async function PortalCommunicationsPage() {
  const context = await requireSchoolMember();
  const [links, staff, portalAccess] = await Promise.all([
    db.select({ accessType: userStudentLinks.accessType }).from(userStudentLinks).where(and(
      eq(userStudentLinks.schoolId, context.schoolId),
      eq(userStudentLinks.userId, context.user.id),
    )),
    db.select({ id: staffMembers.id }).from(staffMembers).where(and(
      eq(staffMembers.schoolId, context.schoolId),
      eq(staffMembers.linkedUserId, context.user.id),
    )).limit(1),
    getTeacherPortalAccess(context.schoolId, context.membershipId),
  ]);
  const enabledAccessTypes = links
    .map((link) => link.accessType)
    .filter((accessType) =>
      (accessType !== "student" || context.studentPortalEnabled) &&
      (accessType !== "parent" || context.parentPortalEnabled),
    );
  const audiences = getVisibleNoticeAudiences({
    isStaff: staff.length > 0,
    accessTypes: enabledAccessTypes,
    canManageCommunications: false,
  });
  const navigation: PortalNavigationItem[] = [
    { href: "/portal/communications", label: "School notices", icon: "megaphone" },
    ...(enabledAccessTypes.includes("student")
      ? [{ href: "/portal/student", label: "Student portal", icon: "dashboard" as const }]
      : []),
    ...(enabledAccessTypes.includes("parent")
      ? [{ href: "/portal/parent", label: "Parent portal", icon: "users" as const }]
      : []),
    ...(staff.length
      ? [{ href: "/portal/teacher", label: "Staff portal", icon: "calendar" as const }]
      : []),
  ];
  const documents = await db.select().from(schoolCommunications).where(and(
    eq(schoolCommunications.schoolId, context.schoolId),
    eq(schoolCommunications.status, "published"),
    inArray(schoolCommunications.audience, audiences),
  )).orderBy(desc(schoolCommunications.issueDate), desc(schoolCommunications.publishedAt)).limit(100);
  const content = (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <header>
          <p className="text-sm font-semibold text-slate-600">{context.schoolName}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">School letters and notices</h1>
        </header>
        {documents.length ? <div className="space-y-5">
          {documents.map((document) => <article key={document.publicId} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3 print:hidden">
              <div>
                <p className="text-xs font-semibold tracking-wide text-slate-600">{categoryLabels[document.category] ?? "School communication"} · {displayDate(document.issueDate, context.schoolTimezone)}</p>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">{capitalizeWords(document.title)}</h2>
              </div>
              <PrintButton label="Print / Save PDF" targetId={`portal-communication-${document.publicId}`} />
            </div>
            <CommunicationDocumentPrint
              id={`portal-communication-${document.publicId}`}
              document={document}
              school={{
                name: context.schoolName,
                motto: context.schoolMotto,
                address: context.schoolAddress,
                phone: context.schoolPhone,
                email: context.schoolEmail,
                logoUrl: context.schoolLogoUrl,
              }}
              timezone={context.schoolTimezone}
              className="max-w-3xl p-1 print:p-0"
            />
          </article>)}
        </div> : <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <Megaphone className="mx-auto text-slate-400" size={30} />
          <h2 className="mt-3 font-semibold text-slate-900">No published notices</h2>
          <p className="mt-1 text-sm text-slate-600">School announcements and notices for your audience will appear here.</p>
        </section>}
    </main>
  );

  if (portalAccess.isTeacher) {
    return (
      <TeacherPortalShell
        schoolName={context.schoolName}
        schoolMotto={context.schoolMotto}
        schoolLogoUrl={context.schoolLogoUrl}
        schoolAddress={context.schoolAddress}
        schoolPhone={context.schoolPhone}
        schoolEmail={context.schoolEmail}
        teacherName={context.user.name}
        schoolChoices={context.schoolChoices}
        currentSchoolPublicId={context.schoolPublicId}
        permissions={portalAccess.permissions}
        linkedStaffMember={staff.length > 0}
        homeHref={getTeacherPortalHomeHref(portalAccess.permissions)}
      >
        {content}
      </TeacherPortalShell>
    );
  }

  return (
    <PortalShell
      schoolName={context.schoolName}
      schoolMotto={context.schoolMotto}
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
      {content}
    </PortalShell>
  );
}
