import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MarketingHeader } from "@/components/marketing-header";
import { MarketingFooter } from "@/components/marketing-footer";
import { DemoBookingForm } from "./demo-booking-form";

export const metadata: Metadata = {
  title: "Book a Kamlytics SchoolOS demo",
  description: "Request a guided Kamlytics SchoolOS demo for your school.",
};

export default function DemoPage() {
  return (
    <main className="min-h-dvh bg-[#fffdf9] text-slate-950">
      <MarketingHeader activePage="demo" />
      <section className="mx-auto max-w-[1240px] px-5 pb-16 pt-8 sm:px-8 sm:pb-20 sm:pt-12 lg:px-10">
        <div className="mx-auto grid max-w-5xl items-start gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
          <div className="pt-4 lg:pt-10">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-700">Kamlytics SchoolOS guided walkthrough</p>
            <h1 className="!normal-case mt-3 text-4xl font-semibold tracking-[-0.06em] text-slate-950 sm:text-5xl">
              Book a demo for your school.
            </h1>
            <p className="mt-5 text-base leading-7 text-slate-600">
              Tell us a little about your school and choose a preferred time. We&apos;ll use this information to prepare a walkthrough around your needs.
            </p>
            <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
              This is a sample booking form and is not connected yet. Your details won&apos;t be sent or saved. We can connect it to a booking service once your domain is ready.
            </p>
            <Link href="/pricing#comparison" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-violet-800 hover:text-violet-950">
              Compare plans first <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <DemoBookingForm />
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}
