"use client";

import { useActionState } from "react";
import { SearchableSelect } from "@/components/searchable-select";
import { assignTransportDriver, type TransportActionState } from "./actions";

export function DriverAssignmentForm({
  routes,
  drivers,
}: {
  routes: { id: number; label: string }[];
  drivers: { id: number; label: string }[];
}) {
  const [state, action, pending] = useActionState<TransportActionState, FormData>(assignTransportDriver, {});

  return (
    <form action={action} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <SearchableSelect label="Route" name="routeId" required options={routes.map((route) => ({ value: String(route.id), label: route.label }))} placeholder="Search routes..." inputClassName="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" />
      <SearchableSelect label="Driver" name="driverId" options={[{ value: "", label: "Unassigned" }, ...drivers.map((driver) => ({ value: String(driver.id), label: driver.label }))]} placeholder="Search drivers..." inputClassName="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" />
      <button disabled={pending || routes.length === 0} className="h-11 rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white disabled:opacity-50">
        {pending ? "Saving…" : "Assign driver"}
      </button>
      {state.error && <p role="alert" className="text-sm text-rose-700 sm:col-span-3">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-700 sm:col-span-3">{state.success}</p>}
    </form>
  );
}
