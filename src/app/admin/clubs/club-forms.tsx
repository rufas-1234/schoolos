"use client";

import { DateInput } from "@/components/ui/date-input";
import { useActionState } from "react";
import { SearchableSelect } from "@/components/searchable-select";
import { RequiredMark } from "@/components/required-mark";
import { clubMeetingDays } from "@/lib/club-policy";
import { DatePicker } from "@/components/ui/date-picker";
import { addClubMember, createClub, createClubCategory, publishClubAnnouncement, reviewClubMembership, saveClubActivity, saveClubFinanceTransaction, saveClubMeeting, transferClubMembership, updateClub, updateClubMembership, type ClubActionState } from "./actions";

type Option = { id: number; label: string };
type CategoryOption = { value: string; label: string };
type Club = { id: number; name: string; code: string; category: string; logoUrl: string | null; branchId: number | null; advisorStaffId: number | null; maxMembers: number | null; meetingDay: string | null; meetingTime: string | null; meetingLocation: string | null; description: string | null; registrationStartDate: string | null; registrationEndDate: string | null; status: string };
const input = "h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100";
const selectInput = `${input} pr-10`;

function Feedback({ state }: { state: ClubActionState }) { return <>{state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}{state.success && <p role="status" className="text-sm text-emerald-700">{state.message}</p>}</>; }
function Save({ pending, label }: { pending: boolean; label: string }) { return <button disabled={pending} className="inline-flex h-11 items-center justify-center rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50">{pending ? "Saving..." : label}</button>; }

export function ClubForm({ branches, staff, categories, club }: { branches: Option[]; staff: Option[]; categories: CategoryOption[]; club?: Club }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(club ? updateClub : createClub, {});
  return <form action={action} className="space-y-4">{club && <input type="hidden" name="clubId" value={club.id} />}
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Club name <RequiredMark /><input name="name" required maxLength={120} defaultValue={club?.name} placeholder="e.g. Science club" className={input} /></label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Club code <RequiredMark /><input name="code" required maxLength={40} defaultValue={club?.code} placeholder="e.g. SCI" className={input} /></label>
      <SearchableSelect label="Category" name="category" required defaultValue={club?.category ?? "other"} options={categories} inputClassName={selectInput} />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Club logo URL <span className="font-normal text-slate-500">(optional)</span><input name="logoUrl" type="url" maxLength={2048} defaultValue={club?.logoUrl ?? ""} placeholder="https://..." className={input} /></label>
      <SearchableSelect label="Branch" name="branchId" defaultValue={club?.branchId ? String(club.branchId) : ""} options={[{ value: "", label: "All branches" }, ...branches.map((item) => ({ value: String(item.id), label: item.label }))]} placeholder="Search branches..." inputClassName={selectInput} />
      <SearchableSelect label="Club advisor" name="advisorStaffId" defaultValue={club?.advisorStaffId ? String(club.advisorStaffId) : ""} options={[{ value: "", label: "Not assigned" }, ...staff.map((item) => ({ value: String(item.id), label: item.label }))]} placeholder="Search staff..." inputClassName={selectInput} />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Member limit <span className="font-normal text-slate-500">(optional)</span><input name="maxMembers" type="number" min={1} max={10000} defaultValue={club?.maxMembers ?? ""} placeholder="No limit" className={input} /></label>
      <SearchableSelect label="Meeting day" name="meetingDay" defaultValue={club?.meetingDay ?? ""} options={[{ value: "", label: "Not set" }, ...clubMeetingDays.map((day) => ({ value: day, label: day }))]} inputClassName={selectInput} />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Meeting time<input type="time" name="meetingTime" defaultValue={club?.meetingTime ?? ""} className={input} /></label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Meeting location<input name="meetingLocation" maxLength={255} defaultValue={club?.meetingLocation ?? ""} placeholder="e.g. Science laboratory" className={input} /></label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Registration opens<DatePicker name="registrationStartDate" defaultValue={club?.registrationStartDate ? new Date(`${club.registrationStartDate}T00:00:00`) : undefined} placeholder="Select opening date" className={input} /></label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Registration closes<DatePicker name="registrationEndDate" defaultValue={club?.registrationEndDate ? new Date(`${club.registrationEndDate}T00:00:00`) : undefined} placeholder="Select closing date" className={input} /></label>
      {club && <label className="block space-y-1.5 text-sm font-medium text-slate-700">Status<select name="status" defaultValue={club.status} className={input}><option value="active">Active</option><option value="inactive">Inactive</option><option value="suspended">Suspended</option><option value="archived">Archived</option></select></label>}
    </div>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">About this club<textarea name="description" rows={3} maxLength={1000} defaultValue={club?.description ?? ""} placeholder="Purpose, activities, or eligibility details." className={`${input} min-h-24 resize-y`} /></label>
    <Feedback state={state} /><Save pending={pending} label={club ? "Save changes" : "Create club"} />
  </form>;
}

