import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";

const SCHOOL_NAME = "Royal International — Practice 1";
const EXAM_NAME = "First Term";
const EXAM_YEAR = "2026-2027";
const COMPLETION_ACTION = "demo.examination.seeded_to_publication";
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

async function completeSeededExam() {
  config({ path: ".env.local" });
  config({ path: ".env" });
  if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") throw new Error("This demo completion is disabled in production and Vercel.");
  if (process.env.ALLOW_FIRST_TERM_DEMO_PUBLICATION !== "true" || process.env.ALLOW_DEMO_SEED_REMOTE !== "true") {
    throw new Error("Set ALLOW_FIRST_TERM_DEMO_PUBLICATION=true and ALLOW_DEMO_SEED_REMOTE=true to enable this demo operation.");
  }
  const databaseUrl = new URL(process.env.DATABASE_URL?.trim() || "mysql://localhost/school_management");
  if (databaseUrl.hostname !== "gateway01.us-east-1.prod.aws.tidbcloud.com" || decodeURIComponent(databaseUrl.pathname.slice(1)) !== "schoolos_app") {
    throw new Error("This operation is restricted to the verified SchoolOS practice database.");
  }
  const [{ db, pool }, s] = await Promise.all([import("../src/db"), import("../src/db/schema")]);
  try {
    const outcome = await db.transaction(async (tx) => {
      const schools = await tx.select({ id: s.schools.id, isPracticeWorkspace: s.schools.isPracticeWorkspace })
        .from(s.schools).where(eq(s.schools.name, SCHOOL_NAME)).limit(2);
      if (schools.length !== 1 || !schools[0].isPracticeWorkspace) throw new Error("The named practice workspace is missing or is not marked as a practice workspace.");
      const schoolId = schools[0].id;
      const exams = await tx.select({ id: s.examinations.id, publicId: s.examinations.publicId, status: s.examinations.status,
        academicYearId: s.examinations.academicYearId, entryMode: s.examinations.entryMode, examSystem: s.examinations.examSystem })
        .from(s.examinations).innerJoin(s.academicYears, eq(s.academicYears.id, s.examinations.academicYearId))
        .where(and(eq(s.examinations.schoolId, schoolId), eq(s.examinations.name, EXAM_NAME), eq(s.academicYears.name, EXAM_YEAR))).limit(2);
      if (exams.length !== 1) throw new Error(`Expected one ${EXAM_YEAR} ${EXAM_NAME} examination; found ${exams.length}.`);
      const exam = exams[0];
      if (exam.entryMode !== "enrolled" || exam.examSystem !== "multi") throw new Error("The selected exam is not the expected enrolled-student multi-exam.");
      const [done] = await tx.select({ id: s.auditLogs.id }).from(s.auditLogs)
        .where(and(eq(s.auditLogs.schoolId, schoolId), eq(s.auditLogs.action, COMPLETION_ACTION), eq(s.auditLogs.resourcePublicId, exam.publicId))).limit(1);
      if (done) return { examId: exam.id, alreadyPublished: true, classes: 4, subjects: 39, scoresUpdated: 0 };
      if (exam.status !== "open") throw new Error(`The exam is ${exam.status}; this script only completes an open seeded exam.`);

      const publishers = await tx.select({ userId: s.schoolMemberships.userId }).from(s.schoolMemberships)
        .innerJoin(s.userRoles, eq(s.userRoles.membershipId, s.schoolMemberships.id))
        .innerJoin(s.roles, eq(s.roles.id, s.userRoles.roleId))
        .innerJoin(s.rolePermissions, eq(s.rolePermissions.roleId, s.roles.id))
        .innerJoin(s.permissions, eq(s.permissions.id, s.rolePermissions.permissionId))
        .where(and(eq(s.schoolMemberships.schoolId, schoolId), eq(s.schoolMemberships.status, "active"), eq(s.permissions.key, "results.publish"))).limit(1);
      const actorUserId = publishers[0]?.userId;
      if (!actorUserId) throw new Error("An active results publisher is required to finalize the seeded exam.");

      const subjectRows = await tx.select({ id: s.examSubjects.id, publicId: s.examSubjects.publicId,
        examClassId: s.examClasses.id, classLevelId: s.examClasses.classLevelId, className: s.classLevels.name,
        classSubjectId: s.classSubjects.id, subjectName: s.subjects.name, maxMarks: s.examSubjects.maxMarks,
        status: s.examSubjects.status, submittedBy: s.examSubjects.submittedBy,
        isCompulsory: s.classSubjects.isCompulsory })
        .from(s.examSubjects)
        .innerJoin(s.examClasses, eq(s.examClasses.id, s.examSubjects.examClassId))
        .innerJoin(s.classLevels, eq(s.classLevels.id, s.examClasses.classLevelId))
        .innerJoin(s.classSubjects, eq(s.classSubjects.id, s.examSubjects.classSubjectId))
        .innerJoin(s.subjects, eq(s.subjects.id, s.classSubjects.subjectId))
        .where(and(eq(s.examClasses.examinationId, exam.id), eq(s.examSubjects.schoolId, schoolId)))
        .orderBy(asc(s.examClasses.id), asc(s.examSubjects.id));
      if (subjectRows.length !== 39) throw new Error(`Expected 39 existing exam subjects; found ${subjectRows.length}.`);
      const classRows = await tx.select({ id: s.examClasses.id, classLevelId: s.examClasses.classLevelId,
        className: s.classLevels.name, publicId: s.examClasses.publicId }).from(s.examClasses)
        .innerJoin(s.classLevels, eq(s.classLevels.id, s.examClasses.classLevelId))
        .where(and(eq(s.examClasses.examinationId, exam.id), eq(s.examClasses.schoolId, schoolId)));
      if (classRows.length !== 4) throw new Error(`Expected 4 classes; found ${classRows.length}.`);

      const enrollments = await tx.select({ id: s.studentEnrollments.id, classLevelId: s.classSections.classLevelId })
        .from(s.studentEnrollments)
        .innerJoin(s.classSections, and(eq(s.classSections.id, s.studentEnrollments.classSectionId),
          eq(s.classSections.schoolId, schoolId), eq(s.classSections.academicYearId, exam.academicYearId)))
        .innerJoin(s.students, and(eq(s.students.id, s.studentEnrollments.studentId), eq(s.students.schoolId, schoolId)))
        .where(and(eq(s.studentEnrollments.schoolId, schoolId), eq(s.studentEnrollments.academicYearId, exam.academicYearId),
          eq(s.studentEnrollments.status, "enrolled"), ne(s.students.status, "disabled")));
      const enrollmentsByClass = new Map<number, typeof enrollments>();
      for (const enrollment of enrollments) enrollmentsByClass.set(enrollment.classLevelId,
        [...(enrollmentsByClass.get(enrollment.classLevelId) ?? []), enrollment]);

      const electiveRows = await tx.select({ id: s.studentElectiveSelections.id,
        enrollmentId: s.studentElectiveSelections.studentEnrollmentId,
        classSubjectId: s.studentElectiveSelections.classSubjectId,
        status: s.studentElectiveSelections.status })
        .from(s.studentElectiveSelections).where(eq(s.studentElectiveSelections.schoolId, schoolId));
      const selectionMap = new Map(electiveRows.map((row) => [`${row.enrollmentId}:${row.classSubjectId}`, row]));
      const optionalSubjectsByClass = new Map<number, typeof subjectRows>();
      for (const subject of subjectRows) if (!subject.isCompulsory) {
        optionalSubjectsByClass.set(subject.classLevelId,
          [...(optionalSubjectsByClass.get(subject.classLevelId) ?? []), subject]);
      }
      const selectionInserts: Array<typeof s.studentElectiveSelections.$inferInsert> = [];
      for (const [classLevelId, optionalSubjects] of optionalSubjectsByClass) {
        const classEnrollments = enrollmentsByClass.get(classLevelId) ?? [];
        for (const [index, enrollment] of classEnrollments.entries()) {
          for (const [subjectIndex, subject] of optionalSubjects.entries()) {
            const key = `${enrollment.id}:${subject.classSubjectId}`;
            if (selectionMap.has(key)) continue;
            const selected = (index + subjectIndex * 3) % optionalSubjects.length < Math.min(3, optionalSubjects.length);
            const row = { schoolId, studentEnrollmentId: enrollment.id, classSubjectId: subject.classSubjectId,
              status: selected ? "selected" : "not_selected" } as const;
            selectionInserts.push(row);
            selectionMap.set(key, { id: -selectionInserts.length, enrollmentId: enrollment.id,
              classSubjectId: subject.classSubjectId, status: row.status });
          }
        }
      }
      for (let i = 0; i < selectionInserts.length; i += 400) {
        await tx.insert(s.studentElectiveSelections).values(selectionInserts.slice(i, i + 400));
      }

      const allAttendance = await tx.select({ id: s.examAttendance.id, subjectId: s.examAttendance.examSubjectId,
        enrollmentId: s.examAttendance.enrollmentId, status: s.examAttendance.status, note: s.examAttendance.note })
        .from(s.examAttendance).where(and(eq(s.examAttendance.schoolId, schoolId), inArray(s.examAttendance.examSubjectId, subjectRows.map((row) => row.id))));
      const attendanceMap = new Map(allAttendance.map((row) => [`${row.subjectId}:${row.enrollmentId}`, row]));
      const allMarks = await tx.select({ id: s.examMarks.id, subjectId: s.examMarks.examSubjectId,
        enrollmentId: s.examMarks.enrollmentId, marks: s.examMarks.marks })
        .from(s.examMarks).where(and(eq(s.examMarks.schoolId, schoolId), inArray(s.examMarks.examSubjectId, subjectRows.map((row) => row.id))));
      const marksMap = new Map(allMarks.map((row) => [`${row.subjectId}:${row.enrollmentId}`, row]));
      const subjectIds = subjectRows.map((row) => row.id);
      const components = await tx.select({ id: s.examComponents.id, subjectId: s.examComponents.examSubjectId,
        maxMarks: s.examComponents.maxMarks, sortOrder: s.examComponents.sortOrder })
        .from(s.examComponents).where(and(eq(s.examComponents.schoolId, schoolId), inArray(s.examComponents.examSubjectId, subjectIds)))
        .orderBy(asc(s.examComponents.examSubjectId), asc(s.examComponents.sortOrder));
      const componentsBySubject = new Map<number, typeof components>();
      for (const component of components) componentsBySubject.set(component.subjectId,
        [...(componentsBySubject.get(component.subjectId) ?? []), component]);
      const componentMarks = await tx.select({ id: s.examComponentMarks.id, examMarkId: s.examComponentMarks.examMarkId,
        componentId: s.examComponentMarks.examComponentId, marks: s.examComponentMarks.marks })
        .from(s.examComponentMarks).innerJoin(s.examMarks, eq(s.examMarks.id, s.examComponentMarks.examMarkId))
        .where(and(eq(s.examComponentMarks.schoolId, schoolId), inArray(s.examMarks.examSubjectId, subjectIds)));
      const componentMarkMap = new Map(componentMarks.map((row) => [`${row.examMarkId}:${row.componentId}`, row]));
      const markInserts: Array<typeof s.examMarks.$inferInsert> = [];
      const attendanceInserts: Array<typeof s.examAttendance.$inferInsert> = [];
      const componentMarkInserts: Array<typeof s.examComponentMarks.$inferInsert> = [];
      const now = new Date();

      for (const subject of subjectRows) {
        const subjectComponents = componentsBySubject.get(subject.id) ?? [];
        if (subjectComponents.length < 2) throw new Error(`${subject.className} ${subject.subjectName} does not have all multi-exam components.`);
        const componentMaxTotal = round2(subjectComponents.reduce((total, component) => total + Number(component.maxMarks), 0));
        if (Math.abs(componentMaxTotal - Number(subject.maxMarks)) > 0.01) throw new Error(`${subject.className} ${subject.subjectName} component maximum does not match its total.`);
        const classEnrollments = enrollmentsByClass.get(subject.classLevelId) ?? [];
        const participants = classEnrollments.filter((enrollment) => {
          if (subject.isCompulsory) return true;
          return selectionMap.get(`${enrollment.id}:${subject.classSubjectId}`)?.status === "selected";
        });
        if (!participants.length) throw new Error(`${subject.className} ${subject.subjectName} has no selected students.`);
        const participantIds = new Set(participants.map((enrollment) => enrollment.id));
        for (const enrollment of classEnrollments) {
          const isParticipant = participantIds.has(enrollment.id);
          const key = `${subject.id}:${enrollment.id}`;
          const current = attendanceMap.get(key);
          let status = current?.status ?? (isParticipant ? "present" : "not_applicable");
          let note = current?.note ?? null;
          if (!isParticipant) {
            status = "not_applicable";
            note = null;
          } else if (status === "not_applicable" || status === "absent" || status === "excused") {
            status = status === "not_applicable" ? "present" : "x";
            note = status === "x" ? (note?.trim() || "TEST DATA ONLY - absence code for publication workflow preview.") : null;
          } else if (status === "x" || status === "y") {
            note = note?.trim() || `TEST DATA ONLY - ${status.toUpperCase()} code for publication workflow preview.`;
          } else if (!["present", "late"].includes(status)) {
            status = "present";
            note = null;
          }
          attendanceInserts.push({ publicId: randomUUID(), schoolId, examSubjectId: subject.id,
            enrollmentId: enrollment.id, status, note, updatedBy: actorUserId });

          const existingMark = marksMap.get(key);
          if (status === "x" || status === "y") {
            if (!existingMark?.id) markInserts.push({ publicId: randomUUID(), schoolId, examSubjectId: subject.id, enrollmentId: enrollment.id, marks: null, updatedBy: actorUserId });
            continue;
          }
          const seedValue = 5600 + ((enrollment.id * 17 + subject.id * 31) % 4201);
          const target = existingMark?.marks !== null && existingMark?.marks !== undefined
            ? Number(existingMark.marks)
            : round2(componentMaxTotal * seedValue / 10000);
          if (!Number.isFinite(target) || target < 0 || target > componentMaxTotal) throw new Error(`Invalid seeded score for ${subject.className} ${subject.subjectName}.`);
          if (!existingMark?.id) markInserts.push({ publicId: randomUUID(), schoolId, examSubjectId: subject.id, enrollmentId: enrollment.id, marks: target.toFixed(2), updatedBy: actorUserId });
        }
      }

      for (let i = 0; i < attendanceInserts.length; i += 400) {
        await tx.insert(s.examAttendance).values(attendanceInserts.slice(i, i + 400)).onDuplicateKeyUpdate({
          set: { status: sql`VALUES(${s.examAttendance.status})`, note: sql`VALUES(${s.examAttendance.note})`, updatedBy: actorUserId, updatedAt: now },
        });
      }
      for (let i = 0; i < markInserts.length; i += 400) {
        await tx.insert(s.examMarks).values(markInserts.slice(i, i + 400)).onDuplicateKeyUpdate({ set: { updatedAt: now } });
      }
      const currentMarkIds = await tx.select({ id: s.examMarks.id, subjectId: s.examMarks.examSubjectId,
        enrollmentId: s.examMarks.enrollmentId, marks: s.examMarks.marks }).from(s.examMarks)
        .where(and(eq(s.examMarks.schoolId, schoolId), inArray(s.examMarks.examSubjectId, subjectIds)));
      const markIdMap = new Map(currentMarkIds.map((row) => [`${row.subjectId}:${row.enrollmentId}`, row]));
      const componentRowsToUpsert: Array<typeof s.examComponentMarks.$inferInsert> = [];
      const markRowsToUpdate: Array<{ id: number; value: string | null }> = [];
      for (const subject of subjectRows) {
        const comps = componentsBySubject.get(subject.id) ?? [];
        const classEnrollments = enrollmentsByClass.get(subject.classLevelId) ?? [];
        for (const enrollment of classEnrollments) {
          const isParticipant = subject.isCompulsory || selectionMap.get(`${enrollment.id}:${subject.classSubjectId}`)?.status === "selected";
          if (!isParticipant) continue;
          const attendance = attendanceMap.get(`${subject.id}:${enrollment.id}`);
          const plannedAttendance = attendanceInserts.find((row) => row.examSubjectId === subject.id && row.enrollmentId === enrollment.id);
          const status = plannedAttendance?.status ?? attendance?.status;
          const isCode = status === "x" || status === "y";
          const mark = markIdMap.get(`${subject.id}:${enrollment.id}`);
          if (!mark) throw new Error(`A mark row is missing for ${subject.className} ${subject.subjectName}.`);
          let total: number | null = null;
          if (isCode) {
            total = null;
          } else {
            const original = Number(mark.marks);
            total = mark.marks !== null && mark.marks !== undefined && Number.isFinite(original)
              ? original
              : round2(comps.reduce((sum, component) => sum + Number(component.maxMarks), 0) * (0.56 + ((enrollment.id * 17 + subject.id * 31) % 4201) / 10000));
            let assigned = 0;
            for (const [index, component] of comps.entries()) {
              const componentValue = index === comps.length - 1
                ? round2(total - assigned)
                : round2(total * Number(component.maxMarks) / Number(subject.maxMarks));
              if (componentValue < 0 || componentValue > Number(component.maxMarks)) throw new Error(`A generated component mark is outside its maximum for ${subject.className} ${subject.subjectName}.`);
              assigned = round2(assigned + componentValue);
              const existing = componentMarkMap.get(`${mark.id}:${component.id}`);
              componentRowsToUpsert.push({ publicId: randomUUID(), schoolId, examMarkId: mark.id,
                examComponentId: component.id, marks: componentValue.toFixed(2), updatedBy: actorUserId });
            }
          }
          if (isCode) for (const component of comps) {
            const existing = componentMarkMap.get(`${mark.id}:${component.id}`);
            componentRowsToUpsert.push({ publicId: randomUUID(), schoolId, examMarkId: mark.id,
              examComponentId: component.id, marks: null, updatedBy: actorUserId });
          }
          markRowsToUpdate.push({ id: mark.id, value: total === null ? null : total.toFixed(2) });
        }
      }
      for (let i = 0; i < componentRowsToUpsert.length; i += 400) {
        await tx.insert(s.examComponentMarks).values(componentRowsToUpsert.slice(i, i + 400)).onDuplicateKeyUpdate({
          set: { marks: sql`VALUES(${s.examComponentMarks.marks})`, updatedBy: actorUserId, updatedAt: now },
        });
      }
      const markUpdates = markRowsToUpdate.map((mark) => {
        const current = currentMarkIds.find((row) => row.id === mark.id);
        if (!current) throw new Error("A seeded mark row could not be reloaded.");
        return { publicId: randomUUID(), schoolId, examSubjectId: current.subjectId,
          enrollmentId: current.enrollmentId, marks: mark.value, updatedBy: actorUserId };
      });
      for (let i = 0; i < markUpdates.length; i += 400) {
        await tx.insert(s.examMarks).values(markUpdates.slice(i, i + 400)).onDuplicateKeyUpdate({
          set: { marks: sql`VALUES(${s.examMarks.marks})`, updatedBy: actorUserId, updatedAt: now },
        });
      }

      for (const subject of subjectRows) {
        await tx.update(s.examSubjects).set({ status: "published", submittedBy: subject.submittedBy ?? actorUserId,
          submittedAt: now, reviewedBy: actorUserId, reviewedAt: now,
          reviewNote: "TEST DATA ONLY - completed for examination publication workflow preview.", updatedAt: now })
          .where(and(eq(s.examSubjects.id, subject.id), eq(s.examSubjects.schoolId, schoolId)));
        await tx.insert(s.auditLogs).values({ schoolId, actorUserId, action: "demo.examination.subject.seeded_to_published",
          resourceType: "exam_subject", resourcePublicId: subject.publicId,
          changedFields: ["marks", "attendance", "submission", "approval", "publication"] });
      }
      for (const classRow of classRows) await tx.insert(s.auditLogs).values({ schoolId, actorUserId,
        action: "demo.examination.class.seeded_to_published", resourceType: "exam_class",
        resourcePublicId: classRow.publicId, changedFields: ["subjectResults"] });
      await tx.update(s.examinations).set({ status: "published", publishedBy: actorUserId, publishedAt: now, updatedAt: now })
        .where(and(eq(s.examinations.id, exam.id), eq(s.examinations.schoolId, schoolId), eq(s.examinations.status, "open")));
      await tx.insert(s.auditLogs).values({ schoolId, actorUserId, action: COMPLETION_ACTION,
        resourceType: "examination", resourcePublicId: exam.publicId,
        changedFields: ["electiveSelections", "marks", "attendance", "subjectsPublished", "examPublished"] });
      return { examId: exam.id, alreadyPublished: false, classes: classRows.length, subjects: subjectRows.length,
        candidates: enrollments.length, electiveSelections: selectionInserts.length,
        scoredMarks: markInserts.length + markRowsToUpdate.length };
    });
    console.log(JSON.stringify(outcome));
  } finally {
    await pool.end();
  }
}

completeSeededExam().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not complete the seeded examination.");
  process.exitCode = 1;
});
