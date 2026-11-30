"use server";

import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { auditLogs, examOnlyCandidates, examOnlyMarks, examOnlySubjects, examinations } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";

export type ExamOnlyActionState = { error?: string; success?: boolean };
const idSchema = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive());
const clean = (max: number) => z.string().trim().min(1).max(max);
const read = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

async function openExam(examId: number, schoolId: number) {
  const [exam] = await db.select({ id: examinations.id, publicId: examinations.publicId, status: examinations.status })
    .from(examinations).where(and(
      eq(examinations.id, examId), eq(examinations.schoolId, schoolId),
      eq(examinations.entryMode, "exam_only"),
    )).limit(1);
  return exam;
}

export async function addExamOnlyCandidate(_state: ExamOnlyActionState, formData: FormData): Promise<ExamOnlyActionState> {
  const context = await requireSchoolPermission("examinations.create");
  const parsed = z.object({
    examId: idSchema,
    groupName: clean(120), candidateNumber: clean(60), firstName: clean(120), lastName: clean(120),
    gender: z.string().trim().max(30),
  }).safeParse(Object.fromEntries(["examId", "groupName", "candidateNumber", "firstName", "lastName", "gender"].map((key) => [key, read(formData, key)])));
  if (!parsed.success) return { error: "Enter a candidate number, group, first name, and last name." };
  const exam = await openExam(parsed.data.examId, context.schoolId);
  if (!exam || exam.status !== "open") return { error: "Candidates can only be added to an open exam-only examination." };
  try {
    await db.transaction(async (tx) => {
      await tx.insert(examOnlyCandidates).values({
        publicId: randomUUID(), schoolId: context.schoolId, examinationId: exam.id,
        groupName: parsed.data.groupName, candidateNumber: parsed.data.candidateNumber,
        firstName: parsed.data.firstName, lastName: parsed.data.lastName,
        gender: parsed.data.gender || null, createdBy: context.user.id,
      });
      const candidate = await tx.select({ id: examOnlyCandidates.id, publicId: examOnlyCandidates.publicId }).from(examOnlyCandidates)
        .where(and(eq(examOnlyCandidates.schoolId, context.schoolId), eq(examOnlyCandidates.examinationId, exam.id), eq(examOnlyCandidates.candidateNumber, parsed.data.candidateNumber))).limit(1);
      const subjects = await tx.select({ id: examOnlySubjects.id }).from(examOnlySubjects)
        .where(and(eq(examOnlySubjects.schoolId, context.schoolId), eq(examOnlySubjects.examinationId, exam.id)));
      if (candidate[0] && subjects.length) await tx.insert(examOnlyMarks).values(subjects.map((subject) => ({
        publicId: randomUUID(), schoolId: context.schoolId, examinationId: exam.id,
        candidateId: candidate[0].id, subjectId: subject.id, updatedBy: context.user.id,
      })));
      await tx.insert(auditLogs).values({ schoolId: context.schoolId, actorUserId: context.user.id,
        action: "examination.exam_only_candidate_created", resourceType: "exam_only_candidate",
        resourcePublicId: candidate[0].publicId, changedFields: ["candidateNumber", "groupName", "firstName", "lastName"] });
    });
  } catch {
    return { error: "That candidate number is already used in this examination." };
  }
  revalidatePath(`/admin/examinations/${exam.id}/exam-only`);
  return { success: true };
}

