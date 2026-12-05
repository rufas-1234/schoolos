import { eq } from "drizzle-orm";
import { db } from "@/db";
import { platformBranding } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/platform-access";
import { matchesFileSignature } from "@/lib/file-signature";
import { getObjectStorage, isObjectStorageConfigured } from "@/lib/storage";
import { getBoundedRequest, maxUploadRequestBodyBytes } from "@/lib/request-body-limit";

export const runtime = "nodejs";

const maxFileSize = 4 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const storagePrefix = "schoolos/";

export async function GET() {
  const [branding] = await db.select({
    objectKey: platformBranding.logoObjectKey,
    fileName: platformBranding.logoFileName,
    contentType: platformBranding.logoContentType,
  }).from(platformBranding).where(eq(platformBranding.id, 1)).limit(1);
  if (
    !branding?.objectKey?.startsWith(storagePrefix)
    || !branding.fileName
    || !branding.contentType
    || !allowedTypes.has(branding.contentType)
  ) {
    return Response.json({ error: "SchoolOS logo not found." }, { status: 404 });
  }

  const response = await getObjectStorage().downloadObject({
    objectKey: branding.objectKey,
    fileName: branding.fileName,
    disposition: "inline",
  });
  if (!response) return Response.json({ error: "SchoolOS logo not found." }, { status: 404 });
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(response.body, { status: response.status, headers });
}

export async function POST(request: Request) {
  const actor = await requirePlatformAdmin();
  const bounded = await getBoundedRequest(request, maxUploadRequestBodyBytes);
  if (!bounded.ok) return bounded.response;
  const formData = await bounded.request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Choose an image file for the SchoolOS logo." }, { status: 400 });
  }
  if (file.size === 0 || file.size > maxFileSize || !allowedTypes.has(file.type)) {
    return Response.json({ error: "Choose a PNG, JPEG, or WebP image no larger than 4 MB." }, { status: 400 });
  }
  if (!isObjectStorageConfigured()) {
    return Response.json({ error: "Uploads are unavailable because object storage is not configured." }, { status: 503 });
  }

  const body = new Uint8Array(await file.arrayBuffer());
  if (!matchesFileSignature(file.type, body)) {
    return Response.json({ error: "The selected file contents do not match a supported image format." }, { status: 400 });
  }
  const uploaded = await getObjectStorage().uploadObject({
    contentType: file.type,
    fileName: file.name,
    schoolPublicId: "schoolos",
    body,
  });
  await db.insert(platformBranding).values({
    id: 1,
    logoObjectKey: uploaded.objectKey,
    logoFileName: file.name.slice(0, 160) || "schoolos-logo",
    logoContentType: file.type,
    updatedBy: actor.id,
  }).onDuplicateKeyUpdate({
    set: {
      logoObjectKey: uploaded.objectKey,
      logoFileName: file.name.slice(0, 160) || "schoolos-logo",
      logoContentType: file.type,
      updatedBy: actor.id,
    },
  });
  return Response.json({ success: true });
}
