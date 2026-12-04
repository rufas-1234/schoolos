import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BookOpen, GraduationCap, ShieldCheck, Users, Wallet } from "lucide-react";
import { SchoolLoginCard } from "./school-login-card";
import { isMultiSchoolEnabled } from "@/lib/school-context-policy";

export const metadata: Metadata = {
  title: "Sign in | SchoolOS",
  description: "Sign in to your SchoolOS school workspace.",
};

const workspaceAreas = [
  { icon: Users, label: "People & records", tone: "bg-orange-50 text-orange-700" },
  { icon: BookOpen, label: "Academics & reports", tone: "bg-violet-50 text-violet-700" },
  { icon: Wallet, label: "Fees & finance", tone: "bg-amber-50 text-amber-700" },
];

export default function LoginPage() {
  const configured = Boolean(process.env.DATABASE_URL?.trim());
  const canSignUp = configured && isMultiSchoolEnabled();

  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#fffdf9] text-slate-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[760px] bg-[radial-gradient(ellipse_at_68%_30%,rgba(233,222,255,0.72),transparent_42%),radial-gradient(ellipse_at_11%_12%,rgba(255,235,211,0.72),transparent_35%)]"
      />
      <div className="relative mx-auto flex min-h-dvh max-w-[1440px] flex-col px-5 sm:px-8 lg:px-10">
        <header className="flex items-center justify-between gap-4 py-5 sm:py-6">
          <Link href="/" aria-label="SchoolOS home" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#f38020] text-white shadow-[0_7px_18px_-8px_rgba(243,128,32,0.85)]">
              <GraduationCap size={23} />
            </span>
            <span className="text-[19px] font-extrabold tracking-[-0.06em] text-slate-950">SchoolOS</span>
          </Link>
          <Link href="/" className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-white hover:text-violet-800">
            <ArrowLeft size={15} />
            <span className="hidden sm:inline">Back to SchoolOS</span>
            <span className="sm:hidden">Home</span>
          </Link>
        </header>

        <div className="grid flex-1 items-center gap-8 pb-10 pt-3 sm:pb-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(430px,0.95fr)] lg:gap-14 lg:py-10 2xl:gap-20">
          <section className="order-2 mx-auto w-full max-w-[610px] pb-2 lg:order-1 lg:mx-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-100 bg-white/80 px-3.5 py-2 text-[11px] font-semibold text-violet-800 shadow-sm sm:text-xs">
              <span className="h-2 w-2 rounded-full bg-[#f38020]" />
              One connected school
            </div>
            <h1 className="!normal-case mt-6 text-[clamp(2.8rem,5.3vw,5.25rem)] font-semibold leading-[1.02] tracking-[-0.07em] text-slate-950">
              <span className="block">Your school,</span>
              <span className="block text-violet-700">in clear view.</span>
            </h1>
            <p className="mt-5 max-w-[520px] text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              One thoughtful workspace for the people, learning, and everyday work that keep your school moving.
            </p>

            <div className="mt-8 grid gap-2.5 sm:grid-cols-3 lg:max-w-[590px]">
              {workspaceAreas.map(({ icon: Icon, label, tone }) => (
                <div key={label} className="flex items-center gap-2.5 rounded-2xl border border-white/80 bg-white/75 px-3 py-3 shadow-sm sm:flex-col sm:items-start sm:gap-3 sm:p-4">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                    <Icon size={18} />
                  </span>
                  <span className="text-xs font-semibold text-slate-700 sm:text-[11px]">{label}</span>
                </div>
              ))}
            </div>

            <div className="mt-8 flex items-center gap-2 border-t border-slate-200/80 pt-5 text-xs font-medium text-slate-500">
              <ShieldCheck size={16} className="text-violet-700" />
              Secure, role-aware access for your school community
            </div>
          </section>

          <div className="order-1 mx-auto w-full max-w-[560px] lg:order-2 lg:ml-auto">
            <SchoolLoginCard configured={configured} canSignUp={canSignUp} id="login-panel" />
          </div>
        </div>

        <footer className="flex flex-col gap-2 border-t border-slate-200/80 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>SchoolOS · A thoughtful workspace for the work of school.</span>
          <Link href="/guide" className="font-semibold text-violet-700 underline decoration-violet-200 underline-offset-4 hover:text-violet-900">
            Visit the user guide
          </Link>
        </footer>
      </div>
    </main>
  );
}
