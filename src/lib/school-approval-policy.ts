export type SchoolApprovalAdministrator = {
  id: string;
  email: string;
  emailVerified: boolean;
};

export function selectSchoolApprovalAdministrator<T extends SchoolApprovalAdministrator>(
  administrators: T[],
): T | undefined {
  return administrators.find((administrator) => administrator.emailVerified) ?? administrators[0];
}
