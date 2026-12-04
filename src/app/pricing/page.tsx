import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { ArrowRight, Check, ShieldCheck, Sparkles } from "lucide-react";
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

const moduleLabels = new Map<string, string>(
  subscriptionModules.map(({ key, label }) => [key, label]),
);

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

export default async function PricingPage() {
  const availablePlans = await db
    .select({
      id: subscriptionPlans.id,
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
              <Link
                href="#calculator"
                className="mx-auto mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
              >
                Estimate your costs <ArrowRight size={15} />
              </Link>
            )}
          </div>
        </section>

        {plans.length > 0 && <PricingCalculator plans={calculatorPlans} />}

        <section
          id="plans"
          aria-label="Available SchoolOS plans"
          className="mx-auto max-w-[1240px] px-5 pb-16 sm:px-8 sm:pb-20 lg:px-10"
        >
          {plans.length > 0 ? (
            <div className="grid items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {plans.map((plan) => {
                const includesEverything = plan.includedModules.includes("all");
                const modules = includesEverything
                  ? ["All SchoolOS modules"]
                  : plan.includedModules.map(
                      (module) => moduleLabels.get(module) ?? module,
                    );
                const priceSuffix =
                  plan.pricingModel === "per_student"
                    ? `per student / ${billingLabel(plan.interval)}`
                    : `per ${billingLabel(plan.interval)}`;

                return (
                  <article
                    key={plan.id}
                    className="flex flex-col rounded-[26px] border border-violet-100 bg-white p-5 shadow-[0_20px_60px_-45px_rgba(54,34,91,0.45)] sm:p-6"
                  >
                    <div className="flex-1">
                      <p className="text-sm font-bold text-violet-800">{plan.name}</p>
                      <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">
                        {plan.description || "A SchoolOS plan for your school."}
                      </p>

                      <div className="mt-6 border-b border-slate-100 pb-5">
                        <p className="text-3xl font-semibold tracking-tight text-slate-950">
                          {formatPrice(plan.amount, plan.currency)}
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-500">
                          {priceSuffix}
                        </p>
                      </div>

                      <div className="mt-5 space-y-2 text-sm text-slate-700">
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

                      <ul className="mt-5 space-y-3 border-t border-slate-100 pt-5">
                        {modules.map((module) => (
                          <li
                            key={module}
                            className="flex items-start gap-2.5 text-sm leading-5 text-slate-700"
                          >
                            <Check
                              size={16}
                              className="mt-0.5 shrink-0 text-emerald-700"
                              aria-hidden="true"
                            />
                            <span>{module}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link
                      href="/login"
                      className="mt-7 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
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
        </section>

        <section className="border-y border-slate-200/80 bg-white/70">
          <div className="mx-auto grid max-w-[1240px] gap-8 px-5 py-10 sm:px-8 md:grid-cols-3 lg:px-10">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                How is the total calculated?
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Per-student plans use your enrolled student count for each
                billing cycle. Flat plans have one price for the whole cycle.
              </p>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Can our school change plans?
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Yes. Your SchoolOS platform administrator can help review a plan
                that better fits your school&apos;s size and needs.
              </p>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                How do payments work?
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Billing is handled by invoice. Payment details are confirmed
                through SchoolOS before payment is due.
              </p>
            </div>
          </div>
        </section>

        <footer className="mx-auto flex max-w-[1240px] flex-col gap-4 px-5 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
          <p>SchoolOS pricing · Built for the work of school.</p>
          <div className="flex items-center gap-5 font-semibold">
            <Link href="/guide" className="transition hover:text-violet-800">
              User guide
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
