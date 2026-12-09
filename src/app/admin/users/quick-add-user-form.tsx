"use client";

import { useActionState } from "react";
import Link from "next/link";
import { AccountSetupLink } from "@/components/account-setup-link";
import { quickAddSchoolUser, type RoleActionState } from "../settings/role-actions";
import { getFamilyPortalTypeForRoleName } from "@/lib/family-portal-policy";

type RoleOption = { id: number; name: string };

const fieldClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100";

export function QuickAddUserForm({
  roles,
  studentPortalEnabled,
  parentPortalEnabled,
}: {
  roles: RoleOption[];
  studentPortalEnabled: boolean;
  parentPortalEnabled: boolean;
}) {
  const [state, action, pending] = useActionState<RoleActionState, FormData>(quickAddSchoolUser, {});

  return <form action={action} className="space-y-4">
    <div>
      <p className="text-sm leading-6 text-slate-600">Create a user account and assign one school role without creating an HR profile. The user signs in with their email after setting a password from the one-time link.</p>
    </div>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">
      Full name
      <input name="name" required minLength={2} maxLength={255} autoComplete="name" className={fieldClass}/>
    </label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">
      Email address
      <input name="email" type="email" required maxLength={320} autoComplete="email" className={fieldClass}/>
    </label>
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">
      School role
      <select name="roleId" required defaultValue="" className={fieldClass}>
        <option value="" disabled>Select the minimum access they need</option>
        {roles.map((role) => {
          const portalType = getFamilyPortalTypeForRoleName(role.name);
          const enabled = portalType === "student"
            ? studentPortalEnabled
            : portalType === "parent"
              ? parentPortalEnabled
              : true;
          return (
            <option key={role.id} value={role.id} disabled={!enabled}>
              {role.name}{enabled ? "" : " (portal disabled)"}
            </option>
          );
        })}
      </select>
    </label>
    {(!studentPortalEnabled || !parentPortalEnabled) && (
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm leading-5 text-amber-900">
        Student or parent roles are unavailable while their portal is off. Change access in{" "}
        <Link className="font-semibold underline" href="/admin/settings">School settings</Link>.
      </p>
    )}
    {!roles.length && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Create a role before adding a user.</p>}
    {state.error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.error}</p>}
    {state.success && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.message}</p>}
    {state.setupUrl && <AccountSetupLink url={state.setupUrl}/>}
    <button disabled={pending || !roles.length} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50">
      {pending ? "Adding user…" : "Add user and create setup link"}
    </button>
  </form>;
}
