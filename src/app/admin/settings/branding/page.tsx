import { SchoolLogoUpload } from "../school-logo-upload";
import { getSchoolSettingsData } from "../school-settings-data";

export default async function SchoolBrandingSettingsPage() {
  const { school } = await getSchoolSettingsData();

  return (
    <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
      <h2 className="text-lg font-semibold text-slate-900">School branding</h2>
      <div className="mt-5">
        <SchoolLogoUpload logoUrl={school.logoUrl} />
      </div>
    </section>
  );
}
