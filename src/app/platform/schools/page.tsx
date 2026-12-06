import { asc, count, countDistinct, eq } from "drizzle-orm";
import Link from "next/link";
import { ArrowRight, Building2, Clock3, GraduationCap, Plus, Users, Trash2, ShieldAlert } from "lucide-react";
import { db } from "@/db";
import { academicYears, classLevels, schoolBranches, schoolPlanRequests, schoolSubscriptions, schools, staffMembers, studentEnrollments, subscriptionPlans } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/platform-access";
import { getSchoolDisplayStatus, isSchoolSuspended } from "@/lib/school-lifecycle-policy";
import { TablePagination } from "@/components/table-pagination";
import { parsePageSize } from "@/components/pagination-utils";
import { CreateSchoolForm } from "./create-school-form";
import { SchoolManagementControls } from "./school-management-controls";
import { PlatformAutoFilters } from "../platform-auto-filters";

export const dynamic = "force-dynamic";

type SearchParams = { search?: string | string[]; status?: string | string[]; type?: string | string[]; onboarding?: string | string[]; page?: string | string[]; pageSize?: string | string[] };
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? "" : value ?? "";
const numberMap = (rows: Array<{ schoolId: number; total: number | string | null }>) => new Map(rows.map((row) => [row.schoolId, Number(row.total ?? 0)]));

function Metric({ label, value, detail, icon: Icon, tone, href }: { label: string; value: number; detail: string; icon: typeof Building2; tone: string; href: string }) {
  return <Link href={href} className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-violet-300"><div className="flex items-start justify-between gap-4"><div><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div><span className={`flex h-11 w-11 items-center justify-center rounded-xl ${tone}`}><Icon size={20}/></span></div></Link>;
}

