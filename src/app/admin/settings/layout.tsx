import type { ReactNode } from "react";
import {
  AcademicCalendarSectionLink,
  EmailDeliverySectionLink,
  FamilyPortalSettingsSectionLink,
  GradingSettingsSectionLink,
  SchoolBrandingSectionLink,
  SchoolProfileSectionLink,
} from "./school-settings-section-links";

export default function SchoolSettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-7">
      <div>
        <p className="text-sm font-medium text-violet-700">Administration</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">School settings</h1>
        <p className="mt-2 text-sm text-slate-500">
          Manage your school profile, academic calendar, email delivery, and access settings.
        </p>
      </div>
      <nav aria-label="School settings sections" className="flex flex-wrap gap-2">
        <SchoolProfileSectionLink />
        <SchoolBrandingSectionLink />
        <AcademicCalendarSectionLink />
        <EmailDeliverySectionLink />
        <GradingSettingsSectionLink />
        <FamilyPortalSettingsSectionLink />
      </nav>
      {children}
    </div>
  );
}