export async function addExamOnlySubject(_state: ExamOnlyActionState, formData: FormData): Promise<ExamOnlyActionState> {
  const context = await requireSchoolPermission("examinations.create");
  const parsed = z.object({ examId: idSchema, name: clean(120), code: z.string().trim().max(40), maxMarks: z.string().regex(/^\d{1,6}(\.\d{1,2})?$/).transform(Number).pipe(z.number().positive().max(999999)), weight: z.string().regex(/^\d{1,4}(\.\d{1,2})?$/).transform(Number).pipe(z.number().positive().max(9999)) })
    .safeParse(Object.fromEntries(["examId", "name", "code", "maxMarks", "weight"].map((key) => [key, read(formData, key)])));
  if (!parsed.success) return { error: "Enter a subject name, maximum marks, and positive weight." };
  const exam = await openExam(parsed.data.examId, context.schoolId);
  if (!exam || exam.status !== "open") return { error: "Subjects can only be added to an open exam-only examination." };
  try {
    await db.transaction(async (tx) => {
      const current = await tx.select({ count: sql<number>`count(*)` }).from(examOnlySubjects)
        .where(and(eq(examOnlySubjects.schoolId, context.schoolId), eq(examOnlySubjects.examinationId, exam.id)));
      await tx.insert(examOnlySubjects).values({ publicId: randomUUID(), schoolId: context.schoolId,
        examinationId: exam.id, name: parsed.data.name, code: parsed.data.code || null,
        maxMarks: parsed.data.maxMarks.toFixed(2), weight: parsed.data.weight.toFixed(2), sortOrder: Number(current[0]?.count ?? 0) + 1 });
      const subjects = await tx.select({ id: examOnlySubjects.id, publicId: examOnlySubjects.publicId }).from(examOnlySubjects)
        .where(and(eq(examOnlySubjects.schoolId, context.schoolId), eq(examOnlySubjects.examinationId, exam.id), eq(examOnlySubjects.name, parsed.data.name))).limit(1);
      const candidates = await tx.select({ id: examOnlyCandidates.id }).from(examOnlyCandidates)
        .where(and(eq(examOnlyCandidates.schoolId, context.schoolId), eq(examOnlyCandidates.examinationId, exam.id)));
      if (subjects[0] && candidates.length) await tx.insert(examOnlyMarks).values(candidates.map((candidate) => ({ publicId: randomUUID(), schoolId: context.schoolId,
        examinationId: exam.id, candidateId: candidate.id, subjectId: subjects[0].id, updatedBy: context.user.id })));
      await tx.insert(auditLogs).values({ schoolId: context.schoolId, actorUserId: context.user.id,
        action: "examination.exam_only_subject_created", resourceType: "exam_only_subject", resourcePublicId: subjects[0].publicId,
        changedFields: ["name", "maxMarks", "weight"] });
    });
  } catch {
    return { error: "A subject with that name already exists in this examination." };
  }
  revalidatePath(`/admin/examinations/${exam.id}/exam-only`);
  return { success: true };
}

export async function saveExamOnlyMarks(_state: ExamOnlyActionState, formData: FormData): Promise<ExamOnlyActionState> {
  const context = await requireSchoolPermission("results.enter");
  const examId = idSchema.safeParse(read(formData, "examId"));
  const subjectId = idSchema.safeParse(read(formData, "subjectId"));
  if (!examId.success || !subjectId.success) return { error: "Choose a valid examination and subject." };
  const exam = await openExam(examId.data, context.schoolId);
  if (!exam || exam.status !== "open") return { error: "Marks can only be changed while the examination is open." };
  const [subject] = await db.select({ id: examOnlySubjects.id, maxMarks: examOnlySubjects.maxMarks }).from(examOnlySubjects)
    .where(and(eq(examOnlySubjects.id, subjectId.data), eq(examOnlySubjects.schoolId, context.schoolId), eq(examOnlySubjects.examinationId, exam.id))).limit(1);
  if (!subject) return { error: "That subject does not belong to this examination." };
  const candidates = await db.select({ id: examOnlyCandidates.id }).from(examOnlyCandidates)
    .where(and(eq(examOnlyCandidates.schoolId, context.schoolId), eq(examOnlyCandidates.examinationId, exam.id))).orderBy(asc(examOnlyCandidates.id));
  const rows: Array<{ candidateId: number; marks: string | null; resultCode: string | null; remark: string | null }> = [];
  for (const candidate of candidates) {
    const raw = read(formData, `mark_${candidate.id}`).trim();
    const remark = read(formData, `remark_${candidate.id}`).trim().slice(0, 1000);
    if (["X", "Y"].includes(raw.toUpperCase())) rows.push({ candidateId: candidate.id, marks: null, resultCode: raw.toUpperCase(), remark: remark || null });
    else if (/^\d{1,6}(\.\d{1,2})?$/.test(raw) && Number(raw) <= Number(subject.maxMarks)) rows.push({ candidateId: candidate.id, marks: Number(raw).toFixed(2), resultCode: null, remark: remark || null });
    else if (!raw && remark) rows.push({ candidateId: candidate.id, marks: null, resultCode: null, remark });
    else return { error: `Enter a valid mark up to ${subject.maxMarks}, X, Y, or leave it blank.` };
  }
  if (rows.length) await db.transaction(async (tx) => {
    await tx.insert(examOnlyMarks).values(rows.map((row) => ({ publicId: randomUUID(), schoolId: context.schoolId,
      examinationId: exam.id, candidateId: row.candidateId, subjectId: subject.id, marks: row.marks,
      resultCode: row.resultCode, remark: row.remark, updatedBy: context.user.id }))).onDuplicateKeyUpdate({
      set: { marks: sql`VALUES(${examOnlyMarks.marks})`, resultCode: sql`VALUES(${examOnlyMarks.resultCode})`,
        remark: sql`VALUES(${examOnlyMarks.remark})`, updatedBy: context.user.id, updatedAt: new Date() },
    });
    await tx.insert(auditLogs).values({ schoolId: context.schoolId, actorUserId: context.user.id,
      action: "examination.exam_only_marks_saved", resourceType: "examination", resourcePublicId: exam.publicId,
      changedFields: ["examOnlyMarks"] });
  });
  revalidatePath(`/admin/examinations/${exam.id}/exam-only`);
  return { success: true };
}

