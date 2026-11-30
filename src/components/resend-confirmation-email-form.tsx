"use client";

import { useState, type FormEvent } from "react";

export function ResendConfirmationEmailForm({
  defaultEmail = "",
  className = "",
}: {
  defaultEmail?: string;
  className?: string;
}) {
  const [email, setEmail] = useState(defaultEmail);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/auth/resend-confirmation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json() as { message?: string; error?: string };
      if (!response.ok) setError(result.error ?? "We couldn't resend the confirmation email.");
      else setMessage(result.message ?? "Check your inbox for a confirmation link.");
    } catch {
      setError("We couldn't resend the confirmation email. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className={`space-y-3 ${className}`}>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Administrator email
        <input type="email" required maxLength={320} autoComplete="email" value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-100" />
      </label>
      {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <button type="submit" disabled={pending}
        className="rounded-xl border border-violet-200 px-4 py-2.5 text-sm font-semibold text-violet-800 hover:bg-violet-50 disabled:opacity-60">
        {pending ? "Sending…" : "Resend confirmation email"}
      </button>
    </form>
  );
}
