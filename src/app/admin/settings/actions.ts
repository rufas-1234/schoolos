"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  examGradeBands,
  examGradingScales,
  schoolCurrencies,
  schools,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { isDuplicateEntryError } from "@/lib/db-errors";
import { isSupportedCurrencyCode } from "@/lib/currency-policy";
import { GRADING_SCALE_PRESETS } from "@/lib/grading-scale-presets";
import { validateGradeBands } from "@/lib/examination-policy";
import { optionalPhoneField } from "@/lib/phone-number-policy";

const profileSchema = z.object({
  name: z.string().trim().min(2).max(255),
  email: z.union([z.literal(""), z.string().trim().email().max(320)]),
  phone: optionalPhoneField,
  address: z.string().trim().max(1000),
  motto: z.string().trim().max(500),
  currency: z.string().trim().regex(/^[A-Z]{3}$/),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine((value) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }),
});

export type ProfileActionState = { error?: string; success?: boolean };

function currencyFormValue(formData: FormData, key: string): string {
  const field = formData.get(key);
  return typeof field === "string" ? field.trim() : "";
}

function revalidateCurrencyPages() {
  for (const path of [
    "/admin/settings/profile",
    "/admin/dashboard",
    "/admin/accounts",
    "/admin/fees",
    "/admin/fees/collection",
    "/admin/fees/reports",
    "/admin/finance",
    "/portal/student",
  ]) revalidatePath(path);
}

export async function createSchoolCurrency(
  _previousState: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const context = await requireSchoolPermission("school.settings.manage");
  const code = currencyFormValue(formData, "code").toUpperCase();
  const parsed = z.object({
    name: z.string().trim().min(2).max(120),
    symbol: z.string().trim().min(1).max(12),
  }).safeParse({
    name: currencyFormValue(formData, "name"),
    symbol: currencyFormValue(formData, "symbol"),
  });
  if (!isSupportedCurrencyCode(code) || !parsed.success) {
    return { error: "Enter a supported three-letter currency code, name, and symbol." };
  }
  const publicId = randomUUID();
  const makeDefault = formData.get("makeDefault") === "on";
  try {
    await db.transaction(async (tx) => {
      if (makeDefault) {
        await tx.update(schoolCurrencies).set({ isDefault: false })
          .where(eq(schoolCurrencies.schoolId, context.schoolId));
      }
      await tx.insert(schoolCurrencies).values({
        publicId,
        schoolId: context.schoolId,
        code,
        name: parsed.data.name,
        symbol: parsed.data.symbol,
        isDefault: makeDefault,
      });
      if (makeDefault) {
        await tx.update(schools).set({ currency: code })
          .where(eq(schools.id, context.schoolId));
      }
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "school.currency.created",
        resourceType: "school_currency",
        resourcePublicId: publicId,
        changedFields: ["code", "name", "symbol", "isDefault"],
      });
    });
  } catch (error) {
    if (isDuplicateEntryError(error)) return { error: "That currency is already configured for this school." };
    throw error;
  }
  revalidateCurrencyPages();
  return { success: true };
}

export async function setDefaultSchoolCurrency(
  _previousState: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const context = await requireSchoolPermission("school.settings.manage");
  const code = currencyFormValue(formData, "code").toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return { error: "Choose a configured currency." };
  const outcome = await db.transaction(async (tx) => {
    const [currency] = await tx.select({
      code: schoolCurrencies.code,
      publicId: schoolCurrencies.publicId,
    }).from(schoolCurrencies).where(and(
      eq(schoolCurrencies.schoolId, context.schoolId),
      eq(schoolCurrencies.code, code),
    )).for("update").limit(1);
    if (!currency) return false;
    await tx.update(schoolCurrencies).set({ isDefault: false })
      .where(eq(schoolCurrencies.schoolId, context.schoolId));
    await tx.update(schoolCurrencies).set({ isDefault: true })
      .where(and(
        eq(schoolCurrencies.schoolId, context.schoolId),
        eq(schoolCurrencies.code, code),
      ));
    await tx.update(schools).set({ currency: code })
      .where(eq(schools.id, context.schoolId));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "school.currency.default_changed",
      resourceType: "school_currency",
      resourcePublicId: currency.publicId,
      changedFields: ["isDefault"],
    });
    return true;
  });
  if (!outcome) return { error: "That currency is not configured for this school." };
  revalidateCurrencyPages();
  return { success: true };
}

