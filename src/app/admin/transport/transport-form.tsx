"use client";

import { useActionState, useState } from "react";
import { PhoneNumberInput } from "@/components/phone-number-input";
import { SearchableSelect } from "@/components/searchable-select";
import { createTransportRecord, type TransportActionState } from "./actions";

export type TransportField = { name: string; label: string; options?: { value: string; label: string }[]; type?: "text" | "number" | "time"; required?: boolean; placeholder?: string; defaultValue?: string };

export type TransportStaffOption = { id: number; name: string; phone: string | null };

const fieldInputClass = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100";

export function TransportRecordForm({ kind, fields, staffRecords = [] }: { kind: string; fields: TransportField[]; staffRecords?: TransportStaffOption[] }) {
  const [state, action, pending] = useActionState<TransportActionState, FormData>(createTransportRecord, {});
  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [driverName, setDriverName] = useState("");
  const staffField = fields.find((field) => field.name === "staffId");
  const phoneField = fields.find((field) => field.name === "phone");
  return <form action={action} className="space-y-4">
    <input type="hidden" name="kind" value={kind} />
    <div className="grid gap-4 sm:grid-cols-2">
      {kind === "driver" && staffField && <SearchableSelect
        label="Staff directory (optional)"
        name="staffId"
        options={staffField.options ?? []}
        placeholder="Search staff, or leave blank to add a driver"
        inputClassName={fieldInputClass}
        onValueChange={(value) => {
          setSelectedStaffId(value);
          const staff = staffRecords.find((record) => String(record.id) === value);
          if (staff) setDriverName(staff.name);
        }}
      />}
      {fields.filter((field) => !(kind === "driver" && field.name === "staffId")).map((field) => <div key={field.name} className="space-y-1.5 text-sm font-medium text-slate-700">
        {kind === "driver" && field.name === "name" ? <label className="block space-y-1.5">{field.label}<input name={field.name} type="text" required value={driverName} onChange={(event) => setDriverName(event.target.value)} maxLength={160} className={fieldInputClass} /></label>
        : kind === "driver" && field.name === "phone" ? <label className="block space-y-1.5">{field.label}<PhoneNumberInput key={selectedStaffId || "standalone-driver"} name={field.name} defaultValue={staffRecords.find((record) => String(record.id) === selectedStaffId)?.phone ?? ""} required className={fieldInputClass} /></label>
        : field.options ? <SearchableSelect label={field.label} name={field.name} options={field.options} defaultValue={field.defaultValue} placeholder={field.placeholder ?? "Search or choose..."} required={field.required !== false} inputClassName={fieldInputClass} />
        : <label className="block space-y-1.5">{field.label}
          {field.name === "phone" ? <PhoneNumberInput name={field.name} required={field.required !== false} className={fieldInputClass} />
            : <input name={field.name} type={field.type ?? "text"} required={field.required !== false} defaultValue={field.defaultValue} min={field.type === "number" ? "1" : undefined} step={field.name === "amount" ? "0.01" : undefined} maxLength={field.type ? undefined : 500} placeholder={field.placeholder} className={fieldInputClass} />}
        </label>}
      </div>)}
    </div>
    {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
    {state.success && <p role="status" className="text-sm text-emerald-700">{state.success}</p>}
    <button disabled={pending} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{pending ? "Saving..." : "Save"}</button>
  </form>;
}
