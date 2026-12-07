"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditLogs, studentSettings } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import {
  isValidStudentIdentifierFormat,
  studentSettingFields,
} from "@/lib/student-settings";
import type { StudentFieldSettings } from "@/db/schema";

export type StudentSettingsActionState = { error?: string; success?: string };

function readString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
export async function saveStudentSettings(
  _previousState: StudentSettingsActionState,
  formData: FormData,
): Promise<StudentSettingsActionState> {
  const context = await requireSchoolPermission(["school.settings.manage", "students.update"]);
  const admissionFormat = readString(formData, "admissionFormat").trim();
  const rollFormat = readString(formData, "rollFormat").trim();
  if (!isValidStudentIdentifierFormat(admissionFormat) || !isValidStudentIdentifierFormat(rollFormat)) {
    return { error: "Use a format with a sequence token, such as STU-{YY}-{SEQ:4}. Supported tokens: {SEQ}, {SEQ:n}, {YYYY}, {YY}, {MM}, and {DD}." };
  }

  const fields: StudentFieldSettings = Object.fromEntries(studentSettingFields.map((field) => {
    const enabled = field.locked || formData.get(`enabled:${field.name}`) === "on";
    const required = field.locked || formData.get(`required:${field.name}`) === "on";
    const publicVisible = field.locked || (
      enabled && formData.get(`publicVisible:${field.name}`) === "on"
    );
    return [field.name, { enabled, required, publicVisible }];
  }));
  for (const field of studentSettingFields) {
    if (fields[field.name].required && !fields[field.name].enabled) {
      return { error: `${field.label} cannot be required while disabled.` };
    }
  }

  await db.transaction(async (tx) => {
    await tx.insert(studentSettings).values({
      schoolId: context.schoolId,
      admissionFormat,
      rollFormat,
      fields,
    }).onDuplicateKeyUpdate({
      set: { admissionFormat, rollFormat, fields },
    });
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "student.settings.updated",
      resourceType: "student_settings",
      resourcePublicId: context.schoolPublicId,
      changedFields: ["admissionFormat", "rollFormat", "fields"],
    });
  });
  revalidatePath("/admin/students/settings");
  revalidatePath("/admin/students");
  revalidatePath(`/admission/${context.schoolPublicId}`);
  return { success: "Student settings saved." };
}
