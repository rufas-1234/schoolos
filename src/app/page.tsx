import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  GraduationCap,
  HeartHandshake,
  Library,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { SchoolLoginCard } from "./login/school-login-card";
import { isMultiSchoolEnabled } from "@/lib/school-context-policy";

export const metadata: Metadata = {
  title: "SchoolOS | A better way to run your school",
  description:
    "Bring student records, academics, finance, staff, and everyday school operations together in one thoughtful workspace.",
};

const modules = [
  {
    icon: Users,
    title: "Students & admissions",
    href: "/guide#students",
    tone: "bg-orange-50 text-orange-700",
  },
  {
    icon: BookOpen,
    title: "Academics & attendance",
    href: "/guide#academics",
    tone: "bg-violet-50 text-violet-700",
  },
  {
    icon: GraduationCap,
    title: "Exams & reports",
    href: "/guide#exams",
    tone: "bg-sky-50 text-sky-700",
  },
  {
    icon: Wallet,
    title: "Fees & finance",
    href: "/guide#fees",
    tone: "bg-emerald-50 text-emerald-700",
  },
  {
    icon: HeartHandshake,
    title: "Staff & roles",
    href: "/guide#staff",
    tone: "bg-rose-50 text-rose-700",
  },
  {
    icon: Library,
    title: "Library & school services",
    href: "/guide#library",
    tone: "bg-amber-50 text-amber-700",
  },
];

