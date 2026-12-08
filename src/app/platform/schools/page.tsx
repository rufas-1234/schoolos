import { asc, count, countDistinct, eq } from "drizzle-orm";
import Link from "next/link";
import { ArrowRight, Building2, Clock3, GraduationCap, Users, Trash2, ShieldAlert, Sparkles } from "lucide-react";
import { db } from "@/db";
import { academicYears, classLevels, schoolBranches, schoolPlanRequests, schoolSubscriptions, schools, staffMembers, studentEnrollments, subscriptionPlans } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/platform-access";
import { getSchoolDisplayStatus, isSchoolSuspended } from "@/lib/school-lifecycle-policy";
import { AdminDataTable, type AdminTableFilter } from "@/components/admin-data-table";
import { CreateSchoolForm } from "./create-school-form";
import { SchoolManagementControls } from "./school-management-controls";

export const dynamic = "force-dynamic";

type SearchParams = { search?: string | string[]; status?: string | string[]; type?: string | string[]; onboarding?: string | string[] };
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? "" : value ?? "";
const numberMap = (rows: Array<{ schoolId: number; total: number | string | null }>) => new Map(rows.map((row) => [row.schoolId, Number(row.total ?? 0)]));
const workspaceStatusLabels: Record<string, string> = {
  pending: "Pending review",
  active: "Approved",
  suspended: "Suspended",
  rejected: "Rejected",
  archived: "Archived",
  deleted: "Deleted",
};

function Metric({ label, value, detail, icon: Icon, tone, href }: { label: string; value: number; detail: string; icon: typeof Building2; tone: string; href: string }) {
  return <Link href={href} className="block rounded-xl border border-slate-200 bg-white p-3 shadow-sm hover:border-violet-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-violet-300"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-[11px] font-medium leading-4 text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{value}</p><p className="mt-1 text-[10px] leading-4 text-slate-500">{detail}</p></div><span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon size={16}/></span></div></Link>;
}

