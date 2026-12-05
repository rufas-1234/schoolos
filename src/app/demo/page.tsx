import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { MarketingHeader } from "@/components/marketing-header";
import { DemoWorkspace } from "./demo-workspace";

export const metadata: Metadata = {
  title: "Try the SchoolOS live demo",
  description: "Explore an interactive SchoolOS preview using fictional sample school records.",
};

export default function DemoPage() {
  return (
    <main className="min-h-dvh bg-[#fffdf9] text-slate-950">
      <MarketingHeader activePage="demo" />
      <section className="mx-auto max-w-[1240px] px-5 pb-16 pt-8 sm:px-8 sm:pb-20 sm:pt-12 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-700">SchoolOS interactive preview</p>
          <h1 className="!normal-case mt-3 text-4xl font-semibold tracking-[-0.06em] text-slate-950 sm:text-6xl">
            Try a school day in SchoolOS.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
            Explore how student records, academics, and school finances come together in one workspace.
          </p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
            <ShieldCheck size={15} aria-hidden="true" />
            Read-only preview · Fictional sample data · Nothing is saved
          </p>
        </div>

        <DemoWorkspace />

        <div className="mx-auto mt-10 flex max-w-4xl flex-col items-center justify-between gap-5 rounded-2xl border border-violet-100 bg-white p-6 text-center shadow-sm sm:flex-row sm:text-left">
          <div>
            <h2 className="text-lg font-semibold">Want to use SchoolOS with your school?</h2>
            <p className="mt-1 text-sm text-slate-600">Review the plans or start a school workspace application.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/pricing" className="inline-flex h-10 items-center rounded-full border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              View plans
            </Link>
            <Link href="/signup" className="inline-flex h-10 items-center gap-2 rounded-full bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800">
              Get started <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
