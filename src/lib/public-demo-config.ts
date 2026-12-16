export const publicDemoRoleOptions = [
  { key: "admin", label: "School administrator", roleName: "School administrator", env: "PUBLIC_DEMO_ADMIN_EMAIL", description: "Explore school setup and day-to-day administration." },
  { key: "teacher", label: "Teacher", roleName: "Teacher", env: "PUBLIC_DEMO_TEACHER_EMAIL", description: "See class, attendance, and assessment workflows." },
  { key: "accountant", label: "Accountant", roleName: "Accountant", env: "PUBLIC_DEMO_ACCOUNTANT_EMAIL", description: "Explore fees, payments, payroll, and reports." },
  { key: "principal", label: "Principal", roleName: "Principal", env: "PUBLIC_DEMO_PRINCIPAL_EMAIL", description: "Review school-wide academic and operational oversight." },
  { key: "librarian", label: "Librarian", roleName: "Librarian", env: "PUBLIC_DEMO_LIBRARIAN_EMAIL", description: "See library records and lending workflows." },
] as const;

export type PublicDemoRoleKey = (typeof publicDemoRoleOptions)[number]["key"];

export function getPublicDemoSchoolPublicId() {
  return process.env.PUBLIC_DEMO_SCHOOL_PUBLIC_ID?.trim() || null;
}

export function getConfiguredPublicDemoRoles() {
  return publicDemoRoleOptions.flatMap((role) => {
    const email = process.env[role.env]?.trim().toLowerCase();
    return email ? [{ ...role, email }] : [];
  });
}

export function getConfiguredPublicDemoRole(key: string) {
  return getConfiguredPublicDemoRoles().find((role) => role.key === key) ?? null;
}
