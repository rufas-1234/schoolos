"use client";

import { useState } from "react";
import { Calculator, ChevronDown, Users } from "lucide-react";
import { formatCurrencyMinorUnits } from "@/lib/currency-policy";
import { calculateSubscriptionEstimate } from "@/lib/subscription-pricing";

type PricingCalculatorPlan = {
  id: number;
  name: string;
  interval: string;
  pricingModel: string;
  currency: string;
  amount: string;
  studentLimit: number | null;
};

function billingPeriod(interval: string) {
  if (interval === "termly") return "term (3 months)";
  if (interval === "yearly") return "year";
  return "month";
}

export function PricingCalculator({ plans }: { plans: PricingCalculatorPlan[] }) {
  const [selectedPlanId, setSelectedPlanId] = useState(String(plans[0].id));
  const initialStudentCount = Math.min(100, plans[0].studentLimit ?? 100);
  const [studentCount, setStudentCount] = useState(String(initialStudentCount));
  const selectedPlan =
    plans.find((plan) => String(plan.id) === selectedPlanId) ?? plans[0];
  const studentCountNumber = Number(studentCount);
  const validStudentCount =
    Number.isSafeInteger(studentCountNumber) && studentCountNumber > 0;
  const estimate = validStudentCount
    ? calculateSubscriptionEstimate({
        amount: selectedPlan.amount,
        pricingModel: selectedPlan.pricingModel,
        studentCount: studentCountNumber,
        studentLimit: selectedPlan.studentLimit,
      })
    : null;
  const exceedsLimit = estimate?.exceedsStudentLimit ?? false;
  const period = billingPeriod(selectedPlan.interval);

  return (
    <section
      id="calculator"
      className="mx-auto max-w-[1080px] scroll-mt-6 px-5 pb-10 sm:px-8 sm:pb-12 lg:px-10"
    >
      <details className="group overflow-hidden rounded-[28px] border border-violet-100 bg-white shadow-[0_24px_70px_-48px_rgba(54,34,91,0.5)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-5 p-5 marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500 sm:p-6">
          <div>
            <span className="flex items-center gap-2 text-sm font-bold text-violet-800">
              <Calculator size={17} aria-hidden="true" />
              School cost calculator
            </span>
            <span className="mt-1 block text-sm leading-6 text-slate-600">
              Estimate the total using your plan and enrolled student count.
            </span>
          </div>
          <ChevronDown
            size={20}
            className="shrink-0 text-violet-700 transition group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="grid border-t border-violet-100 md:grid-cols-[1.05fr_0.95fr]">
          <div className="p-6 sm:p-8">
            <h2
              id="calculator-title"
              className="text-2xl font-semibold tracking-tight text-slate-950"
            >
              Estimate your plan total
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Choose a plan and enter your enrolled student count to see an
              estimated billing-cycle total.
            </p>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 md:grid-cols-1">
              <label className="block text-sm font-semibold text-slate-800">
                Kamlytics SchoolOS plan
                <select
                  value={selectedPlanId}
                  onChange={(event) => setSelectedPlanId(event.target.value)}
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                >
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} · {plan.currency}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-semibold text-slate-800">
                Enrolled students
                <span className="relative mt-2 block">
                  <Users
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={studentCount}
                    onChange={(event) => setStudentCount(event.target.value)}
                    aria-describedby="student-count-help"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm font-medium text-slate-800 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                  />
                </span>
                <span
                  id="student-count-help"
                  className="mt-1.5 block text-xs font-normal text-slate-500"
                >
                  Use the number of currently enrolled students.
                </span>
              </label>
            </div>
          </div>

          <div className="flex flex-col justify-center border-t border-violet-100 bg-[#f7f4ff] p-6 sm:p-8 md:border-l md:border-t-0">
            <p className="text-sm font-semibold text-slate-600">
              Estimated total per {period}
            </p>
            <div className="mt-2 min-h-11" role="status" aria-live="polite">
              {!validStudentCount ? (
                <p className="text-sm font-medium text-slate-600">
                  Enter a whole number greater than zero.
                </p>
              ) : !estimate ? (
                <p className="text-sm font-medium text-rose-700">
                  We couldn&apos;t calculate this estimate. Please contact
                  Kamlytics SchoolOS for pricing details.
                </p>
              ) : exceedsLimit ? (
                <p className="text-sm font-semibold text-amber-800">
                  This plan supports up to{" "}
                  {selectedPlan.studentLimit?.toLocaleString()} students.
                  Choose a higher-capacity plan or lower the student count.
                </p>
              ) : (
                <>
                  <p className="text-4xl font-semibold tracking-tight text-slate-950">
                    {formatCurrencyMinorUnits(
                      estimate.totalAmountMinor,
                      selectedPlan.currency,
                    )}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {selectedPlan.pricingModel === "per_student"
                      ? `${studentCountNumber.toLocaleString()} students × ${formatCurrencyMinorUnits(estimate.unitAmountMinor, selectedPlan.currency)} per student`
                      : `${selectedPlan.name} flat rate for this billing cycle`}
                  </p>
                </>
              )}
            </div>
            <p className="mt-5 border-t border-violet-200 pt-4 text-xs leading-5 text-slate-600">
              This is an estimate based on your current selection. The invoice
              is calculated from enrolled students when it is created; plan
              limits and the final amount still apply.
            </p>
          </div>
        </div>
      </details>
    </section>
  );
}
