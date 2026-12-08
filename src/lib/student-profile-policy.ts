function normalizeEmail(email: string | null | undefined): string {
  return email?.trim().toLowerCase() ?? "";
}

export function shouldSyncStudentLoginEmail(
  currentStudentEmail: string | null | undefined,
  requestedStudentEmail: string | null | undefined,
  linkedAccountEmail: string | null | undefined,
): boolean {
  const requestedEmail = normalizeEmail(requestedStudentEmail);
  return Boolean(
    requestedEmail
    && normalizeEmail(currentStudentEmail) !== requestedEmail
    && normalizeEmail(linkedAccountEmail) !== requestedEmail,
  );
}
