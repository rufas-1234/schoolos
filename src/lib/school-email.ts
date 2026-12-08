import { isValidEmailAddress } from "./fee-email";

export function resolveSchoolEmailRecipient(
  schoolEmail: string | null,
  administratorEmail: string | null,
): string | null {
  for (const candidate of [schoolEmail, administratorEmail]) {
    const email = candidate?.trim();
    if (email && isValidEmailAddress(email)) return email;
  }
  return null;
}