export default function Home() {
  const configured = Boolean(process.env.DATABASE_URL?.trim());
  const canSignUp = configured && isMultiSchoolEnabled();

  return (
    <main className="overflow-hidden bg-[#fffdf9] text-slate-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[760px] bg-[radial-gradient(ellipse_at_68%_30%,rgba(233,222,255,0.72),transparent_42%),radial-gradient(ellipse_at_11%_12%,rgba(255,235,211,0.72),transparent_35%)]"
      />
      <div className="relative">
        <header className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-5 sm:px-8 lg:px-10">
          <Link href="/" aria-label="SchoolOS home" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#f38020] text-white shadow-[0_7px_18px_-8px_rgba(243,128,32,0.85)]">
              <GraduationCap size={23} />
            </span>
            <span className="text-[19px] font-extrabold tracking-[-0.06em] text-slate-950">SchoolOS</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-8 md:flex">
            <Link href="#platform" className="text-sm font-medium text-slate-600 transition hover:text-violet-800">Platform</Link>
            <Link href="#features" className="text-sm font-medium text-slate-600 transition hover:text-violet-800">Features</Link>
            <Link href="/guide" className="text-sm font-medium text-slate-600 transition hover:text-violet-800">User guide</Link>
          </nav>

          <Link
            href="#sign-in"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-950 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-800 sm:h-11 sm:px-5 sm:text-sm"
          >
            Sign in <ArrowUpRight size={15} />
          </Link>
        </header>

        <section
          id="platform"
          className="mx-auto grid max-w-[1440px] items-center gap-10 px-5 pb-16 pt-8 sm:px-8 sm:pb-20 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(430px,0.95fr)] lg:gap-14 lg:px-10 lg:pb-24 lg:pt-10 2xl:grid-cols-[minmax(0,1.05fr)_minmax(480px,0.95fr)] 2xl:gap-20"
        >
          <div className="relative z-10 mx-auto w-full max-w-[620px] lg:mx-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-100 bg-white/80 px-3.5 py-2 text-[11px] font-semibold text-violet-800 shadow-sm sm:text-xs">
              <span className="h-2 w-2 rounded-full bg-[#f38020]" />
              A more connected way to run school
            </div>
            <h1 className="!normal-case mt-7 max-w-[640px] text-[clamp(3rem,6.6vw,5.75rem)] font-semibold leading-[0.99] tracking-[-0.075em] text-slate-950">
              <span className="block">School life,</span>
              <span className="block text-violet-700">all in sync.</span>
            </h1>
            <p className="mt-6 max-w-[520px] text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              The people, learning, and everyday work of your school—brought together in one thoughtful workspace.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="#sign-in"
                className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-violet-700 px-6 text-sm font-semibold text-white shadow-[0_12px_30px_-14px_rgba(112,39,184,0.85)] transition hover:-translate-y-0.5 hover:bg-violet-800"
              >
                Sign in to SchoolOS <ArrowRight size={16} />
              </Link>
              <Link
                href="#features"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-slate-700 transition hover:bg-white"
              >
                See the features <ArrowDown size={15} />
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200/80 pt-5 text-xs font-medium text-slate-500 sm:mt-9">
              <span className="flex items-center gap-2"><ShieldCheck size={15} className="text-violet-700" /> Role-aware school access</span>
              <span className="hidden h-1 w-1 rounded-full bg-slate-300 sm:block" />
              <span>Designed for the whole school community</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[560px] lg:ml-auto">
            <div aria-hidden="true" className="absolute -inset-x-5 -inset-y-4 rounded-[40px] bg-gradient-to-br from-orange-100/70 via-violet-100/75 to-white" />
            <div aria-hidden="true" className="absolute -right-4 top-12 h-32 w-32 rounded-full bg-orange-200/60 blur-3xl" />
            <div aria-hidden="true" className="absolute -bottom-4 -left-4 h-32 w-32 rounded-full bg-violet-200/70 blur-3xl" />
            <div className="relative">
              <SchoolLoginCard configured={configured} canSignUp={canSignUp} />
            </div>
          </div>
        </section>

        <section aria-label="SchoolOS platform areas" className="border-y border-slate-200/80 bg-white/70">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-center gap-x-8 gap-y-3 px-5 py-6 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 sm:gap-x-12 sm:px-8 sm:py-7 sm:text-xs lg:px-10">
            <span className="text-slate-400">One connected workspace</span>
            <span>Students</span><span>Academics</span><span>Finance</span><span>Staff</span><span>School life</span>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-[1240px] px-5 py-14 sm:px-8 sm:py-20 lg:px-10">
          <div className="mx-auto max-w-[680px] text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-orange-700">Made for the whole picture</span>
            <h2 className="!normal-case mt-4 text-3xl font-semibold tracking-[-0.055em] text-slate-950 sm:text-5xl">
              Less switching. More school.
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-600 sm:text-base">
              Jump straight to the part of SchoolOS you want to explore.
            </p>
          </div>

          <div className="mt-7 grid gap-2.5 sm:grid-cols-2 lg:mt-9 lg:grid-cols-3">
            {modules.map(({ icon: Icon, title, href, tone }) => (
              <Link
                key={title}
                href={href}
                aria-label={`Explore ${title} in the SchoolOS user guide`}
                className="group flex min-h-[72px] items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-[0_8px_30px_-25px_rgba(26,22,44,0.26)] transition hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-[0_16px_34px_-25px_rgba(72,49,121,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 sm:px-5"
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                  <Icon size={22} strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900">{title}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">Explore the guide</span>
                </span>
                <ArrowUpRight size={17} className="shrink-0 text-slate-400 transition group-hover:text-violet-700" />
              </Link>
            ))}
          </div>
        </section>

        <section className="px-5 pb-20 sm:px-8 sm:pb-28 lg:px-10">
          <div className="relative mx-auto grid max-w-[1240px] overflow-hidden rounded-[32px] border border-violet-100/80 bg-gradient-to-br from-[#fff5e9] via-[#f5efff] to-[#fffdf9] px-7 py-12 text-slate-950 shadow-[0_30px_90px_-60px_rgba(112,39,184,0.35)] sm:px-12 sm:py-16 lg:grid-cols-[1fr_0.85fr] lg:items-center lg:gap-16 lg:px-16 lg:py-20">
            <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-32 h-96 w-96 rounded-full border border-violet-200/50" />
            <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-12 h-64 w-64 rounded-full border border-orange-200/50" />
            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full border border-violet-100 bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-violet-800">
                <Sparkles size={13} className="text-orange-600" /> One school. One shared view.
              </span>
              <h2 className="!normal-case mt-6 max-w-xl text-3xl font-semibold leading-tight tracking-[-0.05em] text-slate-950 sm:text-5xl">
                Built around the real rhythm of school life.
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-7 text-slate-600 sm:text-base">
                From the first student record to the end-of-term report, SchoolOS helps each part of your school stay in step.
              </p>
              <Link href="/guide" className="mt-7 inline-flex h-11 items-center gap-2 rounded-full bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800">
                See what SchoolOS can do <ArrowRight size={15} />
              </Link>
            </div>

            <div className="relative mt-10 grid gap-3 lg:mt-0">
              {[
                ["01", "Enroll & organize", "Student and staff records that stay connected."],
                ["02", "Teach & assess", "Classes, examinations, marks, and reports."],
                ["03", "Manage & communicate", "Finance, attendance, events, and school life."],
              ].map(([number, title, description]) => (
                <div key={number} className="flex items-start gap-4 rounded-2xl border border-violet-100 bg-white/80 p-4 shadow-sm sm:p-5">
                  <span className="pt-0.5 text-xs font-bold tracking-wider text-orange-700">{number}</span>
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{title}</span>
                    <span className="mt-1 block text-xs leading-5 text-slate-600">{description}</span>
                  </span>
                  <ArrowRight size={16} className="ml-auto mt-0.5 shrink-0 text-violet-600" />
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="px-5 pb-20 sm:px-8 sm:pb-28 lg:px-10">
          <div className="mx-auto flex max-w-[1240px] flex-col items-start justify-between gap-6 rounded-[28px] border border-orange-100 bg-[#fff5e9] px-7 py-9 sm:flex-row sm:items-center sm:px-10 sm:py-10">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-800">Your school, in sync</p>
              <h2 className="!normal-case mt-2 text-2xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-3xl">Ready for a clearer school day?</h2>
              <p className="mt-2 text-sm text-slate-600">Sign in to pick up where your school team left off.</p>
            </div>
            <Link href="#sign-in" className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-[#f38020] px-6 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-orange-700">
              Go to your workspace <ArrowRight size={16} />
            </Link>
          </div>
        </section>

        <footer className="border-t border-slate-200/80 bg-white">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-5 px-5 py-7 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
            <Link href="/" className="flex items-center gap-2 text-sm font-bold tracking-tight text-slate-800">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#f38020] text-white"><GraduationCap size={16} /></span>
              SchoolOS
            </Link>
            <p className="text-xs text-slate-500">A thoughtful workspace for the work of school.</p>
            <div className="flex items-center gap-5 text-xs font-semibold text-slate-600">
              <Link href="/guide" className="transition hover:text-violet-800">User guide</Link>
              <Link href="#sign-in" className="transition hover:text-violet-800">Sign in</Link>
            </div>
          </div>
        </footer>
      </div>
    </main>
  );
}
