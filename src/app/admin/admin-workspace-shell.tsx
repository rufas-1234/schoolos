import type { ReactNode } from "react";
import { and, eq } from "drizzle-orm";
import { AdminShell } from "@/components/admin-shell";
import { db } from "@/db";
import {
  schoolPrintFormats,
  schoolPrintHeadings,
  schoolPrintSettings,
  schools,
  staffMembers,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { isPlatformAdminEmail } from "@/lib/platform-admin-policy";
import { getSchoolAcademicYearSelection } from "@/lib/academic-year-selection";
import { sidebarColorSchema } from "@/lib/sidebar-appearance";
import { printRuntimeConfigSchema } from "@/lib/tools-policy";

export const adminPagePermissions = [
  "dashboard.view", "school.settings.manage", "academics.manage", "academics.delete",
  "staff.manage", "roles.manage", "fees.manage", "payments.record", "accounts.manage",
  "inventory.manage", "library.manage", "dormitories.manage", "transport.manage", "clubs.manage",
  "examinations.create", "examinations.delete", "results.enter", "results.approve", "results.publish",
  "students.view", "students.create", "students.update",
  "governance.view", "governance.manage",
] as const;

export async function AdminWorkspaceShell({ children, billingPage = false }: { children: ReactNode; billingPage?: boolean }) {
  const context = await requireSchoolPermission(
    billingPage ? "school.settings.manage" : adminPagePermissions,
    billingPage ? { allowExpiredSubscription: true } : undefined,
  );
  const [academicYearSelection, [linkedStaffRecord], [schoolAppearance], [printSettings], [defaultHeading], printFormats] = await Promise.all([
    getSchoolAcademicYearSelection(context.schoolId),
    db.select({ id: staffMembers.id }).from(staffMembers).where(and(
      eq(staffMembers.schoolId, context.schoolId),
      eq(staffMembers.linkedUserId, context.user.id),
      eq(staffMembers.status, "active"),
    )).limit(1),
    db.select({ sidebarColor: schools.sidebarColor }).from(schools)
      .where(eq(schools.id, context.schoolId)).limit(1),
    db.select({
      pageSize: schoolPrintSettings.pageSize,
      orientation: schoolPrintSettings.orientation,
      marginMm: schoolPrintSettings.marginMm,
      showSchoolLogo: schoolPrintSettings.showSchoolLogo,
      footerText: schoolPrintSettings.footerText,
      showFooterLogo: schoolPrintSettings.showFooterLogo,
    }).from(schoolPrintSettings).where(eq(schoolPrintSettings.schoolId, context.schoolId)).limit(1),
    db.select({
      title: schoolPrintHeadings.title,
      subtitle: schoolPrintHeadings.subtitle,
    }).from(schoolPrintHeadings).where(and(
      eq(schoolPrintHeadings.schoolId, context.schoolId),
      eq(schoolPrintHeadings.isDefault, true),
    )).limit(1),
    db.select({
      documentType: schoolPrintFormats.documentType,
      pageSize: schoolPrintFormats.pageSize,
      orientation: schoolPrintFormats.orientation,
      marginMm: schoolPrintFormats.marginMm,
      showSchoolLogo: schoolPrintFormats.showSchoolLogo,
      footerText: schoolPrintFormats.footerText,
      showFooterLogo: schoolPrintFormats.showFooterLogo,
      headingTitle: schoolPrintHeadings.title,
      headingSubtitle: schoolPrintHeadings.subtitle,
    }).from(schoolPrintFormats).leftJoin(schoolPrintHeadings, and(
      eq(schoolPrintHeadings.id, schoolPrintFormats.headingId),
      eq(schoolPrintHeadings.schoolId, context.schoolId),
    )).where(and(
      eq(schoolPrintFormats.schoolId, context.schoolId),
      eq(schoolPrintFormats.status, "active"),
    )),
  ]);
  const printConfig = printRuntimeConfigSchema.parse({
    defaults: {
      pageSize: printSettings?.pageSize ?? "A4",
      orientation: printSettings?.orientation ?? "portrait",
      marginMm: printSettings?.marginMm ?? 12,
      showSchoolLogo: printSettings?.showSchoolLogo ?? true,
      footerText: printSettings?.footerText ?? null,
      showFooterLogo: printSettings?.showFooterLogo ?? false,
      heading: defaultHeading ? {
        title: defaultHeading.title,
        subtitle: defaultHeading.subtitle,
      } : null,
    },
    formats: printFormats.map((format) => ({
      documentType: format.documentType,
      pageSize: format.pageSize,
      orientation: format.orientation,
      marginMm: format.marginMm,
      showSchoolLogo: format.showSchoolLogo,
      footerText: format.footerText,
      showFooterLogo: format.showFooterLogo,
      heading: format.headingTitle ? {
        title: format.headingTitle,
        subtitle: format.headingSubtitle ?? "",
      } : null,
    })),
  });
  return <AdminShell
    schoolName={context.schoolName}
    schoolMotto={context.schoolMotto}
    schoolLogoUrl={context.schoolLogoUrl}
    schoolEmail={context.schoolEmail}
    schoolPhone={context.schoolPhone}
    schoolAddress={context.schoolAddress}
    userName={context.user.name}
    hasProfilePhoto={Boolean(context.user.image?.startsWith(`${context.user.id}/`))}
    profilePhotoVersion={context.user.image?.startsWith(`${context.user.id}/`) ? context.user.image : null}
    roleNames={context.roleNames}
    permissions={context.grantedPermissions}
    activeSchoolPublicId={context.schoolPublicId}
    schoolChoices={context.schoolChoices}
    multiSchoolEnabled={context.multiSchoolEnabled}
    workspaceIsPractice={context.schoolIsPractice}
    workspaceIsPublicDemo={context.schoolIsPublicDemo}
    sidebarColor={sidebarColorSchema.parse(schoolAppearance?.sidebarColor ?? "none")}
    isPlatformAdmin={isPlatformAdminEmail(context.user.email)}
    linkedStaffMember={Boolean(linkedStaffRecord)}
    academicYears={academicYearSelection.years.map(({ id, name }) => ({ id, name }))}
    selectedAcademicYearId={academicYearSelection.selectedYear?.id ?? null}
  >
    <div data-school-print-config={JSON.stringify(printConfig)}>{children}</div>
  </AdminShell>;
}
