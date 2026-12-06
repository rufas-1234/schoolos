import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import {
  examReportSignatures,
  examTeacherSignatures,
  schoolCommunications,
  schoolSignatureFiles,
  uploadedFiles,
} from "@/db/schema";
import { requireSchoolMember } from "@/lib/access-control";
import { getObjectStorage } from "@/lib/storage";
import { setPrivateImageCacheHeaders } from "@/lib/image-cache";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function notFound() {
  return new Response(null, {
    status: 404,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ publicId: string }> },
) {
  const [context, { publicId }] = await Promise.all([requireSchoolMember(), params]);
  if (!/^[0-9a-f-]{36}$/i.test(publicId)) return notFound();

  const [file] = await db.select({
    storageKey: uploadedFiles.storageKey,
    fileName: uploadedFiles.fileName,
    contentType: uploadedFiles.contentType,
  }).from(uploadedFiles).where(and(
    eq(uploadedFiles.schoolId, context.schoolId),
    eq(uploadedFiles.publicId, publicId),
  )).limit(1);
  if (!file || !allowedTypes.has(file.contentType)) return notFound();

  const [reportSignature, teacherSignature, communicationSignature, librarySignature] = await Promise.all([
    db.select({ id: examReportSignatures.id }).from(examReportSignatures)
      .innerJoin(uploadedFiles, and(
        eq(uploadedFiles.storageKey, examReportSignatures.storageKey),
        eq(uploadedFiles.schoolId, examReportSignatures.schoolId),
      ))
      .where(and(
        eq(examReportSignatures.schoolId, context.schoolId),
        eq(uploadedFiles.publicId, publicId),
      )).limit(1),
    db.select({ id: examTeacherSignatures.id }).from(examTeacherSignatures)
      .innerJoin(uploadedFiles, and(
        eq(uploadedFiles.storageKey, examTeacherSignatures.storageKey),
        eq(uploadedFiles.schoolId, examTeacherSignatures.schoolId),
      ))
      .where(and(
        eq(examTeacherSignatures.schoolId, context.schoolId),
        eq(uploadedFiles.publicId, publicId),
      )).limit(1),
    db.select({ id: schoolCommunications.id }).from(schoolCommunications)
      .where(and(
        eq(schoolCommunications.schoolId, context.schoolId),
        or(
          eq(schoolCommunications.signerOneSignatureFilePublicId, publicId),
          eq(schoolCommunications.signerTwoSignatureFilePublicId, publicId),
          eq(schoolCommunications.signerThreeSignatureFilePublicId, publicId),
        ),
      )).limit(1),
    db.select({ id: schoolSignatureFiles.id }).from(schoolSignatureFiles)
      .innerJoin(uploadedFiles, and(
        eq(uploadedFiles.id, schoolSignatureFiles.uploadedFileId),
        eq(uploadedFiles.schoolId, schoolSignatureFiles.schoolId),
      ))
      .where(and(
        eq(schoolSignatureFiles.schoolId, context.schoolId),
        eq(uploadedFiles.publicId, publicId),
      )).limit(1),
  ]);
  if (!reportSignature.length && !teacherSignature.length && !communicationSignature.length && !librarySignature.length) {
    return notFound();
  }

  const response = await getObjectStorage().downloadObject({
    objectKey: file.storageKey,
    fileName: file.fileName,
    disposition: "inline",
  });
  if (!response) return notFound();
  const headers = new Headers(response.headers);
  setPrivateImageCacheHeaders(headers);
  headers.set("Content-Type", file.contentType);
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(response.body, { status: response.status, headers });
}