export function ClubCategoryForm() {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(createClubCategory, {});
  return <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
    <label className="block flex-1 space-y-1.5 text-sm font-medium text-slate-700">Category name <RequiredMark /><input name="name" required minLength={2} maxLength={80} placeholder="e.g. Student leadership" className={input} /></label>
    <div className="space-y-2"><Save pending={pending} label="Create category" /><Feedback state={state} /></div>
  </form>;
}

export function ClubMembershipForm({ clubs, students, today }: { clubs: Option[]; students: Option[]; today: string }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(addClubMember, {});
  return <form action={action} className="grid gap-4 sm:grid-cols-2">
    <SearchableSelect label="Club" name="clubId" required options={clubs.map((item) => ({ value: String(item.id), label: item.label }))} placeholder="Search clubs..." inputClassName={selectInput} />
    <SearchableSelect label="Student" name="studentId" required options={students.map((item) => ({ value: String(item.id), label: item.label }))} placeholder="Search name or admission number..." inputClassName={selectInput} />
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Join date <RequiredMark /><DateInput name="joinedAt" required max={today} defaultValue={today} className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Leadership role <span className="font-normal text-slate-500">(optional)</span><input name="leadershipTitle" maxLength={80} placeholder="e.g. Chairperson" className={input} /></label>
    <div className="space-y-3 sm:col-span-2"><Feedback state={state} /><Save pending={pending} label="Add student" /></div>
  </form>;
}

export function ClubMembershipUpdateForm({ id, status, title }: { id: number; status: string; title: string | null }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(updateClubMembership, {});
  return <form action={action} className="flex flex-wrap items-center gap-2"><input type="hidden" name="membershipId" value={id} />
    <select name="status" defaultValue={status} aria-label="Membership status" className="h-10 rounded-lg border border-slate-200 bg-white px-2 text-sm"><option value="pending">Pending</option><option value="active">Active</option><option value="rejected">Rejected</option><option value="withdrawn">Withdrawn</option><option value="inactive">Ended</option></select>
    <input name="leadershipTitle" defaultValue={title ?? ""} maxLength={80} placeholder="Leadership role" aria-label="Leadership role" className="h-10 min-w-32 rounded-lg border border-slate-200 px-2 text-sm" />
    <button disabled={pending} className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{pending ? "Saving..." : "Update"}</button><Feedback state={state} />
  </form>;
}

export function ClubMembershipReviewForm({ id }: { id: number }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(reviewClubMembership, {});
  return <form action={action} className="flex flex-wrap items-end gap-2"><input type="hidden" name="membershipId" value={id} />
    <select name="decision" aria-label="Membership decision" className="h-10 rounded-lg border border-slate-200 px-2 text-sm"><option value="active">Approve</option><option value="rejected">Reject</option></select>
    <input name="note" maxLength={500} placeholder="Review note" aria-label="Review note" className="h-10 min-w-44 rounded-lg border border-slate-200 px-2 text-sm" />
    <button disabled={pending} className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700">{pending ? "Saving..." : "Review"}</button><Feedback state={state} />
  </form>;
}

