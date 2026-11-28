"use client";

import { useActionState } from "react";
import { AdminConfirmSubmitButton } from "@/components/admin-data-table";
import { archiveCommunication, saveCommunication, type CommunicationActionState } from "./actions";

export type CommunicationEditorValues = {
  publicId?: string;
  category: string;
  title: string;
  subject: string;
  recipientName: string | null;
  recipientDetails: string | null;
  audience: string;
  issueDate: string;
  eventDate: string | null;
  eventTime: string | null;
  eventLocation: string | null;
  body: string;
  footerNote: string | null;
  signerOneName: string | null;
  signerOneTitle: string | null;
  signerTwoName: string | null;
  signerTwoTitle: string | null;
  signerThreeName: string | null;
  signerThreeTitle: string | null;
};

const fieldClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-400";
const categories = [
  ["letter", "Formal letter"],
  ["announcement", "Announcement"],
  ["meeting_notice", "Meeting notice"],
  ["circular", "Circular"],
  ["memo", "Internal memo"],
  ["invitation", "Invitation"],
  ["other", "Other document"],
];

function Field({ label, name, defaultValue = "", type = "text", required = false }: {
  label: string;
  name: string;
  defaultValue?: string | null;
  type?: string;
  required?: boolean;
}) {
  return <label className="block min-w-0 space-y-1.5 text-sm font-medium text-slate-700">
    {label}
    <input name={name} type={type} required={required} defaultValue={defaultValue ?? ""} className={fieldClass} />
  </label>;
}

function Feedback({ state }: { state: CommunicationActionState }) {
  return state.error
    ? <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{state.error}</p>
    : state.success
      ? <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.message}</p>
      : null;
}

export function CommunicationEditorForm({
  initial,
  defaultIssueDate,
}: {
  initial?: CommunicationEditorValues;
  defaultIssueDate: string;
}) {
  const [state, action, pending] = useActionState(saveCommunication, {});
  return (
    <form action={action} className="space-y-5">
      {initial?.publicId && <input type="hidden" name="publicId" value={initial.publicId} />}
      <section className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">Document type
          <select name="category" defaultValue={initial?.category ?? "letter"} className={fieldClass}>
            {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <Field label="Issue date" name="issueDate" type="date" required defaultValue={initial?.issueDate ?? defaultIssueDate} />
        <Field label="Document title" name="title" required defaultValue={initial?.title ?? ""} />
        <Field label="Subject" name="subject" required defaultValue={initial?.subject ?? ""} />
        <Field label="Recipient name (optional)" name="recipientName" defaultValue={initial?.recipientName} />
        <Field label="Recipient address / role (optional)" name="recipientDetails" defaultValue={initial?.recipientDetails} />
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">Audience
          <select name="audience" defaultValue={initial?.audience ?? "all"} className={fieldClass}>
            <option value="all">Whole school</option><option value="staff">Staff</option>
            <option value="students">Students</option><option value="parents">Parents and guardians</option>
          </select>
        </label>
        <Field label="Meeting date (meeting notices)" name="eventDate" type="date" defaultValue={initial?.eventDate} />
        <Field label="Meeting time" name="eventTime" defaultValue={initial?.eventTime} />
        <Field label="Meeting venue" name="eventLocation" defaultValue={initial?.eventLocation} />
      </section>

      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Letter or notice body
        <textarea name="body" required minLength={10} maxLength={12000} rows={12} defaultValue={initial?.body ?? ""}
          placeholder="Write the message in plain text. Paragraph breaks are preserved in print."
          className={`${fieldClass} resize-y leading-6`} />
      </label>
      <Field label="Footer note (optional)" name="footerNote" defaultValue={initial?.footerNote} />

      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-800">Signature blocks</legend>
        <p className="text-xs text-slate-500">Printed signature spaces appear on one line where possible. Signatories can sign by hand.</p>
        {[1, 2, 3].map((number) => (
          <div key={number} className="grid gap-3 sm:grid-cols-2">
            <Field label={`Signatory ${number} name`} name={`signer${number === 1 ? "One" : number === 2 ? "Two" : "Three"}Name`}
              defaultValue={initial?.[`signer${number === 1 ? "One" : number === 2 ? "Two" : "Three"}Name` as keyof CommunicationEditorValues] as string | null} />
            <Field label="Title / designation" name={`signer${number === 1 ? "One" : number === 2 ? "Two" : "Three"}Title`}
              defaultValue={initial?.[`signer${number === 1 ? "One" : number === 2 ? "Two" : "Three"}Title` as keyof CommunicationEditorValues] as string | null} />
          </div>
        ))}
      </fieldset>

      <Feedback state={state} />
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
        <button name="intent" value="draft" disabled={pending} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-50">
          {pending ? "Saving..." : "Save draft"}
        </button>
        <button name="intent" value="publish" disabled={pending} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          {pending ? "Publishing..." : "Publish document"}
        </button>
      </div>
    </form>
  );
}

export function ArchiveCommunicationForm({ publicId, title }: { publicId: string; title: string }) {
  const [state, action, pending] = useActionState(archiveCommunication, {});
  return <form action={action} className="inline-flex items-center gap-2">
    <input type="hidden" name="publicId" value={publicId} />
    <Feedback state={state} />
    <AdminConfirmSubmitButton label={pending ? "Archiving document" : "Archive document"}
      buttonText={pending ? "Archiving..." : "Archive"} disabled={pending} variant="danger"
      confirmationMessage={`Archive “${title}”? It will remain in the archive and can still be printed.`} />
  </form>;
}
