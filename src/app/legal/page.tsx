import type { Metadata } from "next";
import Link from "next/link";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingHeader } from "@/components/marketing-header";

export const metadata: Metadata = {
  title: "Privacy, security and terms | Kamlytics SchoolOS",
  description:
    "Kamlytics SchoolOS privacy, security, issue reporting, and terms-of-use guidance.",
};

export default function LegalPage() {
  return (
    <div className="marketing-page flex min-h-dvh flex-col bg-[#fffdf9] text-slate-950">
      <MarketingHeader />
      <main className="mx-auto w-full max-w-[1000px] flex-1 px-5 py-10 sm:px-8 sm:py-14 lg:px-10">
        <p className="text-sm font-semibold text-violet-800">Kamlytics SchoolOS guidance</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">
          Privacy, security &amp; terms
        </h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600 sm:text-base">
          This page provides general Kamlytics SchoolOS usage guidance. It does not replace
          your school&apos;s privacy notices, service agreement, or applicable
          requirements.
        </p>

        <div className="mt-10 space-y-10">
          <section id="privacy-policy" className="scroll-mt-24">
            <h2 className="text-2xl font-semibold">Privacy policy</h2>
            <div className="mt-3 space-y-3 text-sm leading-7 text-slate-700">
              <p>
                Kamlytics SchoolOS provides school administration tools that may contain
                information entered by a school, including student, staff, and
                operational records. Use only the records and workspace features
                you are authorized to access, and handle school information
                according to your school&apos;s privacy policies.
              </p>
              <p>
                Your school manages its workspace and user access. For questions
                about a school record or a request to change it, contact your
                school administrator. For account or platform questions, use the
                <Link
                  href="/contact"
                  className="ml-1 font-semibold text-violet-800 underline underline-offset-2"
                >
                  Kamlytics SchoolOS contact page
                </Link>
                .
              </p>
            </div>
          </section>

          <section id="security-and-threats" className="scroll-mt-24">
            <h2 className="text-2xl font-semibold">Security &amp; threats</h2>
            <div className="mt-3 space-y-3 text-sm leading-7 text-slate-700">
              <p>
                Keep your sign-in details private, sign out of shared devices,
                and do not try to access another person&apos;s account or school
                workspace. If you suspect unauthorized access or find a
                security issue, report it promptly.
              </p>
              <p>
                When reporting an issue, share the affected page and a brief
                description, but do not include passwords, access tokens, or
                student or staff records. Use the contact form and select
                &ldquo;Report an issue or security concern.&rdquo;
              </p>
              <Link
                href="/contact?topic=report"
                className="inline-flex font-semibold text-violet-800 underline underline-offset-2"
              >
                Report an issue
              </Link>
            </div>
          </section>

          <section id="terms-of-use" className="scroll-mt-24">
            <h2 className="text-2xl font-semibold">Terms of use</h2>
            <div className="mt-3 space-y-3 text-sm leading-7 text-slate-700">
              <p>
                Use Kamlytics SchoolOS only for authorized school or platform
                administration and in line with applicable law and your
                organization&apos;s policies. Do not misuse records, attempt to
                bypass access controls, or disrupt the service.
              </p>
              <p>
                School administrators are responsible for authorizing user
                access and ensuring that information entered into their
                workspace is appropriate for the service and handled according
                to their obligations.
              </p>
            </div>
          </section>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
