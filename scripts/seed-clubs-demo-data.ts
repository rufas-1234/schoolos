import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { and, asc, eq, inArray } from "drizzle-orm";

const demoSchoolName = "Royal International — Practice 1";
const demoPrefix = "DEMO TEST - ";
const seedMarker = "clubs-demo-seed-v1";
const allowedRemoteHost = "gateway01.us-east-1.prod.aws.tidbcloud.com";
const allowedRemoteDatabase = "schoolos_app";

type ClubSpec = {
  code: string;
  name: string;
  category: string;
  description: string;
  meetingDay: string;
  meetingTime: string;
  meetingLocation: string;
  maxMembers: number;
  status: "active" | "inactive";
};

function assertSeedEnabled() {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
    throw new Error("Club demo seeding is disabled in production and Vercel environments.");
  }
  if (process.env.ALLOW_CLUBS_DEMO_SEED !== "true") {
    throw new Error("Set ALLOW_CLUBS_DEMO_SEED=true to explicitly enable club demo seeding.");
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error("DATABASE_URL is not configured.");
  const parsedUrl = new URL(databaseUrl);
  const localHosts = ["localhost", "127.0.0.1", "::1"];
  if (localHosts.includes(parsedUrl.hostname)) return;
  if (process.env.ALLOW_DEMO_SEED_REMOTE !== "true") {
    throw new Error("Remote club seeding requires explicit ALLOW_DEMO_SEED_REMOTE=true opt-in.");
  }
  if (
    parsedUrl.hostname !== allowedRemoteHost ||
    decodeURIComponent(parsedUrl.pathname.slice(1)) !== allowedRemoteDatabase
  ) {
    throw new Error("Remote club seeding is restricted to the verified SchoolOS demo database.");
  }
}

function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

async function insertId(rows: Promise<{ id: number }[]>) {
  const [row] = await rows;
  if (!row) throw new Error("A club demo record could not be created.");
  return row.id;
}

