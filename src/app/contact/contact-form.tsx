"use client";

import { useState, type FormEvent } from "react";
import { ArrowUpRight, Mail } from "lucide-react";

const fieldClass =
  "mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100";

export function ContactForm({
  contactEmail,
  defaultTopic,
}: {
  contactEmail: string;
  defaultTopic?: string;
}) {
  const [draftReady, setDraftReady] = useState(false);

  function prepareEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const school = String(formData.get("school") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const topic = String(formData.get("topic") ?? "").trim();
    const message = String(formData.get("message") ?? "").trim();
    const subject = `${topic} — Kamlytics SchoolOS`;
    const body = [
      `Name: ${name}`,
      `School: ${school}`,
      `Reply to: ${email}`,
      "",
      message,
    ].join("\n");
    const query = new URLSearchParams({ subject, body });

    window.location.href = `mailto:${contactEmail}?${query.toString()}`;
    setDraftReady(true);
  }

  return (
    <form
      onSubmit={prepareEmail}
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-xs text-slate-500">
          <Mail size={14} />
          This opens your email app so you can review and send your message.
        </p>
        <button
          type="submit"
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
        >
          Prepare email <ArrowUpRight size={15} />
        </button>
      </div>
      {draftReady && (
        <p role="status" className="text-sm font-medium text-emerald-800">
          Your email app should open with the message ready. Send it there to
          reach Kamlytics SchoolOS.
        </p>
      )}
    </form>
  );
}