export async function publishExamOnlyResults(_state: ExamOnlyActionState, formData: FormData): Promise<ExamOnlyActionState> {
  const context = await requireSchoolPermission("results.publish");
  const parsedId = idSchema.safeParse(read(formData, "examId"));
  if (!parsedId.success) return { error: "Choose a valid examination." };
  const outcome = await db.transaction(async (tx) => {
    const [exam] = await tx.select({ id: examinations.id, publicId: examinations.publicId, status: examinations.status })
      .from(examinations).where(and(eq(examinations.id, parsedId.data), eq(examinations.schoolId, context.schoolId),
        eq(examinations.entryMode, "exam_only"))).for("update").limit(1);
    if (!exam || exam.status !== "open") return "locked" as const;
    const candidates = await tx.select({ id: examOnlyCandidates.id }).from(examOnlyCandidates)
      .where(and(eq(examOnlyCandidates.schoolId, context.schoolId), eq(examOnlyCandidates.examinationId, exam.id)));
    const subjects = await tx.select({ id: examOnlySubjects.id }).from(examOnlySubjects)
      .where(and(eq(examOnlySubjects.schoolId, context.schoolId), eq(examOnlySubjects.examinationId, exam.id)));
    if (!candidates.length || !subjects.length) return "empty" as const;
    const marks = await tx.select({ candidateId: examOnlyMarks.candidateId, subjectId: examOnlyMarks.subjectId,
      marks: examOnlyMarks.marks, resultCode: examOnlyMarks.resultCode }).from(examOnlyMarks)
      .where(and(eq(examOnlyMarks.schoolId, context.schoolId), eq(examOnlyMarks.examinationId, exam.id)));
    const complete = candidates.every((candidate) => subjects.every((subject) => {
      const record = marks.find((item) => item.candidateId === candidate.id && item.subjectId === subject.id);
      return record?.marks !== null && record?.marks !== undefined || Boolean(record?.resultCode);
    }));
    if (!complete) return "incomplete" as const;
    await tx.update(examinations).set({ status: "published", publishedBy: context.user.id, publishedAt: new Date() })
      .where(and(eq(examinations.id, exam.id), eq(examinations.schoolId, context.schoolId)));
    await tx.insert(auditLogs).values({ schoolId: context.schoolId, actorUserId: context.user.id,
      action: "examination.exam_only_results_published", resourceType: "examination", resourcePublicId: exam.publicId,
      changedFields: ["status", "publishedBy", "publishedAt"] });
    return "published" as const;
  });
  if (outcome === "locked") return { error: "This examination is not open for publication." };
  if (outcome === "empty") return { error: "Add at least one candidate and one subject before publishing." };
  if (outcome === "incomplete") return { error: "Every candidate needs a mark or an X/Y result code in every subject before publication." };
  revalidatePath(`/admin/examinations/${parsedId.data}/exam-only`);
  revalidatePath("/admin/examinations");
  return { success: true };
}
