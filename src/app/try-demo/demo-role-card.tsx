"use client";

import { useActionState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { enterPublicDemo, type PublicDemoActionState } from "./actions";

export function DemoRoleCard({ role }: {
  role: { key: string; label: string; description: string };
}) {
  const [state, action, pending] = useActionState<PublicDemoActionState, FormData>(enterPublicDemo, {});
  return (
    <form action={action} className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-violet-300 hover:shadow-md sm:p-6">
      <input type="hidden" name="role" value={role.key} />
      <h2 className="text-lg font-semibold text-slate-950">{role.label}</h2>
      <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{role.description}</p>
      {state.error && <p role="alert" className="mt-3 text-sm text-rose-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:cursor-wait disabled:opacity-70">
        {pending ? <><LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> Opening workspace…</> : <>Continue as {role.label} <ArrowRight size={16} aria-hidden="true" /></>}
      </button>
    </form>
  );
}
