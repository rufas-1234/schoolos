import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { and, eq, inArray } from "drizzle-orm";

const practiceSchoolPublicId = "28490196-15ed-451f-b409-c3629c7bb18b";
const practiceSchoolName = "Ernie Pomerleau Practice Workspace";
const seedMarker = "practice-form2-timetable-v1";
const seedAction = "academics.practice_timetable_seed.completed";
const allowedRemoteHost = "gateway01.us-east-1.prod.aws.tidbcloud.com";
const allowedRemoteDatabase = "schoolos_app";
const demoPrefix = "DEMO - ";

const periods = [
  { startsAt: "08:00", endsAt: "08:40" },
  { startsAt: "08:50", endsAt: "09:30" },
  { startsAt: "09:40", endsAt: "10:20" },
  { startsAt: "10:50", endsAt: "11:30" },
  { startsAt: "11:40", endsAt: "12:20" },
] as const;

const schedule = [
  {
    day: 1,
    a: ["Mathematics", "Geography", "Commerce", "Physics", "History"],
    b: ["Biology", "Accounting", "Mathematics", "English", "Christian Religious Education"],
    labs: ["B:Biology", "A:Physics"],
  },
  {
    day: 2,
    a: ["English", "Biology", "Mathematics", "Chemistry", "Geography"],
    b: ["Mathematics", "Accounting", "Physics", "Christian Religious Education", "Commerce"],
    labs: ["B:Physics", "A:Chemistry"],
  },
  {
    day: 3,
    a: ["Chemistry", "Mathematics", "History", "Christian Religious Education", "English"],
    b: ["Biology", "Geography", "Mathematics", "Commerce", "Physics"],
    labs: ["A:Chemistry", "B:Physics"],
  },
  {
    day: 4,
    a: ["Geography", "Accounting", "Biology", "Commerce", "Mathematics"],
    b: ["Mathematics", "Physics", "English", "Christian Religious Education", "Chemistry"],
    labs: ["A:Biology", "B:Chemistry"],
  },
  {
    day: 5,
    a: ["Physics", "English", "Accounting", "Biology", "Commerce"],
    b: ["Mathematics", "Christian Religious Education", "Geography", "Chemistry", "Physics"],
    labs: ["A:Physics", "A:Biology"],
  },
] as const;

function assertSeedEnabled() {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
    throw new Error("Practice timetable seeding is disabled in production and Vercel environments.");
  }
  if (process.env.ALLOW_PRACTICE_TIMETABLE_SEED !== "true") {
    throw new Error("Set ALLOW_PRACTICE_TIMETABLE_SEED=true to explicitly enable timetable seeding.");
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error("DATABASE_URL is not configured.");
  const parsedUrl = new URL(databaseUrl);
  if (["localhost", "127.0.0.1", "::1"].includes(parsedUrl.hostname)) return;
  if (process.env.ALLOW_DEMO_SEED_REMOTE !== "true") {
    throw new Error("Remote timetable seeding requires explicit ALLOW_DEMO_SEED_REMOTE=true opt-in.");
  }
  if (
    parsedUrl.hostname !== allowedRemoteHost ||
    decodeURIComponent(parsedUrl.pathname.slice(1)) !== allowedRemoteDatabase
  ) {
    throw new Error("Remote timetable seeding is restricted to the verified SchoolOS practice database.");
  }
}

function overlaps(startA: string, endA: string, startB: string, endB: string) {
  return startA < endB && startB < endA;
}

async function insertId(rows: Promise<{ id: number }[]>) {
  const [row] = await rows;
  if (!row) throw new Error("A practice timetable record could not be created.");
  return row.id;
}

