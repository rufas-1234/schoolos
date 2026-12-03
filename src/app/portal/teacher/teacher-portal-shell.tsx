"use client";

import { PortalShell } from "@/components/portal-shell";
import {
  buildTeacherPortalMobileNavigation,
  buildTeacherPortalNavigation,
} from "./teacher-portal-navigation";

export function TeacherPortalShell({
  children,
  schoolName,
  schoolLogoUrl,
  schoolAddress,
  schoolPhone,
  schoolEmail,
  teacherName,
  schoolChoices,
  currentSchoolPublicId,
  permissions,
  linkedStaffMember,
  homeHref = "/portal/teacher",
}: {
  children: React.ReactNode;
  schoolName: string;
  schoolLogoUrl: string | null;
  schoolAddress: string | null;
  schoolPhone: string | null;
  schoolEmail: string | null;
  teacherName: string;
  schoolChoices: { schoolPublicId: string; schoolName: string; isPracticeWorkspace: boolean }[];
  currentSchoolPublicId: string;
  permissions: readonly string[];
  linkedStaffMember: boolean;
  homeHref?: string;
}) {
  return (
    <PortalShell
      schoolName={schoolName}
      schoolLogoUrl={schoolLogoUrl}
      schoolAddress={schoolAddress}
      schoolPhone={schoolPhone}
      schoolEmail={schoolEmail}
      userName={teacherName}
      portalLabel="Teacher Portal"
      navigation={buildTeacherPortalNavigation(permissions, homeHref, linkedStaffMember)}
      mobileNavigation={buildTeacherPortalMobileNavigation(permissions, homeHref)}
      systemWorkspace
      searchScope="teaching"
      schoolChoices={schoolChoices}
      currentSchoolPublicId={currentSchoolPublicId}
    >
      {children}
    </PortalShell>
  );
}
