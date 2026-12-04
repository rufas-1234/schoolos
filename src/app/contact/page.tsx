import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, MessageCircle, Sparkles } from "lucide-react";
import { MarketingHeader } from "@/components/marketing-header";
import { ContactForm } from "./contact-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact SchoolOS | Talk to our team",
  description:
    "Talk to the SchoolOS team about a demo, school plans, or getting your school workspace started.",
};

export default function ContactPage() {
  const configuredEmail = process.env.CONTACT_EMAIL?.trim();
  const contactEmail =
    configuredEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configuredEmail)
      ? configuredEmail
      : null;

  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#fffdf9] text-slate-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[760px] bg-[radial-gradient(ellipse_at_68%_30%,rgba(233,222,255,0.72),transparent_42%),radial-gradient(ellipse_at_11%_12%,rgba(255,235,211,0.72),transparent_35%)]"
      />
      <div className="relative z-10">
        <MarketingHeader activePage="contact" />

        <section className="mx-auto max-w-[1240px] px-5 pb-12 pt-5 sm:px-8 sm:pb-16 sm:pt-9 lg:px-10 lg:pb-20">
          <div className="grid items-start gap-8 md:gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-14">
            <div className="max-w-[560px]">
              <span className="inline-flex items-center gap-2 rounded-full border border-violet-100 bg-white/80 px-3.5 py-2 text-xs font-semibold text-violet-800 shadow-sm">
                <Sparkles size={14} className="text-orange-600" />
                We&apos;re here to help
              </span>
              <h1 className="!normal-case mt-5 text-4xl font-semibold leading-[1.05] tracking-[-0.06em] text-slate-950 sm:text-5xl xl:text-6xl">
                Let&apos;s talk about
                <span className="mt-1 block text-violet-700">
                  your school.
                </span>
              </h1>
              <p className="mt-5 max-w-[500px] text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
                Tell us what your school needs. We can walk you through the
                platform, help you compare plans, or talk through getting started.
              </p>

              <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <article className="rounded-2xl border border-violet-100 bg-white/80 p-4 shadow-sm">
                  <CalendarDays size={19} className="text-violet-700" />
                  <h2 className="mt-3 text-sm font-semibold text-slate-950">
                    Book a demo
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    See how SchoolOS supports your school&apos;s daily work.
                  </p>
                </article>
                <article className="rounded-2xl border border-orange-100 bg-[#fff8ef] p-4 shadow-sm">
                  <MessageCircle size={19} className="text-orange-700" />
                  <h2 className="mt-3 text-sm font-semibold text-slate-950">
                    Find your plan
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    Compare student limits, branches, and included modules.
                  </p>
                  <Link
                    href="/pricing#comparison"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-violet-800 transition hover:text-violet-950"
                  >
                    Compare plans <ArrowRight size={13} />
                  </Link>
                </article>
              </div>
            </div>

            <div className="mx-auto w-full max-w-[660px] lg:max-w-none">
            {contactEmail ? (
              <>
                <ContactForm contactEmail={contactEmail} />
                <p className="mt-4 text-center text-xs text-slate-500">
                  Prefer email?{" "}
                  <a
                    href={`mailto:${contactEmail}`}
                    className="font-semibold text-violet-800 underline underline-offset-2"
                  >
                    {contactEmail}
                  </a>
                </p>
              </>
            ) : (
              <div
                role="status"
                className="rounded-[28px] border border-violet-100 bg-white/95 p-6 shadow-[0_28px_90px_-48px_rgba(80,51,129,0.42)] sm:p-8"
              >
                <span className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800">
                  <MessageCircle size={14} />
                  Contact SchoolOS
                </span>
                <h2 className="mt-5 text-2xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-3xl">
                  Let&apos;s get you to the right place.
                </h2>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  Our direct contact channel is being set up. You can still
                  explore plans or sign in to reach your school administrator
                  for workspace support.
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  <Link
                    href="/pricing#comparison"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800"
                  >
                    Explore plans <ArrowRight size={15} />
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:border-violet-200 hover:text-violet-800"
                  >
                    Sign in to SchoolOS
                  </Link>
                </div>
                <div className="mt-7 border-t border-slate-100 pt-4 text-sm text-slate-500">
                  <Link
                    href="/guide"
                    className="font-semibold text-violet-700 underline decoration-violet-200 underline-offset-4 transition hover:text-violet-900"
                  >
                    Browse the user guide
                  </Link>
                  <span className="ml-1">for answers to common questions.</span>
                </div>
              </div>
            )}
            </div>
          </div>
        </section>

        <footer className="border-t border-slate-200/80 bg-white">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-4 px-5 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
            <p>SchoolOS · A thoughtful workspace for the work of school.</p>
            <div className="flex items-center gap-5 font-semibold">
              <Link href="/guide" className="transition hover:text-violet-800">
                User guide
              </Link>
              <Link href="/pricing" className="transition hover:text-violet-800">
                Pricing
              </Link>
              <Link href="/login" className="transition hover:text-violet-800">
                Sign in
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </main>
  );
}
