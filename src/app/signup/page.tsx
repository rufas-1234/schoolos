import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  GraduationCap,
  ShieldCheck,
  Users,
} from "lucide-react";
import { db } from "@/db";
import { subscriptionPlans } from "@/db/schema";
import { isMultiSchoolEnabled } from "@/lib/school-context-policy";
import { subscriptionModules } from "@/lib/subscription-policy";
import { SchoolSignupForm } from "./school-signup-form";
import { MarketingFooter } from "@/components/marketing-footer";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  googleSchoolSignupCookieName,
  isGoogleProvider,
  parseGoogleSchoolSignupCookie,
} from "@/lib/google-school-signup-policy";

export const metadata: Metadata = {
  title: "Create your school | Kamlytics SchoolOS",
  description:
    "Set up your Kamlytics SchoolOS school workspace and submit it for platform review.",
};

const signupSteps = [
  { icon: Building2, label: "School details", tone: "bg-orange-50 text-orange-700" },
  { icon: Users, label: "Administrator account", tone: "bg-violet-50 text-violet-700" },
  { icon: ShieldCheck, label: "Review and approval", tone: "bg-emerald-50 text-emerald-700" },
];

type SignupSearchParams = { plan?: string | string[]; google?: string | string[] };

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatPrice(amount: string, currency: string) {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<SignupSearchParams>;
}) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const googleSignupFlow = parseGoogleSchoolSignupCookie(
    cookieStore.get(googleSchoolSignupCookieName)?.value,
  );
  const requestedPlanPublicId = first(params.plan) ?? googleSignupFlow?.planPublicId;
  let googleAdmin: { name: string; email: string } | null = null;
  if (googleSignupFlow) {
    const supabase = await createSupabaseServerClient();
    const { data: { user: providerUser } } = await supabase.auth.getUser();
    if (providerUser?.email && providerUser.email_confirmed_at && isGoogleProvider(providerUser.app_metadata)) {
      const metadataName = providerUser.user_metadata?.full_name ?? providerUser.user_metadata?.name;
      googleAdmin = {
        name: typeof metadataName === "string" && metadataName.trim()
          ? metadataName.trim().slice(0, 255)
          : providerUser.email.slice(0, 255),
        email: providerUser.email,
      };
    }
  }
  const [selectedPlans, trialPlans] = await Promise.all([
    requestedPlanPublicId
      ? db.select({
          publicId: subscriptionPlans.publicId,
          name: subscriptionPlans.name,
          pricingModel: subscriptionPlans.pricingModel,
          interval: subscriptionPlans.billingInterval,
          currency: subscriptionPlans.currency,
          amount: subscriptionPlans.amount,
          studentLimit: subscriptionPlans.studentLimit,
          branchLimit: subscriptionPlans.branchLimit,
          includedModules: subscriptionPlans.includedModules,
        }).from(subscriptionPlans)
          .where(and(
            eq(subscriptionPlans.publicId, requestedPlanPublicId),
            eq(subscriptionPlans.isActive, true),
            eq(subscriptionPlans.isTrial, false),
          ))
          .limit(1)
      : Promise.resolve([]),
    db.select({ trialDays: subscriptionPlans.trialDays }).from(subscriptionPlans)
      .where(and(
        eq(subscriptionPlans.isTrial, true),
        eq(subscriptionPlans.isActive, true),
      ))
      .limit(1),
  ]);
  const selectedPlanRow = selectedPlans[0];
  const selectedPlan = selectedPlanRow
    ? {
        publicId: selectedPlanRow.publicId,
        name: selectedPlanRow.name,
        price: formatPrice(selectedPlanRow.amount, selectedPlanRow.currency),
        billingLabel: selectedPlanRow.pricingModel === "per_student"
          ? `per student / ${selectedPlanRow.interval.replace("ly", "")}`
          : `per ${selectedPlanRow.interval.replace("ly", "")}`,
        studentLimit: selectedPlanRow.studentLimit === null
          ? "No student limit"
          : `Up to ${selectedPlanRow.studentLimit.toLocaleString()} students`,
        branchLimit: selectedPlanRow.branchLimit === null
          ? "No branch limit"
          : `${selectedPlanRow.branchLimit.toLocaleString()} ${selectedPlanRow.branchLimit === 1 ? "branch" : "branches"}`,
        includedModules: selectedPlanRow.includedModules.includes("all")
          ? ["All Kamlytics SchoolOS modules"]
          : selectedPlanRow.includedModules
              .map((key) => subscriptionModules.find((module) => module.key === key)?.label ?? key),
        trialDays: trialPlans[0] ? Math.max(trialPlans[0].trialDays, 1) : 0,
      }
    : null;
  const enabled =
    isMultiSchoolEnabled() && Boolean(process.env.DATABASE_URL?.trim());

  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#fffdf9] text-slate-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[760px] bg-[radial-gradient(ellipse_at_68%_30%,rgba(233,222,255,0.72),transparent_42%),radial-gradient(ellipse_at_11%_12%,rgba(255,235,211,0.72),transparent_35%)]"
      />
      <div className="relative mx-auto flex min-h-dvh max-w-[1440px] flex-col px-5 sm:px-8 lg:px-10">
        <header className="flex items-center justify-between gap-4 py-5 sm:py-6">
          <Link
            href="/"
            aria-label="Kamlytics SchoolOS home"
            className="flex items-center gap-2.5"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#f38020] text-white shadow-[0_7px_18px_-8px_rgba(243,128,32,0.85)]">
              <GraduationCap size={23} />
            </span>
            <span className="text-[19px] font-extrabold tracking-[-0.06em] text-slate-950">
              Kamlytics SchoolOS
            </span>
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-white hover:text-violet-800"
          >
            <ArrowLeft size={15} />
            <span className="hidden sm:inline">Already have an account? Sign in</span>
            <span className="sm:hidden">Sign in</span>
          </Link>
        </header>

        <div className="grid flex-1 items-start gap-8 pb-10 pt-3 sm:pb-12 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-14 lg:py-10 2xl:gap-20">
          <section className="order-2 mx-auto w-full max-w-[610px] pb-2 lg:order-1 lg:mx-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-100 bg-white/80 px-3.5 py-2 text-[11px] font-semibold text-violet-800 shadow-sm sm:text-xs">
              <span className="h-2 w-2 rounded-full bg-[#f38020]" />
              Start with your school
            </div>
            <h1 className="!normal-case mt-6 text-[clamp(2.8rem,5.3vw,5.25rem)] font-semibold leading-[1.02] tracking-[-0.07em] text-slate-950">
              <span className="block">Your school,</span>
              <span className="block text-violet-700">in clear view.</span>
            </h1>
            <p className="mt-5 max-w-[520px] text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              Create a workspace for your school and its administrator. After
              you submit the application, the Kamlytics SchoolOS team reviews it before
              access is enabled.
            </p>
            {requestedPlanPublicId && !selectedPlan && (
              <p role="status" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
                That plan is no longer available. You can still submit a school application without a plan, or choose another active plan from{" "}
                <Link href="/pricing" className="font-semibold underline">pricing</Link>.
              </p>
            )}

            <div className="mt-8 grid gap-2.5 sm:grid-cols-3 lg:max-w-[590px]">
              {signupSteps.map(({ icon: Icon, label, tone }) => (
                <div
                  key={label}
                  className="flex items-center gap-2.5 rounded-2xl border border-white/80 bg-white/75 px-3 py-3 shadow-sm sm:flex-col sm:items-start sm:gap-3 sm:p-4"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}
                  >
                    <Icon size={18} />
                  </span>
                  <span className="text-xs font-semibold text-slate-700 sm:text-[11px]">
                    {label}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-8 flex items-center gap-2 border-t border-slate-200/80 pt-5 text-xs font-medium text-slate-500">
              <ShieldCheck size={16} className="text-violet-700" />
              Your school stays pending until an administrator approves it.
            </div>
          </section>

          <div className="order-1 mx-auto w-full max-w-[690px] lg:order-2 lg:ml-auto">
            <section
              aria-labelledby="signup-title"
              className="rounded-[28px] border border-violet-100/90 bg-white/95 p-5 shadow-[0_30px_90px_-42px_rgba(80,51,129,0.34)] backdrop-blur-xl sm:rounded-[32px] sm:p-8 lg:p-9"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#f38020] text-white shadow-sm">
                    <GraduationCap size={22} />
                  </span>
                  <span className="text-sm font-bold tracking-tight text-slate-950">
                    Kamlytics SchoolOS
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-100 bg-violet-50/80 px-2.5 py-1.5 text-[10px] font-semibold text-violet-800 sm:text-[11px]">
                  <ShieldCheck size={12} />
                  School application
                </span>
              </div>

              <div className="mt-6 sm:mt-7">
                <p className="text-[10px] font-bold uppercase tracking-[0.19em] text-orange-700">
                  Create a workspace
                </p>
                <h2
                  id="signup-title"
                  className="!normal-case mt-2 text-2xl font-semibold tracking-[-0.05em] text-slate-950 sm:text-3xl"
                >
                  Create your school workspace
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Enter your school and administrator details to get started.
                </p>
              </div>

              {!enabled ? (
                <div
                  role="alert"
                  className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900"
                >
                  School signup is currently unavailable. Please contact
                  Kamlytics SchoolOS support.
                </div>
              ) : (
                <SchoolSignupForm selectedPlan={selectedPlan} googleAdmin={googleAdmin} />
              )}

              <div className="mt-6 border-t border-slate-100 pt-5">
                <Link
                  href="/guide"
                  className="inline-flex items-center gap-2 text-sm font-medium text-violet-700 underline decoration-violet-200 underline-offset-4 transition hover:text-violet-900"
                >
                  <BookOpen size={15} />
                  Read the Kamlytics SchoolOS user guide
                </Link>
              </div>
            </section>
          </div>
        </div>

        <MarketingFooter />
      </div>
    </main>
  );
}
