"use client";

import { useActionState } from "react";
import { Check } from "lucide-react";
import { saveSidebarAppearance, type ToolsActionState } from "./actions";
import { sidebarColorOptions, type SidebarColor } from "@/lib/sidebar-appearance";

const initialState: ToolsActionState = {};

export function SidebarAppearanceForm({ sidebarColor }: { sidebarColor: SidebarColor }) {
  const [state, formAction, pending] = useActionState(saveSidebarAppearance, initialState);

  return (
    <form action={formAction} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-slate-900">Sidebar color</legend>
        <p className="text-sm text-slate-600">
          This changes the admin sidebar and module navigation for everyone in this school. Choose No color for a plain white sidebar.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sidebarColorOptions.map((option) => (
            <label key={option.value} className="group relative cursor-pointer">
              <input
                type="radio"
                name="sidebarColor"
                value={option.value}
                defaultChecked={sidebarColor === option.value}
                className="peer sr-only"
              />
              <span className="flex min-h-[76px] items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 pr-10 transition group-hover:border-slate-300 peer-checked:border-blue-500 peer-checked:ring-2 peer-checked:ring-blue-100 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-blue-500">
                <span
                  aria-hidden="true"
                  className="size-10 shrink-0 rounded-lg border border-slate-200 shadow-inner"
                  style={{ backgroundColor: option.swatch }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900">{option.label}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{option.description}</span>
                </span>
              </span>
              <Check
                aria-hidden="true"
                size={17}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-blue-700 opacity-0 peer-checked:opacity-100"
              />
            </label>
          ))}
        </div>
      </fieldset>

      {state.error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{state.error}</p>}
      {state.success && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.success}</p>}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-10 items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save sidebar appearance"}
      </button>
    </form>
  );
}
