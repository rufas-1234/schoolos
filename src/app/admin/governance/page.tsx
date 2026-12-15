import type { ReactNode } from "react";
import Link from "next/link";
import { and, asc, count, desc, eq, inArray, lt } from "drizzle-orm";
import { AdminActionDialog, AdminDataTable, AdminRecordDialog, type AdminTableFilter, type AdminTableRow } from "@/components/admin-data-table";
import { db } from "@/db";
import {
  schoolGovernanceActions,
  schoolGovernanceBodies,
  schoolGovernanceCompliance,
  schoolGovernanceMeetings,
  schoolGovernanceMembers,
  schoolGovernancePolicies,
  schoolGovernanceRisks,
  schoolGovernanceSettings,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import {
  governanceActionStatusLabels,
  governanceActionStatuses,
  governanceBodyTypes,
  governanceBodyTypeLabels,
  governanceComplianceStatusLabels,
  governanceComplianceStatuses,
  governanceGuidanceByJurisdiction,
  governanceJurisdictionLabels,
  governanceMemberStatusLabels,
  governanceMinuteStatusLabels,
  governanceMinuteStatuses,
  governancePolicyCategoryLabels,
  governancePolicyStatusLabels,
  governancePolicyStatuses,
  governanceRiskCategoryLabels,
  governanceRiskLevelLabels,
  governanceRiskStatusLabels,
  governanceRiskStatuses,
  governanceSchoolTypeLabels,
} from "@/lib/school-governance-policy";
import {
  GovernanceActionForm,
  GovernanceBodyForm,
  GovernanceComplianceForm,
  GovernanceMeetingForm,
  GovernanceMemberForm,
  GovernancePolicyForm,
  GovernanceRiskForm,
  GovernanceSettingsForm,
  type GovernanceActionFormValues,
  type GovernanceBodyFormValues,
  type GovernanceComplianceFormValues,
  type GovernanceMeetingFormValues,
  type GovernanceMemberFormValues,
  type GovernancePolicyFormValues,
  type GovernanceRiskFormValues,
} from "./governance-forms";

type SearchParams = {
  tab?: string | string[];
  q?: string | string[];
  status?: string | string[];
};

const tabs = [
  ["overview", "Overview"],
  ["bodies", "Bodies & members"],
  ["meetings", "Meetings"],
  ["actions", "Follow-up actions"],
  ["policies", "Policies"],
  ["compliance", "Compliance"],
  ["risks", "Risks"],
  ["settings", "Framework"],
] as const;

const dateToday = () => new Date().toISOString().slice(0, 10);

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function titleCase(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toLocaleUpperCase());
}

function emptyFilters(
  key: string,
  options: Array<{ value: string; label: string }>,
): AdminTableFilter[] {
  return [{ key, label: key, options }];
}

function editable(title: string, form: ReactNode) {
  return <AdminRecordDialog title={`Edit ${title}`}>
    {form}
  </AdminRecordDialog>;
}

