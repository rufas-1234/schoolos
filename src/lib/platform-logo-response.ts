import { eq } from "drizzle-orm";
import { db } from "@/db";
import { platformBranding } from "@/db/schema";
import { getObjectStorage } from "@/lib/storage";

const storagePrefix = "schoolos/";
const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

export function isSchoolOSLogoContentType(contentType: string) {
  return allowedTypes.includes(contentType);
}

export async function getSchoolOSLogoResponse() {
  const [branding] = await db.select({
    objectKey: platformBranding.logoObjectKey,
    fileName: platformBranding.logoFileName,
    contentType: platformBranding.logoContentType,
  }).from(platformBranding).where(eq(platformBranding.id, 1)).limit(1);
  if (
    !branding?.objectKey?.startsWith(storagePrefix)
    || !branding.fileName
    || !branding.contentType
    || !isSchoolOSLogoContentType(branding.contentType)
  ) {
    return Response.json({ error: "Kamlytics SchoolOS logo not found." }, { status: 404 });
  }

  const response = await getObjectStorage().downloadObject({
    objectKey: branding.objectKey,
    fileName: branding.fileName,
    disposition: "inline",
  });
  if (!response) return Response.json({ error: "Kamlytics SchoolOS logo not found." }, { status: 404 });
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(response.body, { status: response.status, headers });
}
