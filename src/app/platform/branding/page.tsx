import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePlatformAdmin } from "@/lib/platform-access";
import { PlatformLogoUpload } from "./platform-logo-upload";

export default async function PlatformBrandingPage() {
  await requirePlatformAdmin();

  return (
    <main className="min-h-[calc(100vh-76px)] bg-slate-50 px-4 py-7 text-slate-900 sm:px-7">
      <div className="mx-auto w-full max-w-[1600px] space-y-6">
        <Link href="/platform/configure" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-800">
          <ArrowLeft size={16} aria-hidden="true" />
          Platform configuration
        </Link>
        <header>
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-700">Kamlytics SchoolOS platform</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Kamlytics SchoolOS branding</h1>
          <p className="mt-2 text-sm text-slate-500">
            Set the product logo shown on Kamlytics SchoolOS sign-in and platform pages. This does not change any school&apos;s own branding.
          </p>
        </header>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <PlatformLogoUpload />
        </section>
      </div>
    </main>
  );
}
