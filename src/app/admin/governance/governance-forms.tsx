"use client";

import { useActionState, useId } from "react";
import { DateInput } from "@/components/ui/date-input";
import {
  governanceActionStatusLabels,
  governanceActionStatuses,
  governanceBodyTypeLabels,
  governanceBodyTypes,
  governanceComplianceStatusLabels,
  governanceComplianceStatuses,
  governanceJurisdictionLabels,
  governanceJurisdictions,
  governanceMemberStatusLabels,
  governanceMemberStatuses,
  governanceMinuteStatusLabels,
  governanceMinuteStatuses,
  governancePolicyCategories,
  governancePolicyCategoryLabels,
  governancePolicyStatuses,
  governancePolicyStatusLabels,
  governanceRiskCategories,
  governanceRiskCategoryLabels,
  governanceRiskLevelLabels,
  governanceRiskLevels,
  governanceRiskStatuses,
  governanceRiskStatusLabels,
  governanceSchoolTypeLabels,
  governanceSchoolTypes,
} from "@/lib/school-governance-policy";
import {
  saveGovernanceAction,
  saveGovernanceBody,
  saveGovernanceCompliance,
  saveGovernanceMeeting,
  saveGovernanceMember,
  saveGovernancePolicy,
  saveGovernanceRisk,
  saveGovernanceSettings,
  type GovernanceActionState,
} from "./actions";

const fieldClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-400";
const bodyOptions = governanceBodyTypes.map((value) => ({ value, label: governanceBodyTypeLabels[value] }));
const policyCategoryOptions = governancePolicyCategories.map((value) => ({ value, label: governancePolicyCategoryLabels[value] }));
const policyStatusOptions = governancePolicyStatuses.map((value) => ({ value, label: governancePolicyStatusLabels[value] }));
const riskCategoryOptions = governanceRiskCategories.map((value) => ({ value, label: governanceRiskCategoryLabels[value] }));
const riskLevelOptions = governanceRiskLevels.map((value) => ({ value, label: governanceRiskLevelLabels[value] }));
const riskStatusOptions = governanceRiskStatuses.map((value) => ({ value, label: governanceRiskStatusLabels[value] }));

type Option = { value: string; label: string };
type FieldValue = string | boolean | null | undefined;

function Feedback({ state }: { state: GovernanceActionState }) {
  return state.error
    ? <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{state.error}</p>
    : state.success
      ? <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.message}</p>
      : null;
}

function Field({
  label,
  name,
  type = "text",
  defaultValue,
  required = false,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: FieldValue;
  required?: boolean;
}) {
  const value = typeof defaultValue === "boolean" ? String(defaultValue) : defaultValue ?? "";
  return <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
    {label}
    {type === "date"
      ? <DateInput name={name} required={required} defaultValue={value} className={fieldClass} />
      : <input name={name} type={type} required={required} defaultValue={value} className={fieldClass} />}
  </label>;
}

function SelectField({
  label,
  name,
  options,
  defaultValue,
  required = false,
}: {
  label: string;
  name: string;
  options: Option[];
  defaultValue?: string;
  required?: boolean;
}) {
  return <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
    {label}
    <select name={name} required={required} defaultValue={defaultValue ?? options[0]?.value ?? ""} className={fieldClass}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
}

function TextArea({
  label,
  name,
  defaultValue,
  maxLength = 10000,
  rows = 4,
}: {
  label: string;
  name: string;
  defaultValue?: string | null;
  maxLength?: number;
  rows?: number;
}) {
  return <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
    {label}
    <textarea name={name} rows={rows} maxLength={maxLength} defaultValue={defaultValue ?? ""} className={fieldClass} />
  </label>;
}

function Submit({ pending, label }: { pending: boolean; label: string }) {
  return <div className="flex justify-end">
    <button disabled={pending} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
      {pending ? "Saving..." : label}
    </button>
  </div>;
}

export function GovernanceSettingsForm({
  initial,
}: {
  initial?: { jurisdiction: string; schoolType: string };
}) {
  const [state, action, pending] = useActionState(saveGovernanceSettings, {});
  return <form action={action} className="space-y-4">
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        label="Country / jurisdiction"
        name="jurisdiction"
        options={governanceJurisdictions.map((value) => ({ value, label: governanceJurisdictionLabels[value] }))}
        defaultValue={initial?.jurisdiction}
      />
      <SelectField
        label="School type"
        name="schoolType"
        options={governanceSchoolTypes.map((value) => ({ value, label: governanceSchoolTypeLabels[value] }))}
        defaultValue={initial?.schoolType}
      />
    </div>
    <Feedback state={state} />
    <Submit pending={pending} label="Save governance profile" />
  </form>;
}