export default async function SchoolGovernancePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const context = await requireSchoolPermission(["governance.view", "governance.manage"]);
  const permissions = new Set(context.grantedPermissions);
  const canManage = permissions.has("governance.manage");
  const params = await searchParams;
  const rawTab = first(params.tab);
  const tab = tabs.some(([id]) => id === rawTab) ? rawTab : "overview";
  const initialQuery = first(params.q).trim().slice(0, 120);
  const settings = await db.select().from(schoolGovernanceSettings)
    .where(eq(schoolGovernanceSettings.schoolId, context.schoolId)).limit(1);
  const profile = settings[0] ?? { jurisdiction: "unspecified", schoolType: "unspecified" };
  const sourceGuide = profile.jurisdiction === "kenya" || profile.jurisdiction === "south_sudan"
    ? governanceGuidanceByJurisdiction[profile.jurisdiction]
    : null;

  const bodies = tab === "bodies" || tab === "meetings" || tab === "actions"
    ? await db.select({
      id: schoolGovernanceBodies.id,
      publicId: schoolGovernanceBodies.publicId,
      name: schoolGovernanceBodies.name,
      bodyType: schoolGovernanceBodies.bodyType,
      mandate: schoolGovernanceBodies.mandate,
      status: schoolGovernanceBodies.status,
      establishedOn: schoolGovernanceBodies.establishedOn,
      termEndsOn: schoolGovernanceBodies.termEndsOn,
      meetingFrequency: schoolGovernanceBodies.meetingFrequency,
    }).from(schoolGovernanceBodies)
      .where(eq(schoolGovernanceBodies.schoolId, context.schoolId))
      .orderBy(asc(schoolGovernanceBodies.name)).limit(1000)
    : [];
  const bodyById = new Map(bodies.map((body) => [body.id, body]));
  const bodyOptions = bodies;
  const bodyTypeOptions = [...new Set([...governanceBodyTypes, ...bodies.map((body) => body.bodyType)])]
    .map((value) => ({
      value,
      label: governanceBodyTypeLabels[value as keyof typeof governanceBodyTypeLabels] ?? titleCase(value),
    }));

  const nav = <nav aria-label="Governance sections" className="flex gap-2 overflow-x-auto pb-2">
    {tabs.map(([id, label]) => <Link
      key={id}
      href={`/admin/governance?tab=${id}`}
      aria-current={tab === id ? "page" : undefined}
      className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${tab === id ? "bg-violet-700 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
    >
      {label}
    </Link>)}
  </nav>;

  const header = <header className="flex flex-wrap items-end justify-between gap-4">
    <div>
      <p className="text-sm font-semibold text-violet-700">School leadership & accountability</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">School governance</h1>
      <p className="mt-2 max-w-3xl text-sm text-slate-600">
        Keep governing bodies, member terms, decisions, school policies, compliance evidence, and risks in one school-scoped workspace.
      </p>
    </div>
  </header>;

  let content: ReactNode;
  if (tab === "overview") {
    const today = dateToday();
    const [
      [activeBodies],
      [activeMembers],
      [upcomingMeetings],
      [overdueActions],
      [overdueReviews],
      [openRisks],
      recentActions,
    ] = await Promise.all([
      db.select({ total: count() }).from(schoolGovernanceBodies).where(and(
        eq(schoolGovernanceBodies.schoolId, context.schoolId),
        eq(schoolGovernanceBodies.status, "active"),
      )),
      db.select({ total: count() }).from(schoolGovernanceMembers).where(and(
        eq(schoolGovernanceMembers.schoolId, context.schoolId),
        eq(schoolGovernanceMembers.status, "active"),
      )),
      db.select({ total: count() }).from(schoolGovernanceMeetings).where(and(
        eq(schoolGovernanceMeetings.schoolId, context.schoolId),
        eq(schoolGovernanceMeetings.minuteStatus, "draft"),
      )),
      db.select({ total: count() }).from(schoolGovernanceActions).where(and(
        eq(schoolGovernanceActions.schoolId, context.schoolId),
        lt(schoolGovernanceActions.dueDate, today),
        inArray(schoolGovernanceActions.status, ["open", "in_progress"]),
      )),
      db.select({ total: count() }).from(schoolGovernancePolicies).where(and(
        eq(schoolGovernancePolicies.schoolId, context.schoolId),
        lt(schoolGovernancePolicies.reviewDueDate, today),
        eq(schoolGovernancePolicies.status, "approved"),
      )),
      db.select({ total: count() }).from(schoolGovernanceRisks).where(and(
        eq(schoolGovernanceRisks.schoolId, context.schoolId),
        eq(schoolGovernanceRisks.status, "open"),
      )),
      db.select({
        publicId: schoolGovernanceActions.publicId,
        title: schoolGovernanceActions.title,
        ownerName: schoolGovernanceActions.ownerName,
        dueDate: schoolGovernanceActions.dueDate,
        status: schoolGovernanceActions.status,
      }).from(schoolGovernanceActions).where(eq(schoolGovernanceActions.schoolId, context.schoolId))
        .orderBy(desc(schoolGovernanceActions.createdAt)).limit(8),
    ]);
    const metrics = [
      ["Active bodies", activeBodies.total],
      ["Active members", activeMembers.total],
      ["Minutes awaiting approval", upcomingMeetings.total],
      ["Overdue actions", overdueActions.total],
      ["Policy reviews overdue", overdueReviews.total],
      ["Open risks", openRisks.total],
    ];
    content = <div className="space-y-6">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map(([label, total]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-600">{label}</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{total}</p>
        </div>)}
      </section>
      {sourceGuide && <section className="rounded-2xl border border-violet-200 bg-violet-50 p-5">
        <h2 className="text-lg font-bold text-slate-900">{governanceJurisdictionLabels[profile.jurisdiction as keyof typeof governanceJurisdictionLabels]} governance references</h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-700">{sourceGuide.summary}</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          {sourceGuide.sources.map((source) => <a
            key={source.url}
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold text-violet-800 underline underline-offset-2"
          >
            {source.label}
          </a>)}
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-600">
          These sources are a starting point, not legal advice or an automatic compliance determination. Confirm current requirements for this school&apos;s registration, level, ownership, and applicable regulator.
        </p>
      </section>}
      {!sourceGuide && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-900">
        Set the school&apos;s country and type in the Framework tab to see relevant reference links. This module does not decide which legal requirements apply.
      </section>}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Recent follow-up actions</h2>
          <Link href="/admin/governance?tab=actions" className="text-sm font-semibold text-violet-700 hover:underline">View action register</Link>
        </div>
        {recentActions.length
          ? <div className="divide-y divide-slate-100">
            {recentActions.map((action) => <div key={action.publicId} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <span className="font-semibold text-slate-900">{action.title}</span>
              <span className="text-slate-600">{action.ownerName || "No owner"} · {action.dueDate || "No due date"} · {governanceActionStatusLabels[action.status as keyof typeof governanceActionStatusLabels] ?? titleCase(action.status)}</span>
            </div>)}
          </div>
          : <p className="text-sm text-slate-600">No governance actions have been recorded.</p>}
      </section>
    </div>;
  } else if (tab === "bodies") {
    const members = await db.select({
      id: schoolGovernanceMembers.id,
      publicId: schoolGovernanceMembers.publicId,
      bodyId: schoolGovernanceMembers.bodyId,
      name: schoolGovernanceMembers.name,
      position: schoolGovernanceMembers.position,
      representation: schoolGovernanceMembers.representation,
      email: schoolGovernanceMembers.email,
      phone: schoolGovernanceMembers.phone,
      appointedOn: schoolGovernanceMembers.appointedOn,
      termEndsOn: schoolGovernanceMembers.termEndsOn,
      status: schoolGovernanceMembers.status,
      conflictDisclosure: schoolGovernanceMembers.conflictDisclosure,
    }).from(schoolGovernanceMembers)
      .where(eq(schoolGovernanceMembers.schoolId, context.schoolId))
      .orderBy(asc(schoolGovernanceMembers.name)).limit(1000);
    const bodyRows: AdminTableRow[] = bodies.map((body) => ({
      id: body.publicId,
      values: {
        body: body.name,
        type: governanceBodyTypeLabels[body.bodyType as keyof typeof governanceBodyTypeLabels] ?? titleCase(body.bodyType),
        status: titleCase(body.status),
        term: body.termEndsOn ?? "Not set",
        meetings: body.meetingFrequency ?? "Not set",
      },
      searchableText: [body.name, body.bodyType, body.mandate, body.status].filter(Boolean).join(" "),
      actions: canManage ? editable(body.name, <GovernanceBodyForm initial={body as GovernanceBodyFormValues} bodyTypes={bodyTypeOptions} />) : undefined,
    }));
    const memberRows: AdminTableRow[] = members.map((member) => {
      const body = bodyById.get(member.bodyId);
      return {
        id: member.publicId,
        values: {
          name: member.name,
          body: body?.name ?? "Unknown body",
          position: member.position ?? "Not set",
          representation: member.representation ?? "Not set",
          termEnds: member.termEndsOn ?? "Not set",
          status: governanceMemberStatusLabels[member.status as keyof typeof governanceMemberStatusLabels] ?? titleCase(member.status),
        },
        searchableText: [member.name, member.email, member.phone, member.position, member.representation, body?.name].filter(Boolean).join(" "),
        actions: canManage
          ? editable(member.name, <GovernanceMemberForm
            initial={member as GovernanceMemberFormValues}
            bodies={bodyOptions}
          />)
          : undefined,
      };
    });
    content = <div className="space-y-7">
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Governing body register</h2>
            <p className="text-sm text-slate-600">Record each body and its own mandate, term, and meeting cycle.</p>
          </div>
          {canManage && <AdminActionDialog label="Add body" title="Create a governing body" className="w-[min(96vw,48rem)]"><GovernanceBodyForm bodyTypes={bodyTypeOptions} /></AdminActionDialog>}
        </div>
        <AdminDataTable title="Governing bodies" mobileCardView columns={[
          { key: "body", label: "Body" }, { key: "type", label: "Type" }, { key: "status", label: "Status" },
          { key: "term", label: "Current term ends" }, { key: "meetings", label: "Meeting frequency" },
        ]} rows={bodyRows} initialQuery={initialQuery} emptyMessage="No governing bodies yet. Add the structures used by this school." />
      </section>
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Member register</h2>
            <p className="text-sm text-slate-600">Track office, representation, contact, appointment and term details. Disclosures are visible to governance users.</p>
          </div>
          {canManage && <AdminActionDialog label="Add member" title="Add a governing body member" className="w-[min(96vw,48rem)]">
            <GovernanceMemberForm bodies={bodyOptions} />
          </AdminActionDialog>}
        </div>
        <AdminDataTable title="Governance members" mobileCardView columns={[
          { key: "name", label: "Name" }, { key: "body", label: "Body" }, { key: "position", label: "Position" },
          { key: "representation", label: "Representation" }, { key: "termEnds", label: "Term ends" }, { key: "status", label: "Status" },
        ]} rows={memberRows} initialQuery={initialQuery} emptyMessage="No members have been added to governing bodies." />
      </section>
    </div>;
  } else if (tab === "meetings") {
    const meetings = await db.select({
      id: schoolGovernanceMeetings.id,
      publicId: schoolGovernanceMeetings.publicId,
      bodyId: schoolGovernanceMeetings.bodyId,
      title: schoolGovernanceMeetings.title,
      meetingDate: schoolGovernanceMeetings.meetingDate,
      startTime: schoolGovernanceMeetings.startTime,
      venue: schoolGovernanceMeetings.venue,
      chairName: schoolGovernanceMeetings.chairName,
      attendanceNotes: schoolGovernanceMeetings.attendanceNotes,
      quorumMet: schoolGovernanceMeetings.quorumMet,
      agenda: schoolGovernanceMeetings.agenda,
      minutes: schoolGovernanceMeetings.minutes,
      decisions: schoolGovernanceMeetings.decisions,
      minuteStatus: schoolGovernanceMeetings.minuteStatus,
      nextMeetingDate: schoolGovernanceMeetings.nextMeetingDate,
    }).from(schoolGovernanceMeetings)
      .where(eq(schoolGovernanceMeetings.schoolId, context.schoolId))
      .orderBy(desc(schoolGovernanceMeetings.meetingDate)).limit(1000);
    const rows: AdminTableRow[] = meetings.map((meeting) => {
      const body = bodyById.get(meeting.bodyId);
      const minuteStatus = governanceMinuteStatusLabels[meeting.minuteStatus as keyof typeof governanceMinuteStatusLabels] ?? titleCase(meeting.minuteStatus);
      return {
        id: meeting.publicId,
        values: {
          meeting: meeting.title,
          body: body?.name ?? "Unknown body",
          date: meeting.meetingDate,
          chair: meeting.chairName ?? "Not set",
          quorum: meeting.quorumMet === null ? "Not recorded" : meeting.quorumMet ? "Met" : "Not met",
          minutes: minuteStatus,
          next: meeting.nextMeetingDate ?? "Not set",
        },
        searchableText: [meeting.title, body?.name, meeting.chairName, meeting.venue, meeting.agenda, meeting.decisions, meeting.minuteStatus].filter(Boolean).join(" "),
        actions: canManage ? editable(meeting.title, <GovernanceMeetingForm initial={meeting as GovernanceMeetingFormValues} bodies={bodyOptions} />) : undefined,
      };
    });
    content = <>
      {canManage && <div className="mb-3 flex justify-end"><AdminActionDialog label="Record meeting" title="Record a governance meeting" className="w-[min(96vw,52rem)]"><GovernanceMeetingForm bodies={bodyOptions} /></AdminActionDialog></div>}
      <AdminDataTable title="Meeting register" mobileCardView columns={[
        { key: "meeting", label: "Meeting" }, { key: "body", label: "Governing body" }, { key: "date", label: "Date" },
        { key: "chair", label: "Chair" }, { key: "quorum", label: "Quorum" }, { key: "minutes", label: "Minutes" },
        { key: "next", label: "Next meeting" },
      ]} rows={rows} initialQuery={initialQuery} filters={emptyFilters("minutes", governanceMinuteStatuses.map((value) => ({ value: governanceMinuteStatusLabels[value], label: governanceMinuteStatusLabels[value] })))} emptyMessage="No meetings recorded yet." />
    </>;
  } else if (tab === "actions") {
    const [actions, meetings] = await Promise.all([
      db.select({
        publicId: schoolGovernanceActions.publicId,
        bodyId: schoolGovernanceActions.bodyId,
        meetingId: schoolGovernanceActions.meetingId,
        title: schoolGovernanceActions.title,
        ownerName: schoolGovernanceActions.ownerName,
        dueDate: schoolGovernanceActions.dueDate,
        status: schoolGovernanceActions.status,
        completionNotes: schoolGovernanceActions.completionNotes,
      }).from(schoolGovernanceActions)
        .where(eq(schoolGovernanceActions.schoolId, context.schoolId))
        .orderBy(asc(schoolGovernanceActions.dueDate)).limit(1000),
      db.select({
        id: schoolGovernanceMeetings.id,
        publicId: schoolGovernanceMeetings.publicId,
        bodyId: schoolGovernanceMeetings.bodyId,
        title: schoolGovernanceMeetings.title,
        meetingDate: schoolGovernanceMeetings.meetingDate,
      }).from(schoolGovernanceMeetings).where(eq(schoolGovernanceMeetings.schoolId, context.schoolId))
        .orderBy(desc(schoolGovernanceMeetings.meetingDate)).limit(1000),
    ]);
    const rows: AdminTableRow[] = actions.map((action) => {
      const body = bodyById.get(action.bodyId);
      const meeting = meetings.find((item) => item.id === action.meetingId);
      return {
        id: action.publicId,
        values: {
          action: action.title,
          body: body?.name ?? "Unknown body",
          meeting: meeting?.title ?? "Not linked",
          owner: action.ownerName ?? "Not assigned",
          due: action.dueDate ?? "Not set",
          status: governanceActionStatusLabels[action.status as keyof typeof governanceActionStatusLabels] ?? titleCase(action.status),
        },
        searchableText: [action.title, action.ownerName, body?.name, meeting?.title, action.completionNotes, action.status].filter(Boolean).join(" "),
        actions: canManage ? editable(action.title, <GovernanceActionForm
          initial={action as GovernanceActionFormValues}
          bodies={bodyOptions}
          meetings={meetings}
        />) : undefined,
      };
    });
    content = <>
      {canManage && <div className="mb-3 flex justify-end"><AdminActionDialog label="Add follow-up" title="Create a follow-up action" className="w-[min(96vw,48rem)]"><GovernanceActionForm bodies={bodyOptions} meetings={meetings} /></AdminActionDialog></div>}
      <AdminDataTable title="Governance action register" mobileCardView columns={[
        { key: "action", label: "Action" }, { key: "body", label: "Governing body" }, { key: "meeting", label: "Meeting" },
        { key: "owner", label: "Owner" }, { key: "due", label: "Due date" }, { key: "status", label: "Status" },
      ]} rows={rows} initialQuery={initialQuery} filters={emptyFilters("status", governanceActionStatuses.map((value) => ({ value: governanceActionStatusLabels[value], label: governanceActionStatusLabels[value] })))} emptyMessage="No follow-up actions have been recorded." />
    </>;
  } else if (tab === "policies") {
    const records = await db.select().from(schoolGovernancePolicies)
      .where(eq(schoolGovernancePolicies.schoolId, context.schoolId))
      .orderBy(asc(schoolGovernancePolicies.title)).limit(1000);
    const rows: AdminTableRow[] = records.map((record) => ({
      id: record.publicId,
      values: {
        policy: record.title,
        category: governancePolicyCategoryLabels[record.category as keyof typeof governancePolicyCategoryLabels] ?? titleCase(record.category),
        version: record.version ?? "Not set",
        status: governancePolicyStatusLabels[record.status as keyof typeof governancePolicyStatusLabels] ?? titleCase(record.status),
        owner: record.ownerName ?? "Not assigned",
        review: record.reviewDueDate ?? "Not scheduled",
      },
      searchableText: [record.title, record.category, record.version, record.ownerName, record.notes, record.status].filter(Boolean).join(" "),
      actions: canManage ? editable(record.title, <GovernancePolicyForm initial={record as GovernancePolicyFormValues} />) : undefined,
    }));
    content = <>
      {canManage && <div className="mb-3 flex justify-end"><AdminActionDialog label="Add policy" title="Add a policy record" className="w-[min(96vw,48rem)]"><GovernancePolicyForm /></AdminActionDialog></div>}
      <AdminDataTable title="Policy register" mobileCardView columns={[
        { key: "policy", label: "Policy" }, { key: "category", label: "Category" }, { key: "version", label: "Version" },
        { key: "status", label: "Status" }, { key: "owner", label: "Owner" }, { key: "review", label: "Review due" },
      ]} rows={rows} initialQuery={initialQuery} filters={emptyFilters("status", governancePolicyStatuses.map((value) => ({ value: governancePolicyStatusLabels[value], label: governancePolicyStatusLabels[value] })))} emptyMessage="No policies have been registered." />
    </>;
  } else if (tab === "compliance") {
    const records = await db.select().from(schoolGovernanceCompliance)
      .where(eq(schoolGovernanceCompliance.schoolId, context.schoolId))
      .orderBy(asc(schoolGovernanceCompliance.dueDate)).limit(1000);
    const rows: AdminTableRow[] = records.map((record) => ({
      id: record.publicId,
      values: {
        requirement: record.title,
        source: record.sourceName ?? "Not set",
        owner: record.ownerName ?? "Not assigned",
        due: record.dueDate ?? "Not scheduled",
        status: governanceComplianceStatusLabels[record.status as keyof typeof governanceComplianceStatusLabels] ?? titleCase(record.status),
        reviewed: record.lastReviewedOn ?? "Not recorded",
      },
      searchableText: [record.title, record.sourceName, record.obligation, record.ownerName, record.status].filter(Boolean).join(" "),
      actions: canManage ? editable(record.title, <GovernanceComplianceForm initial={record as GovernanceComplianceFormValues} />) : undefined,
    }));
    content = <>
      <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
        Add only requirements confirmed as applicable to this school. Each entry is a school-maintained tracker, not a statement that every school has the same legal duties.
      </div>
      {canManage && <div className="mb-3 flex justify-end"><AdminActionDialog label="Add requirement" title="Add a compliance record" className="w-[min(96vw,48rem)]"><GovernanceComplianceForm /></AdminActionDialog></div>}
      <AdminDataTable title="Compliance tracker" mobileCardView columns={[
        { key: "requirement", label: "Requirement / control" }, { key: "source", label: "Source" }, { key: "owner", label: "Owner" },
        { key: "due", label: "Due date" }, { key: "status", label: "Status" }, { key: "reviewed", label: "Last reviewed" },
      ]} rows={rows} initialQuery={initialQuery} filters={emptyFilters("status", governanceComplianceStatuses.map((value) => ({ value: governanceComplianceStatusLabels[value], label: governanceComplianceStatusLabels[value] })))} emptyMessage="No compliance items are tracked yet." />
    </>;
  } else if (tab === "risks") {
    const records = await db.select().from(schoolGovernanceRisks)
      .where(eq(schoolGovernanceRisks.schoolId, context.schoolId))
      .orderBy(desc(schoolGovernanceRisks.createdAt)).limit(1000);
    const rows: AdminTableRow[] = records.map((record) => ({
      id: record.publicId,
      values: {
        risk: record.title,
        category: governanceRiskCategoryLabels[record.category as keyof typeof governanceRiskCategoryLabels] ?? titleCase(record.category),
        likelihood: governanceRiskLevelLabels[record.likelihood as keyof typeof governanceRiskLevelLabels] ?? titleCase(record.likelihood),
        impact: governanceRiskLevelLabels[record.impact as keyof typeof governanceRiskLevelLabels] ?? titleCase(record.impact),
        owner: record.ownerName ?? "Not assigned",
        review: record.reviewDueDate ?? "Not scheduled",
        status: governanceRiskStatusLabels[record.status as keyof typeof governanceRiskStatusLabels] ?? titleCase(record.status),
      },
      searchableText: [record.title, record.category, record.description, record.mitigation, record.ownerName, record.status].filter(Boolean).join(" "),
      actions: canManage ? editable(record.title, <GovernanceRiskForm initial={record as GovernanceRiskFormValues} />) : undefined,
    }));
    content = <>
      {canManage && <div className="mb-3 flex justify-end"><AdminActionDialog label="Add risk" title="Add a governance risk" className="w-[min(96vw,48rem)]"><GovernanceRiskForm /></AdminActionDialog></div>}
      <AdminDataTable title="Risk register" mobileCardView columns={[
        { key: "risk", label: "Risk" }, { key: "category", label: "Category" }, { key: "likelihood", label: "Likelihood" },
        { key: "impact", label: "Impact" }, { key: "owner", label: "Owner" }, { key: "review", label: "Review due" },
        { key: "status", label: "Status" },
      ]} rows={rows} initialQuery={initialQuery} filters={emptyFilters("status", governanceRiskStatuses.map((value) => ({ value: governanceRiskStatusLabels[value], label: governanceRiskStatusLabels[value] })))} emptyMessage="No governance risks have been recorded." />
    </>;
  } else if (tab === "settings") {
    content = <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-slate-900">School governance profile</h2>
        <p className="mb-4 mt-2 text-sm leading-6 text-slate-600">This only selects which reference links are shown. It does not certify the school as compliant or apply legal rules automatically.</p>
        {canManage
          ? <GovernanceSettingsForm initial={profile} />
          : <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt className="text-xs font-semibold uppercase text-slate-500">Jurisdiction</dt><dd className="mt-1 text-sm font-medium">{governanceJurisdictionLabels[profile.jurisdiction as keyof typeof governanceJurisdictionLabels] ?? "Not set"}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-slate-500">School type</dt><dd className="mt-1 text-sm font-medium">{governanceSchoolTypeLabels[profile.schoolType as keyof typeof governanceSchoolTypeLabels] ?? "Not set"}</dd></div>
          </dl>}
      </section>
      <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
        <h2 className="text-lg font-bold text-slate-900">Framework references</h2>
        {sourceGuide
          ? <>
            <p className="mt-2 text-sm leading-6 text-slate-700">{sourceGuide.summary}</p>
            <ul className="mt-4 space-y-3">
              {sourceGuide.sources.map((source) => <li key={source.url}>
                <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-violet-800 underline underline-offset-2">{source.label}</a>
              </li>)}
            </ul>
          </>
          : <p className="mt-2 text-sm leading-6 text-slate-600">Choose Kenya or South Sudan to show the sources reviewed for this module.</p>}
        <p className="mt-4 border-t border-slate-200 pt-4 text-xs leading-5 text-slate-500">Check the current law and regulator guidance for your school category. These links are provided for reference, not legal advice.</p>
      </section>
    </div>;
  } else {
    content = null;
  }

  return <main className="min-w-0 space-y-6">
    {header}
    {nav}
    {content}
  </main>;
}
