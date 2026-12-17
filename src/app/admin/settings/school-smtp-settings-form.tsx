"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveSchoolSmtpSettings, sendSchoolSmtpTestEmail } from "./school-smtp-actions";

type SettingsSummary = {
  host: string;
  port: number;
  username: string;
  fromName: string;
  fromEmail: string;
};

export function SchoolSmtpSettingsForm({
  schoolName,
  settings,
}: {
  schoolName: string;
  settings: SettingsSummary | null;
}) {
  const [state, action, pending] = useActionState(saveSchoolSmtpSettings, {});
  const [testState, testAction, testPending] = useActionState(sendSchoolSmtpTestEmail, {});

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">SMTP email delivery</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          Configure the mail server used for this school&apos;s fee emails. Credentials are encrypted before storage.
          Leave the password blank to keep the saved password.
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Your application host must have <code>SCHOOL_SMTP_ENCRYPTION_KEY</code> configured. Use port 465 for implicit TLS or 587 for STARTTLS.
        </p>
      </div>
      {state.error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{state.error}</p>}
      {state.success && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 size={17} /> SMTP settings saved.
        </p>
      )}
      <form action={action} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="SMTP host" name="host" placeholder="smtp.example.com" defaultValue={settings?.host ?? ""} required />
          <Field label="SMTP port" name="port" type="number" placeholder="587" defaultValue={String(settings?.port ?? 587)} required />
          <Field label="SMTP username" name="username" autoComplete="username" defaultValue={settings?.username ?? ""} required />
          <Field label="SMTP password" name="password" type="password" autoComplete="new-password" defaultValue="" maxLength={1024} required={!settings} />
          <Field label="Sender name" name="fromName" defaultValue={settings?.fromName ?? schoolName.slice(0, 160)} required />
          <Field label="Sender email" name="fromEmail" type="email" autoComplete="email" defaultValue={settings?.fromEmail ?? ""} required />
        </div>
        <Button disabled={pending} type="submit">
          {pending ? "Saving..." : "Save SMTP settings"}
        </Button>
      </form>

      {settings && (
        <form action={testAction} className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-end">
          <Field label="Send a test email to" name="testEmail" type="email" autoComplete="email" defaultValue="" required />
          <Button disabled={testPending} type="submit" variant="outline">
            {testPending ? "Sending..." : "Send test email"}
          </Button>
          {testState.error && <p role="alert" className="text-sm text-rose-700">{testState.error}</p>}
          {testState.success && <p role="status" className="text-sm text-emerald-700">Test email sent.</p>}
        </form>
      )}
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue,
  type = "text",
  placeholder,
  autoComplete,
  maxLength,
  required = false,
}: {
  label: string;
  name: string;
  defaultValue: string;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  maxLength?: number;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-slate-700">{label}</span>
      <input
        className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100"
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        max={type === "number" ? 65535 : undefined}
        maxLength={maxLength}
        min={type === "number" ? 1 : undefined}
        name={name}
        placeholder={placeholder}
        required={required}
        type={type}
      />
    </label>
  );
}
