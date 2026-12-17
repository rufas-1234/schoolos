import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, RotateCcw, ShieldCheck } from "lucide-react";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";
import { DemoRoleCard } from "./demo-role-card";
import { getConfiguredPublicDemoRoles, getPublicDemoSchoolPublicId } from "@/lib/public-demo-config";

export const metadata: Metadata = {
  title: "Try Kamlytics SchoolOS",
  description: "Explore an interactive Kamlytics SchoolOS demo using a school role.",
};

export const dynamic = "force-dynamic";

export default async function TryDemoPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const roles = getConfiguredPublicDemoRoles();
  const configured = Boolean(getPublicDemoSchoolPublicId());
  const { reason } = await searchParams;
  return (
    <main className="marketing-page flex min-h-dvh flex-col bg-[#fffdf9] text-slate-950">
      <MarketingHeader activePage="demo" />
      <section className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16 pt-8 sm:px-8 sm:pb-20 sm:pt-12">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-violet-800"><ArrowLeft size={16} aria-hidden="true" /> Back to home</Link>
        <div className="mx-auto mt-8 max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-700">Interactive school workspace</p>
          <h1 className="!normal-case mt-3 text-4xl font-semibold tracking-[-0.06em] text-slate-950 sm:text-5xl">Choose a role. Explore the real workflow.</h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600">Open a working demo workspace using a prepared school role. Changes are shared with other visitors and may be cleared during demo maintenance.</p>
        </div>
        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {roles.map((role) => <DemoRoleCard key={role.key} role={role} />)}
        </div>
        {reason === "sign-in-failed" && <p role="alert" className="mx-auto mt-5 max-w-3xl rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">We couldn&apos;t open that demo role. Please choose a role and try again.</p>}
        {(!configured || !roles.length) && <p role="status" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">The interactive demo is being prepared. Please check back soon.</p>}
        <div className="mx-auto mt-8 grid max-w-3xl gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 sm:grid-cols-2 sm:p-6">
          <p className="flex gap-3"><ShieldCheck className="mt-0.5 shrink-0 text-emerald-700" size={19} aria-hidden="true" /><span><strong className="text-slate-900">Separate demo data.</strong> This workspace is isolated from real school records.</span></p>
          <p className="flex gap-3"><RotateCcw className="mt-0.5 shrink-0 text-violet-700" size={19} aria-hidden="true" /><span><strong className="text-slate-900">Safe to explore.</strong> Visitors can edit records. Shared demo data may be cleared during maintenance.</span></p>
        </div>
        <p className="mt-5 text-center text-xs leading-5 text-slate-500">Please use fictional information. Demo changes may be visible to other visitors and can be cleared during a refresh.</p>
      </section>
      <MarketingFooter />
    </main>
  );
}
