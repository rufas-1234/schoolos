"use server";

import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  academicYears,
  auditLogs,
  studentCertificates,
  studentEnrollments,
  students,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { isCalendarDate } from "@/lib/academic-policy";
import { isDuplicateEntryError } from "@/lib/db-errors";

export type CertificateActionState = {
  error?: string;
  success?: boolean;
  message?: string;
  certificatePublicId?: string;
  certificatePublicIds?: string[];
};

const idField = z.string().regex(/^\d+$/).transform(Number)
  .pipe(z.number().int().positive().safe());
const issueCertificateSchema = z.object({
  academicYearId: idField,
  studentId: idField,
  category: z.string().trim().min(2).max(120),
  title: z.string().trim().min(3).max(160),
  achievement: z.string().trim().min(6).max(2000),
  issuedAt: z.string().refine(isCalendarDate),
});
const updateCertificateSchema = z.object({
  publicId: z.string().uuid(),
  category: z.string().trim().min(2).max(120),
  title: z.string().trim().min(3).max(160),
  achievement: z.string().trim().min(6).max(2000),
  issuedAt: z.string().refine(isCalendarDate),
});
const bulkIssueCertificateSchema = z.object({
  academicYearId: idField,
  studentIds: z.array(idField).min(1).max(100).refine(
    (ids) => new Set(ids).size === ids.length,
    "Choose each student only once.",
  ),
  category: z.string().trim().min(2).max(120),
  title: z.string().trim().min(3).max(160),
  achievement: z.string().trim().min(6).max(2000),
  issuedAt: z.string().refine(isCalendarDate),
});