export function ClubMembershipTransferForm({ id, clubs }: { id: number; clubs: Option[] }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(transferClubMembership, {});
  return <form action={action} className="flex flex-wrap items-end gap-2"><input type="hidden" name="membershipId" value={id} />
    <SearchableSelect label="Destination club" name="targetClubId" required options={clubs.map((club) => ({ value: String(club.id), label: club.label }))} placeholder="Choose club..." inputClassName={selectInput} />
    <button disabled={pending} className="h-11 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700">{pending ? "Transferring..." : "Transfer"}</button><Feedback state={state} />
  </form>;
}

export function ClubMeetingForm({ clubs }: { clubs: Option[] }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(saveClubMeeting, {});
  return <form action={action} className="grid gap-4 sm:grid-cols-2">
    <SearchableSelect label="Club" name="clubId" required options={clubs.map((club) => ({ value: String(club.id), label: club.label }))} placeholder="Choose club..." inputClassName={selectInput} />
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Meeting date <RequiredMark /><DateInput name="meetingDate"  required className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Start time <RequiredMark /><input name="startTime" type="time" required className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">End time<input name="endTime" type="time" className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Venue<input name="venue" maxLength={255} className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-2">Agenda<textarea name="agenda" rows={3} maxLength={5000} className={`${input} min-h-24 resize-y`} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-2">Objectives<textarea name="objectives" rows={3} maxLength={5000} className={`${input} min-h-24 resize-y`} /></label>
    <div className="sm:col-span-2"><Feedback state={state} /><Save pending={pending} label="Schedule meeting" /></div>
  </form>;
}

export function ClubActivityForm({ clubs }: { clubs: Option[] }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(saveClubActivity, {});
  return <form action={action} className="grid gap-4 sm:grid-cols-2">
    <SearchableSelect label="Club" name="clubId" required options={clubs.map((club) => ({ value: String(club.id), label: club.label }))} placeholder="Choose club..." inputClassName={selectInput} />
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Activity name <RequiredMark /><input name="name" required minLength={3} maxLength={160} className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Activity date <RequiredMark /><DateInput name="activityDate"  required className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Activity time<input name="activityTime" type="time" className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Venue<input name="venue" maxLength={255} className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Estimated budget<input name="estimatedBudget" type="number" min="0" step="0.01" className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-2">Description<textarea name="description" rows={3} maxLength={5000} className={`${input} min-h-24 resize-y`} /></label>
    <div className="sm:col-span-2"><Feedback state={state} /><Save pending={pending} label="Create activity" /></div>
  </form>;
}

export function ClubFinanceForm({ clubs }: { clubs: Option[] }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(saveClubFinanceTransaction, {});
  return <form action={action} className="grid gap-4 sm:grid-cols-2">
    <SearchableSelect label="Club" name="clubId" required options={clubs.map((club) => ({ value: String(club.id), label: club.label }))} placeholder="Choose club..." inputClassName={selectInput} />
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Transaction type<select name="transactionType" className={input}><option value="budget">Budget allocation</option><option value="income">Income</option><option value="expense">Expense</option></select></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Amount<input name="amount" type="number" min="0.01" step="0.01" required className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Date<DateInput name="transactionDate"  required className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Category<input name="category" required minLength={2} maxLength={80} className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Receipt number<input name="receiptNumber" maxLength={40} className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-2">Description<input name="description" required minLength={2} maxLength={500} className={input} /></label>
    <div className="sm:col-span-2"><Feedback state={state} /><Save pending={pending} label="Record transaction" /></div>
  </form>;
}

export function ClubAnnouncementForm({ clubs }: { clubs: Option[] }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(publishClubAnnouncement, {});
  return <form action={action} className="space-y-4">
    <SearchableSelect label="Club" name="clubId" required options={clubs.map((club) => ({ value: String(club.id), label: club.label }))} placeholder="Choose club..." inputClassName={selectInput} />
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Title <RequiredMark /><input name="title" required minLength={3} maxLength={160} className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Message<textarea name="message" required rows={5} minLength={3} maxLength={12000} className={`${input} min-h-32 resize-y`} /></label>
    <label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" name="notifyParents" value="true" className="size-4 rounded border-slate-300" />Notify parents when applicable</label>
    <Feedback state={state} /><Save pending={pending} label="Publish announcement" />
  </form>;
}
