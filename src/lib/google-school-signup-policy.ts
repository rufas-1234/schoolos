export const googleSchoolSignupCookieName = "schoolos_google_school_signup";
export const googleSchoolSignupCookieMaxAge = 10 * 60;

const publicIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createGoogleSchoolSignupCookieValue(planPublicId?: string) {
  return planPublicId && publicIdPattern.test(planPublicId)
    ? `v1.${planPublicId.toLowerCase()}`
    : "v1";
}

export function parseGoogleSchoolSignupCookie(value: string | undefined) {
  if (value === "v1") return { planPublicId: undefined };
  const match = value?.match(/^v1\.([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i);
  return match ? { planPublicId: match[1].toLowerCase() } : null;
}

export function isGoogleProvider(appMetadata: Record<string, unknown> | null | undefined) {
  return appMetadata?.provider === "google"
    || (Array.isArray(appMetadata?.providers) && appMetadata.providers.includes("google"));
}