async function seedPracticeTimetable() {
  config({ path: ".env.local" });
  config({ path: ".env" });
  assertSeedEnabled();

  const [{ db, pool }, schema] = await Promise.all([
    import("../src/db"),
    import("../src/db/schema"),
  ]);

  try {
    const result = await db.transaction(async (tx) => {
      const schoolRows = await tx
        .select({
          id: schema.schools.id,
          name: schema.schools.name,
          status: schema.schools.status,
          isPracticeWorkspace: schema.schools.isPracticeWorkspace,
        })
        .from(schema.schools)
        .where(eq(schema.schools.publicId, practiceSchoolPublicId))
        .for("update")
        .limit(2);
      if (schoolRows.length !== 1) throw new Error("The confirmed Pomerleau practice workspace was not uniquely found.");
      const school = schoolRows[0];
      if (
        school.name !== practiceSchoolName ||
        school.status !== "active" ||
        !school.isPracticeWorkspace
      ) {
        throw new Error("Timetable seeding is restricted to the confirmed active practice workspace.");
      }

      const [existingSeed] = await tx
        .select({ id: schema.auditLogs.id })
        .from(schema.auditLogs)
        .where(
          and(
            eq(schema.auditLogs.schoolId, school.id),
            eq(schema.auditLogs.action, seedAction),
            eq(schema.auditLogs.resourcePublicId, seedMarker),
          ),
        )
        .limit(1);
      if (existingSeed) return { seeded: false, rooms: 0, routines: 0 };

      const years = await tx
        .select({ id: schema.academicYears.id })
        .from(schema.academicYears)
        .where(
          and(
            eq(schema.academicYears.schoolId, school.id),
            eq(schema.academicYears.name, "2026-2027"),
            eq(schema.academicYears.status, "active"),
          ),
        )
        .limit(2);
      if (years.length !== 1) throw new Error("The expected active 2026-2027 academic year was not uniquely found.");
      const year = years[0];

      const form2Rows = await tx
        .select({
          classId: schema.classLevels.id,
          branchId: schema.classLevels.branchId,
          sectionId: schema.classSections.id,
          sectionName: schema.classSections.name,
        })
        .from(schema.classLevels)
        .innerJoin(schema.schoolBranches, eq(schema.schoolBranches.id, schema.classLevels.branchId))
        .innerJoin(
          schema.classSections,
          and(
            eq(schema.classSections.classLevelId, schema.classLevels.id),
            eq(schema.classSections.schoolId, school.id),
          ),
        )
        .where(
          and(
            eq(schema.classLevels.schoolId, school.id),
            eq(schema.classLevels.name, "Form 2"),
            eq(schema.classLevels.status, "active"),
            eq(schema.schoolBranches.name, "Main campus"),
            eq(schema.classSections.academicYearId, year.id),
          ),
        );
      const sections = new Map(form2Rows.map((row) => [row.sectionName, row]));
      if (
        form2Rows.length !== 2 ||
        !sections.has("Section A") ||
        !sections.has("Section B")
      ) {
        throw new Error("Expected exactly Section A and Section B for Form 2 at Main campus.");
      }

      const classId = form2Rows[0].classId;
      if (form2Rows.some((row) => row.classId !== classId)) {
        throw new Error("Form 2 sections do not belong to the same class.");
      }
      const branchId = form2Rows[0].branchId;
      if (form2Rows.some((row) => row.branchId !== branchId)) {
        throw new Error("Form 2 sections do not share the expected campus.");
      }

      const [existingSectionRoutine] = await tx
        .select({ id: schema.classRoutines.id })
        .from(schema.classRoutines)
        .where(
          and(
            eq(schema.classRoutines.schoolId, school.id),
            inArray(schema.classRoutines.classSectionId, form2Rows.map((row) => row.sectionId)),
          ),
        )
        .limit(1);
      if (existingSectionRoutine) {
        throw new Error("Form 2 already has timetable entries; refusing to alter existing schedules.");
      }

      const roomNames = [
        `${demoPrefix}Form 2 Section A`,
        `${demoPrefix}Form 2 Section B`,
        `${demoPrefix}Science Laboratory`,
      ];
      const existingRooms = await tx
        .select({ id: schema.classRooms.id })
        .from(schema.classRooms)
        .where(
          and(
            eq(schema.classRooms.schoolId, school.id),
            inArray(schema.classRooms.roomNumber, roomNames),
          ),
        );
      if (existingRooms.length > 0) {
        throw new Error("A sample timetable room already exists without its seed marker; refusing to change it.");
      }

      const [actor] = await tx
        .select({ userId: schema.schoolMemberships.userId })
        .from(schema.schoolMemberships)
        .where(
          and(
            eq(schema.schoolMemberships.schoolId, school.id),
            eq(schema.schoolMemberships.status, "active"),
          ),
        )
        .limit(1);
      if (!actor) throw new Error("An active school user is required to audit the sample timetable seed.");

      const assignments = await tx
        .select({
          id: schema.classSubjects.id,
          subjectName: schema.subjects.name,
          teacherId: schema.classSubjects.teacherId,
        })
        .from(schema.classSubjects)
        .innerJoin(schema.subjects, eq(schema.subjects.id, schema.classSubjects.subjectId))
        .where(
          and(
            eq(schema.classSubjects.schoolId, school.id),
            eq(schema.classSubjects.classLevelId, classId),
          ),
        );
      const subjectByName = new Map(assignments.map((item) => [item.subjectName, item]));
      const sectionTeacherRows = await tx
        .select({
          sectionId: schema.classSectionSubjectTeachers.classSectionId,
          assignmentId: schema.classSectionSubjectTeachers.classSubjectId,
          teacherId: schema.classSectionSubjectTeachers.teacherId,
        })
        .from(schema.classSectionSubjectTeachers)
        .where(
          and(
            eq(schema.classSectionSubjectTeachers.schoolId, school.id),
            inArray(schema.classSectionSubjectTeachers.classSectionId, form2Rows.map((row) => row.sectionId)),
          ),
        );
      const teacherOverrides = new Map(
        sectionTeacherRows.map((row) => [`${row.sectionId}:${row.assignmentId}`, row.teacherId]),
      );

      const classroomIds = new Map<number, number>();
      for (const [index, sectionName] of ["Section A", "Section B"].entries()) {
        const section = sections.get(sectionName);
        if (!section) throw new Error(`Missing Form 2 ${sectionName}.`);
        const id = await insertId(
          tx
            .insert(schema.classRooms)
            .values({
              publicId: randomUUID(),
              schoolId: school.id,
              branchId,
              roomNumber: roomNames[index],
              capacity: 40,
              location: `${demoPrefix}Main campus`,
            })
            .$returningId(),
        );
        classroomIds.set(section.sectionId, id);
      }
      const labId = await insertId(
        tx
          .insert(schema.classRooms)
          .values({
            publicId: randomUUID(),
            schoolId: school.id,
            branchId,
            roomNumber: roomNames[2],
            capacity: 32,
            location: `${demoPrefix}Main campus science wing`,
          })
          .$returningId(),
      );

      const routines = await tx
        .select({
          sectionId: schema.classRoutines.classSectionId,
          roomId: schema.classRoutines.classRoomId,
          day: schema.classRoutines.dayOfWeek,
          startsAt: schema.classRoutines.startsAt,
          endsAt: schema.classRoutines.endsAt,
          teacherId: schema.classSubjects.teacherId,
        })
        .from(schema.classRoutines)
        .leftJoin(schema.classSubjects, eq(schema.classSubjects.id, schema.classRoutines.classSubjectId))
        .where(eq(schema.classRoutines.schoolId, school.id));

      const entries: Array<{
        sectionId: number;
        classSubjectId: number;
        classRoomId: number;
        dayOfWeek: number;
        startsAt: string;
        endsAt: string;
        teacherId: number | null;
      }> = [];
      for (const day of schedule) {
        for (const [index, period] of periods.entries()) {
          for (const sectionName of ["Section A", "Section B"] as const) {
            const section = sections.get(sectionName);
            if (!section) throw new Error(`Missing Form 2 ${sectionName}.`);
            const subjectName = day[sectionName === "Section A" ? "a" : "b"][index];
            const assignment = subjectByName.get(subjectName);
            if (!assignment) throw new Error(`Form 2 is missing the ${subjectName} assignment.`);
            const teacherId =
              teacherOverrides.get(`${section.sectionId}:${assignment.id}`) ?? assignment.teacherId;
            const hasLab = day.labs.some(
              (lab) => lab === `${sectionName === "Section A" ? "A" : "B"}:${subjectName}`,
            );
            const entry = {
              sectionId: section.sectionId,
              classSubjectId: assignment.id,
              classRoomId: hasLab ? labId : classroomIds.get(section.sectionId)!,
              dayOfWeek: day.day,
              ...period,
              teacherId,
            };
            const conflicts = [
              ...routines,
              ...entries.map((planned) => ({
                sectionId: planned.sectionId,
                roomId: planned.classRoomId,
                day: planned.dayOfWeek,
                startsAt: planned.startsAt,
                endsAt: planned.endsAt,
                teacherId: planned.teacherId,
              })),
            ].some(
              (routine) =>
                routine.day === entry.dayOfWeek &&
                overlaps(entry.startsAt, entry.endsAt, routine.startsAt, routine.endsAt) &&
                (routine.sectionId === entry.sectionId ||
                  (entry.teacherId !== null && routine.teacherId === entry.teacherId) ||
                  routine.roomId === entry.classRoomId),
            );
            if (conflicts) {
              throw new Error(
                `A timetable conflict exists for Form 2 ${sectionName} on day ${day.day} at ${period.startsAt}.`,
              );
            }
            entries.push(entry);
          }
        }
      }

      await tx.insert(schema.classRoutines).values(
        entries.map((entry) => ({
          publicId: randomUUID(),
          schoolId: school.id,
          classSectionId: entry.sectionId,
          classSubjectId: entry.classSubjectId,
          classRoomId: entry.classRoomId,
          dayOfWeek: entry.dayOfWeek,
          startsAt: entry.startsAt,
          endsAt: entry.endsAt,
        })),
      );
      await tx.insert(schema.auditLogs).values({
        schoolId: school.id,
        actorUserId: actor.userId,
        action: seedAction,
        resourceType: "school",
        resourcePublicId: seedMarker,
        changedFields: ["classRooms", "classRoutines"],
        metadata: { rooms: "3", routines: String(entries.length), weekdays: "Monday-Friday" },
      });

      return { seeded: true, rooms: 3, routines: entries.length };
    });

    const [school] = await db
      .select({ id: schema.schools.id })
      .from(schema.schools)
      .where(eq(schema.schools.publicId, practiceSchoolPublicId))
      .limit(1);
    if (!school) throw new Error("The practice workspace was not available for timetable verification.");

    const sectionRows = await db
      .select({
        id: schema.classSections.id,
        name: schema.classSections.name,
      })
      .from(schema.classSections)
      .innerJoin(schema.classLevels, eq(schema.classLevels.id, schema.classSections.classLevelId))
      .innerJoin(schema.academicYears, eq(schema.academicYears.id, schema.classSections.academicYearId))
      .where(
        and(
          eq(schema.classSections.schoolId, school.id),
          eq(schema.classLevels.name, "Form 2"),
          eq(schema.academicYears.name, "2026-2027"),
          eq(schema.academicYears.status, "active"),
          inArray(schema.classSections.name, ["Section A", "Section B"]),
        ),
      );
    const sectionIds = sectionRows.map((section) => section.id);
    const routineRows = await db
      .select({
        sectionId: schema.classRoutines.classSectionId,
        day: schema.classRoutines.dayOfWeek,
        startsAt: schema.classRoutines.startsAt,
        endsAt: schema.classRoutines.endsAt,
        roomId: schema.classRoutines.classRoomId,
      })
      .from(schema.classRoutines)
      .where(
        and(
          eq(schema.classRoutines.schoolId, school.id),
          inArray(schema.classRoutines.classSectionId, sectionIds),
        ),
      );
    const roomRows = await db
      .select({ id: schema.classRooms.id, roomNumber: schema.classRooms.roomNumber })
      .from(schema.classRooms)
      .where(
        and(
          eq(schema.classRooms.schoolId, school.id),
          inArray(schema.classRooms.roomNumber, [
            `${demoPrefix}Form 2 Section A`,
            `${demoPrefix}Form 2 Section B`,
            `${demoPrefix}Science Laboratory`,
          ]),
        ),
      );
    const laboratory = roomRows.find((room) => room.roomNumber === `${demoPrefix}Science Laboratory`);
    const sectionCounts = Object.fromEntries(
      sectionRows.map((section) => [
        section.name,
        routineRows.filter((routine) => routine.sectionId === section.id).length,
      ]),
    );
    const dailyCounts = sectionRows.flatMap((section) =>
      [1, 2, 3, 4, 5].map((day) => ({
        section: section.name,
        day,
        count: routineRows.filter(
          (routine) => routine.sectionId === section.id && routine.day === day,
        ).length,
      })),
    );
    const uniquePeriods = new Set(routineRows.map((routine) => `${routine.startsAt}-${routine.endsAt}`));
    const labEntries = laboratory
      ? routineRows.filter((routine) => routine.roomId === laboratory.id).length
      : 0;
    if (
      sectionRows.length !== 2 ||
      Object.values(sectionCounts).some((count) => count !== 25) ||
      dailyCounts.some((day) => day.count !== 5) ||
      uniquePeriods.size !== 5 ||
      roomRows.length !== 3 ||
      labEntries !== 10
    ) {
      throw new Error("Practice timetable read-back verification failed.");
    }

    console.log(
      JSON.stringify({
        ...result,
        verified: {
          sections: sectionCounts,
          weekdays: 5,
          periods: uniquePeriods.size,
          rooms: roomRows.length,
          laboratoryEntries: labEntries,
        },
      }),
    );
  } finally {
    await pool.end();
  }
}

void seedPracticeTimetable();