export type GovernanceBodyFormValues = {
  publicId?: string;
  name: string;
  bodyType: string;
  mandate: string | null;
  status: string;
  establishedOn: string | null;
  termEndsOn: string | null;
  meetingFrequency: string | null;
};

export function GovernanceBodyForm({
  initial,
  bodyTypes = bodyOptions,
}: {
  initial?: GovernanceBodyFormValues;
  bodyTypes?: Option[];
}) {
  const [state, action, pending] = useActionState(saveGovernanceBody, {});
  const bodyTypeListId = useId();
  return <form action={action} className="space-y-4">
    {initial?.publicId && <input type="hidden" name="publicId" value={initial.publicId} />}
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Body name" name="name" defaultValue={initial?.name} required />
      <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
        Body type
        <input
          name="bodyType"
          list={bodyTypeListId}
          required
          maxLength={40}
          defaultValue={initial
            ? governanceBodyTypeLabels[initial.bodyType as keyof typeof governanceBodyTypeLabels] ?? initial.bodyType
            : "Other"}
          placeholder="Choose or enter a body type"
          className={fieldClass}
        />
        <datalist id={bodyTypeListId}>
          {bodyTypes.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </datalist>
        <span className="block text-xs font-normal text-slate-500">
          Choose a suggested type or enter a new one. New types are available again after a body is saved.
        </span>
      </label>
      <Field label="Established on" name="establishedOn" type="date" defaultValue={initial?.establishedOn} />
      <Field label="Current term ends" name="termEndsOn" type="date" defaultValue={initial?.termEndsOn} />
      <Field label="Meeting frequency" name="meetingFrequency" defaultValue={initial?.meetingFrequency} />
      <SelectField label="Status" name="status" options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} defaultValue={initial?.status} />
    </div>
    <TextArea label="Mandate / terms of reference" name="mandate" defaultValue={initial?.mandate} />
    <Feedback state={state} />
    <Submit pending={pending} label={initial ? "Save changes" : "Create governing body"} />
  </form>;
}

export type GovernanceMemberFormValues = {
  publicId?: string;
  bodyId: number;
  name: string;
  position: string | null;
  representation: string | null;
  email: string | null;
  phone: string | null;
  appointedOn: string | null;
  termEndsOn: string | null;
  status: string;
  conflictDisclosure: string | null;
};

export function GovernanceMemberForm({
  initial,
  bodies,
}: {
  initial?: GovernanceMemberFormValues;
  bodies: Array<{ id: number; publicId: string; name: string }>;
}) {
  const [state, action, pending] = useActionState(saveGovernanceMember, {});
  return <form action={action} className="space-y-4">
    {initial?.publicId && <input type="hidden" name="publicId" value={initial.publicId} />}
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        label="Governing body"
        name="bodyPublicId"
        options={bodies.map((body) => ({ value: body.publicId, label: body.name }))}
        defaultValue={bodies.find((body) => body.id === initial?.bodyId)?.publicId}
        required
      />
      <Field label="Member name" name="name" defaultValue={initial?.name} required />
      <Field label="Position / role" name="position" defaultValue={initial?.position} />
      <Field label="Representation (e.g. parent, teacher, community)" name="representation" defaultValue={initial?.representation} />
      <Field label="Email" name="email" type="email" defaultValue={initial?.email} />
      <Field label="Phone" name="phone" type="tel" defaultValue={initial?.phone} />
      <Field label="Appointed on" name="appointedOn" type="date" defaultValue={initial?.appointedOn} />
      <Field label="Term ends" name="termEndsOn" type="date" defaultValue={initial?.termEndsOn} />
      <SelectField
        label="Status"
        name="status"
        options={governanceMemberStatuses.map((value) => ({ value, label: governanceMemberStatusLabels[value] }))}
        defaultValue={initial?.status}
      />
    </div>
    <TextArea label="Conflict-of-interest disclosure / register note" name="conflictDisclosure" defaultValue={initial?.conflictDisclosure} rows={3} />
    <Feedback state={state} />
    <Submit pending={pending} label={initial ? "Save changes" : "Add member"} />
  </form>;
}

export type GovernanceMeetingFormValues = {
  publicId?: string;
  bodyId: number;
  title: string;
  meetingDate: string;
  startTime: string | null;
  venue: string | null;
  chairName: string | null;
  attendanceNotes: string | null;
  quorumMet: boolean | null;
  agenda: string | null;
  minutes: string | null;
  decisions: string | null;
  minuteStatus: string;
  nextMeetingDate: string | null;
};

