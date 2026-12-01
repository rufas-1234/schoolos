import Link from "next/link";
import { and, asc, count, desc, eq, like, or } from "drizzle-orm";
import { AdminActionDialog, AdminDataTable, type AdminTableRow } from "@/components/admin-data-table";
import { PrintButton } from "@/components/print-button";
import { SearchableSelect } from "@/components/searchable-select";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { TablePagination } from "@/components/table-pagination";
import { parsePageSize } from "@/components/pagination-utils";
import { db } from "@/db";
import { schoolBranches, schoolClubMemberships, schoolClubs, staffMembers, students } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { clubCategories } from "@/lib/club-policy";
import { ClubForm, ClubMembershipForm, ClubMembershipUpdateForm } from "./club-forms";

export const dynamic = "force-dynamic";
type SearchParams = { section?: string | string[]; search?: string | string[]; status?: string | string[]; clubId?: string | string[]; page?: string | string[]; pageSize?: string | string[] };
const input = "h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100";
const sections = ["overview", "clubs", "members", "leadership", "reports"] as const;
function first(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] : value; }
function safePage(value: string | undefined) { const n = Number(value); return /^\d+$/.test(value ?? "") && Number.isSafeInteger(n) ? Math.max(1, n) : 1; }
function categoryLabel(value: string) { return clubCategories.find((category) => category.value === value)?.label ?? "Other"; }

