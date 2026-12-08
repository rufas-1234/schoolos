"use client";

import { useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  LayoutDashboard,
  Search,
  Users,
  Wallet,
} from "lucide-react";

const sections = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "students", label: "Students", icon: Users },
  { id: "academics", label: "Academics", icon: BookOpen },
  { id: "finance", label: "Finance", icon: Wallet },
] as const;

type DemoSection = (typeof sections)[number]["id"];

const students = [
  { name: "Amina Otieno", admission: "ST-2041", className: "Grade 8 · East", status: "Active" },
  { name: "Brian Kamau", admission: "ST-2042", className: "Grade 7 · North", status: "Active" },
  { name: "Leah Mwangi", admission: "ST-2043", className: "Grade 9 · West", status: "New" },
  { name: "Noah Wanjala", admission: "ST-2044", className: "Grade 6 · South", status: "Active" },
];

const kpis = [
  { label: "Enrolled students", value: "1,248", change: "+6.8%", icon: Users, tone: "bg-violet-50 text-violet-700" },
  { label: "Present today", value: "1,176", change: "94.2%", icon: Check, tone: "bg-emerald-50 text-emerald-700" },
  { label: "Fees received", value: "KSh 8.42m", change: "76% of term", icon: Wallet, tone: "bg-orange-50 text-orange-700" },
  { label: "Teaching staff", value: "64", change: "Across 3 campuses", icon: BookOpen, tone: "bg-sky-50 text-sky-700" },
];

function MetricCard({
  label,
  value,
  change,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  change: string;
  icon: typeof Users;
  tone: string;
}) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{change}</p>
        </div>
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
          <Icon size={18} aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}

