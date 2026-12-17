import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { schoolSmtpSettings } from "@/db/schema";
import { decryptSchoolSmtpPassword } from "@/lib/school-smtp-credentials";
import { SmtpConfigurationError } from "@/lib/smtp-errors";

export type SchoolSmtpConfiguration = {
  host: string;
  port: number;
  username: string;
  password: string;
  fromName: string;
  fromEmail: string;
};

export async function getSchoolSmtpConfiguration(
  schoolId: number,
): Promise<SchoolSmtpConfiguration | null> {
  const [settings] = await db.select({
    host: schoolSmtpSettings.host,
    port: schoolSmtpSettings.port,
    username: schoolSmtpSettings.username,
    encryptedPassword: schoolSmtpSettings.encryptedPassword,
    fromName: schoolSmtpSettings.fromName,
    fromEmail: schoolSmtpSettings.fromEmail,
  }).from(schoolSmtpSettings)
    .where(eq(schoolSmtpSettings.schoolId, schoolId))
    .limit(1);
  if (!settings) return null;

  let password: string;
  try {
    password = decryptSchoolSmtpPassword(settings.encryptedPassword);
  } catch (error) {
    console.error("Could not decrypt saved school SMTP credentials.", {
      schoolId,
      errorName: error instanceof Error ? error.name : "Unknown",
    });
    throw new SmtpConfigurationError(
      "Saved SMTP credentials could not be decrypted. Verify SCHOOL_SMTP_ENCRYPTION_KEY.",
    );
  }

  return {
    host: settings.host,
    port: settings.port,
    username: settings.username,
    password,
    fromName: settings.fromName,
    fromEmail: settings.fromEmail,
  };
}