export function GovernanceMeetingForm({
  initial,
  bodies,
}: {
  initial?: GovernanceMeetingFormValues;
  bodies: Array<{ id: number; publicId: string; name: string }>;
}) {
  const [state, action, pending] = useActionState(saveGovernanceMeeting, {});
  return <form action={action} className="space-y-4">
    {initial?.publicId && <input type="hidden" name="publicId" value={initial.publicId} />}
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        label="Governing body"
        name="bodyPublicId"
        options={bodies.map((body) => ({ value: body.publicId, label: body.name }))}
        defaultValue={bodies.find((body) => body.id === initial?.bodyId)?.publicId}
        required
      />
      <Field label="Meeting title" name="title" defaultValue={initial?.title} required />
      <Field label="Meeting date" name="meetingDate" type="date" defaultValue={initial?.meetingDate} required />
      <Field label="Start time" name="startTime" type="time" defaultValue={initial?.startTime} />
      <Field label="Venue" name="venue" defaultValue={initial?.venue} />
      <Field label="Chairperson" name="chairName" defaultValue={initial?.chairName} />
      <SelectField
        label="Quorum met"
        name="quorumMet"
        options={[
          { value: "", label: "Not recorded" },
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
        ]}
        defaultValue={initial?.quorumMet === null || initial?.quorumMet === undefined ? "" : initial.quorumMet ? "yes" : "no"}
      />
      <SelectField
        label="Minutes status"
        name="minuteStatus"
        options={governanceMinuteStatuses.map((value) => ({ value, label: governanceMinuteStatusLabels[value] }))}
        defaultValue={initial?.minuteStatus}
      />
      <Field label="Next meeting date" name="nextMeetingDate" type="date" defaultValue={initial?.nextMeetingDate} />
    </div>
    <TextArea label="Attendance / apologies" name="attendanceNotes" defaultValue={initial?.attendanceNotes} rows={3} />
    <TextArea label="Agenda" name="agenda" defaultValue={initial?.agenda} rows={4} />
    <TextArea label="Minutes / discussion notes" name="minutes" defaultValue={initial?.minutes} maxLength={20000} rows={6} />
    <TextArea label="Decisions / resolutions" name="decisions" defaultValue={initial?.decisions} maxLength={20000} rows={4} />
    <Feedback state={state} />
    <Submit pending={pending} label={initial ? "Save meeting" : "Create meeting record"} />
  </form>;
}

export type GovernanceActionFormValues = {
  publicId?: string;
  bodyId: number;
  meetingId: number | null;
  title: string;
  ownerName: string | null;
  dueDate: string | null;
  status: string;
  completionNotes: string | null;
};

export function GovernanceActionForm({
  initial,
  bodies,
  meetings,
}: {
  initial?: GovernanceActionFormValues;
  bodies: Array<{ id: number; publicId: string; name: string }>;
  meetings: Array<{ id: number; publicId: string; bodyId: number; title: string; meetingDate: string }>;
}) {
  const [state, action, pending] = useActionState(saveGovernanceAction, {});
  return <form action={action} className="space-y-4">
    {initial?.publicId && <input type="hidden" name="publicId" value={initial.publicId} />}
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        label="Governing body"
        name="bodyPublicId"
        options={bodies.map((body) => ({ value: body.publicId, label: body.name }))}
        defaultValue={bodies.find((body) => body.id === initial?.bodyId)?.publicId}
        required
      />
      <SelectField
        label="Meeting (optional)"
        name="meetingPublicId"
        options={[
          { value: "", label: "Not linked to a meeting" },
          ...meetings.map((meeting) => ({
            value: meeting.publicId,
            label: `${meeting.title} · ${meeting.meetingDate}`,
          })),
        ]}
        defaultValue={meetings.find((meeting) => meeting.id === initial?.meetingId)?.publicId}
      />
      <Field label="Action / follow-up" name="title" defaultValue={initial?.title} required />
      <Field label="Responsible person" name="ownerName" defaultValue={initial?.ownerName} />
      <Field label="Due date" name="dueDate" type="date" defaultValue={initial?.dueDate} />
      <SelectField
        label="Status"
        name="status"
        options={governanceActionStatuses.map((value) => ({ value, label: governanceActionStatusLabels[value] }))}
        defaultValue={initial?.status}
      />
    </div>
    <TextArea label="Completion / progress notes" name="completionNotes" defaultValue={initial?.completionNotes} rows={3} />
    <Feedback state={state} />
    <Submit pending={pending} label={initial ? "Save action" : "Create follow-up action"} />
  </form>;
}

export type GovernancePolicyFormValues = {
  publicId?: string;
  title: string;
  category: string;
  version: string | null;
  status: string;
  ownerName: string | null;
  approvedByName: string | null;
  approvedOn: string | null;
  reviewDueDate: string | null;
  sourceUrl: string | null;
  notes: string | null;
};

