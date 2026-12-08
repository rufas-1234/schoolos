import { parsePhoneNumber, isPossiblePhoneNumber, isValidPhoneNumber, type CountryCode } from "libphonenumber-js";
import { z } from "zod";

export const phoneNumberError = "Enter a valid phone number with its country calling code, for example +211 9XX XXX XXX.";

export const defaultPhoneCountry: CountryCode = "SS";

export function isUnchangedInvalidPhoneNumber(value: string, previousValue: string | null): boolean {
  const submittedValue = value.trim();
  const previous = previousValue?.trim() ?? "";
  return Boolean(previous) && submittedValue === previous && !isValidPhoneNumber(previous);
}

/** Store phone numbers in E.164 format so they work consistently across countries. */
export function normalizePhoneNumber(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const phone = parsePhoneNumber(trimmed);
    return phone.isValid() ? phone.number : null;
  } catch {
    return null;
  }
}

export const optionalPhoneField = z.string().trim().max(40)
  .refine((value) => !value || isValidPhoneNumber(value), phoneNumberError)
  .transform((value) => value ? normalizePhoneNumber(value)! : "");

export const requiredPhoneField = z.string().trim().max(40)
  .refine((value) => isValidPhoneNumber(value), phoneNumberError)
  .transform((value) => normalizePhoneNumber(value)!);

export function getPhoneNumberHint(value: string, country: CountryCode = defaultPhoneCountry): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const phone = parsePhoneNumber(trimmed, country);
    if (!phone.isPossible()) return "This number is too short or too long for that country code.";
    if (!phone.isValid()) return "Check the number format for that country code.";
    return "Valid international number.";
  } catch {
    return "Check the country calling code and number.";
  }
}

export function isPhoneNumberPossible(value: string, country: CountryCode = defaultPhoneCountry): boolean {
  return !value.trim() || isPossiblePhoneNumber(value.trim(), country);
}