export default async function PlatformSchoolsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const search = first(params.search).trim().slice(0, 100);
  const selectedStatus = first(params.status) || "all";
  const selectedType = first(params.type) || "all";
  const onboardingOnly = first(params.onboarding) === "1";
  const pageSize = parsePageSize(params.pageSize);
  const requestedPage = Math.max(1, Math.floor(Number(first(params.page)) || 1));
  const [schoolList, branches, years, classes, students, staff, subscriptions, planRequests] = await Promise.all([
    db.select({
      id: schools.id,
      name: schools.name,
      email: schools.email,
      phone: schools.phone,
      address: schools.address,
      publicId: schools.publicId,
      createdAt: schools.createdAt,
      status: schools.status,
      archivedAt: schools.archivedAt,
      deletedAt: schools.deletedAt,
      suspendedAt: schools.suspendedAt,
      suspensionEndsOn: schools.suspensionEndsOn,
      suspensionReason: schools.suspensionReason,
      isPracticeWorkspace: schools.isPracticeWorkspace,
    })
      .from(schools).orderBy(asc(schools.name), asc(schools.id)),
    db.select({ schoolId: schoolBranches.schoolId, total: count() }).from(schoolBranches).groupBy(schoolBranches.schoolId),
    db.select({ schoolId: academicYears.schoolId, total: count() }).from(academicYears).groupBy(academicYears.schoolId),
    db.select({ schoolId: classLevels.schoolId, total: count() }).from(classLevels).groupBy(classLevels.schoolId),
    db.select({ schoolId: studentEnrollments.schoolId, total: countDistinct(studentEnrollments.studentId) }).from(studentEnrollments).where(eq(studentEnrollments.status, "enrolled")).groupBy(studentEnrollments.schoolId),
    db.select({ schoolId: staffMembers.schoolId, total: count() }).from(staffMembers).where(eq(staffMembers.status, "active")).groupBy(staffMembers.schoolId),
    db.select({ schoolId: schoolSubscriptions.schoolId, status: schoolSubscriptions.status, trialEndsAt: schoolSubscriptions.trialEndsAt, plan: subscriptionPlans.name }).from(schoolSubscriptions).innerJoin(subscriptionPlans, eq(subscriptionPlans.id, schoolSubscriptions.planId)),
    db.select({
      schoolId: schoolPlanRequests.schoolId,
      plan: subscriptionPlans.name,
      amount: subscriptionPlans.amount,
      currency: subscriptionPlans.currency,
      interval: subscriptionPlans.billingInterval,
      pricingModel: subscriptionPlans.pricingModel,
      studentLimit: subscriptionPlans.studentLimit,
      branchLimit: subscriptionPlans.branchLimit,
    }).from(schoolPlanRequests)
      .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, schoolPlanRequests.planId)),
  ]);
  const branchCount = numberMap(branches);
  const yearCount = numberMap(years);
  const classCount = numberMap(classes);
  const studentCount = numberMap(students);
  const staffCount = numberMap(staff);
  const subscriptionBySchool = new Map(subscriptions.map((subscription) => [subscription.schoolId, subscription]));
  const requestedPlanBySchool = new Map(planRequests.map((request) => [request.schoolId, request]));
  const currentDate = new Date().toISOString().slice(0, 10);
  const workspaceRecords = schoolList.map((school) => {
    const steps = [
      { label: "Contact details", done: Boolean(school.email || school.phone) },
      { label: "Branch", done: (branchCount.get(school.id) ?? 0) > 0 },
      { label: "Academic year", done: (yearCount.get(school.id) ?? 0) > 0 },
      { label: "Classes", done: (classCount.get(school.id) ?? 0) > 0 },
      { label: "Students", done: (studentCount.get(school.id) ?? 0) > 0 },
      { label: "Staff", done: (staffCount.get(school.id) ?? 0) > 0 },
    ];
    const completed = steps.filter((step) => step.done).length;
    const isSuspended = isSchoolSuspended(school.suspendedAt, school.suspensionEndsOn, currentDate);
    const displayStatus = getSchoolDisplayStatus(
      school.status,
      school.archivedAt,
      school.deletedAt,
      school.suspendedAt,
      school.suspensionEndsOn,
      currentDate,
    );
    const haystack = `${school.name} ${school.email ?? ""} ${school.phone ?? ""} ${school.address ?? ""} ${school.publicId} ${displayStatus} ${school.isPracticeWorkspace ? "practice" : "live school"}`.toLocaleLowerCase();
    const matchesStatus = selectedStatus === "deleted"
      ? Boolean(school.deletedAt)
      : selectedStatus === "all"
        ? !school.deletedAt
        : selectedStatus === "archived"
          ? Boolean(school.archivedAt) && !school.deletedAt
          : selectedStatus === "suspended"
            ? isSuspended && school.status === "active" && !school.archivedAt && !school.deletedAt
            : !school.archivedAt &&
              !school.deletedAt &&
              school.status === selectedStatus &&
              (selectedStatus !== "active" || !isSuspended);
    const matchesType = selectedType === "all" || (selectedType === "practice" ? school.isPracticeWorkspace : !school.isPracticeWorkspace);
    return {
      ...school,
      steps,
      completed,
      displayStatus,
      isSuspended,
      haystack,
      matchesStatus,
      matchesType,
      subscription: subscriptionBySchool.get(school.id),
      requestedPlan: requestedPlanBySchool.get(school.id),
    };
  });
  const orderedWorkspaces = [...workspaceRecords].sort((a, b) => {
    const pendingOrder = Number(b.status === "pending" && !b.archivedAt && !b.deletedAt) - Number(a.status === "pending" && !a.archivedAt && !a.deletedAt);
    return pendingOrder || a.name.localeCompare(b.name);
  });
  const visibleWorkspaces = orderedWorkspaces.filter((school) => school.matchesStatus && school.matchesType && (!onboardingOnly || school.completed < school.steps.length) && (!search || school.haystack.includes(search.toLocaleLowerCase())));
  const pageCount = Math.max(1, Math.ceil(visibleWorkspaces.length / pageSize));
  const currentPage = Math.min(requestedPage, pageCount);
  const pageWorkspaces = visibleWorkspaces.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  function hrefForPage(page: number) {
    const query = new URLSearchParams();
    if (search) query.set("search", search);
    if (selectedStatus !== "all") query.set("status", selectedStatus);
    if (selectedType !== "all") query.set("type", selectedType);
    if (onboardingOnly) query.set("onboarding", "1");
    query.set("page", String(page));
    query.set("pageSize", String(pageSize));
    return `/platform/schools?${query.toString()}#workspace-list`;
  }
  const pendingCount = schoolList.filter((school) => school.status === "pending" && !school.archivedAt && !school.deletedAt).length;
  const activeCount = workspaceRecords.filter((school) => school.status === "active" && !school.archivedAt && !school.deletedAt && !school.isPracticeWorkspace && !school.isSuspended).length;
  const suspendedCount = workspaceRecords.filter((school) => school.status === "active" && school.isSuspended && !school.archivedAt && !school.deletedAt).length;
  const practiceCount = schoolList.filter((school) => school.isPracticeWorkspace && !school.archivedAt && !school.deletedAt).length;
  const deletedCount = schoolList.filter((school) => school.deletedAt).length;
  const onboardingCount = workspaceRecords.filter((school) => school.status === "active" && !school.archivedAt && !school.deletedAt && !school.isPracticeWorkspace && !school.isSuspended && school.completed < school.steps.length).length;

  return <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 lg:px-8 lg:py-8">
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-700">SchoolOS platform</p><h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">School workspaces</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Review new applications, follow each school’s setup progress, and manage workspace access.</p></div>
        <div className="flex flex-wrap items-center gap-2"><Link href="/platform/finance" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">School finance</Link><Link href="/platform/accounts" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">Account recovery</Link><CreateSchoolForm/></div>
      </header>

      <section aria-label="Workspace summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="All workspaces" value={schoolList.length - deletedCount} detail="Open active and archived records" icon={Building2} tone="bg-violet-50 text-violet-700" href="/platform/schools?status=all#workspace-list"/>
        <Metric label="Awaiting review" value={pendingCount} detail="Approval starts the trial" icon={Clock3} tone="bg-amber-50 text-amber-700" href="/platform/schools?status=pending#workspace-list"/>
        <Metric label="Active schools" value={activeCount} detail="Approved live workspaces" icon={GraduationCap} tone="bg-emerald-50 text-emerald-700" href="/platform/schools?status=active#workspace-list"/>
        <Metric label="Suspended workspaces" value={suspendedCount} detail="Access paused; data preserved" icon={ShieldAlert} tone="bg-rose-50 text-rose-700" href="/platform/schools?status=suspended#workspace-list"/>
        <Metric label="Still onboarding" value={onboardingCount} detail={`${practiceCount} practice workspaces available`} icon={Users} tone="bg-sky-50 text-sky-700" href="/platform/schools?onboarding=1#workspace-list"/>
        <Metric label="Deleted" value={deletedCount} detail="Restore or permanently remove" icon={Trash2} tone="bg-rose-50 text-rose-700" href="/platform/schools?status=deleted#workspace-list"/>
      </section>

      {pendingCount > 0 && <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5"><div><p className="font-semibold text-amber-950">{pendingCount} {pendingCount === 1 ? "application needs" : "applications need"} review</p><p className="mt-1 text-sm text-amber-900">Approve to activate the workspace and start its trial. Approval can also confirm an unverified administrator email, so verify the school request independently.</p></div><Link href="/platform/schools?status=pending#workspace-list" className="inline-flex items-center gap-2 rounded-xl bg-amber-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-950">Review applications<ArrowRight size={16}/></Link></section>}

      <section id="workspace-list" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-bold">Workspace directory</h2><p className="mt-1 text-sm text-slate-500">{visibleWorkspaces.length} matching workspaces</p></div><Link href="/platform/guide" className="text-sm font-semibold text-violet-700 hover:text-violet-900">Platform guide</Link></div>
        <PlatformAutoFilters action="/platform/schools#workspace-list" search={search} searchPlaceholder="School, contact, or workspace ID" selects={[{name:"status",label:"Workspace status",value:selectedStatus,options:[{value:"all",label:"All active workspaces"},{value:"pending",label:"Pending review"},{value:"active",label:"Approved"},{value:"suspended",label:"Suspended"},{value:"rejected",label:"Rejected"},{value:"archived",label:"Archived"},{value:"deleted",label:"Deleted"}]},{name:"type",label:"Workspace type",value:selectedType,options:[{value:"all",label:"All types"},{value:"school",label:"Live schools"},{value:"practice",label:"Practice"}]}]} />

        {visibleWorkspaces.length ? <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"><table className="w-full min-w-[1320px] border-collapse text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th scope="col" className="px-4 py-3">Workspace</th><th scope="col" className="px-4 py-3">Type</th><th scope="col" className="px-4 py-3">Status</th><th scope="col" className="px-4 py-3">Contact</th><th scope="col" className="px-4 py-3">Subscription</th><th scope="col" className="px-4 py-3">Onboarding</th><th scope="col" className="min-w-[420px] px-4 py-3">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{pageWorkspaces.map((school) => {
          const progress = Math.round((school.completed / school.steps.length) * 100);
          const archived = school.archivedAt !== null;
          const deleted = school.deletedAt !== null;
          const statusTone = archived ? "bg-slate-100 text-slate-700" : school.displayStatus === "suspended" ? "bg-rose-100 text-rose-800" : school.status === "pending" ? "bg-amber-100 text-amber-900" : school.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800";
          return <tr id={school.publicId} key={school.publicId} className="align-top text-slate-700 hover:bg-violet-50/40">
            <td className="max-w-[18rem] px-4 py-3"><div className="flex items-start gap-2"><Building2 size={17} className="mt-0.5 shrink-0 text-violet-700"/><div className="min-w-0"><p className="break-words font-semibold text-slate-900">{school.name}</p><p className="mt-1 break-all text-xs text-slate-500">{school.publicId}</p><p className="mt-1 text-xs text-slate-500">Created {new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(school.createdAt)}</p></div></div></td>
            <td className="whitespace-nowrap px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{school.isPracticeWorkspace ? "Practice" : "Live school"}</span></td>
            <td className="max-w-[18rem] px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone}`}>{school.displayStatus}</span>{school.suspendedAt && !archived && !deleted && <p className="mt-2 text-xs leading-5 text-slate-600">{school.isSuspended ? school.status === "active" ? "Suspension active" : "Suspension recorded" : "Suspension ended"}: {school.suspensionReason || "No reason recorded"}{school.suspensionEndsOn ? ` · ${school.isSuspended ? "Through" : "Ended"} ${new Date(`${school.suspensionEndsOn}T00:00:00.000Z`).toLocaleDateString("en", { dateStyle: "medium", timeZone: "UTC" })}` : ""}</p>}{school.status === "pending" && !archived && !deleted && school.requestedPlan && <p className="mt-2 text-xs text-slate-600">Requested: {school.requestedPlan.plan}</p>}</td>
            <td className="max-w-[17rem] px-4 py-3"><p className="break-all">{school.email || "No email"}</p><p className="mt-1">{school.phone || "No phone"}</p></td>
            <td className="px-4 py-3"><p className="font-medium text-slate-900">{school.subscription?.plan || school.requestedPlan?.plan || "No plan"}</p><p className="mt-1 text-xs capitalize text-slate-500">{school.subscription?.status.replaceAll("_", " ") || (school.requestedPlan ? "Requested" : "Unassigned")}</p></td>
            <td className="min-w-[150px] px-4 py-3"><div className="flex items-center justify-between gap-2 text-xs"><span>{school.completed}/{school.steps.length} complete</span><span className="font-semibold text-violet-800">{progress}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-violet-600" style={{ width: `${progress}%` }}/></div></td>
            <td className="min-w-[420px] px-4 py-3"><SchoolManagementControls schoolPublicId={school.publicId} name={school.name} email={school.email} phone={school.phone} address={school.address} status={school.status} archived={archived} deleted={deleted} suspended={school.isSuspended} hasSuspensionRecord={Boolean(school.suspendedAt)}/></td>
          </tr>;
        })}</tbody>
        </table><TablePagination ariaLabel="School workspaces" currentPage={currentPage} pageSize={pageSize} totalRows={visibleWorkspaces.length} hrefForPage={hrefForPage}/></div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500"><Plus size={22}/></div><h3 className="mt-4 font-semibold text-slate-900">No workspaces match those filters</h3><p className="mt-1 text-sm text-slate-500">Clear a filter or search for a different school.</p><Link href="/platform/schools" className="mt-4 inline-flex rounded-lg px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50">Clear filters</Link></div>}
      </section>
    </div>
  </main>;
}
