import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { and, asc, count, eq } from "drizzle-orm";

const practiceSchoolName = "Royal International — Practice 1";
const examName = "TEST DATA - Exam-only Candidate Practice";

async function seedExamOnlyDemo() {
  config({ path: ".env.local" });
  config({ path: ".env" });

  if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
    throw new Error("Exam-only demo seeding is disabled in production and Vercel environments.");
  }
  if (process.env.ALLOW_EXAM_ONLY_DEMO_SEED !== "true" || process.env.ALLOW_DEMO_SEED_REMOTE !== "true") {
    throw new Error("Enable ALLOW_EXAM_ONLY_DEMO_SEED=true and ALLOW_DEMO_SEED_REMOTE=true to seed the demo school.");
  }

  const databaseUrl = process.env.DATABASE_URL?.trim() || "mysql://localhost/school_management";
  const target = new URL(databaseUrl);
  if (target.hostname !== "gateway01.us-east-1.prod.aws.tidbcloud.com" || decodeURIComponent(target.pathname.slice(1)) !== "schoolos_app") {
    throw new Error("This demo seed only runs against the verified SchoolOS demo database.");
  }

  const [{ db, pool }, schema] = await Promise.all([import("../src/db"), import("../src/db/schema")]);
  try {
    const result = await db.transaction(async (tx) => {
      const schools = await tx.select({ id: schema.schools.id, timezone: schema.schools.timezone })
        .from(schema.schools).where(eq(schema.schools.name, practiceSchoolName)).limit(2);
      if (schools.length !== 1) {
        const available = await tx.select({ id: schema.schools.id, name: schema.schools.name, status: schema.schools.status }).from(schema.schools).limit(30);
        const summary = await Promise.all(available.map(async (item) => {
          const [years] = await tx.select({ total: count() }).from(schema.academicYears).where(eq(schema.academicYears.schoolId, item.id));
          const [scales] = await tx.select({ total: count() }).from(schema.examGradingScales).where(eq(schema.examGradingScales.schoolId, item.id));
          const [memberships] = await tx.select({ total: count() }).from(schema.schoolMemberships).where(and(eq(schema.schoolMemberships.schoolId, item.id), eq(schema.schoolMemberships.status, "active")));
          return `${item.name} (${item.status}; ${years?.total ?? 0} years, ${scales?.total ?? 0} grading scales, ${memberships?.total ?? 0} active members)`;
        }));
        throw new Error(`Expected exactly one practice workspace named "${practiceSchoolName}"; found ${schools.length}. Available workspaces: ${summary.join(", ") || "none"}.`);
      }
      const school = schools[0];
      const [existing] = await tx.select({ id: schema.examinations.id, publicId: schema.examinations.publicId })
        .from(schema.examinations).where(and(eq(schema.examinations.schoolId, school.id), eq(schema.examinations.name, examName))).limit(1);
      if (existing) {
        const [seeded] = await tx.select({ id: schema.auditLogs.id }).from(schema.auditLogs)
          .where(and(eq(schema.auditLogs.schoolId, school.id), eq(schema.auditLogs.action, "demo.exam_only_seed.completed"),
            eq(schema.auditLogs.resourcePublicId, existing.publicId))).limit(1);
        if (!seeded) throw new Error(`An exam named "${examName}" already exists but is not recognized as this seed; refusing to overwrite it.`);
        const [candidateCount] = await tx.select({ count: count() }).from(schema.examOnlyCandidates)
          .where(and(eq(schema.examOnlyCandidates.schoolId, school.id), eq(schema.examOnlyCandidates.examinationId, existing.id)));
        const [subjectCount] = await tx.select({ count: count() }).from(schema.examOnlySubjects)
          .where(and(eq(schema.examOnlySubjects.schoolId, school.id), eq(schema.examOnlySubjects.examinationId, existing.id)));
        return { id: existing.id, examName, candidateCount: candidateCount?.count ?? 0, subjectCount: subjectCount?.count ?? 0, alreadySeeded: true };
      }

      const [actor] = await tx.select({ userId: schema.schoolMemberships.userId }).from(schema.schoolMemberships)
        .where(and(eq(schema.schoolMemberships.schoolId, school.id), eq(schema.schoolMemberships.status, "active"))).limit(1);
      if (!actor) throw new Error("The demo school has no active user membership for seed audit records.");
      const years = await tx.select({ id: schema.academicYears.id, name: schema.academicYears.name,
        startDate: schema.academicYears.startDate, endDate: schema.academicYears.endDate, status: schema.academicYears.status })
        .from(schema.academicYears).where(eq(schema.academicYears.schoolId, school.id))
        .orderBy(asc(schema.academicYears.status), asc(schema.academicYears.startDate));
      const year = years.find((item) => item.status === "active") ?? years.at(-1);
      if (!year) throw new Error(`Create an academic year for "${practiceSchoolName}" before seeding the exam.`);
      const scales = await tx.select({ id: schema.examGradingScales.id, name: schema.examGradingScales.name,
        isDefault: schema.examGradingScales.isDefault }).from(schema.examGradingScales)
        .where(eq(schema.examGradingScales.schoolId, school.id)).orderBy(asc(schema.examGradingScales.id));
      const scale = scales.find((item) => item.isDefault) ?? scales[0];
      if (!scale) throw new Error(`Create a grading scale for "${practiceSchoolName}" before seeding the exam.`);
      const gradingBands = await tx.select({ id: schema.examGradeBands.id }).from(schema.examGradeBands)
        .where(eq(schema.examGradeBands.gradingScaleId, scale.id));
      if (!gradingBands.length) throw new Error(`The grading scale "${scale.name}" has no grade bands.`);
      const [branch] = await tx.select({ id: schema.schoolBranches.id }).from(schema.schoolBranches)
        .where(and(eq(schema.schoolBranches.schoolId, school.id), eq(schema.schoolBranches.status, "active"))).limit(1);

      const today = new Intl.DateTimeFormat("en-CA", { timeZone: school.timezone || "Africa/Kampala" }).format(new Date());
      const terms = await tx.select({ id: schema.academicTerms.id, startDate: schema.academicTerms.startDate,
        endDate: schema.academicTerms.endDate }).from(schema.academicTerms)
        .where(and(eq(schema.academicTerms.schoolId, school.id), eq(schema.academicTerms.academicYearId, year.id)))
        .orderBy(asc(schema.academicTerms.startDate));
      const term = terms.find((item) => item.startDate <= today && today <= item.endDate) ?? terms[0];
      const periodStart = term?.startDate ?? year.startDate;
      const periodEnd = term?.endDate ?? year.endDate;
      const examStart = today < periodStart ? periodStart : today > periodEnd ? periodStart : today;
      const nextDate = new Date(`${examStart}T00:00:00.000Z`);
      nextDate.setUTCDate(nextDate.getUTCDate() + 1);
      const examEnd = nextDate.toISOString().slice(0, 10) <= periodEnd ? nextDate.toISOString().slice(0, 10) : examStart;
      const publicId = randomUUID();
      const [examRow] = await tx.insert(schema.examinations).values({
        publicId, schoolId: school.id, branchId: branch?.id ?? null, academicYearId: year.id,
        academicTermId: term?.id ?? null, gradingScaleId: scale.id, entryMode: "exam_only",
        examSystem: "single", name: examName, startDate: examStart, endDate: examEnd,
        status: "open", createdBy: actor.userId,
      }).$returningId();
      const examId = examRow.id;
      const subjectDefinitions = [
        { name: "English Language", code: "ENG", weight: "1.00", sortOrder: 1 },
        { name: "Mathematics", code: "MATH", weight: "1.25", sortOrder: 2 },
        { name: "Biology", code: "BIO", weight: "1.00", sortOrder: 3 },
        { name: "History", code: "HIST", weight: "0.75", sortOrder: 4 },
      ];
      const subjectIds: number[] = [];
      for (const definition of subjectDefinitions) {
        const [row] = await tx.insert(schema.examOnlySubjects).values({ publicId: randomUUID(), schoolId: school.id,
          examinationId: examId, ...definition, maxMarks: "100.00" }).$returningId();
        subjectIds.push(row.id);
      }
      const candidateDefinitions = [
        { candidateNumber: "EXT-2026-001", firstName: "Amina", lastName: "Lado", groupName: "Senior 4 External" },
        { candidateNumber: "EXT-2026-002", firstName: "Daniel", lastName: "Mori", groupName: "Senior 4 External" },
        { candidateNumber: "EXT-2026-003", firstName: "Grace", lastName: "Otema", groupName: "Senior 4 External" },
        { candidateNumber: "EXT-2026-004", firstName: "Joseph", lastName: "Kiden", groupName: "Senior 3 External" },
        { candidateNumber: "EXT-2026-005", firstName: "Mary", lastName: "Akol", groupName: "Senior 3 External" },
      ];
      const scores = [
        [88, 91, 84, 79],
        [76, 82, 73, 88],
        [94, 87, 90, 92],
        [63, 70, 68, 74],
        [81, 78, 85, 89],
      ];
      for (const [candidateIndex, definition] of candidateDefinitions.entries()) {
        const [candidateRow] = await tx.insert(schema.examOnlyCandidates).values({
          publicId: randomUUID(), schoolId: school.id, examinationId: examId,
          createdBy: actor.userId, ...definition,
        }).$returningId();
        await tx.insert(schema.examOnlyMarks).values(subjectIds.map((subjectId, subjectIndex) => ({
          publicId: randomUUID(), schoolId: school.id, examinationId: examId,
          candidateId: candidateRow.id, subjectId, marks: scores[candidateIndex][subjectIndex].toFixed(2),
          updatedBy: actor.userId,
        })));
      }
      await tx.insert(schema.auditLogs).values({ schoolId: school.id, actorUserId: actor.userId,
        action: "demo.exam_only_seed.completed", resourceType: "examination", resourcePublicId: publicId,
        changedFields: ["exam_only_candidates", "exam_only_subjects", "exam_only_marks"] });
      return { id: examId, examName, candidateCount: candidateDefinitions.length,
        subjectCount: subjectDefinitions.length, alreadySeeded: false };
    });
    console.log(JSON.stringify(result));
  } finally {
    await pool.end();
  }
}

seedExamOnlyDemo().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Exam-only demo data seeding failed.");
  process.exitCode = 1;
});
