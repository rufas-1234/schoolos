import { and, asc, eq, isNull } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { academicTerms, academicYears, examGradingScales, schoolCurrencies, schoolSmtpSettings, schools } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { GRADING_SCALE_PRESETS } from "@/lib/grading-scale-presets";
import { AcademicTermForm, AcademicYearForm, DeleteAcademicTermForm } from "@/app/admin/academics/academic-forms";
import {
  FamilyPortalSettingsForm,
  SchoolGradingSettingsForm,
  SchoolCurrencySettings,
  SchoolSettingsForm,
} from "./school-settings-form";
import { SchoolLogoUpload } from "./school-logo-upload";
import { PracticeWorkspacePanel } from "./practice-workspace-panel";
import { SchoolSmtpSettingsForm } from "./school-smtp-settings-form";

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
  const [academicYearRows, academicTermRows, smtpSettings] = await Promise.all([
    db.select({
      id: academicYears.id,
      name: academicYears.name,
      startDate: academicYears.startDate,
      endDate: academicYears.endDate,
      status: academicYears.status,
    }).from(academicYears)
      .where(eq(academicYears.schoolId, context.schoolId))
      .orderBy(asc(academicYears.startDate)),
    db.select({
      id: academicTerms.id,
      academicYearId: academicTerms.academicYearId,
      name: academicTerms.name,
      startDate: academicTerms.startDate,
      endDate: academicTerms.endDate,
      examStartDate: academicTerms.examStartDate,
      examEndDate: academicTerms.examEndDate,
    }).from(academicTerms)
      .where(eq(academicTerms.schoolId, context.schoolId))
      .orderBy(asc(academicTerms.startDate)),
    db.select({
      host: schoolSmtpSettings.host,
      port: schoolSmtpSettings.port,
      username: schoolSmtpSettings.username,
      fromName: schoolSmtpSettings.fromName,
      fromEmail: schoolSmtpSettings.fromEmail,
    }).from(schoolSmtpSettings)
      .where(eq(schoolSmtpSettings.schoolId, context.schoolId))
      .limit(1)
      .then((rows) => rows[0] ?? null),
  ]);
  const academicYearsForTerms = academicYearRows.map(({ id, name }) => ({ id, label: name }));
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
      <nav aria-label="School settings sections" className="flex flex-wrap gap-2">
        {[
          ["School profile", "school-profile"],
          ["Branding", "school-branding"],
          ["Academic calendar", "academic-calendar"],
          ["Email delivery", "email-delivery"],
          ["Grading", "grading-settings"],
          ["Student & parent access", "family-portal-settings"],
          ["Currencies", "currency-settings"],
          ["Practice workspace", "practice-workspace"],
        ].map(([label, target]) => (
          <a
            key={target}
            href={`#${target}`}
            className="inline-flex min-h-9 items-center rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            {label}
          </a>
        ))}
      </nav>
      <div className="grid gap-6 2xl:grid-cols-2">
        <section id="school-profile" className="min-w-0 scroll-mt-24 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7 2xl:col-span-2">
          <SchoolSettingsForm school={school} currencies={currencies} />
        </section>
        <section id="school-branding" className="min-w-0 scroll-mt-24 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
          <SchoolLogoUpload logoUrl={school.logoUrl} />
        </section>
        <section id="academic-calendar" className="min-w-0 scroll-mt-24 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7 2xl:col-span-2">
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Academic calendar</h2>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                Configure academic-year and term date ranges. Terms must fit within their year, and date ranges cannot overlap.
              </p>
            </div>
            <div className="grid gap-6 xl:grid-cols-2">
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-800">Academic years</h3>
                <AcademicYearForm />
                {academicYearRows.map((year) => (
                  <details key={year.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                      {year.name} · {year.startDate} – {year.endDate} · {year.status}
                    </summary>
                    <div className="mt-4">
                      <AcademicYearForm record={year} />
                    </div>
                  </details>
                ))}
              </div>
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-800">Academic terms</h3>
                {academicYearsForTerms.length > 0
                  ? <AcademicTermForm years={academicYearsForTerms} />
                  : <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">Add an academic year before configuring terms.</p>}
                {academicTermRows.map((term) => (
                  <details key={term.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                      {academicYearRows.find((year) => year.id === term.academicYearId)?.name ?? "Academic year"} · {term.name} · {term.startDate} – {term.endDate}
                    </summary>
                    <div className="mt-4 space-y-4">
                      <AcademicTermForm years={academicYearsForTerms} record={term} />
                      <DeleteAcademicTermForm termId={term.id} termName={term.name} />
                    </div>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>
        <section id="email-delivery" className="min-w-0 scroll-mt-24 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7 2xl:col-span-2">
          <SchoolSmtpSettingsForm schoolName={school.name} settings={smtpSettings} />
        </section>
        <section id="grading-settings" className="min-w-0 scroll-mt-24 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
          <SchoolGradingSettingsForm key={defaultChoice} gradingScales={gradingScales} defaultChoice={defaultChoice} />
        </section>
        <section id="family-portal-settings" className="min-w-0 scroll-mt-24 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
          <FamilyPortalSettingsForm
            studentPortalEnabled={school.studentPortalEnabled}
            parentPortalEnabled={school.parentPortalEnabled}
          />
        </section>
        <section id="currency-settings" className="min-w-0 scroll-mt-24 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
          <SchoolCurrencySettings currencies={currencies} />
        </section>
        <div id="practice-workspace" className="scroll-mt-24 2xl:col-span-2">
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
