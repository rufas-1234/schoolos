"use client";

import { useActionState } from "react";
import { AdminConfirmSubmitButton } from "@/components/admin-data-table";
import { addExamOnlyCandidate, addExamOnlySubject, publishExamOnlyResults, saveExamOnlyMarks, type ExamOnlyActionState } from "./exam-only-actions";

function Feedback({ state }: { state: ExamOnlyActionState }) {
  if (!state.error && !state.success) return null;
  return <p role={state.error ? "alert" : "status"} className={`text-sm ${state.error ? "text-rose-700" : "text-emerald-700"}`}>{state.error ?? "Saved."}</p>;
}
export function ExamOnlyCandidateForm({ examId }: { examId: number }) {
  const [state, action, pending] = useActionState<ExamOnlyActionState, FormData>(addExamOnlyCandidate, {});
  return <form action={action} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
    <input type="hidden" name="examId" value={examId} />
    <label className="text-sm">Candidate number<input required name="candidateNumber" maxLength={60} className="mt-1 block w-full rounded-lg border p-2" placeholder="e.g. EXT-001" /></label>
    <label className="text-sm">Group / class<input required name="groupName" maxLength={120} className="mt-1 block w-full rounded-lg border p-2" placeholder="e.g. Senior 4" /></label>
    <label className="text-sm">First name<input required name="firstName" maxLength={120} className="mt-1 block w-full rounded-lg border p-2" /></label>
    <label className="text-sm">Last name<input required name="lastName" maxLength={120} className="mt-1 block w-full rounded-lg border p-2" /></label>
    <label className="text-sm">Gender (optional)<input name="gender" maxLength={30} className="mt-1 block w-full rounded-lg border p-2" /></label>
    <div className="flex items-end"><button disabled={pending} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Adding…" : "Add candidate"}</button></div>
    <div className="sm:col-span-2 lg:col-span-3"><Feedback state={state} /></div>
  </form>;
}

export function ExamOnlySubjectForm({ examId }: { examId: number }) {
  const [state, action, pending] = useActionState<ExamOnlyActionState, FormData>(addExamOnlySubject, {});
  return <form action={action} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
    <input type="hidden" name="examId" value={examId} />
    <label className="text-sm">Subject name<input required name="name" maxLength={120} className="mt-1 block w-full rounded-lg border p-2" placeholder="Mathematics" /></label>
    <label className="text-sm">Code (optional)<input name="code" maxLength={40} className="mt-1 block w-full rounded-lg border p-2" placeholder="MATH" /></label>
    <label className="text-sm">Maximum marks<input required name="maxMarks" type="number" min="0.01" step="0.01" defaultValue="100" className="mt-1 block w-full rounded-lg border p-2" /></label>
    <label className="text-sm">Weight<input required name="weight" type="number" min="0.01" step="0.01" defaultValue="1" className="mt-1 block w-full rounded-lg border p-2" /></label>
    <div className="flex items-end"><button disabled={pending} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Add subject"}</button></div>
    <div className="sm:col-span-2 lg:col-span-5"><Feedback state={state} /></div>
  </form>;
}

export function ExamOnlyMarksForm({ examId, subjectId, candidates, values }: {
  examId: number;
  subjectId: number;
  candidates: Array<{ id: number; candidateNumber: string; name: string; groupName: string }>;
  values: Map<number, { marks: string | null; resultCode: string | null; remark: string | null }>;
}) {
  const [state, action, pending] = useActionState<ExamOnlyActionState, FormData>(saveExamOnlyMarks, {});
  return <form action={action} className="space-y-3">
    <input type="hidden" name="examId" value={examId} /><input type="hidden" name="subjectId" value={subjectId} />
    <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-slate-50"><tr><th className="p-3">Candidate</th><th className="p-3">Group</th><th className="p-3">Mark / code</th><th className="p-3">Remark</th></tr></thead><tbody>
      {candidates.map((candidate) => { const value = values.get(candidate.id); return <tr key={candidate.id} className="border-t"><td className="p-3"><span className="font-medium">{candidate.name}</span><span className="block text-xs text-slate-500">{candidate.candidateNumber}</span></td><td className="p-3">{candidate.groupName}</td><td className="p-3"><input aria-label={`Mark for ${candidate.name}`} name={`mark_${candidate.id}`} defaultValue={value?.marks ?? value?.resultCode ?? ""} className="w-28 rounded-md border p-2" placeholder="0 or X/Y" /></td><td className="p-3"><input aria-label={`Remark for ${candidate.name}`} name={`remark_${candidate.id}`} defaultValue={value?.remark ?? ""} maxLength={1000} className="w-full min-w-48 rounded-md border p-2" /></td></tr>; })}
      {!candidates.length && <tr><td className="p-5 text-slate-500" colSpan={4}>Add candidates before entering marks.</td></tr>}
    </tbody></table></div>
    <button disabled={pending || !candidates.length} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Save marks"}</button><Feedback state={state} />
    <p className="text-xs text-slate-500">Use X or Y for absence / malpractice codes. Marks above the subject maximum are rejected.</p>
  </form>;
}

export function PublishExamOnlyForm({ examId, examName }: { examId: number; examName: string }) {
  const [state, action, pending] = useActionState<ExamOnlyActionState, FormData>(publishExamOnlyResults, {});
  return <form action={action} className="space-y-2">
    <input type="hidden" name="examId" value={examId} />
    <AdminConfirmSubmitButton
      label={`Publish final results for ${examName}`}
      buttonText={pending ? "Publishing…" : "Publish final results"}
      confirmationTitle={`Publish final results for ${examName}?`}
      confirmationMessage={`This makes final results for ${examName} available and locks candidate marks and examination details against further changes. Confirm every candidate has a mark or an approved X/Y result code in every subject.`}
      disabled={pending}
      variant="primary"
    />
    <p className="text-xs text-slate-500">Publication locks editing and requires a mark or X/Y code for each candidate in every subject.</p><Feedback state={state} />
  </form>;
}
