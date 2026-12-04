import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  Library,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";

export const metadata: Metadata = {
  title: "SchoolOS | A better way to run your school",
  description:
    "Bring student records, academics, finance, staff, and everyday school operations together in one thoughtful workspace.",
};

const modules = [
  {
    icon: Users,
    title: "People, in one place",
    description:
      "Keep student and staff records connected to the classes, roles, and school work they belong to.",
    tone: "bg-orange-50 text-orange-700",
  },
  {
    icon: BookOpen,
    title: "Academics made clearer",
    description:
      "Organize subjects, examinations, marks, and reports without losing sight of each learner.",
    tone: "bg-violet-50 text-violet-700",
  },
  {
    icon: Wallet,
    title: "Finance you can follow",
    description:
      "Bring fees, receipts, budgets, and account activity into a more organized daily workflow.",
    tone: "bg-emerald-50 text-emerald-700",
  },
  {
    icon: CalendarDays,
    title: "School life, coordinated",
    description:
      "Keep attendance, events, routines, and important dates visible to the people who need them.",
    tone: "bg-sky-50 text-sky-700",
  },
  {
    icon: HeartHandshake,
    title: "A connected school team",
    description:
      "Give administrators, teachers, families, and learners access that fits their role.",
    tone: "bg-rose-50 text-rose-700",
  },
  {
    icon: Library,
    title: "Room to grow",
    description:
      "Support the wider school with tools for clubs, library, transport, boarding, and more.",
    tone: "bg-amber-50 text-amber-700",
  },
];

const bars = [34, 52, 43, 69, 57, 78, 64, 88, 72, 94, 76, 100];
const previewNavigation = [
  { label: "Students", icon: Users },
  { label: "Academics", icon: BookOpen },
  { label: "Finance", icon: Wallet },
  { label: "Library", icon: Library },
];

function ProductPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[650px]">
      <div className="absolute -right-7 top-16 hidden h-36 w-36 rounded-full bg-orange-300/50 blur-3xl sm:block" />
      <div className="absolute -bottom-8 -left-7 hidden h-40 w-40 rounded-full bg-violet-400/40 blur-3xl sm:block" />
      <div className="relative rounded-[30px] border border-white/80 bg-[#eee8ff] p-3 shadow-[0_35px_90px_-40px_rgba(80,51,129,0.55)] sm:p-5">
        <div className="overflow-hidden rounded-[21px] border border-slate-200/80 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f38020] text-white">
                <GraduationCap size={19} />
              </span>
              <span className="text-sm font-bold tracking-tight text-slate-900">SchoolOS</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-violet-100 bg-violet-50 px-2.5 py-1 text-[10px] font-semibold text-violet-700">
                Workspace preview
              </span>
              <span className="hidden h-8 w-8 items-center justify-center rounded-full bg-orange-100 text-xs font-bold text-orange-800 sm:flex">
                AM
              </span>
            </div>
          </div>

          <div className="grid min-h-[350px] grid-cols-[48px_1fr] sm:grid-cols-[145px_1fr]">
            <aside className="border-r border-slate-100 bg-[#fcfbfe] p-2 sm:p-3">
              <p className="hidden px-2 pb-3 pt-1 text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400 sm:block">
                Workspace
              </p>
              <div className="space-y-1">
                <div className="flex items-center justify-center gap-2 rounded-lg bg-violet-50 px-2 py-2 text-violet-700 sm:justify-start">
                  <LayoutDashboard size={15} />
                  <span className="hidden text-[11px] font-semibold sm:block">Overview</span>
                </div>
                {previewNavigation.map(({ label, icon: Icon }) => (
                  <div
                    key={label}
                    className="flex items-center justify-center gap-2 rounded-lg px-2 py-2 text-slate-400 sm:justify-start"
                  >
                    <Icon size={15} />
                    <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                      {label}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-8 hidden rounded-xl bg-orange-50 p-3 sm:block">
                <Sparkles size={15} className="text-orange-600" />
                <p className="mt-2 text-[10px] font-semibold text-slate-800">One calmer school day</p>
                <p className="mt-1 text-[9px] leading-4 text-slate-500">
                  Your school&apos;s work, connected.
                </p>
              </div>
            </aside>

            <div className="min-w-0 bg-white p-3 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[9px] font-medium text-slate-400">MONDAY, 12 MAY</p>
                  <h2 className="mt-1 text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                    Good morning, Amina
                  </h2>
                  <p className="mt-1 text-[10px] text-slate-500">Here&apos;s your school at a glance.</p>
                </div>
                <span className="rounded-lg border border-slate-200 px-2 py-1 text-[9px] font-medium text-slate-500">
                  Term 2
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3">
                <div className="rounded-xl border border-slate-100 bg-[#fcfbfe] p-2.5 sm:p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-medium text-slate-500 sm:text-[10px]">Students</span>
                    <Users size={13} className="text-violet-500" />
                  </div>
                  <p className="mt-2 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">1,248</p>
                  <p className="mt-0.5 text-[9px] text-emerald-700">Across 32 classes</p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-[#fcfbfe] p-2.5 sm:p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-medium text-slate-500 sm:text-[10px]">Attendance</span>
                    <Check size={13} className="text-emerald-600" />
                  </div>
                  <p className="mt-2 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">94.2%</p>
                  <p className="mt-0.5 text-[9px] text-slate-500">Today&apos;s register</p>
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-slate-100 p-3 sm:mt-4 sm:p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-semibold text-slate-800">School overview</p>
                    <p className="mt-0.5 text-[9px] text-slate-400">A sample workspace view</p>
                  </div>
                  <span className="flex items-center gap-1 text-[9px] font-semibold text-emerald-700">
                    <ArrowUpRight size={12} /> In view
                  </span>
                </div>
                <div className="mt-3 flex h-[82px] items-end gap-1.5 border-b border-slate-100 pb-1 sm:h-[96px] sm:gap-2">
                  {bars.map((height, index) => (
                    <div
                      key={index}
                      className={`flex-1 rounded-t-[3px] ${index === 9 ? "bg-orange-400" : "bg-violet-200"}`}
                      style={{ height: `${height}%` }}
                    />
                  ))}
                </div>
                <div className="mt-1.5 flex justify-between text-[8px] text-slate-400">
                  <span>Week 1</span>
                  <span>Week 6</span>
                  <span>Week 12</span>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between rounded-xl bg-[#f7f4ff] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-violet-600">
                    <CalendarDays size={14} />
                  </span>
                  <div>
                    <p className="text-[9px] font-semibold text-slate-800">Science fair</p>
                    <p className="text-[8px] text-slate-500">Friday · School hall</p>
                  </div>
                </div>
                <ArrowRight size={14} className="text-violet-500" />
              </div>
            </div>
          </div>
        </div>
        <div className="absolute -bottom-4 right-3 flex items-center gap-2 rounded-2xl border border-white/80 bg-white px-3 py-2.5 shadow-[0_14px_40px_-18px_rgba(38,25,61,0.5)] sm:-right-5 sm:bottom-8 sm:px-4 sm:py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <ShieldCheck size={17} />
          </span>
          <span>
            <span className="block text-[10px] font-bold text-slate-900">The right view for every role</span>
            <span className="mt-0.5 block text-[9px] text-slate-500">School-wide, not one-size-fits-all</span>
          </span>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <main className="overflow-hidden bg-[#fffdf9] text-slate-950">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[760px] bg-[radial-gradient(ellipse_at_68%_30%,rgba(233,222,255,0.72),transparent_42%),radial-gradient(ellipse_at_11%_12%,rgba(255,235,211,0.72),transparent_35%)]" />
      <div className="relative">
        <header className="mx-auto flex max-w-[1240px] items-center justify-between px-5 py-5 sm:px-8 lg:px-10">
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

          <div className="flex items-center gap-3">
            <Link href="/login" className="hidden px-3 py-2 text-sm font-semibold text-slate-700 transition hover:text-violet-800 sm:inline-flex">
              Sign in
            </Link>
            <Link
              href="/login"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-950 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-800 sm:h-11 sm:px-5 sm:text-sm"
            >
              Open your workspace <ArrowUpRight size={15} />
            </Link>
          </div>
        </header>

        <section id="platform" className="mx-auto grid max-w-[1240px] items-center gap-14 px-5 pb-24 pt-12 sm:px-8 sm:pb-28 sm:pt-16 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10 lg:px-10 lg:pb-32 lg:pt-20">
          <div className="relative z-10 mx-auto max-w-[560px] lg:mx-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-100 bg-white/80 px-3.5 py-2 text-[11px] font-semibold text-violet-800 shadow-sm sm:text-xs">
              <span className="h-2 w-2 rounded-full bg-[#f38020]" />
              A more connected way to run school
            </div>
            <h1 className="!normal-case mt-7 max-w-[600px] text-[clamp(3rem,7.2vw,5.75rem)] font-semibold leading-[0.99] tracking-[-0.075em] text-slate-950">
              <span className="block">School life,</span>
              <span className="block text-violet-700">all in sync.</span>
            </h1>
            <p className="mt-6 max-w-[470px] text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              The people, learning, and everyday work of your school—brought together in one thoughtful workspace.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/login"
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
            <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200/80 pt-5 text-xs font-medium text-slate-500">
              <span className="flex items-center gap-2"><ShieldCheck size={15} className="text-emerald-700" /> Role-aware school access</span>
              <span className="hidden h-1 w-1 rounded-full bg-slate-300 sm:block" />
              <span>Designed for the whole school community</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[650px] lg:mx-0 lg:ml-auto">
            <ProductPreview />
          </div>
        </section>

        <section aria-label="SchoolOS platform areas" className="border-y border-slate-200/80 bg-white/70">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-center gap-x-8 gap-y-3 px-5 py-6 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 sm:gap-x-12 sm:px-8 sm:py-7 sm:text-xs lg:px-10">
            <span className="text-slate-400">One connected workspace</span>
            <span>Students</span><span>Academics</span><span>Finance</span><span>Staff</span><span>School life</span>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
          <div className="mx-auto max-w-[680px] text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-orange-700">Made for the whole picture</span>
            <h2 className="!normal-case mt-4 text-3xl font-semibold tracking-[-0.055em] text-slate-950 sm:text-5xl">
              Less switching. More school.
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg">
              Keep the essential parts of school life connected, so your team can spend less time chasing details and more time moving things forward.
            </p>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:mt-16 lg:grid-cols-3">
            {modules.map(({ icon: Icon, title, description, tone }) => (
              <article key={title} className="group rounded-[24px] border border-slate-200/80 bg-white p-6 shadow-[0_8px_30px_-25px_rgba(26,22,44,0.26)] transition duration-300 hover:-translate-y-1 hover:border-violet-200 hover:shadow-[0_22px_45px_-30px_rgba(72,49,121,0.35)] sm:p-7">
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tone}`}>
                  <Icon size={22} strokeWidth={1.8} />
                </span>
                <h3 className="!normal-case mt-6 text-lg font-semibold tracking-tight text-slate-900">{title}</h3>
                <p className="mt-2.5 text-sm leading-6 text-slate-600">{description}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 opacity-0 transition group-hover:opacity-100">
                  Part of one workspace <ArrowRight size={13} />
                </span>
              </article>
            ))}
          </div>
        </section>

        <section className="px-5 pb-20 sm:px-8 sm:pb-28 lg:px-10">
          <div className="relative mx-auto grid max-w-[1240px] overflow-hidden rounded-[32px] bg-[#221634] px-7 py-12 text-white sm:px-12 sm:py-16 lg:grid-cols-[1fr_0.85fr] lg:items-center lg:gap-16 lg:px-16 lg:py-20">
            <div className="pointer-events-none absolute -right-28 -top-32 h-96 w-96 rounded-full border border-white/[0.08]" />
            <div className="pointer-events-none absolute -right-8 -top-12 h-64 w-64 rounded-full border border-white/[0.08]" />
            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-[11px] font-semibold text-violet-200">
                <Sparkles size={13} /> One school. One shared view.
              </span>
              <h2 className="!normal-case mt-6 max-w-xl text-3xl font-semibold leading-tight tracking-[-0.05em] sm:text-5xl">
                Built around the real rhythm of school life.
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-7 text-violet-100/75 sm:text-base">
                From the first student record to the end-of-term report, SchoolOS helps each part of your school stay in step.
              </p>
              <Link href="/guide" className="mt-7 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[#281b39] transition hover:bg-orange-100">
                See what SchoolOS can do <ArrowRight size={15} />
              </Link>
            </div>

            <div className="relative mt-10 grid gap-3 lg:mt-0">
              {[
                ["01", "Enroll & organize", "Student and staff records that stay connected."],
                ["02", "Teach & assess", "Classes, examinations, marks, and reports."],
                ["03", "Manage & communicate", "Finance, attendance, events, and school life."],
              ].map(([number, title, description]) => (
                <div key={number} className="flex items-start gap-4 rounded-2xl border border-white/10 bg-white/[0.055] p-4 sm:p-5">
                  <span className="pt-0.5 text-xs font-bold tracking-wider text-orange-300">{number}</span>
                  <span>
                    <span className="block text-sm font-semibold text-white">{title}</span>
                    <span className="mt-1 block text-xs leading-5 text-violet-100/65">{description}</span>
                  </span>
                  <Check size={16} className="ml-auto mt-0.5 shrink-0 text-emerald-300" />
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
            <Link href="/login" className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-[#f38020] px-6 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-orange-700">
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
              <Link href="/login" className="transition hover:text-violet-800">Sign in</Link>
            </div>
          </div>
        </footer>
      </div>
    </main>
  );
}
