import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, GraduationCap, LockKeyhole } from "lucide-react";
import { LoginForm } from "./login-form";

export function SchoolLoginCard({
  id = "sign-in",
  configured,
  canSignUp,
}: {
  id?: string;
  configured: boolean;
  canSignUp: boolean;
}) {
  return (
    <section
      id={id}
      aria-labelledby="school-login-title"
      className="scroll-mt-24 rounded-[28px] border border-violet-100/90 bg-white/95 p-5 shadow-[0_30px_90px_-42px_rgba(80,51,129,0.34)] backdrop-blur-xl sm:rounded-[32px] sm:p-8 lg:p-9"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#f38020] text-white shadow-sm">
            <GraduationCap size={22} />
          </span>
          <span className="text-sm font-bold tracking-tight text-slate-950">Kamlytics SchoolOS</span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-100 bg-violet-50/80 px-2.5 py-1.5 text-[10px] font-semibold text-violet-800 sm:text-[11px]">
          <LockKeyhole size={12} />
          Secure school access
        </span>
      </div>

      <div className="mt-6 sm:mt-7">
        <p className="text-[10px] font-bold uppercase tracking-[0.19em] text-orange-700">Your school workspace</p>
        <h2 id="school-login-title" className="!normal-case mt-2 text-2xl font-semibold tracking-[-0.05em] text-slate-950 sm:text-3xl">
          Welcome back.
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Sign in with the account details provided by your school.
        </p>
      </div>

      {!configured && (
        <div role="alert" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
          Database setup is required before sign-in. Follow the local setup instructions in the project&apos;s README.md.
        </div>
      )}

      <Suspense fallback={<div className="mt-6 h-56 animate-pulse rounded-xl bg-slate-50" />}>
        <LoginForm />
      </Suspense>

      <div className="mt-6 flex flex-col gap-3 border-t border-slate-100 pt-5 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
        <Link href="/guide" className="text-sm font-medium text-violet-700 underline decoration-violet-200 underline-offset-4 transition hover:text-violet-900">
          Read the user guide
        </Link>
        {canSignUp && (
          <Link href="/signup" className="inline-flex items-center justify-center gap-1 text-sm font-semibold text-slate-700 transition hover:text-violet-800">
            Create a school workspace <ArrowUpRight size={14} />
          </Link>
        )}
      </div>
    </section>
  );
}
