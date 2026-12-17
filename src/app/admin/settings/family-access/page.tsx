import { FamilyPortalSettingsForm } from "../school-settings-form";
import { getSchoolSettingsData } from "../school-settings-data";

export default async function FamilyAccessSettingsPage() {
  const { school } = await getSchoolSettingsData();

  return (
    <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
      <FamilyPortalSettingsForm
        studentPortalEnabled={school.studentPortalEnabled}
        parentPortalEnabled={school.parentPortalEnabled}
      />
    </section>
  );
}
