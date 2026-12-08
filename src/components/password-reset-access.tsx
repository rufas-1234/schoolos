"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PasswordResetForm } from "@/components/password-reset-form";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { hasRecoveryAuthenticationMethod } from "@/lib/supabase/recovery-session";

type AccessState = "checking" | "ready" | "invalid" | "error";

export function PasswordResetAccess() {
  const [accessState, setAccessState] = useState<AccessState>("checking");

  useEffect(() => {
    let active = true;

    async function verifyRecoverySession() {
      try {
        const supabase = createSupabaseBrowserClient();
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) {
          if (active) setAccessState("error");
          return;
        }
        if (!sessionData.session) {
          if (active) setAccessState("invalid");
          return;
        }

        const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
        if (claimsError) {
          if (active) setAccessState("error");
          return;
        }

        if (active) {
          setAccessState(hasRecoveryAuthenticationMethod(claimsData?.claims?.amr) ? "ready" : "invalid");
        }
      } catch {
        if (active) setAccessState("error");
      }
    }

    void verifyRecoverySession();
    return () => {
      active = false;
    };
  }, []);

  if (accessState === "ready") return <PasswordResetForm />;

  if (accessState === "checking") {
    return <p role="status" className="mt-7 text-sm text-slate-600">Verifying your secure reset link...</p>;
  }

  return (
    <div className="mt-7 space-y-4">
      <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
        {accessState === "invalid"
          ? "This reset link is invalid or expired. Request a new link to continue."
          : "We could not verify this reset link. Request a new link and try again."}
      </p>
      <Link href="/forgot-password" className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800">
        Request a new reset link
      </Link>
      <p className="text-center text-sm">
        <Link href="/login" className="font-medium text-violet-700 underline underline-offset-4">Back to sign in</Link>
      </p>
    </div>
  );
}