export function GovernancePolicyForm({ initial }: { initial?: GovernancePolicyFormValues }) {
  const [state, action, pending] = useActionState(saveGovernancePolicy, {});
  return <form action={action} className="space-y-4">
    {initial?.publicId && <input type="hidden" name="publicId" value={initial.publicId} />}
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Policy name" name="title" defaultValue={initial?.title} required />
      <SelectField label="Category" name="category" options={policyCategoryOptions} defaultValue={initial?.category} />
      <Field label="Version" name="version" defaultValue={initial?.version} />
      <SelectField label="Status" name="status" options={policyStatusOptions} defaultValue={initial?.status} />
      <Field label="Policy owner" name="ownerName" defaultValue={initial?.ownerName} />
      <Field label="Approved by" name="approvedByName" defaultValue={initial?.approvedByName} />
      <Field label="Approved on" name="approvedOn" type="date" defaultValue={initial?.approvedOn} />
      <Field label="Review due date" name="reviewDueDate" type="date" defaultValue={initial?.reviewDueDate} />
      <Field label="Document link (HTTPS)" name="sourceUrl" type="url" defaultValue={initial?.sourceUrl} />
    </div>
    <TextArea label="Notes / review history" name="notes" defaultValue={initial?.notes} />
    <Feedback state={state} />
    <Submit pending={pending} label={initial ? "Save policy" : "Add policy"} />
  </form>;
}

export type GovernanceRiskFormValues = {
  publicId?: string;
  title: string;
  category: string;
  description: string | null;
  likelihood: string;
  impact: string;
  mitigation: string | null;
  ownerName: string | null;
  reviewDueDate: string | null;
  status: string;
};

export function GovernanceRiskForm({ initial }: { initial?: GovernanceRiskFormValues }) {
  const [state, action, pending] = useActionState(saveGovernanceRisk, {});
  return <form action={action} className="space-y-4">
    {initial?.publicId && <input type="hidden" name="publicId" value={initial.publicId} />}
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Risk title" name="title" defaultValue={initial?.title} required />
      <SelectField label="Category" name="category" options={riskCategoryOptions} defaultValue={initial?.category} />
      <SelectField label="Likelihood" name="likelihood" options={riskLevelOptions} defaultValue={initial?.likelihood ?? "medium"} />
      <SelectField label="Impact" name="impact" options={riskLevelOptions} defaultValue={initial?.impact ?? "medium"} />
      <Field label="Risk owner" name="ownerName" defaultValue={initial?.ownerName} />
      <Field label="Review due date" name="reviewDueDate" type="date" defaultValue={initial?.reviewDueDate} />
      <SelectField label="Status" name="status" options={riskStatusOptions} defaultValue={initial?.status} />
    </div>
    <TextArea label="Risk description" name="description" defaultValue={initial?.description} />
    <TextArea label="Mitigation / contingency" name="mitigation" defaultValue={initial?.mitigation} />
    <Feedback state={state} />
    <Submit pending={pending} label={initial ? "Save risk" : "Add risk"} />
  </form>;
}

export type GovernanceComplianceFormValues = {
  publicId?: string;
  title: string;
  sourceName: string | null;
  sourceUrl: string | null;
  obligation: string | null;
  ownerName: string | null;
  dueDate: string | null;
  evidenceUrl: string | null;
  status: string;
  lastReviewedOn: string | null;
};

export function GovernanceComplianceForm({ initial }: { initial?: GovernanceComplianceFormValues }) {
  const [state, action, pending] = useActionState(saveGovernanceCompliance, {});
  return <form action={action} className="space-y-4">
    {initial?.publicId && <input type="hidden" name="publicId" value={initial.publicId} />}
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Requirement / control" name="title" defaultValue={initial?.title} required />
      <Field label="Source / regulator" name="sourceName" defaultValue={initial?.sourceName} />
      <Field label="Source link (HTTPS)" name="sourceUrl" type="url" defaultValue={initial?.sourceUrl} />
      <Field label="Responsible person" name="ownerName" defaultValue={initial?.ownerName} />
      <Field label="Due date" name="dueDate" type="date" defaultValue={initial?.dueDate} />
      <Field label="Evidence link (HTTPS)" name="evidenceUrl" type="url" defaultValue={initial?.evidenceUrl} />
      <SelectField
        label="Status"
        name="status"
        options={governanceComplianceStatuses.map((value) => ({ value, label: governanceComplianceStatusLabels[value] }))}
        defaultValue={initial?.status}
      />
      <Field label="Last reviewed" name="lastReviewedOn" type="date" defaultValue={initial?.lastReviewedOn} />
    </div>
    <TextArea label="Requirement details / applicability notes" name="obligation" defaultValue={initial?.obligation} />
    <Feedback state={state} />
    <Submit pending={pending} label={initial ? "Save record" : "Add compliance record"} />
  </form>;
}
