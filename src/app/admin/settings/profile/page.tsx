import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { schoolCurrencies, schools } from "@/db/schema";
import { PracticeWorkspacePanel } from "../practice-workspace-panel";
import { SchoolLogoUpload } from "../school-logo-upload";
import { SchoolCurrencySettings, SchoolSettingsForm } from "../school-settings-form";
import { getSchoolSettingsData } from "../school-settings-data";

export default async function SchoolProfileSettingsPage() {
  const { context, school } = await getSchoolSettingsData();
  const [currencies, practiceWorkspaces] = await Promise.all([
    db.select({
      code: schoolCurrencies.code,
      name: schoolCurrencies.name,
      symbol: schoolCurrencies.symbol,
      isDefault: schoolCurrencies.isDefault,
    }).from(schoolCurrencies)
      .where(eq(schoolCurrencies.schoolId, context.schoolId)),
    context.schoolIsPractice
      ? Promise.resolve([{ publicId: school.publicId }])
      : db.select({ publicId: schools.publicId }).from(schools).where(and(
          eq(schools.practiceParentSchoolId, context.schoolId),
          eq(schools.isPracticeWorkspace, true),
          eq(schools.status, "active"),
          isNull(schools.archivedAt),
        )).limit(1),
  ]);
  const activePracticeWorkspace = practiceWorkspaces[0];

  return (
    <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">School profile</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          Update your school&apos;s profile, branding, currencies, and practice workspace.
        </p>
      </div>
      <div className="mt-6">
        <SchoolSettingsForm school={school} currencies={currencies} />
      </div>
      <div className="mt-8 border-t border-slate-100 pt-7">
        <SchoolLogoUpload logoUrl={school.logoUrl} />
      </div>
      <div className="mt-8 border-t border-slate-100 pt-7">
        <SchoolCurrencySettings currencies={currencies} />
      </div>
      <div className="mt-8 border-t border-slate-100 pt-7">
        <PracticeWorkspacePanel
          isPracticeWorkspace={school.isPracticeWorkspace}
          isPublicDemo={context.schoolIsPublicDemo}
          activePracticeWorkspacePublicId={activePracticeWorkspace?.publicId ?? null}
        />
      </div>
    </section>
  );
}