export async function issueStudentCertificate(
  _previousState: CertificateActionState,
  formData: FormData,
): Promise<CertificateActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const result = issueCertificateSchema.safeParse({
    academicYearId: formData.get("academicYearId"),
    studentId: formData.get("studentId"),
    category: formData.get("category"),
    title: formData.get("title"),
    achievement: formData.get("achievement"),
    issuedAt: formData.get("issuedAt"),
  });
  if (!result.success) {
    return { error: "Choose an enrolled student and enter a category, certificate title, achievement, and valid issue date." };
  }

  const publicId = randomUUID();
  try {
    const outcome = await db.transaction(async (tx) => {
      const [year] = await tx
        .select({ id: academicYears.id, startDate: academicYears.startDate })
        .from(academicYears)
        .where(and(
          eq(academicYears.id, result.data.academicYearId),
          eq(academicYears.schoolId, context.schoolId),
        ))
        .limit(1);
      if (!year) return "year-not-found" as const;

      const [student] = await tx
        .select({ id: students.id })
        .from(students)
        .innerJoin(studentEnrollments, and(
          eq(studentEnrollments.studentId, students.id),
          eq(studentEnrollments.schoolId, context.schoolId),
          eq(studentEnrollments.academicYearId, year.id),
          eq(studentEnrollments.status, "enrolled"),
        ))
        .where(and(
          eq(students.id, result.data.studentId),
          eq(students.schoolId, context.schoolId),
        ))
        .limit(1);
      if (!student) return "student-not-enrolled" as const;

      const certificateNumber =
        `CERT-${year.startDate.slice(0, 4)}-${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
      await tx.insert(studentCertificates).values({
        publicId,
        schoolId: context.schoolId,
        academicYearId: year.id,
        studentId: student.id,
        certificateNumber,
        category: result.data.category,
        title: result.data.title,
        achievement: result.data.achievement,
        issuedAt: result.data.issuedAt,
        issuedBy: context.user.id,
      });
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "academic.certificate.issued",
        resourceType: "student_certificate",
        resourcePublicId: publicId,
        changedFields: [
          "academicYearId",
          "studentId",
          "certificateNumber",
          "category",
          "title",
          "achievement",
          "issuedAt",
        ],
      });
      return "issued" as const;
    });

    if (outcome === "year-not-found") return { error: "Choose an academic year belonging to this school." };
    if (outcome === "student-not-enrolled") {
      return { error: "The selected student is not enrolled in the chosen academic year." };
    }
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return { error: "A certificate number collision occurred. Please try issuing the certificate again." };
    }
    throw error;
  }

  revalidatePath("/admin/academics/certificates");
  revalidatePath("/admin/academics/overview");
  revalidatePath("/admin/dashboard");
  return {
    success: true,
    message: "Certificate issued successfully.",
    certificatePublicId: publicId,
  };
}

export async function updateStudentCertificate(
  _previousState: CertificateActionState,
  formData: FormData,
): Promise<CertificateActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const result = updateCertificateSchema.safeParse({
    publicId: formData.get("publicId"),
    category: formData.get("category"),
    title: formData.get("title"),
    achievement: formData.get("achievement"),
    issuedAt: formData.get("issuedAt"),
  });
  if (!result.success) {
    return { error: "Enter a valid category, certificate title, achievement, and issue date." };
  }

  const outcome = await db.transaction(async (tx) => {
    const [certificate] = await tx
      .select({ id: studentCertificates.id })
      .from(studentCertificates)
      .where(and(
        eq(studentCertificates.publicId, result.data.publicId),
        eq(studentCertificates.schoolId, context.schoolId),
      ))
      .limit(1);
    if (!certificate) return "not-found" as const;

    await tx
      .update(studentCertificates)
      .set({
        category: result.data.category,
        title: result.data.title,
        achievement: result.data.achievement,
        issuedAt: result.data.issuedAt,
      })
      .where(and(
        eq(studentCertificates.id, certificate.id),
        eq(studentCertificates.schoolId, context.schoolId),
      ));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "academic.certificate.updated",
      resourceType: "student_certificate",
      resourcePublicId: result.data.publicId,
      changedFields: ["category", "title", "achievement", "issuedAt"],
    });
    return "updated" as const;
  });

  if (outcome === "not-found") return { error: "This certificate is no longer available." };
  revalidatePath("/admin/academics/certificates");
  revalidatePath(`/admin/academics/certificates/${result.data.publicId}/print`);
  return { success: true, message: "Certificate updated." };
}

export async function deleteStudentCertificate(
  _previousState: CertificateActionState,
  formData: FormData,
): Promise<CertificateActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const publicId = z.string().uuid().safeParse(formData.get("publicId"));
  if (!publicId.success) return { error: "Choose a valid certificate to delete." };

  const outcome = await db.transaction(async (tx) => {
    const [certificate] = await tx
      .select({ id: studentCertificates.id })
      .from(studentCertificates)
      .where(and(
        eq(studentCertificates.publicId, publicId.data),
        eq(studentCertificates.schoolId, context.schoolId),
      ))
      .limit(1);
    if (!certificate) return "not-found" as const;

    await tx
      .delete(studentCertificates)
      .where(and(
        eq(studentCertificates.id, certificate.id),
        eq(studentCertificates.schoolId, context.schoolId),
      ));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "academic.certificate.deleted",
      resourceType: "student_certificate",
      resourcePublicId: publicId.data,
      changedFields: ["deleted"],
    });
    return "deleted" as const;
  });

  if (outcome === "not-found") return { error: "This certificate is no longer available." };
  revalidatePath("/admin/academics/certificates");
  revalidatePath("/admin/academics/overview");
  revalidatePath("/admin/dashboard");
  return { success: true, message: "Certificate deleted." };
}

export async function issueStudentCertificatesInBulk(
  _previousState: CertificateActionState,
  formData: FormData,
): Promise<CertificateActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const result = bulkIssueCertificateSchema.safeParse({
    academicYearId: formData.get("academicYearId"),
    studentIds: formData.getAll("studentIds"),
    category: formData.get("category"),
    title: formData.get("title"),
    achievement: formData.get("achievement"),
    issuedAt: formData.get("issuedAt"),
  });
  if (!result.success) {
    return { error: "Select up to 100 enrolled students and complete all certificate details." };
  }

  try {
    const outcome = await db.transaction(async (tx) => {
      const [year] = await tx
        .select({ id: academicYears.id, startDate: academicYears.startDate })
        .from(academicYears)
        .where(and(
          eq(academicYears.id, result.data.academicYearId),
          eq(academicYears.schoolId, context.schoolId),
        ))
        .limit(1);
      if (!year) return { type: "year-not-found" as const };

      const enrolledStudents = await tx
        .selectDistinct({ id: students.id })
        .from(studentEnrollments)
        .innerJoin(students, and(
          eq(students.id, studentEnrollments.studentId),
          eq(students.schoolId, context.schoolId),
        ))
        .where(and(
          eq(studentEnrollments.schoolId, context.schoolId),
          eq(studentEnrollments.academicYearId, year.id),
          eq(studentEnrollments.status, "enrolled"),
          inArray(studentEnrollments.studentId, result.data.studentIds),
        ));
      if (enrolledStudents.length !== result.data.studentIds.length) {
        return { type: "invalid-students" as const };
      }

      const records = result.data.studentIds.map((studentId) => ({
        publicId: randomUUID(),
        schoolId: context.schoolId,
        academicYearId: year.id,
        studentId,
        certificateNumber: `CERT-${year.startDate.slice(0, 4)}-${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`,
        category: result.data.category,
        title: result.data.title,
        achievement: result.data.achievement,
        issuedAt: result.data.issuedAt,
        issuedBy: context.user.id,
      }));
      await tx.insert(studentCertificates).values(records);
      await tx.insert(auditLogs).values(records.map((record) => ({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "academic.certificate.issued",
        resourceType: "student_certificate",
        resourcePublicId: record.publicId,
        changedFields: [
          "academicYearId",
          "studentId",
          "certificateNumber",
          "category",
          "title",
          "achievement",
          "issuedAt",
        ],
      })));
      return { type: "issued" as const, publicIds: records.map((record) => record.publicId) };
    });

    if (outcome.type === "year-not-found") return { error: "Choose an academic year belonging to this school." };
    if (outcome.type === "invalid-students") {
      return { error: "Every selected student must be enrolled in this school for the chosen academic year." };
    }

    revalidatePath("/admin/academics/certificates");
    revalidatePath("/admin/academics/overview");
    revalidatePath("/admin/dashboard");
    return {
      success: true,
      message: `${outcome.publicIds.length} certificates generated.`,
      certificatePublicIds: outcome.publicIds,
    };
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return { error: "A certificate number collision occurred. Please try generating the certificates again." };
    }
    throw error;
  }
}
