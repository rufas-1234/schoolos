import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { examGradingScales } from "@/db/schema";
import { GRADING_SCALE_PRESETS } from "@/lib/grading-scale-presets";
import { SchoolGradingSettingsForm } from "../school-settings-form";
import { getSchoolSettingsData } from "../school-settings-data";

export default async function GradingSettingsPage() {
  const { context } = await getSchoolSettingsData();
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

  return (
    <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
      <SchoolGradingSettingsForm
        key={defaultChoice}
        gradingScales={gradingScales}
        defaultChoice={defaultChoice}
      />
    </section>
  );
}
