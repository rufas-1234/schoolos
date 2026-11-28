import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { and, eq } from "drizzle-orm";

const demoSchoolName = "SchoolOS Demo School";
const seedAction = "communications.demo_seed.completed";
const seedMarker = "00000000-0000-4000-8000-000000000007";
const demoFooter = "DEMO TEST ONLY · Sample communication for SchoolOS demonstration.";

const samples = [
  {
    category: "letter",
    title: "DEMO TEST - Formal Letter",
    subject: "DEMO TEST - Welcome to the new school term",
    audience: "all",
    body: "DEMO TEST ONLY\n\nDear School Community,\n\nWelcome to a new school term. This sample letter demonstrates the school's formal correspondence layout. Replace this sample with approved information before using a real letter.\n\nThank you for your continued support.\n\nYours sincerely,",
    footerNote: demoFooter,
  },
  {
    category: "announcement",
    title: "DEMO TEST - School Announcement",
    subject: "DEMO TEST - School community update",
    audience: "all",
    body: "DEMO TEST ONLY\n\nDear students, staff, parents, and guardians,\n\nThis sample announcement shows how a school-wide update appears in the system. Replace this paragraph with approved news and any actions the community should take.\n\nThank you for your attention.",
    footerNote: demoFooter,
  },
  {
    category: "meeting_notice",
    title: "DEMO TEST - Meeting Notice",
    subject: "DEMO TEST - Term coordination meeting",
    audience: "staff",
    eventTime: "10:00 AM",
    eventLocation: "Demo School Hall",
    body: "DEMO TEST ONLY\n\nDear Staff,\n\nYou are invited to a sample term coordination meeting. The agenda includes reviewing term priorities, sharing updates, and agreeing on follow-up actions.\n\nPlease use this sample to preview the meeting notice layout.",
    footerNote: demoFooter,
  },
  {
    category: "circular",
    title: "DEMO TEST - School Circular",
    subject: "DEMO TEST - Term dates and reminders",
    audience: "parents",
    body: "DEMO TEST ONLY\n\nDear Parents and Guardians,\n\nThis sample circular demonstrates how school dates and reminders can be shared. Replace it with confirmed dates, instructions, and contact details before sending a real circular.\n\nThank you for your cooperation.",
    footerNote: demoFooter,
  },
  {
    category: "memo",
    title: "DEMO TEST - Internal Staff Memo",
    subject: "DEMO TEST - Staff briefing reminder",
    audience: "staff",
    body: "DEMO TEST ONLY\n\nTo: School Staff\n\nPurpose:\nThis sample memo demonstrates an internal staff message.\n\nDetails:\nUse this space for the briefing information and any action required. Do not treat this demo content as an active instruction.\n\nThank you.",
    footerNote: demoFooter,
  },
  {
    category: "invitation",
    title: "DEMO TEST - School Invitation",
    subject: "DEMO TEST - Invitation to a school event",
    audience: "all",
    body: "DEMO TEST ONLY\n\nDear School Community,\n\nYou are warmly invited to a sample school community event. This example demonstrates the invitation format; replace it with the confirmed event details before sharing.\n\nWe look forward to seeing you.",
    footerNote: demoFooter,
  },
  {
    category: "other",
    title: "DEMO TEST - General School Document",
    subject: "DEMO TEST - General communication example",
    audience: "all",
    body: "DEMO TEST ONLY\n\nDear School Community,\n\nThis sample demonstrates the general school document type. Use it for an approved school message that does not fit the other document categories.\n\nThank you.",
    footerNote: demoFooter,
  },
] as const;

