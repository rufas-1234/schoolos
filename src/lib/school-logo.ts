import { withImageCacheKey } from "./image-cache";

export function schoolLogoSource(logoUrl: string | null): string | null {
  if (!logoUrl) return null;
  return logoUrl.startsWith("https://")
    ? logoUrl
    : withImageCacheKey("/api/admin/settings/logo", logoUrl);
}
