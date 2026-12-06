export function withImageCacheKey(source: string, key: string): string {
  const separator = source.includes("?") ? "&" : "?";
  return `${source}${separator}v=${encodeURIComponent(key)}`;
}

export function studentPhotoSource(
  publicId: string,
  objectKey: string,
  audience: "admin" | "portal" = "admin",
): string {
  const source = audience === "portal"
    ? `/api/portal/student/${publicId}/photo`
    : `/api/admin/students/${publicId}/photo`;
  return withImageCacheKey(source, objectKey);
}

export function hasImageCacheKey(request: Request, key: string): boolean {
  return new URL(request.url).searchParams.get("v") === key;
}

export function setPrivateImageCacheHeaders(headers: Headers): void {
  headers.set("Cache-Control", "private, max-age=31536000, immutable");
  const vary = headers.get("Vary")?.split(",").map((value) => value.trim()) ?? [];
  if (!vary.some((value) => value.toLowerCase() === "cookie")) {
    headers.set("Vary", [...vary, "Cookie"].filter(Boolean).join(", "));
  }
}