export async function updateSchoolProfile(
  _previousState: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const context = await requireSchoolPermission("school.settings.manage");
  const result = profileSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    motto: formData.get("motto"),
    currency: formData.get("currency"),
    timezone: formData.get("timezone"),
  });

  if (!result.success) {
    return { error: "Review the fields and enter valid school information." };
  }
  const [configuredCurrency] = await db.select({ code: schoolCurrencies.code })
    .from(schoolCurrencies).where(and(
      eq(schoolCurrencies.schoolId, context.schoolId),
      eq(schoolCurrencies.code, result.data.currency),
    )).limit(1);
  if (!configuredCurrency) return { error: "Choose a currency configured for this school." };

  const changes = {
    name: result.data.name,
    email: result.data.email || null,
    phone: result.data.phone || null,
    address: result.data.address || null,
    motto: result.data.motto || null,
    currency: result.data.currency,
    timezone: result.data.timezone,
  };
  await db.transaction(async (tx) => {
    await tx.update(schoolCurrencies).set({ isDefault: false })
      .where(eq(schoolCurrencies.schoolId, context.schoolId));
    await tx.update(schoolCurrencies).set({ isDefault: true })
      .where(and(
        eq(schoolCurrencies.schoolId, context.schoolId),
        eq(schoolCurrencies.code, result.data.currency),
      ));
    await tx
      .update(schools)
      .set(changes)
      .where(eq(schools.id, context.schoolId));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "school.profile.updated",
      resourceType: "school",
      resourcePublicId: context.schoolPublicId,
      changedFields: Object.keys(changes),
    });
  });

  revalidatePath("/admin/settings/profile");
  revalidatePath("/admin/dashboard");
  return { success: true };
}

export async function updateSchoolGradingSystem(
  _previousState: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const context = await requireSchoolPermission("school.settings.manage");
  const choice = currencyFormValue(formData, "gradingSystemChoice");
  const preset = choice.startsWith("preset:")
    ? GRADING_SCALE_PRESETS.find((item) => `preset:${item.id}` === choice)
    : undefined;

  if (preset) {
    if (validateGradeBands(preset.bands)) {
      return { error: "This grading preset is invalid and cannot be saved." };
    }

    try {
      const saved = await db.transaction(async (tx) => {
        const scales = await tx.select({
          id: examGradingScales.id,
          publicId: examGradingScales.publicId,
          name: examGradingScales.name,
          isDefault: examGradingScales.isDefault,
        }).from(examGradingScales)
          .where(eq(examGradingScales.schoolId, context.schoolId))
          .for("update");
        const existing = scales.find((scale) => scale.name === preset.name);
        if (
          existing?.isDefault &&
          scales.every((scale) => scale.id === existing.id || !scale.isDefault)
        ) return true;

        await tx.update(examGradingScales).set({ isDefault: false })
          .where(eq(examGradingScales.schoolId, context.schoolId));

        let publicId: string;
        if (existing) {
          publicId = existing.publicId;
          await tx.update(examGradingScales).set({ isDefault: true })
            .where(and(
              eq(examGradingScales.id, existing.id),
              eq(examGradingScales.schoolId, context.schoolId),
            ));
        } else {
          publicId = randomUUID();
          const [scale] = await tx.insert(examGradingScales).values({
            publicId,
            schoolId: context.schoolId,
            name: preset.name,
            allowRanking: false,
            isDefault: true,
            createdBy: context.user.id,
          }).$returningId();
          await tx.insert(examGradeBands).values(preset.bands.map((band, sortOrder) => ({
            gradingScaleId: scale.id,
            minPercent: band.minPercent.toFixed(2),
            maxPercent: band.maxPercent.toFixed(2),
            grade: band.grade,
            description: band.description,
            performanceRemark: band.performanceRemark,
            sortOrder,
          })));
        }

        await tx.insert(auditLogs).values({
          schoolId: context.schoolId,
          actorUserId: context.user.id,
          action: "school.grading_system.default_changed",
          resourceType: "exam_grading_scale",
          resourcePublicId: publicId,
          changedFields: ["isDefault"],
        });
        return true;
      });
      if (!saved) return { error: "The grading system could not be saved. Refresh and try again." };
    } catch (error) {
      if (isDuplicateEntryError(error)) {
        return { error: "A grading scale with that name already exists. Select it from saved grading scales." };
      }
      throw error;
    }
  } else {
    const scaleIdText = choice.startsWith("scale:") ? choice.slice("scale:".length) : "";
    if (!/^[1-9]\d*$/.test(scaleIdText)) {
      return { error: "Choose a grading system from the list." };
    }
    const scaleId = Number(scaleIdText);
    if (!Number.isSafeInteger(scaleId)) return { error: "Choose a valid saved grading scale." };

    const saved = await db.transaction(async (tx) => {
      const [scale] = await tx.select({
        id: examGradingScales.id,
        publicId: examGradingScales.publicId,
        isDefault: examGradingScales.isDefault,
      }).from(examGradingScales).where(and(
        eq(examGradingScales.id, scaleId),
        eq(examGradingScales.schoolId, context.schoolId),
      )).for("update").limit(1);
      if (!scale) return false;
      const defaults = await tx.select({ id: examGradingScales.id })
        .from(examGradingScales)
        .where(and(
          eq(examGradingScales.schoolId, context.schoolId),
          eq(examGradingScales.isDefault, true),
        ))
        .for("update");
      if (scale.isDefault && defaults.length === 1) return true;

      await tx.update(examGradingScales).set({ isDefault: false })
        .where(eq(examGradingScales.schoolId, context.schoolId));
      await tx.update(examGradingScales).set({ isDefault: true })
        .where(and(
          eq(examGradingScales.id, scale.id),
          eq(examGradingScales.schoolId, context.schoolId),
        ));
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "school.grading_system.default_changed",
        resourceType: "exam_grading_scale",
        resourcePublicId: scale.publicId,
        changedFields: ["isDefault"],
      });
      return true;
    });
    if (!saved) return { error: "That saved grading scale is no longer available. Refresh and try again." };
  }

  revalidatePath("/admin/settings/grading");
  revalidatePath("/admin/examinations");
  return { success: true };
}