export default async function PlatformSchoolsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const search = first(params.search).trim().slice(0, 100);
  const selectedStatus = first(params.status) || "all";
  const selectedType = first(params.type) || "all";
  const onboardingOnly = first(params.onboarding) === "1";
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
    db.select({ id: schoolSubscriptions.id, schoolId: schoolSubscriptions.schoolId, status: schoolSubscriptions.status, trialEndsAt: schoolSubscriptions.trialEndsAt, plan: subscriptionPlans.name }).from(schoolSubscriptions).innerJoin(subscriptionPlans, eq(subscriptionPlans.id, schoolSubscriptions.planId)),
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
    return {
      ...school,
      steps,
      completed,
      displayStatus,
      isSuspended,
      subscription: subscriptionBySchool.get(school.id),
      requestedPlan: requestedPlanBySchool.get(school.id),
    };
  });
  const orderedWorkspaces = [...workspaceRecords].sort((a, b) => {
    const pendingOrder = Number(b.status === "pending" && !b.archivedAt && !b.deletedAt) - Number(a.status === "pending" && !a.archivedAt && !a.deletedAt);
    return pendingOrder || a.name.localeCompare(b.name);
  });
  const workspaceFilters: AdminTableFilter[] = [
    {
      key: "statusFilter",
      label: "workspace status",
      options: [
        { value: "non-deleted", label: "All except deleted" },
        { value: "pending", label: "Pending review" },
        { value: "active", label: "Approved" },
        { value: "suspended", label: "Suspended" },
        { value: "rejected", label: "Rejected" },
        { value: "archived", label: "Archived" },
        { value: "deleted", label: "Deleted" },
      ],
    },
    {
      key: "typeFilter",
      label: "workspace type",
      options: [
        { value: "school", label: "Live school" },
        { value: "practice", label: "Practice" },
      ],
    },
    {
      key: "onboardingFilter",
      label: "onboarding",
      options: [
        { value: "incomplete", label: "Still onboarding" },
        { value: "complete", label: "Setup complete" },
      ],
    },
  ];
  const pendingCount = schoolList.filter((school) => school.status === "pending" && !school.archivedAt && !school.deletedAt).length;
  const activeCount = workspaceRecords.filter((school) => school.status === "active" && !school.archivedAt && !school.deletedAt && !school.isPracticeWorkspace && !school.isSuspended).length;
  const suspendedCount = workspaceRecords.filter((school) => school.status === "active" && school.isSuspended && !school.archivedAt && !school.deletedAt).length;
  const practiceCount = schoolList.filter((school) => school.isPracticeWorkspace && !school.archivedAt && !school.deletedAt).length;
  const deletedCount = schoolList.filter((school) => school.deletedAt).length;
  const onboardingCount = workspaceRecords.filter((school) => school.status === "active" && !school.archivedAt && !school.deletedAt && !school.isPracticeWorkspace && !school.isSuspended && school.completed < school.steps.length).length;

  return <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 lg:px-8 lg:py-8">
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-700">Kamlytics SchoolOS platform</p><h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">School workspaces</h1></div>
        <div className="flex flex-wrap items-center gap-2"><Link href="/platform/finance" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">School finance</Link><Link href="/platform/accounts" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">Account recovery</Link></div>
      </header>

      <section aria-label="Workspace summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        <Metric label="All workspaces" value={schoolList.length - deletedCount} detail="Open active and archived records" icon={Building2} tone="bg-violet-50 text-violet-700" href="/platform/schools?status=all#workspace-list"/>
        <Metric label="Awaiting review" value={pendingCount} detail="Approval starts the trial" icon={Clock3} tone="bg-amber-50 text-amber-700" href="/platform/schools?status=pending#workspace-list"/>
        <Metric label="Active schools" value={activeCount} detail="Approved live workspaces" icon={GraduationCap} tone="bg-emerald-50 text-emerald-700" href="/platform/schools?status=active#workspace-list"/>
        <Metric label="Suspended workspaces" value={suspendedCount} detail="Access paused; data preserved" icon={ShieldAlert} tone="bg-rose-50 text-rose-700" href="/platform/schools?status=suspended#workspace-list"/>
        <Metric label="Still onboarding" value={onboardingCount} detail="Complete initial setup steps" icon={Users} tone="bg-sky-50 text-sky-700" href="/platform/schools?onboarding=1#workspace-list"/>
        <Metric label="Practice workspaces" value={practiceCount} detail="Training environments" icon={Sparkles} tone="bg-indigo-50 text-indigo-700" href="/platform/schools?type=practice#workspace-list"/>
        <Metric label="Deleted" value={deletedCount} detail="Restore or permanently remove" icon={Trash2} tone="bg-rose-50 text-rose-700" href="/platform/schools?status=deleted#workspace-list"/>
      </section>

      {pendingCount > 0 && <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5"><div><p className="font-semibold text-amber-950">{pendingCount} {pendingCount === 1 ? "application needs" : "applications need"} review</p><p className="mt-1 text-sm text-amber-900">Approve to activate the workspace and start its trial. Approval can also confirm an unverified administrator email, so verify the school request independently.</p></div><Link href="/platform/schools?status=pending#workspace-list" className="inline-flex items-center gap-2 rounded-xl bg-amber-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-950">Review applications<ArrowRight size={16}/></Link></section>}

      <section id="workspace-list" className="space-y-4">
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Link href="/platform/guide" className="text-sm font-semibold text-violet-700 hover:text-violet-900">Platform guide</Link>
        </div>
        <AdminDataTable
          key={`${search}:${selectedStatus}:${selectedType}:${onboardingOnly}`}
          title="Workspace directory"
          columns={[
            { key: "workspace", label: "Workspace" },
            { key: "type", label: "Type" },
            { key: "status", label: "Status" },
            { key: "contact", label: "Contact" },
            { key: "subscription", label: "Subscription" },
            { key: "onboarding", label: "Onboarding" },
            { key: "suspension", label: "Suspension details" },
          ]}
          detailsOnlyColumns={["contact", "onboarding", "suspension"]}
          nowrapColumns={["workspace"]}
          horizontalRecordDetails
          rows={orderedWorkspaces.map((school) => {
            const progress = Math.round((school.completed / school.steps.length) * 100);
            const suspensionDetails = school.suspendedAt
              ? `${school.isSuspended ? "Active" : "Ended"}: ${school.suspensionReason || "No reason recorded"}${school.suspensionEndsOn ? ` · ${school.isSuspended ? "Through" : "Ended"} ${new Date(`${school.suspensionEndsOn}T00:00:00.000Z`).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" })}` : ""}`
              : "";
            return {
              id: school.publicId,
              clickableColumns: ["workspace"],
              searchableText: `${school.name} ${school.email ?? ""} ${school.phone ?? ""} ${school.address ?? ""} ${school.publicId} ${school.displayStatus} ${school.suspensionReason ?? ""} ${school.isPracticeWorkspace ? "practice" : "live school"}`,
              values: {
                workspace: school.name,
                type: school.isPracticeWorkspace ? "Practice" : "Live school",
                typeFilter: school.isPracticeWorkspace ? "practice" : "school",
                status: workspaceStatusLabels[school.displayStatus] ?? school.displayStatus,
                statusFilter: school.deletedAt ? "deleted" : `non-deleted|${school.displayStatus}`,
                contact: `${school.email || "No email"} · ${school.phone || "No phone"}`,
                subscription: school.subscription
                  ? `${school.subscription.plan} · ${school.subscription.status.replaceAll("_", " ")}`
                  : school.requestedPlan
                    ? `${school.requestedPlan.plan} · Requested`
                    : "Unassigned",
                onboarding: `${school.completed} of ${school.steps.length} complete · ${progress}%`,
                onboardingFilter: school.completed < school.steps.length ? "incomplete" : "complete",
                suspension: suspensionDetails,
                workspaceId: school.publicId,
                created: new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(school.createdAt),
              },
              actions: (
                <SchoolManagementControls
                  schoolPublicId={school.publicId}
                  name={school.name}
                  email={school.email}
                  phone={school.phone}
                  address={school.address}
                  status={school.status}
                  archived={school.archivedAt !== null}
                  deleted={school.deletedAt !== null}
                  suspended={school.isSuspended}
                  hasSuspensionRecord={Boolean(school.suspendedAt)}
                  isPracticeWorkspace={school.isPracticeWorkspace}
                  trialSubscription={
                    !school.isPracticeWorkspace &&
                    school.status === "active" &&
                    !school.archivedAt &&
                    !school.deletedAt &&
                    school.subscription?.status === "trialing" &&
                    school.subscription.trialEndsAt
                      ? { id: school.subscription.id, trialEndsAt: school.subscription.trialEndsAt }
                      : null
                  }
                />
              ),
            };
          })}
          filters={workspaceFilters}
          initialQuery={search}
          initialFilters={{
            statusFilter: selectedStatus === "all" ? "non-deleted" : selectedStatus,
            typeFilter: selectedType === "all" ? "" : selectedType,
            onboardingFilter: onboardingOnly ? "incomplete" : "",
          }}
          showRowNumber={false}
          mobileCardView
          compactMobileCards
          fitTableToContainer
          nowrapActions
          toolbarLayout="grid"
          toolbarActions={<CreateSchoolForm />}
          emptyMessage="No school workspaces are available."
        />
      </section>
    </div>
  </main>;
}