function dateInTimezone(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

async function main() {
  config({ path: ".env.local" });
  config({ path: ".env" });

  if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
    throw new Error("Demo communication seeding is disabled in production and Vercel environments.");
  }
  if (process.env.ALLOW_COMMUNICATIONS_DEMO_SEED !== "true") {
    throw new Error("Set ALLOW_COMMUNICATIONS_DEMO_SEED=true to explicitly seed the demo school's communications.");
  }

  const databaseUrl = process.env.DATABASE_URL?.trim() || "mysql://localhost/school_management";
  const parsedUrl = new URL(databaseUrl);
  const isLocalDatabase = ["localhost", "127.0.0.1", "::1"].includes(parsedUrl.hostname);
  if (!isLocalDatabase) {
    if (process.env.ALLOW_DEMO_SEED_REMOTE !== "true") {
      throw new Error("Remote demo seeding requires ALLOW_DEMO_SEED_REMOTE=true.");
    }
    if (
      parsedUrl.hostname !== "gateway01.us-east-1.prod.aws.tidbcloud.com" ||
      decodeURIComponent(parsedUrl.pathname.slice(1)) !== "schoolos_app"
    ) {
      throw new Error("Remote communications seeding is restricted to the verified SchoolOS demo database.");
    }
  }

  const [{ db, pool }, schema] = await Promise.all([
    import("../src/db"),
    import("../src/db/schema"),
  ]);
  try {
    const result = await db.transaction(async (tx) => {
      const schoolRows = await tx.select({
        id: schema.schools.id,
        timezone: schema.schools.timezone,
        status: schema.schools.status,
        archivedAt: schema.schools.archivedAt,
        deletedAt: schema.schools.deletedAt,
      }).from(schema.schools).where(eq(schema.schools.name, demoSchoolName)).limit(2);
      if (schoolRows.length !== 1) {
        throw new Error(`Expected exactly one ${demoSchoolName} record; found ${schoolRows.length}. No records were seeded.`);
      }
      const school = schoolRows[0];
      if (school.status !== "active" || school.archivedAt || school.deletedAt) {
        throw new Error(`${demoSchoolName} is not an active workspace. No records were seeded.`);
      }

      const [seedLog] = await tx.select({ id: schema.auditLogs.id }).from(schema.auditLogs).where(and(
        eq(schema.auditLogs.schoolId, school.id),
        eq(schema.auditLogs.action, seedAction),
        eq(schema.auditLogs.resourcePublicId, seedMarker),
      )).limit(1);
      if (seedLog) return { inserted: 0, skipped: samples.length, alreadySeeded: true };

      const [membership] = await tx.select({ userId: schema.schoolMemberships.userId })
        .from(schema.schoolMemberships).where(and(
          eq(schema.schoolMemberships.schoolId, school.id),
          eq(schema.schoolMemberships.status, "active"),
        )).limit(1);
      if (!membership) throw new Error(`${demoSchoolName} needs an active administrator account before seeding.`);

      const issueDate = dateInTimezone(school.timezone);
      const eventDate = new Date(`${issueDate}T12:00:00Z`);
      eventDate.setUTCDate(eventDate.getUTCDate() + 7);
      const meetingDate = eventDate.toISOString().slice(0, 10);

      for (const sample of samples) {
        const publicId = randomUUID();
        const [created] = await tx.insert(schema.schoolCommunications).values({
          publicId,
          schoolId: school.id,
          referenceNumber: `PENDING-${publicId.slice(0, 12)}`,
          category: sample.category,
          status: "published",
          title: sample.title,
          subject: sample.subject,
          recipientName: sample.category === "letter" ? "School Community" : null,
          recipientDetails: null,
          audience: sample.audience,
          issueDate,
          eventDate: sample.category === "meeting_notice" ? meetingDate : null,
          eventTime: "eventTime" in sample ? sample.eventTime : null,
          eventLocation: "eventLocation" in sample ? sample.eventLocation : null,
          body: sample.body,
          footerNote: sample.footerNote,
          signerOneName: null,
          signerOneTitle: null,
          signerTwoName: null,
          signerTwoTitle: null,
          signerThreeName: null,
          signerThreeTitle: null,
          createdBy: membership.userId,
          updatedBy: membership.userId,
          publishedBy: membership.userId,
          publishedAt: new Date(),
        }).$returningId();
        if (!created) throw new Error(`Could not create the ${sample.category} demo document.`);
        const referenceNumber = `COM-${issueDate.slice(0, 4)}-${String(created.id).padStart(6, "0")}`;
        await tx.update(schema.schoolCommunications).set({ referenceNumber })
          .where(and(
            eq(schema.schoolCommunications.id, created.id),
            eq(schema.schoolCommunications.schoolId, school.id),
          ));
      }

      await tx.insert(schema.auditLogs).values({
        schoolId: school.id,
        actorUserId: membership.userId,
        action: seedAction,
        resourceType: "school_communications_demo_seed",
        resourcePublicId: seedMarker,
        changedFields: samples.map((sample) => sample.category),
      });
      return { inserted: samples.length, skipped: 0, alreadySeeded: false };
    });

    if (result.alreadySeeded) {
      console.log(`Communication samples are already seeded for ${demoSchoolName}; no changes were made.`);
    } else {
      console.log(`Seeded ${result.inserted} clearly labeled communication samples for ${demoSchoolName}: ${samples.map((sample) => sample.category).join(", ")}.`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not seed demo communications.");
  process.exitCode = 1;
});