async function seedClubDemoData() {
  config({ path: ".env.local" });
  config({ path: ".env" });
  assertSeedEnabled();

  const [{ db, pool }, schema] = await Promise.all([
    import("../src/db"),
    import("../src/db/schema"),
  ]);
  const today = new Date().toISOString().slice(0, 10);

  try {
    const result = await db.transaction(async (tx) => {
      const schoolRows = await tx
        .select({
          id: schema.schools.id,
          status: schema.schools.status,
          isPracticeWorkspace: schema.schools.isPracticeWorkspace,
        })
        .from(schema.schools)
        .where(eq(schema.schools.name, demoSchoolName))
        .limit(2);
      if (schoolRows.length !== 1) {
        throw new Error(`Expected exactly one workspace named "${demoSchoolName}".`);
      }
      const school = schoolRows[0];
      if (school.status !== "active" || !school.isPracticeWorkspace) {
        throw new Error("Club demo data can only be seeded into an active practice workspace.");
      }

      const [existingSeed] = await tx
        .select({ id: schema.auditLogs.id })
        .from(schema.auditLogs)
        .where(
          and(
            eq(schema.auditLogs.schoolId, school.id),
            eq(schema.auditLogs.action, "clubs_demo_seed.completed"),
            eq(schema.auditLogs.resourcePublicId, seedMarker),
          ),
        )
        .limit(1);
      if (existingSeed) return { seeded: false, clubs: 0, memberships: 0, meetings: 0, activities: 0, transactions: 0, announcements: 0 };

      const [actor] = await tx
        .select({ userId: schema.schoolMemberships.userId })
        .from(schema.schoolMemberships)
        .innerJoin(schema.userRoles, eq(schema.userRoles.membershipId, schema.schoolMemberships.id))
        .innerJoin(
          schema.roles,
          and(
            eq(schema.roles.id, schema.userRoles.roleId),
            eq(schema.roles.schoolId, schema.schoolMemberships.schoolId),
          ),
        )
        .innerJoin(schema.rolePermissions, eq(schema.rolePermissions.roleId, schema.roles.id))
        .innerJoin(schema.permissions, eq(schema.permissions.id, schema.rolePermissions.permissionId))
        .where(
          and(
            eq(schema.schoolMemberships.schoolId, school.id),
            eq(schema.schoolMemberships.status, "active"),
            eq(schema.permissions.key, "clubs.manage"),
          ),
        )
        .limit(1);
      if (!actor) throw new Error("An active school user with club-management permission is required.");

      const students = await tx
        .select({ id: schema.students.id })
        .from(schema.students)
        .where(
          and(
            eq(schema.students.schoolId, school.id),
            inArray(schema.students.status, ["active", "admitted"]),
          ),
        )
        .orderBy(asc(schema.students.id))
        .limit(8);
      if (students.length < 8) {
        throw new Error("At least eight active or admitted students are required; no student records were created.");
      }

      const staffRows = await tx
        .select({ id: schema.staffMembers.id })
        .from(schema.staffMembers)
        .where(
          and(
            eq(schema.staffMembers.schoolId, school.id),
            eq(schema.staffMembers.status, "active"),
          ),
        )
        .orderBy(asc(schema.staffMembers.id))
        .limit(1);
      if (!staffRows[0]) throw new Error("An active staff member is required to supervise the sample clubs.");
      const advisorStaffId = staffRows[0].id;

      const clubSpecs: ClubSpec[] = [
        {
          code: "DEMO-CLB-SCIENCE",
          name: `${demoPrefix}Science Explorers`,
          category: "academic",
          description: `${demoPrefix}A sample club for practical science projects and exhibitions.`,
          meetingDay: "Tuesday",
          meetingTime: "15:30",
          meetingLocation: `${demoPrefix}Science Room`,
          maxMembers: 24,
          status: "active",
        },
        {
          code: "DEMO-CLB-DEBATE",
          name: `${demoPrefix}Debate Society`,
          category: "academic",
          description: `${demoPrefix}A sample club for public speaking and friendly debate.`,
          meetingDay: "Wednesday",
          meetingTime: "16:00",
          meetingLocation: `${demoPrefix}Library`,
          maxMembers: 24,
          status: "active",
        },
        {
          code: "DEMO-CLB-ARTS",
          name: `${demoPrefix}Arts Collective`,
          category: "arts",
          description: `${demoPrefix}A sample group for music, performance, and visual arts.`,
          meetingDay: "Thursday",
          meetingTime: "15:45",
          meetingLocation: `${demoPrefix}Arts Studio`,
          maxMembers: 20,
          status: "active",
        },
        {
          code: "DEMO-CLB-LEADERSHIP",
          name: `${demoPrefix}Student Leadership Council`,
          category: "custom_demo_leadership",
          description: `${demoPrefix}A sample council for student leadership and service projects.`,
          meetingDay: "Friday",
          meetingTime: "15:00",
          meetingLocation: `${demoPrefix}Meeting Room`,
          maxMembers: 18,
          status: "active",
        },
        {
          code: "DEMO-CLB-CHESS",
          name: `${demoPrefix}Chess Circle`,
          category: "other",
          description: `${demoPrefix}An inactive sample club retained for lifecycle reporting.`,
          meetingDay: "Monday",
          meetingTime: "15:30",
          meetingLocation: `${demoPrefix}Room 4`,
          maxMembers: 16,
          status: "inactive",
        },
      ];

      const existingClubs = await tx
        .select({ code: schema.schoolClubs.code })
        .from(schema.schoolClubs)
        .where(
          and(
            eq(schema.schoolClubs.schoolId, school.id),
            inArray(schema.schoolClubs.code, clubSpecs.map((club) => club.code)),
          ),
        );
      if (existingClubs.length > 0) {
        throw new Error("A club demo code already exists without its seed marker; refusing to alter existing records.");
      }
      const [existingCategory] = await tx
        .select({ id: schema.schoolClubCategories.id })
        .from(schema.schoolClubCategories)
        .where(
          and(
            eq(schema.schoolClubCategories.schoolId, school.id),
            eq(schema.schoolClubCategories.code, "custom_demo_leadership"),
          ),
        )
        .limit(1);
      if (existingCategory) {
        throw new Error("The demo club category already exists without its seed marker; refusing to alter it.");
      }

      const categoryPublicId = randomUUID();
      await tx.insert(schema.schoolClubCategories).values({
        publicId: categoryPublicId,
        schoolId: school.id,
        code: "custom_demo_leadership",
        name: `${demoPrefix}Student Leadership`,
        createdBy: actor.userId,
      });
      await tx.insert(schema.auditLogs).values({
        schoolId: school.id,
        actorUserId: actor.userId,
        action: "school_club.category_demo_seeded",
        resourceType: "school_club_category",
        resourcePublicId: categoryPublicId,
        changedFields: ["name", "code"],
      });

      const clubIds: number[] = [];
      const clubPublicIds: string[] = [];
      for (const [index, club] of clubSpecs.entries()) {
        const publicId = randomUUID();
        const id = await insertId(
          tx
            .insert(schema.schoolClubs)
            .values({
              publicId,
              schoolId: school.id,
              branchId: null,
              code: club.code,
              name: club.name,
              category: club.category,
              description: club.description,
              meetingDay: club.meetingDay,
              meetingTime: club.meetingTime,
              meetingLocation: club.meetingLocation,
              advisorStaffId,
              maxMembers: club.maxMembers,
              registrationStartDate: shiftDate(today, -14),
              registrationEndDate: shiftDate(today, 30),
              status: club.status,
              createdBy: actor.userId,
              updatedBy: actor.userId,
            })
            .$returningId(),
        );
        clubIds[index] = id;
        clubPublicIds[index] = publicId;
        await tx.insert(schema.auditLogs).values({
          schoolId: school.id,
          actorUserId: actor.userId,
          action: "school_club.demo_seeded",
          resourceType: "school_club",
          resourcePublicId: publicId,
          changedFields: ["name", "code", "category", "status"],
        });
      }

      type MembershipSpec = {
        clubIndex: number;
        studentIndex: number;
        status: "active" | "pending" | "rejected" | "withdrawn" | "inactive";
        title?: string;
        leftDaysAgo?: number;
        formerRole?: { title: string; appointedDaysAgo: number; endedDaysAgo: number };
      };
      const membershipSpecs: MembershipSpec[] = [
        { clubIndex: 0, studentIndex: 0, status: "active", title: "President" },
        { clubIndex: 0, studentIndex: 1, status: "active", title: "Vice President" },
        { clubIndex: 0, studentIndex: 2, status: "active" },
        { clubIndex: 1, studentIndex: 3, status: "active", title: "Chairperson" },
        { clubIndex: 1, studentIndex: 4, status: "pending" },
        { clubIndex: 2, studentIndex: 5, status: "active", title: "Secretary" },
        { clubIndex: 3, studentIndex: 0, status: "active", title: "Treasurer" },
        { clubIndex: 3, studentIndex: 6, status: "rejected", leftDaysAgo: 0 },
        { clubIndex: 1, studentIndex: 7, status: "withdrawn", leftDaysAgo: 2 },
        {
          clubIndex: 4,
          studentIndex: 4,
          status: "inactive",
          leftDaysAgo: 21,
          formerRole: { title: "President", appointedDaysAgo: 120, endedDaysAgo: 21 },
        },
      ];
      for (const spec of membershipSpecs) {
        const publicId = randomUUID();
        const joinedAt = shiftDate(today, spec.status === "pending" ? -1 : -30);
        const membershipId = await insertId(
          tx
            .insert(schema.schoolClubMemberships)
            .values({
              publicId,
              schoolId: school.id,
              clubId: clubIds[spec.clubIndex],
              studentId: students[spec.studentIndex].id,
              leadershipTitle: spec.title ?? null,
              role: spec.title ? "leader" : "member",
              requestedAt: spec.status === "pending" ? new Date(Date.now() - 24 * 60 * 60 * 1000) : null,
              joinedAt,
              leftAt: spec.leftDaysAgo === undefined ? null : shiftDate(today, -spec.leftDaysAgo),
              status: spec.status,
              reviewedBy: spec.status === "pending" ? null : actor.userId,
              reviewedAt: spec.status === "pending" ? null : new Date(),
              reviewNote: spec.status === "pending" ? null : `${demoPrefix}Sample membership record.`,
              createdBy: actor.userId,
              updatedBy: actor.userId,
            })
            .$returningId(),
        );
        await tx.insert(schema.auditLogs).values({
          schoolId: school.id,
          actorUserId: actor.userId,
          action: "school_club.membership_demo_seeded",
          resourceType: "school_club_membership",
          resourcePublicId: publicId,
          changedFields: ["clubId", "studentId", "status", "leadershipTitle"],
        });

        const roleHistory = spec.title
          ? [{ title: spec.title, appointedDaysAgo: 30, endedDaysAgo: undefined, reason: null }]
          : spec.formerRole
            ? [{ ...spec.formerRole, reason: `${demoPrefix}Leadership term completed.` }]
            : [];
        for (const role of roleHistory) {
          await tx.insert(schema.schoolClubRoleHistory).values({
            publicId: randomUUID(),
            schoolId: school.id,
            clubId: clubIds[spec.clubIndex],
            membershipId,
            studentId: students[spec.studentIndex].id,
            role: "leader",
            title: role.title,
            appointedAt: shiftDate(today, -role.appointedDaysAgo),
            endedAt: role.endedDaysAgo === undefined ? null : shiftDate(today, -role.endedDaysAgo),
            reason: role.reason,
            appointedBy: actor.userId,
          });
        }
      }

      type MeetingSpec = {
        clubIndex: number;
        daysFromToday: number;
        startTime: string;
        endTime: string;
        venue: string;
        agenda: string;
        objectives: string;
        minutes?: string;
        followUpActions?: string;
        teacherComments?: string;
        status: "scheduled" | "completed";
      };
      const meetingSpecs: MeetingSpec[] = [
        {
          clubIndex: 0,
          daysFromToday: -7,
          startTime: "15:30",
          endTime: "16:30",
          venue: `${demoPrefix}Science Room`,
          agenda: `${demoPrefix}Review the sample water-filtration project and prepare exhibition materials.`,
          objectives: `${demoPrefix}Agree on experiment roles and next steps.`,
          minutes: `${demoPrefix}Members reviewed the project outline and selected materials for the next session.`,
          followUpActions: `${demoPrefix}Prepare a draft display board before the next meeting.`,
          teacherComments: `${demoPrefix}Good participation; continue documenting the experiment.`,
          status: "completed",
        },
        {
          clubIndex: 1,
          daysFromToday: -3,
          startTime: "16:00",
          endTime: "17:00",
          venue: `${demoPrefix}Library`,
          agenda: `${demoPrefix}Practice opening statements for the sample debate topic.`,
          objectives: `${demoPrefix}Build confidence in structured speaking.`,
          minutes: `${demoPrefix}The group completed two practice rounds and shared peer feedback.`,
          followUpActions: `${demoPrefix}Bring a one-minute opening statement to the next session.`,
          teacherComments: `${demoPrefix}Encourage balanced speaking time.`,
          status: "completed",
        },
        {
          clubIndex: 2,
          daysFromToday: 7,
          startTime: "15:45",
          endTime: "16:30",
          venue: `${demoPrefix}Arts Studio`,
          agenda: `${demoPrefix}Plan the sample end-of-term performance.`,
          objectives: `${demoPrefix}Select performance pieces and assign rehearsal tasks.`,
          status: "scheduled",
        },
      ];
      const meetingIds: number[] = [];
      for (const meeting of meetingSpecs) {
        const publicId = randomUUID();
        const id = await insertId(
          tx
            .insert(schema.schoolClubMeetings)
            .values({
              publicId,
              schoolId: school.id,
              clubId: clubIds[meeting.clubIndex],
              meetingDate: shiftDate(today, meeting.daysFromToday),
              startTime: meeting.startTime,
              endTime: meeting.endTime,
              venue: meeting.venue,
              agenda: meeting.agenda,
              objectives: meeting.objectives,
              minutes: meeting.minutes ?? null,
              followUpActions: meeting.followUpActions ?? null,
              teacherComments: meeting.teacherComments ?? null,
              status: meeting.status,
              createdBy: actor.userId,
              updatedBy: actor.userId,
            })
            .$returningId(),
        );
        meetingIds.push(id);
        await tx.insert(schema.auditLogs).values({
          schoolId: school.id,
          actorUserId: actor.userId,
          action: "school_club.meeting_demo_seeded",
          resourceType: "school_club_meeting",
          resourcePublicId: publicId,
          changedFields: ["clubId", "meetingDate", "agenda", "status"],
        });
      }

      for (const [studentIndex, status] of [[0, "present"], [1, "present"], [2, "absent"]] as const) {
        await tx.insert(schema.schoolClubMeetingAttendance).values({
          schoolId: school.id,
          meetingId: meetingIds[0],
          studentId: students[studentIndex].id,
          status,
          absenceReason: status === "absent" ? `${demoPrefix}Sample reason: family commitment.` : null,
          recordedBy: actor.userId,
        });
      }
      await tx.insert(schema.schoolClubMeetingAttendance).values({
        schoolId: school.id,
        meetingId: meetingIds[1],
        studentId: students[3].id,
        status: "present",
        recordedBy: actor.userId,
      });

      type ActivitySpec = {
        clubIndex: number;
        name: string;
        description: string;
        daysFromToday: number;
        time: string;
        venue: string;
        budget: string;
        approvalStatus: "approved" | "pending";
        status: "planned";
      };
      const activitySpecs: ActivitySpec[] = [
        {
          clubIndex: 0,
          name: `${demoPrefix}Science Exhibition`,
          description: `${demoPrefix}A sample exhibition of classroom experiments; no external participants are involved.`,
          daysFromToday: 14,
          time: "10:00",
          venue: `${demoPrefix}School Hall`,
          budget: "10000.00",
          approvalStatus: "approved",
          status: "planned",
        },
        {
          clubIndex: 1,
          name: `${demoPrefix}Inter-school Debate Visit`,
          description: `${demoPrefix}A sample off-campus debate visit awaiting approval and parental permission.`,
          daysFromToday: 21,
          time: "09:00",
          venue: `${demoPrefix}Community Learning Centre`,
          budget: "3500.00",
          approvalStatus: "pending",
          status: "planned",
        },
      ];
      const activityIds: number[] = [];
      for (const activity of activitySpecs) {
        const publicId = randomUUID();
        const id = await insertId(
          tx
            .insert(schema.schoolClubActivities)
            .values({
              publicId,
              schoolId: school.id,
              clubId: clubIds[activity.clubIndex],
              name: activity.name,
              description: activity.description,
              activityDate: shiftDate(today, activity.daysFromToday),
              activityTime: activity.time,
              venue: activity.venue,
              estimatedBudget: activity.budget,
              teacherInChargeId: advisorStaffId,
              approvalStatus: activity.approvalStatus,
              status: activity.status,
              createdBy: actor.userId,
              updatedBy: actor.userId,
            })
            .$returningId(),
        );
        activityIds.push(id);
        await tx.insert(schema.auditLogs).values({
          schoolId: school.id,
          actorUserId: actor.userId,
          action: "school_club.activity_demo_seeded",
          resourceType: "school_club_activity",
          resourcePublicId: publicId,
          changedFields: ["clubId", "name", "activityDate", "approvalStatus"],
        });
      }

      for (const studentIndex of [0, 1]) {
        await tx.insert(schema.schoolClubActivityParticipants).values({
          schoolId: school.id,
          activityId: activityIds[0],
          studentId: students[studentIndex].id,
          consentStatus: "not_required",
          consentNote: `${demoPrefix}In-school sample activity.`,
        });
      }
      await tx.insert(schema.schoolClubActivityParticipants).values({
        schoolId: school.id,
        activityId: activityIds[1],
        studentId: students[3].id,
        consentStatus: "pending",
        consentNote: `${demoPrefix}Sample permission form not yet returned.`,
      });

      const financeSpecs = [
        {
          clubIndex: 0,
          transactionType: "budget",
          amount: "10000.00",
          category: `${demoPrefix}Budget allocation`,
          description: `${demoPrefix}Sample term budget for science materials.`,
          receiptNumber: "DEMO-CLUB-RCPT-001",
          daysFromToday: -14,
          approvalStatus: "approved",
        },
        {
          clubIndex: 0,
          transactionType: "expense",
          amount: "1250.00",
          category: `${demoPrefix}Laboratory materials`,
          description: `${demoPrefix}Sample expense for experiment supplies.`,
          receiptNumber: "DEMO-CLUB-RCPT-002",
          daysFromToday: -7,
          approvalStatus: "approved",
        },
        {
          clubIndex: 1,
          transactionType: "income",
          amount: "500.00",
          category: `${demoPrefix}Fundraising`,
          description: `${demoPrefix}Sample club fundraising income.`,
          receiptNumber: "DEMO-CLUB-RCPT-003",
          daysFromToday: -5,
          approvalStatus: "approved",
        },
        {
          clubIndex: 1,
          transactionType: "expense",
          amount: "300.00",
          category: `${demoPrefix}Event supplies`,
          description: `${demoPrefix}Sample debate-event expense awaiting review.`,
          receiptNumber: "DEMO-CLUB-RCPT-004",
          daysFromToday: -2,
          approvalStatus: "pending",
        },
      ] as const;
      for (const transaction of financeSpecs) {
        const publicId = randomUUID();
        await tx.insert(schema.schoolClubFinanceTransactions).values({
          publicId,
          schoolId: school.id,
          clubId: clubIds[transaction.clubIndex],
          transactionType: transaction.transactionType,
          amount: transaction.amount,
          category: transaction.category,
          description: transaction.description,
          receiptNumber: transaction.receiptNumber,
          transactionDate: shiftDate(today, transaction.daysFromToday),
          approvalStatus: transaction.approvalStatus,
          approvedBy: transaction.approvalStatus === "approved" ? actor.userId : null,
          approvedAt: transaction.approvalStatus === "approved" ? new Date() : null,
          recordedBy: actor.userId,
        });
        await tx.insert(schema.auditLogs).values({
          schoolId: school.id,
          actorUserId: actor.userId,
          action: "school_club.finance_demo_seeded",
          resourceType: "school_club_finance_transaction",
          resourcePublicId: publicId,
          changedFields: ["clubId", "transactionType", "amount", "approvalStatus"],
        });
      }

      const announcementSpecs = [
        {
          clubIndex: 0,
          title: `${demoPrefix}Science Exhibition Planning`,
          message: `${demoPrefix}The sample science exhibition is scheduled for ${shiftDate(today, 14)}. Bring your project notes to the next meeting.`,
        },
        {
          clubIndex: 1,
          title: `${demoPrefix}Debate Practice Reminder`,
          message: `${demoPrefix}Please prepare a short opening statement for the next practice session.`,
        },
      ];
      for (const announcement of announcementSpecs) {
        const publicId = randomUUID();
        await tx.insert(schema.schoolClubAnnouncements).values({
          publicId,
          schoolId: school.id,
          clubId: clubIds[announcement.clubIndex],
          title: announcement.title,
          message: announcement.message,
          notifyParents: false,
          publishedAt: new Date(),
          status: "published",
          createdBy: actor.userId,
        });
        await tx.insert(schema.auditLogs).values({
          schoolId: school.id,
          actorUserId: actor.userId,
          action: "school_club.announcement_demo_seeded",
          resourceType: "school_club_announcement",
          resourcePublicId: publicId,
          changedFields: ["clubId", "title", "status"],
        });
      }

      await tx.insert(schema.auditLogs).values({
        schoolId: school.id,
        actorUserId: actor.userId,
        action: "clubs_demo_seed.completed",
        resourceType: "school",
        resourcePublicId: seedMarker,
        changedFields: ["sampleClubs", "memberships", "leadership", "meetings", "attendance", "activities", "finances", "announcements"],
      });

      return {
        seeded: true,
        clubs: clubSpecs.length,
        memberships: membershipSpecs.length,
        meetings: meetingSpecs.length,
        activities: activitySpecs.length,
        transactions: financeSpecs.length,
        announcements: announcementSpecs.length,
      };
    });

    if (!result.seeded) {
      console.log(`Club demo data is already seeded for ${demoSchoolName}; no changes were made.`);
      return;
    }
    console.log(
      `Seeded clearly labeled club demo data into ${demoSchoolName}: ${result.clubs} clubs, ${result.memberships} memberships, ${result.meetings} meetings, 4 attendance records, ${result.activities} activities, 3 activity participants, ${result.transactions} finance transactions, and ${result.announcements} announcements. Existing students and staff were reused; no accounts were created and parent notifications are disabled.`,
    );
  } finally {
    await pool.end();
  }
}

void seedClubDemoData().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