export default async function ClubsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const context = await requireSchoolPermission("clubs.manage");
  const query = await searchParams;
  const asked = first(query.section);
  const section = sections.includes(asked as (typeof sections)[number]) ? asked as (typeof sections)[number] : "overview";
  const search = (first(query.search) ?? "").trim().slice(0, 120);
  const status = ["active", "inactive"].includes(first(query.status) ?? "") ? first(query.status)! : "";
  const clubId = first(query.clubId) ?? "";
  const parsedClubId = /^\d+$/.test(clubId) && Number(clubId) > 0 ? Number(clubId) : undefined;
  const pageSize = parsePageSize(first(query.pageSize));
  const page = safePage(first(query.page));
  const schoolId = context.schoolId;

  const [clubs, branches, staff, studentRows, membershipCounts] = await Promise.all([
    db.select().from(schoolClubs).where(eq(schoolClubs.schoolId, schoolId)).orderBy(asc(schoolClubs.name)),
    db.select({ id: schoolBranches.id, label: schoolBranches.name }).from(schoolBranches).where(and(eq(schoolBranches.schoolId, schoolId), eq(schoolBranches.status, "active"))).orderBy(asc(schoolBranches.name)),
    db.select({ id: staffMembers.id, label: staffMembers.firstName, lastName: staffMembers.lastName, employeeCode: staffMembers.employeeCode }).from(staffMembers).where(and(eq(staffMembers.schoolId, schoolId), eq(staffMembers.status, "active"))).orderBy(asc(staffMembers.lastName), asc(staffMembers.firstName)),
    section === "members" || section === "overview" ? db.select({ id: students.id, firstName: students.firstName, lastName: students.lastName, admissionNumber: students.admissionNumber, status: students.status, branchId: students.branchId }).from(students).where(and(eq(students.schoolId, schoolId), or(eq(students.status, "active"), eq(students.status, "admitted"))!)).orderBy(asc(students.lastName), asc(students.firstName)) : Promise.resolve([]),
    db.select({ clubId: schoolClubMemberships.clubId, total: count() }).from(schoolClubMemberships).where(and(eq(schoolClubMemberships.schoolId, schoolId), eq(schoolClubMemberships.status, "active"))).groupBy(schoolClubMemberships.clubId),
  ]);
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
  const clubRows: AdminTableRow[] = clubResults.map((club) => ({ id: club.id, values: { club: club.name, code: club.code, category: categoryLabel(club.category), branch: club.branchId ? branchName.get(club.branchId) ?? "Branch" : "All branches", advisor: club.advisorStaffId ? advisorName.get(club.advisorStaffId) ?? "Unassigned" : "Unassigned", meeting: [club.meetingDay, club.meetingTime, club.meetingLocation].filter(Boolean).join(" · ") || "Not scheduled", members: String(membershipCounts.find((item) => item.clubId === club.id)?.total ?? 0), capacity: club.maxMembers === null ? "No limit" : String(club.maxMembers), status: club.status === "active" ? "Active" : "Inactive" }, searchableText: `${club.name} ${club.code} ${club.category} ${club.description ?? ""}`, actions: <AdminActionDialog label="Edit" title={`Edit ${club.name}`}><ClubForm branches={branches} staff={staffOptions} club={club} /></AdminActionDialog> }));
  const membershipTableRows: AdminTableRow[] = membershipRows.map((item) => ({ id: item.id, values: { student: `${item.firstName} ${item.lastName}`, admission: item.admissionNumber ?? "—", club: `${item.clubName} · ${item.clubCode}`, leadership: item.leadershipTitle ?? "Member", joined: item.joinedAt, status: item.status === "active" ? "Active" : "Ended" }, searchableText: `${item.firstName} ${item.lastName} ${item.admissionNumber ?? ""} ${item.clubName} ${item.clubCode} ${item.leadershipTitle ?? ""}`, actions: <ClubMembershipUpdateForm id={item.id} status={item.status} title={item.leadershipTitle} /> }));
  const title = section === "overview" ? "Clubs" : section === "clubs" ? "Club register" : section === "members" ? "Club memberships" : section === "leadership" ? "Club leadership" : "Club reports";
  const pageHref = (nextPage: number) => `/admin/clubs?${new URLSearchParams({ section, search, status, clubId, page: String(nextPage), pageSize: String(pageSize) }).toString()}`;

  return <main className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold text-violet-700">School operations</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1><p className="mt-2 max-w-2xl text-sm text-slate-600">Manage school clubs, student participation, advisors, and elected or appointed leadership.</p></div><div className="flex flex-wrap gap-2">{section === "clubs" && <AdminActionDialog label="Add club" title="Create a club"><ClubForm branches={branches} staff={staffOptions} /></AdminActionDialog>}{section === "members" && <AdminActionDialog label="Add student" title="Add a student to a club"><ClubMembershipForm clubs={clubOptions} students={studentOptions} today={new Date().toISOString().slice(0, 10)} /></AdminActionDialog>}{section === "reports" && <PrintButton label="Print filtered report" targetId="clubs-printable-report" pageOrientation="landscape" />}</div></header>
    <nav className="flex gap-2 overflow-x-auto pb-1 print:hidden" aria-label="Club sections">{sections.map((key) => <Link key={key} href={`/admin/clubs?section=${key}`} className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold ${section === key ? "bg-violet-700 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>{key === "overview" ? "Overview" : key === "clubs" ? "Clubs" : key === "members" ? "Students" : key === "leadership" ? "Leadership" : "Reports"}</Link>)}</nav>
    {section === "overview" && <>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[{ label: "Active clubs", value: clubs.filter((club) => club.status === "active").length }, { label: "Active memberships", value: membersCount }, { label: "Club leaders", value: Number(leadersCount[0]?.total ?? 0) }, { label: "Inactive clubs", value: clubs.filter((club) => club.status !== "active").length }].map((metric) => <div key={metric.label} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{metric.label}</p><p className="mt-2 text-3xl font-bold text-slate-900">{metric.value}</p></div>)}</section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-950">Get started</h2><p className="mt-1 text-sm text-slate-600">Create clubs, set advisors and meeting details, then add students and assign leadership titles.</p></div><div className="flex gap-2"><Link href="/admin/clubs?section=clubs" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold">Club register</Link><Link href="/admin/clubs?section=members" className="rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white">Manage students</Link></div></div></section>
      <AdminDataTable title="Current clubs" columns={[{key:"club",label:"Club"},{key:"category",label:"Category"},{key:"advisor",label:"Advisor"},{key:"members",label:"Students"},{key:"meeting",label:"Meeting details"},{key:"status",label:"Status"}]} rows={clubRows} emptyMessage="No clubs yet. Create a club to begin." mobileCardView />
    </>}
    {(section === "clubs" || section === "members" || section === "leadership" || section === "reports") && <>
      <SmartFilterForm method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-4"><input type="hidden" name="section" value={section} /><input type="hidden" name="pageSize" value={pageSize} />
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">Search<input type="search" name="search" defaultValue={search} placeholder={section === "clubs" ? "Club name, code, category..." : "Student, admission number, club..."} className={input} /></label>
        <SearchableSelect label="Status" name="status" defaultValue={status} options={[{value:"",label:"All statuses"},{value:"active",label:"Active"},{value:"inactive",label:"Inactive / ended"}]} inputClassName={`${input} pr-10`} />
        {(section === "members" || section === "leadership" || section === "reports") && <SearchableSelect label="Club" name="clubId" defaultValue={clubId} options={[{value:"",label:"All clubs"},...clubs.map((club)=>({value:String(club.id),label:`${club.name} · ${club.code}`}))]} placeholder="Search clubs..." inputClassName={`${input} pr-10`} />}
        <div className="flex items-end gap-3"><button className="h-11 rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white">Apply filters</button><Link href={`/admin/clubs?section=${section}`} className="text-sm font-medium text-violet-700">Clear</Link></div>
      </SmartFilterForm>
      {section === "clubs" && <AdminDataTable title="Club register" mobileCardView columns={[{key:"club",label:"Club"},{key:"code",label:"Code"},{key:"category",label:"Category"},{key:"branch",label:"Branch"},{key:"advisor",label:"Advisor"},{key:"meeting",label:"Meeting"},{key:"members",label:"Members"},{key:"capacity",label:"Capacity"},{key:"status",label:"Status"}]} rows={clubRows} emptyMessage="No clubs match these filters." />}
      {(section === "members" || section === "leadership") && <AdminDataTable title={section === "leadership" ? "Club leadership register" : "Student membership register"} mobileCardView columns={[{key:"student",label:"Student"},{key:"admission",label:"Admission no."},{key:"club",label:"Club"},{key:"leadership",label:"Role"},{key:"joined",label:"Joined"},{key:"status",label:"Status"}]} rows={membershipTableRows} emptyMessage={section === "leadership" ? "No club leaders match these filters." : "No memberships match these filters."} />}
      {section === "reports" && <div id="clubs-printable-report" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6"><h2 className="mb-4 text-lg font-bold">School clubs and participation</h2><AdminDataTable title="Filtered club register" mobileCardView columns={[{key:"club",label:"Club"},{key:"code",label:"Code"},{key:"category",label:"Category"},{key:"branch",label:"Branch"},{key:"advisor",label:"Advisor"},{key:"meeting",label:"Meeting"},{key:"members",label:"Members"},{key:"capacity",label:"Capacity"},{key:"status",label:"Status"}]} rows={clubRows} emptyMessage="No clubs match these filters." /><div className="my-5 border-t border-slate-200" /><AdminDataTable title="Filtered student and leadership register" mobileCardView columns={[{key:"student",label:"Student"},{key:"admission",label:"Admission no."},{key:"club",label:"Club"},{key:"leadership",label:"Role"},{key:"joined",label:"Joined"},{key:"status",label:"Status"}]} rows={membershipTableRows} emptyMessage="No memberships match these filters." /><p className="mt-4 border-t border-slate-200 pt-3 text-sm font-semibold text-slate-700">Filtered total: {membershipRows.length} membership records · {membershipRows.filter((row) => row.status === "active").length} active on this page</p></div>}
      {section !== "reports" && <TablePagination ariaLabel={`${section} pagination`} currentPage={page} pageSize={pageSize} totalRows={section === "clubs" ? clubTotal : totalRows} hrefForPage={pageHref} />}
    </>}
  </main>;
}
