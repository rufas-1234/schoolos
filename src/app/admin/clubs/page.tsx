import Link from "next/link";
import { and, asc, count, desc, eq, like, or } from "drizzle-orm";
import { AdminActionDialog, AdminDataTable, type AdminTableRow } from "@/components/admin-data-table";
import { PrintButton } from "@/components/print-button";
import { SearchableSelect } from "@/components/searchable-select";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { TablePagination } from "@/components/table-pagination";
import { parsePageSize } from "@/components/pagination-utils";
import { db } from "@/db";
import { schoolBranches, schoolClubActivities, schoolClubAnnouncements, schoolClubCategories, schoolClubFinanceTransactions, schoolClubMeetings, schoolClubMemberships, schoolClubs, staffMembers, students } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { clubCategories } from "@/lib/club-policy";
import { ClubActivityForm, ClubAnnouncementForm, ClubCategoryForm, ClubFinanceForm, ClubForm, ClubMeetingForm, ClubMembershipForm, ClubMembershipReviewForm, ClubMembershipTransferForm, ClubMembershipUpdateForm } from "./club-forms";
import { ClubOverviewTable } from "./club-overview-table";

export const dynamic = "force-dynamic";
type SearchParams = { section?: string | string[]; search?: string | string[]; status?: string | string[]; clubId?: string | string[]; page?: string | string[]; pageSize?: string | string[] };
const input = "h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100";
const sections = ["overview", "clubs", "members", "leadership", "meetings", "activities", "finances", "announcements", "reports"] as const;
function first(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] : value; }
function safePage(value: string | undefined) { const n = Number(value); return /^\d+$/.test(value ?? "") && Number.isSafeInteger(n) ? Math.max(1, n) : 1; }
export default async function ClubsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const context = await requireSchoolPermission("clubs.manage");
  const query = await searchParams;
  const asked = first(query.section);
  const section = sections.includes(asked as (typeof sections)[number]) ? asked as (typeof sections)[number] : "overview";
  const search = (first(query.search) ?? "").trim().slice(0, 120);
  const status = ["active", "inactive", "suspended", "archived", "pending", "rejected", "withdrawn"].includes(first(query.status) ?? "") ? first(query.status)! : "";
  const clubId = first(query.clubId) ?? "";
  const parsedClubId = /^\d+$/.test(clubId) && Number(clubId) > 0 ? Number(clubId) : undefined;
  const pageSize = parsePageSize(first(query.pageSize));
  const page = safePage(first(query.page));
  const schoolId = context.schoolId;

  const [clubs, branches, staff, customCategories, studentRows, membershipCounts] = await Promise.all([
    db.select().from(schoolClubs).where(eq(schoolClubs.schoolId, schoolId)).orderBy(asc(schoolClubs.name)),
    db.select({ id: schoolBranches.id, label: schoolBranches.name }).from(schoolBranches).where(and(eq(schoolBranches.schoolId, schoolId), eq(schoolBranches.status, "active"))).orderBy(asc(schoolBranches.name)),
    db.select({ id: staffMembers.id, label: staffMembers.firstName, lastName: staffMembers.lastName, employeeCode: staffMembers.employeeCode }).from(staffMembers).where(and(eq(staffMembers.schoolId, schoolId), eq(staffMembers.status, "active"))).orderBy(asc(staffMembers.lastName), asc(staffMembers.firstName)),
    db.select({ code: schoolClubCategories.code, name: schoolClubCategories.name }).from(schoolClubCategories).where(eq(schoolClubCategories.schoolId, schoolId)).orderBy(asc(schoolClubCategories.name)),
    section === "members" || section === "overview" ? db.select({ id: students.id, firstName: students.firstName, lastName: students.lastName, admissionNumber: students.admissionNumber, status: students.status, branchId: students.branchId }).from(students).where(and(eq(students.schoolId, schoolId), or(eq(students.status, "active"), eq(students.status, "admitted"))!)).orderBy(asc(students.lastName), asc(students.firstName)) : Promise.resolve([]),
    db.select({ clubId: schoolClubMemberships.clubId, total: count() }).from(schoolClubMemberships).where(and(eq(schoolClubMemberships.schoolId, schoolId), eq(schoolClubMemberships.status, "active"))).groupBy(schoolClubMemberships.clubId),
  ]);
  const categoryOptions = [
    ...clubCategories.map((category) => ({ value: category.value, label: category.label })),
    ...customCategories.map((category) => ({ value: category.code, label: category.name })),
  ];
  const categoryNames = new Map(categoryOptions.map((category) => [category.value, category.label]));
  function categoryLabel(value: string) { return categoryNames.get(value) ?? "Other"; }
  const staffOptions = staff.map((item) => ({ id: item.id, label: `${item.label} ${item.lastName}${item.employeeCode ? ` · ${item.employeeCode}` : ""}` }));
  const studentOptions = studentRows.map((item) => ({ id: item.id, label: `${item.firstName} ${item.lastName}${item.admissionNumber ? ` · ${item.admissionNumber}` : ""}` }));
  const clubOptions = clubs.filter((club) => club.status === "active").map((club) => ({ id: club.id, label: `${club.name} · ${club.code}` }));
  const membersCount = membershipCounts.reduce((sum, item) => sum + Number(item.total), 0);
  const leadersCount = await db.select({ total: count() }).from(schoolClubMemberships).where(and(eq(schoolClubMemberships.schoolId, schoolId), eq(schoolClubMemberships.status, "active"), or(like(schoolClubMemberships.leadershipTitle, "%"))));
  const branchName = new Map(branches.map((branch) => [branch.id, branch.label]));
  const advisorName = new Map(staffOptions.map((person) => [person.id, person.label]));
  const memberJoin = db.select({ id: schoolClubMemberships.id, clubId: schoolClubs.id, clubName: schoolClubs.name, clubCode: schoolClubs.code, studentId: students.id, firstName: students.firstName, lastName: students.lastName, admissionNumber: students.admissionNumber, leadershipTitle: schoolClubMemberships.leadershipTitle, joinedAt: schoolClubMemberships.joinedAt, leftAt: schoolClubMemberships.leftAt, status: schoolClubMemberships.status })
    .from(schoolClubMemberships).innerJoin(schoolClubs, and(eq(schoolClubs.id, schoolClubMemberships.clubId), eq(schoolClubs.schoolId, schoolId)))
    .innerJoin(students, and(eq(students.id, schoolClubMemberships.studentId), eq(students.schoolId, schoolId)));
  const filterWhere = and(eq(schoolClubMemberships.schoolId, schoolId), section === "leadership" ? and(eq(schoolClubMemberships.status, "active"), like(schoolClubMemberships.leadershipTitle, "%")) : undefined,
    status ? eq(schoolClubMemberships.status, status) : undefined, parsedClubId ? eq(schoolClubMemberships.clubId, parsedClubId) : undefined,
    search ? or(like(students.firstName, `%${search}%`), like(students.lastName, `%${search}%`), like(students.admissionNumber, `%${search}%`), like(schoolClubs.name, `%${search}%`), like(schoolClubs.code, `%${search}%`), like(schoolClubMemberships.leadershipTitle, `%${search}%`)) : undefined);
  const applicable = section === "members" || section === "leadership" || section === "reports";
  let totalRows = 0;
  let membershipRows: Awaited<ReturnType<typeof memberJoin.where>> = [];
  if (applicable) {
    const [totals] = await db.select({ total: count() }).from(schoolClubMemberships).innerJoin(schoolClubs, and(eq(schoolClubs.id, schoolClubMemberships.clubId), eq(schoolClubs.schoolId, schoolId))).innerJoin(students, and(eq(students.id, schoolClubMemberships.studentId), eq(students.schoolId, schoolId))).where(filterWhere);
    totalRows = Number(totals?.total ?? 0);
    const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
    membershipRows = await memberJoin.where(filterWhere).orderBy(asc(schoolClubs.name), asc(students.lastName), asc(students.firstName)).limit(section === "reports" ? Math.min(totalRows, 5000) : pageSize).offset(section === "reports" ? 0 : (Math.min(page, pageCount) - 1) * pageSize);
  }
  const clubWhere = and(eq(schoolClubs.schoolId, schoolId), status ? eq(schoolClubs.status, status) : undefined,
    search ? or(like(schoolClubs.name, `%${search}%`), like(schoolClubs.code, `%${search}%`), like(schoolClubs.category, `%${search}%`), like(schoolClubs.description, `%${search}%`)) : undefined);
  const clubResults = section === "clubs" || section === "reports" ? await db.select().from(schoolClubs).where(clubWhere).orderBy(asc(schoolClubs.name)).limit(section === "reports" ? 5000 : pageSize).offset(section === "reports" ? 0 : (page - 1) * pageSize) : clubs;
  const clubTotal = section === "clubs" || section === "reports" ? Number((await db.select({ total: count() }).from(schoolClubs).where(clubWhere))[0]?.total ?? 0) : clubs.length;
  if (section === "clubs") totalRows = clubTotal;
  const clubOverviewRows = clubs.map((club) => ({
    record: club,
    name: club.name,
    code: club.code,
    category: categoryLabel(club.category),
    advisor: club.advisorStaffId ? advisorName.get(club.advisorStaffId) ?? "Unassigned" : "Unassigned",
    members: Number(membershipCounts.find((item) => item.clubId === club.id)?.total ?? 0),
    meeting: [club.meetingDay, club.meetingTime, club.meetingLocation].filter(Boolean).join(" · ") || "Not scheduled",
    status: club.status.charAt(0).toUpperCase() + club.status.slice(1),
  }));
  const clubRows: AdminTableRow[] = clubResults.map((club) => ({ id: club.id, values: { club: club.name, code: club.code, category: categoryLabel(club.category), branch: club.branchId ? branchName.get(club.branchId) ?? "Branch" : "All branches", advisor: club.advisorStaffId ? advisorName.get(club.advisorStaffId) ?? "Unassigned" : "Unassigned", meeting: [club.meetingDay, club.meetingTime, club.meetingLocation].filter(Boolean).join(" · ") || "Not scheduled", members: String(membershipCounts.find((item) => item.clubId === club.id)?.total ?? 0), capacity: club.maxMembers === null ? "No limit" : String(club.maxMembers), status: club.status.charAt(0).toUpperCase() + club.status.slice(1) }, searchableText: `${club.name} ${club.code} ${club.category} ${categoryLabel(club.category)} ${club.description ?? ""}`, actions: <AdminActionDialog label="Edit" title={`Edit ${club.name}`}><ClubForm branches={branches} staff={staffOptions} categories={categoryOptions} club={club} /></AdminActionDialog> }));
  const membershipTableRows: AdminTableRow[] = membershipRows.map((item) => ({
    id: item.id,
    values: { student: `${item.firstName} ${item.lastName}`, admission: item.admissionNumber ?? "—", club: `${item.clubName} · ${item.clubCode}`, leadership: item.leadershipTitle ?? "Member", joined: item.joinedAt, status: item.status === "active" ? "Active" : item.status === "pending" ? "Pending" : item.status === "rejected" ? "Rejected" : item.status === "withdrawn" ? "Withdrawn" : "Ended" },
    searchableText: `${item.firstName} ${item.lastName} ${item.admissionNumber ?? ""} ${item.clubName} ${item.clubCode} ${item.leadershipTitle ?? ""}`,
    actions: item.status === "pending"
      ? <ClubMembershipReviewForm id={item.id} />
      : <div className="space-y-2"><ClubMembershipUpdateForm id={item.id} status={item.status} title={item.leadershipTitle} /><ClubMembershipTransferForm id={item.id} clubs={clubOptions} /></div>,
  }));
  const meetingRows = section === "meetings" ? await db.select().from(schoolClubMeetings).where(eq(schoolClubMeetings.schoolId, schoolId)).orderBy(desc(schoolClubMeetings.meetingDate)).limit(500) : [];
  const activityRows = section === "activities" ? await db.select().from(schoolClubActivities).where(eq(schoolClubActivities.schoolId, schoolId)).orderBy(desc(schoolClubActivities.activityDate)).limit(500) : [];
  const financeRows = section === "finances" ? await db.select().from(schoolClubFinanceTransactions).where(eq(schoolClubFinanceTransactions.schoolId, schoolId)).orderBy(desc(schoolClubFinanceTransactions.transactionDate)).limit(500) : [];
  const announcementRows = section === "announcements" ? await db.select().from(schoolClubAnnouncements).where(eq(schoolClubAnnouncements.schoolId, schoolId)).orderBy(desc(schoolClubAnnouncements.createdAt)).limit(500) : [];
  const meetingTableRows: AdminTableRow[] = meetingRows.map((meeting) => ({ id: meeting.id, values: { club: clubOptions.find((club) => club.id === meeting.clubId)?.label ?? "Club", date: meeting.meetingDate, time: [meeting.startTime, meeting.endTime].filter(Boolean).join("–"), venue: meeting.venue ?? "Not set", status: meeting.status === "scheduled" ? "Scheduled" : meeting.status }, searchableText: `${meeting.meetingDate} ${meeting.venue ?? ""} ${meeting.agenda ?? ""}` }));
  const activityTableRows: AdminTableRow[] = activityRows.map((activity) => ({ id: activity.id, values: { club: clubOptions.find((club) => club.id === activity.clubId)?.label ?? "Club", activity: activity.name, date: activity.activityDate, venue: activity.venue ?? "Not set", budget: activity.estimatedBudget, approval: activity.approvalStatus, status: activity.status }, searchableText: `${activity.name} ${activity.description ?? ""} ${activity.venue ?? ""}` }));
  const financeTableRows: AdminTableRow[] = financeRows.map((transaction) => ({ id: transaction.id, values: { club: clubOptions.find((club) => club.id === transaction.clubId)?.label ?? "Club", type: transaction.transactionType, amount: transaction.amount, category: transaction.category, date: transaction.transactionDate, approval: transaction.approvalStatus, receipt: transaction.receiptNumber ?? "—" }, searchableText: `${transaction.category} ${transaction.description} ${transaction.receiptNumber ?? ""}` }));
  const announcementTableRows: AdminTableRow[] = announcementRows.map((announcement) => ({ id: announcement.id, values: { club: clubOptions.find((club) => club.id === announcement.clubId)?.label ?? "Club", title: announcement.title, status: announcement.status, parents: announcement.notifyParents ? "Yes" : "No" }, searchableText: `${announcement.title} ${announcement.message}` }));
  const title = section === "overview" ? "Clubs" : section === "clubs" ? "Club register" : section === "members" ? "Club memberships" : section === "leadership" ? "Club leadership" : section === "meetings" ? "Club meetings" : section === "activities" ? "Club activities" : section === "finances" ? "Club finances" : section === "announcements" ? "Club announcements" : "Club reports";
  const pageHref = (nextPage: number) => `/admin/clubs?${new URLSearchParams({ section, search, status, clubId, page: String(nextPage), pageSize: String(pageSize) }).toString()}`;

  return <main className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold text-violet-700">School operations</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1><p className="mt-2 max-w-2xl text-sm text-slate-600">Manage club registration, memberships, leadership, meetings, activities, finances, announcements, and reports.</p></div><div className="flex flex-wrap gap-2">{section === "clubs" && <><AdminActionDialog label="Add category" title="Create a club category"><ClubCategoryForm /></AdminActionDialog><AdminActionDialog label="Add club" title="Create a club"><ClubForm branches={branches} staff={staffOptions} categories={categoryOptions} /></AdminActionDialog></>}{section === "members" && <AdminActionDialog label="Add student" title="Add a student to a club"><ClubMembershipForm clubs={clubOptions} students={studentOptions} today={new Date().toISOString().slice(0, 10)} /></AdminActionDialog>}{section === "meetings" && <AdminActionDialog label="Schedule meeting" title="Schedule a club meeting"><ClubMeetingForm clubs={clubOptions} /></AdminActionDialog>}{section === "activities" && <AdminActionDialog label="Create activity" title="Create a club activity"><ClubActivityForm clubs={clubOptions} /></AdminActionDialog>}{section === "finances" && <AdminActionDialog label="Record transaction" title="Record club finance"><ClubFinanceForm clubs={clubOptions} /></AdminActionDialog>}{section === "announcements" && <AdminActionDialog label="New announcement" title="Publish club announcement"><ClubAnnouncementForm clubs={clubOptions} /></AdminActionDialog>}{section === "reports" && <PrintButton label="Print filtered report" targetId="clubs-printable-report" pageOrientation="landscape" />}</div></header>
    <nav className="flex gap-2 overflow-x-auto pb-1 print:hidden" aria-label="Club sections">{sections.map((key) => <Link key={key} href={`/admin/clubs?section=${key}`} className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold ${section === key ? "bg-violet-700 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>{key === "overview" ? "Overview" : key === "clubs" ? "Clubs" : key === "members" ? "Students" : key === "leadership" ? "Leadership" : key === "meetings" ? "Meetings" : key === "activities" ? "Activities" : key === "finances" ? "Finances" : key === "announcements" ? "Announcements" : "Reports"}</Link>)}</nav>
    {section === "overview" && <>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[{ label: "Active clubs", value: clubs.filter((club) => club.status === "active").length }, { label: "Active memberships", value: membersCount }, { label: "Club leaders", value: Number(leadersCount[0]?.total ?? 0) }, { label: "Inactive clubs", value: clubs.filter((club) => club.status !== "active").length }].map((metric) => <div key={metric.label} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{metric.label}</p><p className="mt-2 text-3xl font-bold text-slate-900">{metric.value}</p></div>)}</section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-950">Get started</h2><p className="mt-1 text-sm text-slate-600">Create clubs, set advisors and meeting details, then add students and assign leadership titles.</p></div><div className="flex gap-2"><Link href="/admin/clubs?section=clubs" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold">Club register</Link><Link href="/admin/clubs?section=members" className="rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white">Manage students</Link></div></div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5"><div className="mb-4"><h2 className="font-semibold text-slate-950">Current clubs</h2><p className="mt-1 text-sm text-slate-600">Search, sort, and customize the club register.</p></div><ClubOverviewTable rows={clubOverviewRows} branches={branches} staff={staffOptions} categories={categoryOptions} /></section>
    </>}
    {(section === "clubs" || section === "members" || section === "leadership" || section === "meetings" || section === "activities" || section === "finances" || section === "announcements" || section === "reports") && <>
      <SmartFilterForm method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-4"><input type="hidden" name="section" value={section} /><input type="hidden" name="pageSize" value={pageSize} />
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">Search<input type="search" name="search" defaultValue={search} placeholder={section === "clubs" ? "Club name, code, category..." : "Student, admission number, club..."} className={input} /></label>
        <SearchableSelect label="Status" name="status" defaultValue={status} options={[{value:"",label:"All statuses"},{value:"active",label:"Active"},{value:"inactive",label:"Inactive / ended"},{value:"pending",label:"Pending"},{value:"rejected",label:"Rejected"},{value:"withdrawn",label:"Withdrawn"},{value:"suspended",label:"Suspended"},{value:"archived",label:"Archived"}]} inputClassName={`${input} pr-10`} />
        {(section === "members" || section === "leadership" || section === "reports") && <SearchableSelect label="Club" name="clubId" defaultValue={clubId} options={[{value:"",label:"All clubs"},...clubs.map((club)=>({value:String(club.id),label:`${club.name} · ${club.code}`}))]} placeholder="Search clubs..." inputClassName={`${input} pr-10`} />}
        <div className="flex items-end gap-3"><button className="h-11 rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white">Apply filters</button><Link href={`/admin/clubs?section=${section}`} className="text-sm font-medium text-violet-700">Clear</Link></div>
      </SmartFilterForm>
      {section === "clubs" && <AdminDataTable title="Club register" mobileCardView columns={[{key:"club",label:"Club"},{key:"code",label:"Code"},{key:"category",label:"Category"},{key:"branch",label:"Branch"},{key:"advisor",label:"Advisor"},{key:"meeting",label:"Meeting"},{key:"members",label:"Members"},{key:"capacity",label:"Capacity"},{key:"status",label:"Status"}]} rows={clubRows} emptyMessage="No clubs match these filters." />}
      {section === "meetings" && <AdminDataTable title="Club meeting register" mobileCardView columns={[{key:"club",label:"Club"},{key:"date",label:"Date"},{key:"time",label:"Time"},{key:"venue",label:"Venue"},{key:"status",label:"Status"}]} rows={meetingTableRows} emptyMessage="No club meetings yet." />}
      {section === "activities" && <AdminDataTable title="Club activity register" mobileCardView columns={[{key:"club",label:"Club"},{key:"activity",label:"Activity"},{key:"date",label:"Date"},{key:"venue",label:"Venue"},{key:"budget",label:"Estimated budget"},{key:"approval",label:"Approval"},{key:"status",label:"Status"}]} rows={activityTableRows} emptyMessage="No club activities yet." />}
      {section === "finances" && <AdminDataTable title="Club finance ledger" mobileCardView columns={[{key:"club",label:"Club"},{key:"type",label:"Type"},{key:"amount",label:"Amount"},{key:"category",label:"Category"},{key:"date",label:"Date"},{key:"approval",label:"Approval"},{key:"receipt",label:"Receipt"}]} rows={financeTableRows} emptyMessage="No club finance transactions yet." />}
      {section === "announcements" && <AdminDataTable title="Club announcements" mobileCardView columns={[{key:"club",label:"Club"},{key:"title",label:"Title"},{key:"status",label:"Status"},{key:"parents",label:"Notify parents"}]} rows={announcementTableRows} emptyMessage="No club announcements yet." />}
      {(section === "members" || section === "leadership") && <AdminDataTable title={section === "leadership" ? "Club leadership register" : "Student membership register"} mobileCardView columns={[{key:"student",label:"Student"},{key:"admission",label:"Admission no."},{key:"club",label:"Club"},{key:"leadership",label:"Role"},{key:"joined",label:"Joined"},{key:"status",label:"Status"}]} rows={membershipTableRows} emptyMessage={section === "leadership" ? "No club leaders match these filters." : "No memberships match these filters."} />}
      {section === "reports" && <div id="clubs-printable-report" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6"><h2 className="mb-4 text-lg font-bold">School clubs and participation</h2><AdminDataTable title="Filtered club register" mobileCardView columns={[{key:"club",label:"Club"},{key:"code",label:"Code"},{key:"category",label:"Category"},{key:"branch",label:"Branch"},{key:"advisor",label:"Advisor"},{key:"meeting",label:"Meeting"},{key:"members",label:"Members"},{key:"capacity",label:"Capacity"},{key:"status",label:"Status"}]} rows={clubRows} emptyMessage="No clubs match these filters." /><div className="my-5 border-t border-slate-200" /><AdminDataTable title="Filtered student and leadership register" mobileCardView columns={[{key:"student",label:"Student"},{key:"admission",label:"Admission no."},{key:"club",label:"Club"},{key:"leadership",label:"Role"},{key:"joined",label:"Joined"},{key:"status",label:"Status"}]} rows={membershipTableRows} emptyMessage="No memberships match these filters." /><p className="mt-4 border-t border-slate-200 pt-3 text-sm font-semibold text-slate-700">Filtered total: {membershipRows.length} membership records · {membershipRows.filter((row) => row.status === "active").length} active on this page</p></div>}
      {!["reports", "meetings", "activities", "finances", "announcements"].includes(section) && <TablePagination ariaLabel={`${section} pagination`} currentPage={page} pageSize={pageSize} totalRows={section === "clubs" ? clubTotal : totalRows} hrefForPage={pageHref} />}
    </>}
  </main>;
}
