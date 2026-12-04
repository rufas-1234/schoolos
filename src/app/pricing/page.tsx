import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import {
  ArrowRight,
  ChevronDown,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { MarketingHeader } from "@/components/marketing-header";
import { db } from "@/db";
import { subscriptionPlans } from "@/db/schema";
import { subscriptionModules } from "@/lib/subscription-policy";
import { PricingCalculator } from "./pricing-calculator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SchoolOS Pricing | Plans for your school",
  description:
    "Compare SchoolOS plans, included modules, student capacity, and billing options for your school.",
};

const moduleKeys = new Set<string>(
  subscriptionModules.map(({ key }) => key),
);

type PublicPlan = {
  id: number;
  publicId: string;
  name: string;
  description: string | null;
  interval: string;
  pricingModel: string;
  currency: string;
  amount: string;
  studentLimit: number | null;
  branchLimit: number | null;
  includedModules: string[];
};

function formatPrice(amount: string, currency: string) {
  const value = Number(amount);
  if (value === 0) return "No charge";

  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

function billingLabel(interval: string) {
  if (interval === "termly") return "term";
  if (interval === "yearly") return "year";
  return "month";
}

function billingCycleLabel(interval: string) {
  if (interval === "termly") return "Termly · 3 months";
  if (interval === "yearly") return "Yearly";
  return "Monthly";
}

function PlanComparisonTable({ plans }: { plans: PublicPlan[] }) {
  const rows: { label: string; value: (plan: PublicPlan) => string }[] = [
    {
      label: "Plan summary",
      value: (plan) => plan.description || "A SchoolOS plan for your school.",
    },
    {
      label: "Price",
      value: (plan) =>
        `${formatPrice(plan.amount, plan.currency)} ${
          plan.pricingModel === "per_student" ? "per student / " : "per "
        }${billingLabel(plan.interval)}`,
    },
    { label: "Billing cycle", value: (plan) => billingCycleLabel(plan.interval) },
    {
      label: "Student limit",
      value: (plan) =>
        plan.studentLimit === null
          ? "Unlimited"
          : `Up to ${plan.studentLimit.toLocaleString()}`,
    },
    {
      label: "Branch limit",
      value: (plan) =>
        plan.branchLimit === null
          ? "Unlimited"
          : plan.branchLimit.toLocaleString(),
    },
  ];

  return (
    <section className="mx-auto max-w-[1240px] px-5 pb-10 sm:px-8 sm:pb-12 lg:px-10">
      <details
        id="comparison"
        className="group overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-5 p-5 marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500 sm:p-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-700">
              Side by side
            </p>
            <h2
              id="comparison-heading"
              className="mt-1 text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl"
            >
              Compare plans at a glance
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Compare prices, limits, and every module with the features it covers.
            </p>
          </div>
          <ChevronDown
            size={20}
            className="shrink-0 text-violet-700 transition group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="overflow-x-auto border-t border-slate-200">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <caption className="sr-only">
              Comparison of SchoolOS plan prices, limits, and included modules
            </caption>
            <thead className="bg-[#f7f4ff]">
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 min-w-48 bg-[#f7f4ff] px-4 py-4 font-semibold text-slate-700"
                >
                  Plan details
                </th>
                {plans.map((plan) => (
                  <th
                    key={plan.id}
                    scope="col"
                    className="min-w-40 px-4 py-4 font-bold text-violet-800"
                  >
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.label}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-white px-4 py-3.5 font-semibold text-slate-800"
                  >
                    {row.label}
                  </th>
                  {plans.map((plan) => (
                    <td key={plan.id} className="px-4 py-3.5 text-slate-600">
                      {row.value(plan)}
                    </td>
                  ))}
                </tr>
              ))}
              {subscriptionModules.map(({ key, label, description }) => (
                <tr key={key}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-white px-4 py-3.5 font-medium text-slate-700"
                  >
                    <span className="block">{label}</span>
                    <span className="mt-1 block max-w-sm text-xs font-normal leading-5 text-slate-500">
                      {description}
                    </span>
                  </th>
                  {plans.map((plan) => {
                    const included =
                      plan.includedModules.includes("all") ||
                      plan.includedModules.includes(key);
                    return (
                      <td key={plan.id} className="px-4 py-3.5">
                        {included ? (
                          <span className="font-semibold text-emerald-700">
                            Included
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-5 py-4 text-xs leading-5 text-slate-500 sm:px-6">
          Every plan includes student records, the core dashboard, school
          settings, and workspace tools. Other module access follows the active
          plan assigned to each school.
        </p>
      </details>
    </section>
  );
}

export default async function PricingPage() {
  const availablePlans = await db
    .select({
      id: subscriptionPlans.id,
      publicId: subscriptionPlans.publicId,
      name: subscriptionPlans.name,
      description: subscriptionPlans.description,
      interval: subscriptionPlans.billingInterval,
      pricingModel: subscriptionPlans.pricingModel,
      currency: subscriptionPlans.currency,
      amount: subscriptionPlans.amount,
      studentLimit: subscriptionPlans.studentLimit,
      branchLimit: subscriptionPlans.branchLimit,
      trialDays: subscriptionPlans.trialDays,
      includedModules: subscriptionPlans.includedModules,
      isTrial: subscriptionPlans.isTrial,
    })
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.isActive, true))
    .orderBy(asc(subscriptionPlans.sortOrder), asc(subscriptionPlans.name));

  const plans = availablePlans.filter((plan) => !plan.isTrial);
  const trialDays = availablePlans.find((plan) => plan.isTrial)?.trialDays ?? 0;
  const calculatorPlans = plans.map(
    ({ id, name, interval, pricingModel, currency, amount, studentLimit }) => ({
      id,
      name,
      interval,
      pricingModel,
      currency,
      amount,
      studentLimit,
    }),
  );

  return (
    <main className="min-h-dvh overflow-hidden bg-[#fffdf9] text-slate-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[620px] bg-[radial-gradient(ellipse_at_68%_30%,rgba(233,222,255,0.72),transparent_42%),radial-gradient(ellipse_at_11%_12%,rgba(255,235,211,0.72),transparent_35%)]"
      />
      <div className="relative">
        <MarketingHeader activePage="pricing" />

        <section className="mx-auto max-w-[1240px] px-5 pb-12 pt-12 sm:px-8 sm:pb-16 sm:pt-20 lg:px-10">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-violet-100 bg-white/80 px-3.5 py-2 text-xs font-semibold text-violet-800 shadow-sm">
              <Sparkles size={14} className="text-orange-600" />
              Straightforward plans for school life
            </span>
            <h1 className="!normal-case mt-6 text-4xl font-semibold leading-tight tracking-[-0.06em] text-slate-950 sm:text-6xl">
              The right tools for{" "}
              <span className="text-violet-700">your school.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              Choose a plan that fits your student community today, with room to
              grow as your school does.
            </p>
            {trialDays > 0 && (
              <p className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-800">
                <ShieldCheck size={17} />
                Explore SchoolOS with a {trialDays}-day free trial.
              </p>
            )}
            {plans.length > 0 && (
              <nav
                aria-label="Pricing page sections"
                className="mx-auto mt-7 flex max-w-2xl flex-wrap justify-center gap-x-6 gap-y-2 border-t border-violet-100 pt-5 text-sm font-semibold"
              >
                <Link href="#plans" className="text-violet-800 hover:text-violet-950">
                  View plans
                </Link>
                <Link href="#calculator" className="text-violet-800 hover:text-violet-950">
                  Estimate costs
                </Link>
                <Link href="#comparison" className="text-violet-800 hover:text-violet-950">
                  Compare plans
                </Link>
                <Link href="#faqs" className="text-violet-800 hover:text-violet-950">
                  FAQs
                </Link>
              </nav>
            )}
          </div>
        </section>

        <section
          id="plans"
          aria-label="Available SchoolOS plans"
          className="mx-auto max-w-[1240px] scroll-mt-6 px-5 pb-10 sm:px-8 sm:pb-12 lg:px-10"
        >
          {plans.length > 0 ? (
            <div className="grid grid-cols-1 items-stretch gap-3 min-[360px]:grid-cols-2 xl:grid-cols-4">
              {plans.map((plan) => {
                const includesEverything = plan.includedModules.includes("all");
                const includedModuleCount = includesEverything
                  ? subscriptionModules.length
                  : plan.includedModules.filter((module) =>
                      moduleKeys.has(module),
                    ).length;
                const priceSuffix =
                  plan.pricingModel === "per_student"
                    ? `per student / ${billingLabel(plan.interval)}`
                    : `per ${billingLabel(plan.interval)}`;

                return (
                  <article
                    key={plan.id}
                    className="flex flex-col rounded-[26px] border border-violet-100 bg-white p-4 shadow-[0_20px_60px_-45px_rgba(54,34,91,0.45)] sm:p-6"
                  >
                    <div className="flex-1">
                      <p className="text-sm font-bold text-violet-800">{plan.name}</p>

                      <div className="mt-4 border-b border-slate-100 pb-4">
                        <p className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                          {formatPrice(plan.amount, plan.currency)}
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-500">
                          {priceSuffix}
                        </p>
                      </div>

                      <div className="mt-3 space-y-2 text-sm text-slate-700">
                        <p>
                          {plan.studentLimit === null
                            ? "No student limit"
                            : `Up to ${plan.studentLimit.toLocaleString()} students`}
                        </p>
                        <p>
                          {plan.branchLimit === null
                            ? "No branch limit"
                            : `${plan.branchLimit.toLocaleString()} ${plan.branchLimit === 1 ? "branch" : "branches"}`}
                        </p>
                      </div>

                      <p className="mt-3 border-t border-slate-100 pt-3 text-xs font-medium text-slate-500">
                        {includesEverything
                          ? "All SchoolOS modules"
                          : `${includedModuleCount} modules included`}
                      </p>
                    </div>

                    <Link
                      href={`/signup?plan=${encodeURIComponent(plan.publicId)}`}
                      className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-violet-700 px-3 text-xs font-semibold text-white transition hover:bg-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 sm:px-5 sm:text-sm"
                    >
                      Get started <ArrowRight size={15} />
                    </Link>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="mx-auto max-w-2xl rounded-[26px] border border-violet-100 bg-white px-6 py-10 text-center shadow-sm sm:px-10">
              <h2 className="text-2xl font-semibold tracking-tight text-slate-950">
                Plans are being prepared for your school.
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Sign in to your SchoolOS workspace or check back soon for
                available plans.
              </p>
              <Link
                href="/login"
                className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800"
              >
                Open SchoolOS <ArrowRight size={15} />
              </Link>
            </div>
          )}
          {plans.length > 0 && (
            <p className="mt-5 text-center text-sm">
              <Link
                href="#comparison"
                className="font-semibold text-violet-800 underline decoration-violet-300 underline-offset-4 hover:text-violet-950"
              >
                Compare every plan limit and included module
              </Link>
            </p>
          )}
        </section>

        {plans.length > 0 && <PricingCalculator plans={calculatorPlans} />}

        {plans.length > 0 && <PlanComparisonTable plans={plans} />}

        <section
          id="faqs"
          aria-labelledby="pricing-faq-heading"
          className="scroll-mt-6 border-y border-slate-200/80 bg-white/70"
        >
          <div className="mx-auto max-w-[1240px] px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
            <div className="mx-auto max-w-3xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-700">
                Good to know
              </p>
              <h2
                id="pricing-faq-heading"
                className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl"
              >
                Pricing questions, answered
              </h2>
            </div>
            <div className="mt-7 grid gap-3 md:grid-cols-2">
              <details className="group rounded-2xl border border-slate-200 bg-white p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-900 marker:hidden">
                  <span>How is the student count calculated?</span>
                  <ChevronDown size={16} className="shrink-0 text-violet-700 transition group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  For per-student plans, the invoice uses the number of distinct
                  students with an enrolled status when the invoice is created.
                  The plan&apos;s per-student rate is multiplied by that count.
                  The calculator is an estimate; enrollment changes before
                  invoicing can change the total.
                </p>
              </details>
              <details className="group rounded-2xl border border-slate-200 bg-white p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-900 marker:hidden">
                  <span>What happens when the free trial ends?</span>
                  <ChevronDown size={16} className="shrink-0 text-violet-700 transition group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {trialDays > 0
                    ? `Your ${trialDays}-day trial starts after your school application is approved and gives your school time to explore the selected plan. The platform team will confirm the amount and arrange manual billing before it ends. There is no automatic charge. If the trial expires first, workspace access may pause until billing is arranged; your school data is retained.`
                    : "Arrange a paid plan before your trial ends to avoid interruption. If the trial expires first, workspace access may pause until a plan is active; your school data is retained."}
                </p>
              </details>
              <details className="group rounded-2xl border border-slate-200 bg-white p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-900 marker:hidden">
                  <span>Can we change plans later?</span>
                  <ChevronDown size={16} className="shrink-0 text-violet-700 transition group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  Yes. Plan changes are arranged by a SchoolOS platform
                  administrator. Talk to us about your student and branch
                  requirements, and we&apos;ll review the available options and
                  timing with your school.
                </p>
              </details>
              <details className="group rounded-2xl border border-slate-200 bg-white p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-900 marker:hidden">
                  <span>How often are invoices issued?</span>
                  <ChevronDown size={16} className="shrink-0 text-violet-700 transition group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  Each plan shows its billing cycle. A termly cycle covers three
                  months. Invoices are handled by the SchoolOS team and include
                  payment instructions and a due date.
                </p>
              </details>
            </div>
          </div>
        </section>

        <section className="px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
          <div className="mx-auto flex max-w-[1080px] flex-col items-start justify-between gap-6 rounded-[28px] border border-violet-100 bg-gradient-to-br from-[#fff5e9] via-[#f5efff] to-white px-6 py-8 sm:flex-row sm:items-center sm:px-9 sm:py-10">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-950">
                Need help choosing?
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Tell us about your school and we can walk you through a demo or
                help compare plans.
              </p>
            </div>
            <Link
              href="/contact"
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800"
            >
              Talk to us <ArrowRight size={15} />
            </Link>
          </div>
        </section>

        <footer className="mx-auto flex max-w-[1240px] flex-col gap-4 px-5 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
          <p>SchoolOS pricing · Built for the work of school.</p>
          <div className="flex items-center gap-5 font-semibold">
            <Link href="/guide" className="transition hover:text-violet-800">
              User guide
            </Link>
            <Link href="/contact" className="transition hover:text-violet-800">
              Contact
            </Link>
            <Link href="/login" className="transition hover:text-violet-800">
              Sign in
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
