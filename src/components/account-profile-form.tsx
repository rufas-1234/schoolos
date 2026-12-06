"use client";

import { useActionState } from "react";
import { updateAccountProfile, type AccountProfileState } from "@/app/account/actions";
import { AccountProfilePhotoUpload } from "@/components/account-profile-photo-upload";

const initialState: AccountProfileState = {};

export function AccountProfileForm({
  name,
  hasProfilePhoto,
  profilePhotoVersion,
}: {
  name: string;
  hasProfilePhoto: boolean;
  profilePhotoVersion: string | null;
}) {
  const [state, formAction, pending] = useActionState(updateAccountProfile, initialState);

  return (
    <form action={formAction} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div>
        <h2 className="font-semibold text-slate-950">Profile information</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Update your name and profile photo.
        </p>
      </div>
      <AccountProfilePhotoUpload hasProfilePhoto={hasProfilePhoto} profilePhotoVersion={profilePhotoVersion} />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Name
        <input
          type="text"
          name="name"
          defaultValue={name}
          autoComplete="name"
          maxLength={255}
          required
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-400 focus:bg-white"
        />
      </label>
      {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-700">{state.message}</p>}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex w-full items-center justify-center rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:bg-violet-400 sm:w-auto"
      >
        {pending ? "Saving profile..." : "Save profile"}
      </button>
    </form>
  );
}
