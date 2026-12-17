"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditLogs, schoolSmtpSettings } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { sendTransactionalEmail, SmtpConfigurationError } from "@/lib/email";
import { escapeEmailHtml } from "@/lib/email-html";
import {
  encryptSchoolSmtpPassword,
  SchoolSmtpEncryptionKeyError,
} from "@/lib/school-smtp-credentials";

export type SchoolSmtpActionState = { error?: string; success?: boolean };

const smtpFieldsSchema = z.object({
  host: z.string().trim().min(1).max(255),
  port: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(65535)),
  username: z.string().trim().min(1).max(320),
  fromName: z.string().trim().min(1).max(160),
  fromEmail: z.string().trim().email().max(320),
});

export async function saveSchoolSmtpSettings(
  _previousState: SchoolSmtpActionState,
  formData: FormData,
): Promise<SchoolSmtpActionState> {
  const context = await requireSchoolPermission("school.settings.manage");
  const result = smtpFieldsSchema.safeParse({
    host: formData.get("host"),
    port: formData.get("port"),
    username: formData.get("username"),
    fromName: formData.get("fromName"),
    fromEmail: formData.get("fromEmail"),
  });
  if (!result.success) {
    return { error: "Enter a valid SMTP host, port, username, sender name, and sender email." };
  }

  const passwordValue = formData.get("password");
  if (typeof passwordValue !== "string") return { error: "Enter an SMTP password." };
  if (passwordValue.length > 1024) return { error: "SMTP passwords must be 1,024 characters or fewer." };
  const [existing] = await db.select({
    encryptedPassword: schoolSmtpSettings.encryptedPassword,
  }).from(schoolSmtpSettings)
    .where(eq(schoolSmtpSettings.schoolId, context.schoolId))
    .limit(1);
  let encryptedPassword = existing?.encryptedPassword;
  if (passwordValue.length > 0) {
    try {
      encryptedPassword = encryptSchoolSmtpPassword(passwordValue);
    } catch (error) {
      if (error instanceof SchoolSmtpEncryptionKeyError) return { error: error.message };
      throw error;
    }
  }
  if (!encryptedPassword) {
    return { error: "Enter the SMTP password to save this configuration." };
  }

  await db.transaction(async (tx) => {
    await tx.insert(schoolSmtpSettings).values({
      schoolId: context.schoolId,
      ...result.data,
      encryptedPassword,
    }).onDuplicateKeyUpdate({
      set: {
        ...result.data,
        encryptedPassword,
      },
    });
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "school.smtp.updated",
      resourceType: "school_smtp_settings",
      resourcePublicId: context.schoolPublicId,
      changedFields: [
        "host",
        "port",
        "username",
        "fromName",
        "fromEmail",
        ...(passwordValue.length > 0 ? ["password"] : []),
      ],
    });
  });

  revalidatePath("/admin/settings/email-delivery");
  return { success: true };
}

export async function sendSchoolSmtpTestEmail(
  _previousState: SchoolSmtpActionState,
  formData: FormData,
): Promise<SchoolSmtpActionState> {
  const context = await requireSchoolPermission("school.settings.manage");
  const emailResult = z.string().trim().email().max(320).safeParse(formData.get("testEmail"));
  if (!emailResult.success) return { error: "Enter a valid address for the test email." };

  const [settings] = await db.select({ id: schoolSmtpSettings.id })
    .from(schoolSmtpSettings)
    .where(eq(schoolSmtpSettings.schoolId, context.schoolId))
    .limit(1);
  if (!settings) return { error: "Save this school’s SMTP settings before sending a test email." };

  try {
    await sendTransactionalEmail({
      schoolId: context.schoolId,
      to: emailResult.data,
      subject: `${context.schoolName} SMTP test`,
      text: `This is a test email from ${context.schoolName}.`,
      html: `<p>This is a test email from ${escapeEmailHtml(context.schoolName)}.</p>`,
    });
  } catch (error) {
    if (error instanceof SmtpConfigurationError) return { error: error.message };
    const errorName = error instanceof Error ? error.name : "Unknown";
    console.error("Could not send a school SMTP test email.", {
      schoolId: context.schoolId,
      errorName,
    });
    return { error: "The test email could not be sent. Check the SMTP host, port, and credentials." };
  }

  return { success: true };
}
