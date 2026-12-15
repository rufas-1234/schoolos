"use client";

import { useActionState, useId } from "react";
import { AdminConfirmSubmitButton } from "@/components/admin-data-table";
import { DateInput } from "@/components/ui/date-input";
import {
  schoolEventAudiences,
  schoolEventCategories,
  schoolEventCategoryLabels,
  schoolEventStatuses,
} from "@/lib/school-event-policy";
import { archiveSchoolEvent, saveSchoolEvent, type SchoolEventActionState } from "./actions";

export type SchoolEventFormValues = {
  publicId?: string;
  title: string;
  category: string;
  description: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  venue: string | null;
  organizer: string | null;
  audience: string;
  status: string;
};

type CategoryOption = { value: string; label: string };

const fieldClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-400";
const defaultCategoryOptions = schoolEventCategories.map((category) => ({
  value: category,
  label: schoolEventCategoryLabels[category],
}));
const statusLabels: Record<(typeof schoolEventStatuses)[number], string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  cancelled: "Cancelled",
  completed: "Completed",
};
const audienceLabels: Record<(typeof schoolEventAudiences)[number], string> = {
  all: "Whole school",
  staff: "Staff",
  students: "Students",
  parents: "Parents and guardians",
};

function Feedback({ state }: { state: SchoolEventActionState }) {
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
  defaultValue = "",
  required = false,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string | null;
  required?: boolean;
}) {
  return <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
    {label}
    {type === "date"
      ? <DateInput name={name} required={required} defaultValue={defaultValue ?? ""} className={fieldClass} />
      : <input name={name} type={type} required={required} defaultValue={defaultValue ?? ""} className={fieldClass} />}
  </label>;
}

export function SchoolEventForm({
  initial,
  categories = defaultCategoryOptions,
}: {
  initial?: SchoolEventFormValues;
  categories?: CategoryOption[];
}) {
  const [state, action, pending] = useActionState(saveSchoolEvent, {});
  const categoryListId = useId();
  return <form action={action} className="space-y-4">
    {initial?.publicId && <input type="hidden" name="publicId" value={initial.publicId} />}
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Event name" name="title" defaultValue={initial?.title} required />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Category
        <input
          name="category"
          list={categoryListId}
          required
          maxLength={40}
          defaultValue={initial ? schoolEventCategoryLabels[initial.category as keyof typeof schoolEventCategoryLabels] ?? initial.category : "Other"}
          placeholder="Choose or enter a category"
          className={fieldClass}
        />
        <datalist id={categoryListId}>
          {categories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
        </datalist>
        <span className="block text-xs font-normal text-slate-500">
          Choose a suggested category or enter a new one. New categories become available after an event is saved.
        </span>
      </label>
      <Field label="Start date" name="startDate" type="date" defaultValue={initial?.startDate} required />
      <Field label="End date" name="endDate" type="date" defaultValue={initial?.endDate} />
      <Field label="Start time" name="startTime" type="time" defaultValue={initial?.startTime} />
      <Field label="End time" name="endTime" type="time" defaultValue={initial?.endTime} />
      <Field label="Venue" name="venue" defaultValue={initial?.venue} />
      <Field label="Organizer / teacher in charge" name="organizer" defaultValue={initial?.organizer} />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Audience
        <select name="audience" defaultValue={initial?.audience ?? "all"} className={fieldClass}>
          {schoolEventAudiences.map((audience) => <option key={audience} value={audience}>{audienceLabels[audience]}</option>)}
        </select>
      </label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Status
        <select name="status" defaultValue={initial?.status ?? "draft"} className={fieldClass}>
          {schoolEventStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
        </select>
      </label>
    </div>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Description
      <textarea name="description" rows={4} maxLength={8000} defaultValue={initial?.description ?? ""} className={fieldClass} />
    </label>
    <Feedback state={state} />
    <div className="flex justify-end">
      <button disabled={pending} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
        {pending ? "Saving..." : initial ? "Save changes" : "Create event"}
      </button>
    </div>
  </form>;
}

export function ArchiveSchoolEventForm({ publicId, title }: { publicId: string; title: string }) {
  const [state, action, pending] = useActionState(archiveSchoolEvent, {});
  return <form action={action} className="inline-flex items-center gap-2">
    <input type="hidden" name="publicId" value={publicId} />
    <Feedback state={state} />
    <AdminConfirmSubmitButton
      label={pending ? "Archiving event" : "Archive event"}
      buttonText={pending ? "Archiving..." : "Archive"}
      disabled={pending}
      variant="danger"
      confirmationMessage={`Archive "${title}"? It will remain available in the event register.`}
    />
  </form>;
}
