import type { ReactNode } from "react";
import Link from "next/link";

function SchoolSettingsSectionLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-9 items-center rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
    >
      {children}
    </Link>
  );
}

export function SchoolProfileSectionLink() {
  return <SchoolSettingsSectionLink href="/admin/settings/profile">School profile</SchoolSettingsSectionLink>;
}

export function SchoolBrandingSectionLink() {
  return <SchoolSettingsSectionLink href="/admin/settings/branding">Branding</SchoolSettingsSectionLink>;
}

export function AcademicCalendarSectionLink() {
  return <SchoolSettingsSectionLink href="/admin/settings/academic-calendar">Academic calendar</SchoolSettingsSectionLink>;
}

export function EmailDeliverySectionLink() {
  return <SchoolSettingsSectionLink href="/admin/settings/email-delivery">Email delivery</SchoolSettingsSectionLink>;
}

export function GradingSettingsSectionLink() {
  return <SchoolSettingsSectionLink href="/admin/settings/grading">Grading</SchoolSettingsSectionLink>;
}

export function FamilyPortalSettingsSectionLink() {
  return <SchoolSettingsSectionLink href="/admin/settings/family-access">Student &amp; parent access</SchoolSettingsSectionLink>;
}