function portalToggleValue(formData: FormData, key: string): boolean | null {
  const values = formData.getAll(key);
  if (
    !values.includes("false") ||
    values.some((value) => value !== "false" && value !== "true")
  ) return null;
  return values.includes("true");
}

export async function updateFamilyPortalSettings(
  _previousState: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const context = await requireSchoolPermission("school.settings.manage");
  const result = z.object({
    studentPortalEnabled: z.boolean(),
    parentPortalEnabled: z.boolean(),
  }).safeParse({
    studentPortalEnabled: portalToggleValue(formData, "studentPortalEnabled"),
    parentPortalEnabled: portalToggleValue(formData, "parentPortalEnabled"),
  });
  if (!result.success) return { error: "Review the student and parent portal settings and try again." };

  const updated = await db.transaction(async (tx) => {
    const [school] = await tx.select({
      publicId: schools.publicId,
      studentPortalEnabled: schools.studentPortalEnabled,
      parentPortalEnabled: schools.parentPortalEnabled,
    }).from(schools)
      .where(eq(schools.id, context.schoolId))
      .for("update")
      .limit(1);
    if (!school) return false;

    const changedFields: string[] = [];
    if (school.studentPortalEnabled !== result.data.studentPortalEnabled) {
      changedFields.push("studentPortalEnabled");
    }
    if (school.parentPortalEnabled !== result.data.parentPortalEnabled) {
      changedFields.push("parentPortalEnabled");
    }
    if (!changedFields.length) return true;

    await tx.update(schools).set(result.data).where(eq(schools.id, context.schoolId));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "school.family_portal_access.updated",
      resourceType: "school",
      resourcePublicId: school.publicId,
      changedFields,
    });
    return true;
  });
  if (!updated) return { error: "The school settings could not be found. Refresh and try again." };

  for (const path of [
    "/admin/settings/family-access",
    "/admin/users/roles",
    "/login",
    "/portal/student",
    "/portal/student/cards",
    "/portal/parent",
    "/portal/communications",
  ]) revalidatePath(path);
  return { success: true };
}
