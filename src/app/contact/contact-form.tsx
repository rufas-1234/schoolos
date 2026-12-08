"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { submitContactInquiry } from "./actions";

const fieldClass =
  "mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100";

type ContactFormState = { error?: string; success?: string };
const initialState: ContactFormState = {};

export function ContactForm({
  defaultTopic,
}: {
  defaultTopic?: string;
}) {
  const [state, formAction, pending] = useActionState(
    submitContactInquiry,
    initialState,
  );

  return (
    <form
      action={formAction}
      className="space-y-5 rounded-[26px] border border-violet-100 bg-white p-5 shadow-[0_20px_60px_-45px_rgba(54,34,91,0.4)] sm:p-7"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-slate-800">
          Your name
          <input
            name="name"
            autoComplete="name"
            required
            maxLength={120}
            className={fieldClass}
          />
        </label>
        <label className="block text-sm font-semibold text-slate-800">
          School name
          <input
            name="school"
            autoComplete="organization"
            required
            maxLength={160}
            className={fieldClass}
          />
        </label>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-slate-800">
          Email address
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={320}
            className={fieldClass}
          />
        </label>
        <label className="block text-sm font-semibold text-slate-800">
          How can we help?
          <select
            name="topic"
            required
            defaultValue={defaultTopic ?? "Book a demo"}
            className={`${fieldClass} appearance-none`}
          >
            <option value="Book a demo">Book a demo</option>
            <option value="Plan recommendation">Help choosing a plan</option>
            <option value="School onboarding">School onboarding</option>
            <option value="Other question">Something else</option>
            <option value="Report an issue or security concern">
              Report an issue or security concern
            </option>
          </select>
        </label>
      </div>
      <label className="block text-sm font-semibold text-slate-800">
        Message
        <textarea
          name="message"
          required
          minLength={10}
          maxLength={2000}
          rows={5}
          className={`${fieldClass} h-auto py-3`}
        />
      </label>
      <p className="text-xs leading-5 text-slate-500">
        Please don&apos;t include passwords or sensitive student information.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
        >
          {pending ? "Sending..." : "Send inquiry"} <Send size={15} />
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm font-medium text-rose-700">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-sm font-medium text-emerald-800">
          {state.success}
        </p>
      )}
    </form>
  );
}
