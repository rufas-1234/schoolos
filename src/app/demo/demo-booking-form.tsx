"use client";

import { DateInput } from "@/components/ui/date-input";
import { useActionState } from "react";
import { CalendarDays, Send } from "lucide-react";
import { submitDemoBooking } from "../contact/actions";

const fieldClass =
  "mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100";

export function DemoBookingForm() {
  const [state, formAction, pending] = useActionState(submitDemoBooking, {});

  return (
    <form
      action={formAction}
      className="space-y-5 rounded-[26px] border border-violet-100 bg-white p-5 shadow-[0_20px_60px_-45px_rgba(54,34,91,0.4)] sm:p-7"
    >
      <div>
        <span className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800">
          <CalendarDays size={14} aria-hidden="true" />
          Preferred demo details
        </span>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-slate-800">
          Your name
          <input name="name" autoComplete="name" required maxLength={120} className={fieldClass} />
        </label>
        <label className="block text-sm font-semibold text-slate-800">
          School name
          <input name="school" autoComplete="organization" required maxLength={160} className={fieldClass} />
        </label>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-slate-800">
          Email address
          <input name="email" type="email" autoComplete="email" required maxLength={320} className={fieldClass} />
        </label>
        <label className="block text-sm font-semibold text-slate-800">
          Phone (optional)
          <input name="phone" type="tel" autoComplete="tel" maxLength={40} className={fieldClass} />
        </label>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-slate-800">
          Preferred date
          <DateInput name="preferredDate"  required className={fieldClass} />
        </label>
        <label className="block text-sm font-semibold text-slate-800">
          Preferred time
          <select name="preferredTime" required defaultValue="" className={`${fieldClass} appearance-none`}>
            <option value="" disabled>Select a time window</option>
            <option value="morning">Morning</option>
            <option value="afternoon">Afternoon</option>
            <option value="flexible">I&apos;m flexible</option>
          </select>
        </label>
      </div>
      <label className="block text-sm font-semibold text-slate-800">
        What would you like to see?
        <textarea
          name="interests"
          maxLength={1000}
          rows={4}
          placeholder="For example: admissions, fees, academics, or staff management"
          className={`${fieldClass} h-auto py-3`}
        />
      </label>
      <p className="text-xs leading-5 text-slate-500">
        Please don&apos;t include passwords or sensitive student information.
      </p>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
      >
        {pending ? "Sending request..." : "Request a demo"} <Send size={15} aria-hidden="true" />
      </button>
      {state.error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-900">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-900">
          {state.success}
        </p>
      )}
    </form>
  );
}
