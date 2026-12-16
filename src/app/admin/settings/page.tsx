import { and, asc, eq, isNull } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { examGradingScales, schoolCurrencies, schools } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { GRADING_SCALE_PRESETS } from "@/lib/grading-scale-presets";
import {
  FamilyPortalSettingsForm,
  SchoolGradingSettingsForm,
  SchoolCurrencySettings,
  SchoolSettingsForm,
} from "./school-settings-form";
import { SchoolLogoUpload } from "./school-logo-upload";
import { PracticeWorkspacePanel } from "./practice-workspace-panel";

export default async function SchoolSettingsPage() {
  const context = await requireSchoolPermission("school.settings.manage");
  const [school] = await db.select().from(schools).where(eq(schools.id, context.schoolId)).limit(1);
  if (!school) notFound();
  const currencies = await db.select({
    code: schoolCurrencies.code,
    name: schoolCurrencies.name,
    symbol: schoolCurrencies.symbol,
    isDefault: schoolCurrencies.isDefault,
  }).from(schoolCurrencies).where(eq(schoolCurrencies.schoolId, context.schoolId));
  const gradingScales = await db.select({
    id: examGradingScales.id,
    name: examGradingScales.name,
    isDefault: examGradingScales.isDefault,
  }).from(examGradingScales)
    .where(eq(examGradingScales.schoolId, context.schoolId))
    .orderBy(asc(examGradingScales.id));
  const defaultScale = gradingScales.find((scale) => scale.isDefault);
  const defaultPreset = GRADING_SCALE_PRESETS.find((preset) => preset.name === defaultScale?.name);
  const defaultChoice = defaultPreset
    ? `preset:${defaultPreset.id}`
    : defaultScale
      ? `scale:${defaultScale.id}`
      : "";
  const [activePracticeWorkspace] = context.schoolIsPractice
    ? [{ publicId: school.publicId }]
    : await db.select({ publicId: schools.publicId }).from(schools).where(and(
        eq(schools.practiceParentSchoolId, context.schoolId),
        eq(schools.isPracticeWorkspace, true),
        eq(schools.status, "active"),
        isNull(schools.archivedAt),
      )).limit(1);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-7">
      <div>
        <p className="text-sm font-medium text-violet-700">Administration</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">School profile</h1>
        <p className="mt-2 text-sm text-slate-500">
          Keep your school&apos;s core information and regional settings up to date.
        </p>
      </div>
      <div className="grid gap-6 2xl:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7 2xl:col-span-2">
          <SchoolSettingsForm school={school} currencies={currencies} />
        </section>
        <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
          <SchoolLogoUpload logoUrl={school.logoUrl} />
        </section>
        <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
          <SchoolGradingSettingsForm key={defaultChoice} gradingScales={gradingScales} defaultChoice={defaultChoice} />
        </section>
        <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
          <FamilyPortalSettingsForm
            studentPortalEnabled={school.studentPortalEnabled}
            parentPortalEnabled={school.parentPortalEnabled}
          />
        </section>
        <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
          <SchoolCurrencySettings currencies={currencies} />
        </section>
        <div className="2xl:col-span-2">
          <PracticeWorkspacePanel
            isPracticeWorkspace={school.isPracticeWorkspace}
            isPublicDemo={context.schoolIsPublicDemo}
            activePracticeWorkspacePublicId={activePracticeWorkspace?.publicId ?? null}
          />
        </div>
      </div>
    </div>
  );
}
