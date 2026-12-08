export function getAuthRedirectUrl(path: string, fallbackOrigin: string): string {
  const siteUrl = process.env.BETTER_AUTH_URL?.trim() || fallbackOrigin;
  return new URL(path, siteUrl).toString();
}