function Overview() {
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((metric) => <MetricCard key={metric.label} {...metric} />)}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-semibold text-slate-900">Attendance this week</h3>
              <p className="mt-1 text-xs text-slate-500">Daily student attendance · Term 2</p>
            </div>
            <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
              This week <ChevronDown size={14} aria-hidden="true" />
            </button>
          </div>
          <div className="mt-6 flex h-36 items-end justify-between gap-3 border-b border-l border-slate-100 px-3">
            {[72, 88, 79, 94, 84, 98, 91].map((height, index) => (
              <div key={index} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <div className="w-full max-w-10 rounded-t-md bg-violet-500/80" style={{ height: `${height}%` }} />
                <span className="mb-[-22px] text-[10px] text-slate-400">{["M", "T", "W", "T", "F", "M", "T"][index]}</span>
              </div>
            ))}
          </div>
          <div className="mt-8 flex items-center gap-2 text-xs text-slate-500">
            <span className="h-2 w-2 rounded-full bg-violet-500" /> Attendance recorded
          </div>
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-slate-900">Today at a glance</h3>
              <p className="mt-1 text-xs text-slate-500">Wednesday, 12 August</p>
            </div>
            <CalendarDays size={18} className="text-violet-700" aria-hidden="true" />
          </div>
          <ul className="mt-4 divide-y divide-slate-100">
            {[
              ["08:15", "Morning assembly", "Main hall"],
              ["10:30", "Grade 8 science lab", "Block B · Lab 2"],
              ["14:00", "Debate club meeting", "Library"],
            ].map(([time, title, venue]) => (
              <li key={title} className="flex gap-3 py-3">
                <span className="mt-0.5 text-xs font-semibold text-violet-700">{time}</span>
                <span>
                  <span className="block text-sm font-medium text-slate-800">{title}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{venue}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Students() {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
        <div>
          <h3 className="font-semibold text-slate-900">Student register</h3>
          <p className="mt-1 text-xs text-slate-500">Sample records · 1,248 students</p>
        </div>
        <div className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs text-slate-400">
          <Search size={14} aria-hidden="true" /> Search students
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
            <tr>
              <th className="px-5 py-3">Student</th>
              <th className="px-5 py-3">Admission no.</th>
              <th className="px-5 py-3">Class</th>
              <th className="px-5 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.map((student) => (
              <tr key={student.admission}>
                <td className="px-5 py-4 font-medium text-slate-800">{student.name}</td>
                <td className="px-5 py-4 text-slate-600">{student.admission}</td>
                <td className="px-5 py-4 text-slate-600">{student.className}</td>
                <td className="px-5 py-4">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{student.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Academics() {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-semibold text-slate-900">Class attendance</h3>
        <p className="mt-1 text-xs text-slate-500">Today across the school</p>
        <div className="mt-5 space-y-4">
          {[
            ["Grade 6", 96],
            ["Grade 7", 92],
            ["Grade 8", 95],
            ["Grade 9", 89],
          ].map(([grade, percentage]) => (
            <div key={grade}>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="font-medium text-slate-700">{grade}</span>
                <span className="text-slate-500">{percentage}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100">
                <div className="h-2 rounded-full bg-violet-600" style={{ width: `${percentage}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-semibold text-slate-900">Recent assessment</h3>
        <p className="mt-1 text-xs text-slate-500">Mid-term assessment · Grade 8</p>
        <div className="mt-5 space-y-3">
          {[
            ["Mathematics", "78%", "Above average"],
            ["English", "82%", "Above average"],
            ["Integrated science", "74%", "On track"],
            ["Social studies", "86%", "Above average"],
          ].map(([subject, score, result]) => (
            <div key={subject} className="flex items-center justify-between border-b border-slate-100 pb-3 last:border-0">
              <span className="text-sm font-medium text-slate-700">{subject}</span>
              <span className="text-sm font-semibold text-slate-900">{score}</span>
              <span className="text-xs text-slate-500">{result}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Finance() {
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Collected this term" value="KSh 8.42m" change="+12% from last term" icon={ArrowUpRight} tone="bg-emerald-50 text-emerald-700" />
        <MetricCard label="Outstanding balance" value="KSh 2.64m" change="Across all classes" icon={Clock3} tone="bg-amber-50 text-amber-700" />
        <MetricCard label="Approved expenses" value="KSh 1.18m" change="Current term" icon={ArrowDownRight} tone="bg-sky-50 text-sky-700" />
      </div>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-5">
          <h3 className="font-semibold text-slate-900">Recent fee activity</h3>
          <p className="mt-1 text-xs text-slate-500">Example transactions · sample data only</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3">Reference</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Method</th>
                <th className="px-5 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                ["RCPT-2048", "12 Aug 2026", "M-Pesa", "KSh 12,500"],
                ["RCPT-2047", "12 Aug 2026", "Bank", "KSh 28,000"],
                ["RCPT-2046", "11 Aug 2026", "Cash", "KSh 8,000"],
              ].map(([reference, date, method, amount]) => (
                <tr key={reference}>
                  <td className="px-5 py-4 font-medium text-violet-700">{reference}</td>
                  <td className="px-5 py-4 text-slate-600">{date}</td>
                  <td className="px-5 py-4 text-slate-600">{method}</td>
                  <td className="px-5 py-4 text-right font-medium text-slate-800">{amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

const sectionContent: Record<DemoSection, () => React.JSX.Element> = {
  overview: Overview,
  students: Students,
  academics: Academics,
  finance: Finance,
};

export function DemoWorkspace() {
  const [activeSection, setActiveSection] = useState<DemoSection>("overview");
  const ActiveContent = sectionContent[activeSection];

  return (
    <section aria-label="Interactive Kamlytics SchoolOS demo" className="mx-auto mt-10 max-w-6xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_30px_90px_-50px_rgba(54,37,88,0.38)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f38020] text-sm font-bold text-white">S</span>
          <div>
            <p className="text-sm font-bold text-slate-900">Kamlytics SchoolOS</p>
            <p className="text-[11px] text-slate-500">Sample School · Demo workspace</p>
          </div>
        </div>
        <span className="rounded-full border border-violet-100 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800">Preview mode</span>
      </header>
      <div className="grid min-h-[480px] lg:grid-cols-[210px_1fr]">
        <nav aria-label="Demo sections" className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50 p-2 lg:block lg:space-y-1 lg:border-b-0 lg:border-r lg:p-4">
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={activeSection === id ? "page" : undefined}
              onClick={() => setActiveSection(id)}
              className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition lg:w-full ${
                activeSection === id
                  ? "bg-violet-100 text-violet-900"
                  : "text-slate-600 hover:bg-white hover:text-slate-900"
              }`}
            >
              <Icon size={17} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
        <div className="min-w-0 bg-slate-50/70 p-4 sm:p-6 lg:p-7">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Wednesday, 12 August 2026</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
                {activeSection === "overview" ? "Good morning, Demo Admin" : sections.find(({ id }) => id === activeSection)?.label}
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Term 2 · 2026
            </span>
          </div>
          <ActiveContent />
        </div>
      </div>
      <footer className="border-t border-slate-200 bg-amber-50 px-4 py-3 text-center text-xs leading-5 text-amber-950 sm:px-6">
        This is a read-only preview. All school, student, financial, and assessment records shown here are fictional examples.
      </footer>
    </section>
  );
}
