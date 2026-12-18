"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyRound, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSignedInWorkspacePath } from "./actions";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [redirectTo, setRedirectTo] = useState("");
  const [pending, setPending] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const identifierInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!redirectTo) return;
    router.replace(redirectTo);
  }, [redirectTo, router]);

  async function finishSignIn() {
    try {
      const destination = await getSignedInWorkspacePath();
      setSuccess("Sign in successful. Opening your account…");
      setRedirectTo(destination);
    } catch {
      setSuccess("");
      setError("Sign in succeeded, but your account could not be opened. Try signing in again or contact your school administrator.");
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    setSuccess("");
    setRedirectTo("");

    try {
      const response = await fetch("/api/auth/identifier/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: String(formData.get("identifier") ?? ""),
          password: String(formData.get("password") ?? ""),
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      const result = payload && typeof payload === "object" && !Array.isArray(payload)
        ? payload as { success?: unknown; message?: unknown; error?: unknown }
        : {};
      if (!response.ok) {
        const message = typeof result.message === "string"
          ? result.message
          : typeof result.error === "string"
            ? result.error
            : "Sign-in failed. Check your credentials and try again.";
        setError(message);
        return;
      }
      if (result.success !== true) {
        setError("Sign-in could not be completed. Check your credentials and try again.");
        return;
      }
      await finishSignIn();
    } catch {
      setError("Sign-in failed. Check your connection and details, then try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleGoogleSignIn() {
    if (!identifier.trim()) {
      setError("Enter your school account email in the first field below to continue with Google.");
      identifierInput.current?.focus();
      return;
    }

    setPending(true);
    setError("");
    setSuccess("");
    setRedirectTo("");

    try {
      const response = await fetch("/api/auth/google/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: identifier }),
      });
      const payload: unknown = await response.json().catch(() => null);
      const result = payload && typeof payload === "object" && !Array.isArray(payload)
        ? payload as { url?: unknown; error?: unknown }
        : {};
      if (!response.ok || typeof result.url !== "string") {
        setError(typeof result.error === "string"
          ? result.error
          : "Google sign-in could not be started. Check the email and try again.");
        return;
      }

      window.location.assign(result.url);
    } catch {
      setError("Google sign-in failed to start. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  const reason = searchParams.get("reason");

  return (
    <div className="mt-8 space-y-5" aria-describedby={error ? "login-error" : undefined}>
      {reason === "account-disabled" && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          This account is inactive. Contact your school administrator.
        </p>
      )}
      {reason === "family-portal-disabled" && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          Your student or parent portal is disabled by the school administrator. Contact them to restore access.
        </p>
      )}
      {reason === "reset-link-expired" && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          That password reset link is invalid or expired. Request a new one and try again.
        </p>
      )}
      {reason === "workspace-unavailable" && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Your password was updated, but your workspace could not be opened automatically. Sign in with your new password to continue.
        </p>
      )}
      {reason === "first-login-setup-incomplete" && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Your password was changed, but account setup did not finish. Sign in with your new password to continue setup.
        </p>
      )}
      {reason === "oauth-failed" && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          Google sign-in could not be completed. Try again or sign in with your password.
        </p>
      )}
      {reason === "account-not-found" && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          This Google account is not linked to an active school account. Use your school account email or contact your administrator.
        </p>
      )}
      {error && (
        <p id="login-error" role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {success}
        </p>
      )}

      <Button
        className="h-12 w-full rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        disabled={pending || Boolean(redirectTo)}
        onClick={handleGoogleSignIn}
        type="button"
        variant="outline"
      >
        <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" transform="translate(0 4)" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.72 7.18l7.71 5.98c4.5-4.16 7.05-10.3 7.05-17.63Z" />
          <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19Z" transform="translate(0 4)" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.82l-7.71-5.98c-2.14 1.43-4.88 2.28-8.19 2.28-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" transform="translate(0 -4)" />
        </svg>
        {pending ? "Connecting to Google..." : "Continue with Google"}
      </Button>
      <p className="text-center text-xs text-slate-500">
        Enter your school account email in the first field below before continuing with Google.
      </p>

      <div className="relative py-1">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-slate-200" />
        </div>
        <p className="relative mx-auto w-fit bg-white px-3 text-xs text-slate-500">or use your password</p>
      </div>

      <form onSubmit={handlePasswordSubmit} className="space-y-5">
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-slate-700">Email, phone number, admission number, or staff number</span>
          <span className="relative block">
            <KeyRound size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              autoComplete="username"
              className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-base outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100 lg:text-sm"
              id="login-identifier"
              name="identifier"
              onChange={(event) => setIdentifier(event.currentTarget.value)}
              placeholder="Enter your school login ID"
              required
              ref={identifierInput}
              type="text"
            />
          </span>
        </label>
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-slate-700">Password</span>
          <span className="relative block">
            <LockKeyhole size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              autoComplete="current-password"
              className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-base outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100 lg:text-sm"
              name="password"
              placeholder="Enter your password"
              required
              type="password"
            />
          </span>
        </label>
        <Button className="h-12 w-full rounded-xl" disabled={pending || Boolean(redirectTo)} type="submit">
          {pending ? "Signing in..." : redirectTo ? "Opening your account..." : "Sign in with password"}
        </Button>
      </form>

      <p className="text-center text-sm">
        <Link href="/forgot-password" className="font-medium text-violet-700 underline underline-offset-4">
          Forgot password?
        </Link>
      </p>

    </div>
  );
}
