"use client";

import { useActionState } from "react";
import { SearchableSelect } from "@/components/searchable-select";
import { RequiredMark } from "@/components/required-mark";
import { clubCategories, clubMeetingDays } from "@/lib/club-policy";
import { addClubMember, createClub, updateClub, updateClubMembership, type ClubActionState } from "./actions";

type Option = { id: number; label: string };
type Club = { id: number; name: string; code: string; category: string; branchId: number | null; advisorStaffId: number | null; maxMembers: number | null; meetingDay: string | null; meetingTime: string | null; meetingLocation: string | null; description: string | null; status: string };
const input = "h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100";
const selectInput = `${input} pr-10`;

function Feedback({ state }: { state: ClubActionState }) { return <>{state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}{state.success && <p role="status" className="text-sm text-emerald-700">{state.message}</p>}</>; }
function Save({ pending, label }: { pending: boolean; label: string }) { return <button disabled={pending} className="inline-flex h-11 items-center justify-center rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50">{pending ? "Saving..." : label}</button>; }

export function ClubForm({ branches, staff, club }: { branches: Option[]; staff: Option[]; club?: Club }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(club ? updateClub : createClub, {});
  return <form action={action} className="space-y-4">{club && <input type="hidden" name="clubId" value={club.id} />}
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Club name <RequiredMark /><input name="name" required maxLength={120} defaultValue={club?.name} placeholder="e.g. Science club" className={input} /></label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Club code <RequiredMark /><input name="code" required maxLength={40} defaultValue={club?.code} placeholder="e.g. SCI" className={input} /></label>
      <SearchableSelect label="Category" name="category" required defaultValue={club?.category ?? "other"} options={clubCategories.map((item) => ({ value: item.value, label: item.label }))} inputClassName={selectInput} />
      <SearchableSelect label="Branch" name="branchId" defaultValue={club?.branchId ? String(club.branchId) : ""} options={[{ value: "", label: "All branches" }, ...branches.map((item) => ({ value: String(item.id), label: item.label }))]} placeholder="Search branches..." inputClassName={selectInput} />
      <SearchableSelect label="Club advisor" name="advisorStaffId" defaultValue={club?.advisorStaffId ? String(club.advisorStaffId) : ""} options={[{ value: "", label: "Not assigned" }, ...staff.map((item) => ({ value: String(item.id), label: item.label }))]} placeholder="Search staff..." inputClassName={selectInput} />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Member limit <span className="font-normal text-slate-500">(optional)</span><input name="maxMembers" type="number" min={1} max={10000} defaultValue={club?.maxMembers ?? ""} placeholder="No limit" className={input} /></label>
      <SearchableSelect label="Meeting day" name="meetingDay" defaultValue={club?.meetingDay ?? ""} options={[{ value: "", label: "Not set" }, ...clubMeetingDays.map((day) => ({ value: day, label: day }))]} inputClassName={selectInput} />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Meeting time<input type="time" name="meetingTime" defaultValue={club?.meetingTime ?? ""} className={input} /></label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">Meeting location<input name="meetingLocation" maxLength={255} defaultValue={club?.meetingLocation ?? ""} placeholder="e.g. Science laboratory" className={input} /></label>
      {club && <label className="block space-y-1.5 text-sm font-medium text-slate-700">Status<select name="status" defaultValue={club.status} className={input}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>}
    </div>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">About this club<textarea name="description" rows={3} maxLength={1000} defaultValue={club?.description ?? ""} placeholder="Purpose, activities, or eligibility details." className={`${input} min-h-24 resize-y`} /></label>
    <Feedback state={state} /><Save pending={pending} label={club ? "Save changes" : "Create club"} />
  </form>;
}

export function ClubMembershipForm({ clubs, students, today }: { clubs: Option[]; students: Option[]; today: string }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(addClubMember, {});
  return <form action={action} className="grid gap-4 sm:grid-cols-2">
    <SearchableSelect label="Club" name="clubId" required options={clubs.map((item) => ({ value: String(item.id), label: item.label }))} placeholder="Search clubs..." inputClassName={selectInput} />
    <SearchableSelect label="Student" name="studentId" required options={students.map((item) => ({ value: String(item.id), label: item.label }))} placeholder="Search name or admission number..." inputClassName={selectInput} />
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Join date <RequiredMark /><input type="date" name="joinedAt" required max={today} defaultValue={today} className={input} /></label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">Leadership role <span className="font-normal text-slate-500">(optional)</span><input name="leadershipTitle" maxLength={80} placeholder="e.g. Chairperson" className={input} /></label>
    <div className="space-y-3 sm:col-span-2"><Feedback state={state} /><Save pending={pending} label="Add student" /></div>
  </form>;
}

export function ClubMembershipUpdateForm({ id, status, title }: { id: number; status: string; title: string | null }) {
  const [state, action, pending] = useActionState<ClubActionState, FormData>(updateClubMembership, {});
  return <form action={action} className="flex flex-wrap items-center gap-2"><input type="hidden" name="membershipId" value={id} />
    <select name="status" defaultValue={status} aria-label="Membership status" className="h-10 rounded-lg border border-slate-200 bg-white px-2 text-sm"><option value="active">Active</option><option value="inactive">Ended</option></select>
    <input name="leadershipTitle" defaultValue={title ?? ""} maxLength={80} placeholder="Leadership role" aria-label="Leadership role" className="h-10 min-w-32 rounded-lg border border-slate-200 px-2 text-sm" />
    <button disabled={pending} className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{pending ? "Saving..." : "Update"}</button><Feedback state={state} />
  </form>;
}
