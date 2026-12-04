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
    <main className="min-h-dvh overflow-hidden bg-[#fffdf9] text-slate-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[620px] bg-[radial-gradient(ellipse_at_68%_30%,rgba(233,222,255,0.72),transparent_42%),radial-gradient(ellipse_at_11%_12%,rgba(255,235,211,0.72),transparent_35%)]"
      />
      <div className="relative">
        <MarketingHeader activePage="contact" />

        <section className="mx-auto max-w-[1240px] px-5 pb-12 pt-12 sm:px-8 sm:pb-16 sm:pt-20 lg:px-10">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-violet-100 bg-white/80 px-3.5 py-2 text-xs font-semibold text-violet-800 shadow-sm">
              <Sparkles size={14} className="text-orange-600" />
              We&apos;re here to help
            </span>
            <h1 className="!normal-case mt-6 text-4xl font-semibold leading-tight tracking-[-0.06em] text-slate-950 sm:text-6xl">
              Let&apos;s talk about{" "}
              <span className="text-violet-700">your school.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              Ask for a product demo, get help choosing a plan, or tell us what
              your school needs.
            </p>
          </div>
        </section>

        <section className="mx-auto grid max-w-[1080px] gap-8 px-5 pb-16 sm:px-8 md:grid-cols-[0.8fr_1.2fr] lg:px-10">
          <aside className="space-y-4">
            <div className="rounded-[26px] border border-violet-100 bg-[#f7f4ff] p-6 sm:p-7">
              <CalendarDays size={21} className="text-violet-700" />
              <h2 className="mt-4 text-lg font-semibold text-slate-950">
                Book a demo
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                See how SchoolOS can support your school&apos;s people,
                academics, finance, and daily operations.
              </p>
            </div>
            <div className="rounded-[26px] border border-orange-100 bg-[#fff5e9] p-6 sm:p-7">
              <MessageCircle size={21} className="text-orange-700" />
              <h2 className="mt-4 text-lg font-semibold text-slate-950">
                Get a plan recommendation
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Share your student count and the modules you need. We&apos;ll
                help you compare your options.
              </p>
              <Link
                href="/pricing#comparison"
                className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-violet-800 hover:text-violet-950"
              >
                Compare plans <ArrowRight size={15} />
              </Link>
            </div>
          </aside>

          <div>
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
                className="rounded-[26px] border border-amber-200 bg-amber-50 p-6 text-sm leading-6 text-amber-950 sm:p-8"
              >
                <h2 className="font-semibold">Contact details are being set up</h2>
                <p className="mt-2">
                  The SchoolOS team&apos;s contact email has not been configured
                  yet. Existing users can contact their school administrator
                  for workspace support.
                </p>
                <Link
                  href="/login"
                  className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-violet-700 px-4 text-sm font-semibold text-white transition hover:bg-violet-800"
                >
                  Sign in to SchoolOS <ArrowRight size={14} />
                </Link>
              </div>
            )}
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
