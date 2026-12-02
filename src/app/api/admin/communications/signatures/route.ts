import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, schoolSignatureFiles, uploadedFiles } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { matchesFileSignature } from "@/lib/file-signature";
import { getBoundedRequest, maxUploadRequestBodyBytes } from "@/lib/request-body-limit";
import { getObjectStorage, isObjectStorageConfigured } from "@/lib/storage";

export const runtime = "nodejs";

const maxFileSize = 4 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  const context = await requireSchoolPermission(["communications.manage", "school.settings.manage", "roles.manage"]);
  const bounded = await getBoundedRequest(request, maxUploadRequestBodyBytes);
  if (!bounded.ok) return bounded.response;

  const formData = await bounded.request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Choose an image file for this signature." }, { status: 400 });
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

  const fileName = file.name.slice(0, 160);
  const publicId = randomUUID();
  const uploaded = await getObjectStorage().uploadObject({
    contentType: file.type,
    fileName,
    schoolPublicId: context.schoolPublicId,
    body,
  });

  try {
    await db.transaction(async (tx) => {
      await tx.insert(uploadedFiles).values({
        publicId,
        schoolId: context.schoolId,
        uploadedBy: context.user.id,
        storageKey: uploaded.objectKey,
        fileName,
        contentType: file.type,
        byteSize: file.size,
      });
      const [storedFile] = await tx.select({ id: uploadedFiles.id })
        .from(uploadedFiles).where(and(
          eq(uploadedFiles.schoolId, context.schoolId),
          eq(uploadedFiles.publicId, publicId),
        )).limit(1);
      if (!storedFile) throw new Error("The uploaded signature could not be loaded after saving.");
      await tx.insert(schoolSignatureFiles).values({
        schoolId: context.schoolId,
        uploadedFileId: storedFile.id,
        uploadedBy: context.user.id,
      });
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "communications.signature_uploaded",
        resourceType: "school_signature_file",
        resourcePublicId: publicId,
        changedFields: ["signature"],
      });
    });
  } catch (error) {
    try {
      await getObjectStorage().deleteObject(uploaded.objectKey);
    } catch (cleanupError) {
      console.error("Could not remove a communication signature after its database save failed.", {
        objectKey: uploaded.objectKey,
        error: cleanupError,
      });
    }
    throw error;
  }

  return Response.json({ success: true, publicId, fileName });
}
