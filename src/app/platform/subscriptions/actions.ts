"use server";

import { randomUUID } from "node:crypto";
import { and, asc, countDistinct, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { auditLogs, roles, schoolMemberships, schools, schoolSubscriptions, studentEnrollments, subscriptionInvoices, subscriptionPlans, user, userRoles } from "@/db/schema";
import { buildSubscriptionInvoiceEmail, type SubscriptionInvoiceEmailData } from "@/lib/subscription-invoice-email";
import { sendTransactionalEmail } from "@/lib/email";
import {
  buildFinancialDocumentPdf,
  financialPdfFilename,
  FinancialPdfGenerationError,
} from "@/lib/financial-pdf";
import { resolveSchoolEmailRecipient } from "@/lib/school-email";
import { getExtendedTrialEnd, getSubscriptionPeriodEnd } from "@/lib/subscription-policy";
import { requirePlatformAdmin } from "@/lib/platform-access";
import { getSchoolOSLogoPng } from "@/lib/platform-logo-png";

export type SubscriptionActionState = { error?: string; success?: string; warning?: string };
const positiveId = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().safe());
const localDateTime = z.string().refine((value) => value === "" || Number.isFinite(new Date(value).getTime()));

class MissingSubscriptionInvoiceRecipientError extends Error {}

async function getActiveSchoolAdministratorEmail(schoolId: number) {
  const [administrator] = await db.select({ email: user.email }).from(schoolMemberships)
    .innerJoin(user, eq(user.id, schoolMemberships.userId))
    .innerJoin(userRoles, eq(userRoles.membershipId, schoolMemberships.id))
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(and(
      eq(schoolMemberships.schoolId, schoolId),
      eq(schoolMemberships.status, "active"),
      eq(user.isActive, true),
      eq(roles.schoolId, schoolId),
      eq(roles.name, "School administrator"),
    ))
    .orderBy(asc(schoolMemberships.id))
    .limit(1);
  return administrator?.email ?? null;
}

async function deliverSubscriptionInvoiceEmail(
  invoice: SubscriptionInvoiceEmailData,
  schoolId: number,
  schoolEmail: string | null,
) {
  const schoolRecipient = resolveSchoolEmailRecipient(schoolEmail, null);
  const administratorEmail = schoolRecipient ? null : await getActiveSchoolAdministratorEmail(schoolId);
  const recipient = resolveSchoolEmailRecipient(schoolEmail, administratorEmail);
  if (!recipient) throw new MissingSubscriptionInvoiceRecipientError();
  const pdf = await buildFinancialDocumentPdf({
    issuerName: "Kamlytics SchoolOS",
    poweredByLogoPng: await getSchoolOSLogoPng(),
    recipientLabel: "Billed to",
    recipientName: invoice.schoolName,
    documentTitle: "Subscription invoice",
    documentNumber: invoice.invoiceNumber,
    statusLabel: "Open",
    issuedAt: (invoice.issuedAt ?? new Date()).toISOString().slice(0, 10),
    dueAt: invoice.dueAt.toISOString().slice(0, 10),
    amountLabel: "Amount due",
    amount: invoice.amount,
    currency: invoice.currency,
    details: [
      { label: "School", value: invoice.schoolName },
      { label: "Invoice number", value: invoice.invoiceNumber },
      {
        label: "Billing period",
        value: `${invoice.periodStart.toISOString().slice(0, 10)} to ${invoice.periodEnd.toISOString().slice(0, 10)}`,
      },
      { label: "Payment due", value: invoice.dueAt.toISOString().slice(0, 10) },
    ],
    note: "Use the invoice number as your payment reference when arranging payment.",
  });
  await sendTransactionalEmail({
    to: recipient,
    ...buildSubscriptionInvoiceEmail(invoice),
    attachments: [{
      filename: financialPdfFilename("subscription-invoice", invoice.invoiceNumber),
      content: pdf,
      contentType: "application/pdf",
    }],
  });
  return recipient;
}

export async function extendSchoolTrial(_previous: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  const actor = await requirePlatformAdmin();
  const parsed = z.object({
    subscriptionId: positiveId,
    extensionDays: z.string().regex(/^\d{1,3}$/).transform(Number).pipe(z.number().int().min(1).max(365)),
    reason: z.string().trim().min(10).max(500),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter an extension from 1 to 365 days and a reason of at least 10 characters." };

  const outcome = await db.transaction(async (tx) => {
    const [subscription] = await tx.select({
      id: schoolSubscriptions.id,
      publicId: schoolSubscriptions.publicId,
      schoolId: schools.id,
      schoolPublicId: schools.publicId,
      schoolName: schools.name,
      schoolStatus: schools.status,
      isPracticeWorkspace: schools.isPracticeWorkspace,
      archivedAt: schools.archivedAt,
      deletedAt: schools.deletedAt,
      status: schoolSubscriptions.status,
      trialEndsAt: schoolSubscriptions.trialEndsAt,
    }).from(schoolSubscriptions)
      .innerJoin(schools, eq(schools.id, schoolSubscriptions.schoolId))
      .where(eq(schoolSubscriptions.id, parsed.data.subscriptionId))
      .for("update")
      .limit(1);
    if (!subscription || subscription.isPracticeWorkspace || subscription.archivedAt ||
      subscription.deletedAt || subscription.schoolStatus !== "active") return "school-unavailable";
    if (subscription.status !== "trialing" || !subscription.trialEndsAt) return "not-trialing";

    const now = new Date();
    const trialEndsAt = getExtendedTrialEnd(
      subscription.trialEndsAt,
      parsed.data.extensionDays,
      now,
    );
    await tx.update(schoolSubscriptions).set({
      trialEndsAt,
      currentPeriodEnd: trialEndsAt,
    }).where(eq(schoolSubscriptions.id, subscription.id));
    await tx.insert(auditLogs).values({
      schoolId: subscription.schoolId,
      actorUserId: actor.id,
      action: "school.subscription.trial_extended",
      resourceType: "school_subscription",
      resourcePublicId: subscription.publicId,
      changedFields: ["trialEndsAt", "currentPeriodEnd"],
      metadata: {
        schoolPublicId: subscription.schoolPublicId,
        schoolName: subscription.schoolName,
        extensionDays: String(parsed.data.extensionDays),
        previousTrialEndsAt: subscription.trialEndsAt.toISOString(),
        trialEndsAt: trialEndsAt.toISOString(),
        reason: parsed.data.reason,
      },
    });
    return trialEndsAt;
  });

  if (outcome === "school-unavailable") return { error: "That active school workspace could not be found." };
  if (outcome === "not-trialing") return { error: "Only a school subscription with an existing trial can be extended." };

  revalidatePath("/platform/subscriptions");
  revalidatePath("/platform/schools");
  revalidatePath("/subscription");
  revalidatePath("/admin/dashboard");
  return { success: `Trial extended through ${outcome.toLocaleDateString("en-GB", { dateStyle: "medium" })}.` };
}

export async function updateSchoolSubscription(_previous: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  await requirePlatformAdmin();
  const parsed = z.object({
    subscriptionId: positiveId,
    planId: positiveId,
    status: z.enum(["trialing", "pending_payment", "active", "past_due", "canceled"]),
    periodStart: localDateTime,
    periodEnd: localDateTime,
    trialEndsAt: localDateTime,
    graceUntil: localDateTime,
    cancelAtPeriodEnd: z.enum(["true", "false"]),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Check the plan, status, and subscription dates." };
  const values = parsed.data;
  const parseDate = (value: string) => value ? new Date(value) : null;
  const periodStart = parseDate(values.periodStart);
  const periodEnd = parseDate(values.periodEnd);
  if (periodStart && periodEnd && periodEnd <= periodStart) return { error: "The period end must be after its start." };
  const [existing] = await db.select({ id: schoolSubscriptions.id }).from(schoolSubscriptions)
    .where(eq(schoolSubscriptions.id, values.subscriptionId)).limit(1);
  const [plan] = await db.select({ id: subscriptionPlans.id }).from(subscriptionPlans)
    .where(eq(subscriptionPlans.id, values.planId)).limit(1);
  if (!existing || !plan) return { error: "The subscription or plan could not be found." };
  await db.update(schoolSubscriptions).set({
    planId: plan.id,
    status: values.status,
    currentPeriodStart: periodStart,
    currentPeriodEnd: periodEnd,
    trialEndsAt: parseDate(values.trialEndsAt),
    graceUntil: parseDate(values.graceUntil),
    cancelAtPeriodEnd: values.cancelAtPeriodEnd === "true",
  }).where(eq(schoolSubscriptions.id, values.subscriptionId));
  revalidatePath("/platform/subscriptions");
  revalidatePath("/subscription");
  return { success: "School subscription updated." };
}

export async function removeSchoolSubscription(_previous: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  await requirePlatformAdmin();
  const parsed = z.object({ subscriptionId: positiveId }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Choose a subscription to remove." };
  const [existing] = await db.select({ id: schoolSubscriptions.id }).from(schoolSubscriptions)
    .where(eq(schoolSubscriptions.id, parsed.data.subscriptionId)).limit(1);
  if (!existing) return { error: "That subscription was not found." };
  await db.transaction(async (tx) => {
    await tx.update(subscriptionInvoices).set({ subscriptionId: null }).where(eq(subscriptionInvoices.subscriptionId, existing.id));
    await tx.delete(schoolSubscriptions).where(eq(schoolSubscriptions.id, existing.id));
  });
  revalidatePath("/platform/subscriptions");
  revalidatePath("/subscription");
  return { success: "Subscription assignment removed. The school keeps full access, and invoice history was preserved." };
}

export async function assignSchoolPlan(_previous: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  const actor = await requirePlatformAdmin();
  const parsed = z.object({ schoolId: positiveId, planId: positiveId }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Choose a school and an available plan." };
  const [[school], [plan]] = await Promise.all([
    db.select({ id: schools.id, isPracticeWorkspace: schools.isPracticeWorkspace, archivedAt: schools.archivedAt }).from(schools).where(eq(schools.id, parsed.data.schoolId)).limit(1),
    db.select().from(subscriptionPlans).where(and(eq(subscriptionPlans.id, parsed.data.planId), eq(subscriptionPlans.isActive, true))).limit(1),
  ]);
  if (!school || school.isPracticeWorkspace || school.archivedAt || !plan) return { error: "Choose an active school and an available plan." };

  const now = new Date();
  const trialing = plan.isTrial || plan.trialDays > 0;
  const pendingPayment = !trialing && Number(plan.amount) > 0;
  const periodEnd = trialing
    ? new Date(now.getTime() + Math.max(plan.trialDays, 1) * 86_400_000)
    : pendingPayment ? now : getSubscriptionPeriodEnd(now, plan.billingInterval);
  await db.insert(schoolSubscriptions).values({
    publicId: randomUUID(), schoolId: school.id, planId: plan.id,
    status: trialing ? "trialing" : pendingPayment ? "pending_payment" : "active",
    billingMode: "manual", currentPeriodStart: now, currentPeriodEnd: periodEnd,
    trialEndsAt: trialing ? periodEnd : null, graceUntil: null, cancelAtPeriodEnd: false,
    createdBy: actor.id,
  }).onDuplicateKeyUpdate({ set: {
    planId: plan.id, status: trialing ? "trialing" : pendingPayment ? "pending_payment" : "active",
    billingMode: "manual", currentPeriodStart: now, currentPeriodEnd: periodEnd,
    trialEndsAt: trialing ? periodEnd : null, graceUntil: null, cancelAtPeriodEnd: false,
    createdBy: actor.id,
  } });
  revalidatePath("/platform/subscriptions");
  revalidatePath("/subscription");
  return { success: trialing ? `Trial started for ${Math.max(plan.trialDays, 1)} days.` : pendingPayment ? "Plan assigned. Issue an invoice and confirm payment to activate it." : "Free plan activated." };
}

export async function createSubscriptionInvoice(_previous: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  await requirePlatformAdmin();
  const parsed = z.object({ schoolId: positiveId }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Choose a school." };
  const [current] = await db.select({
    id: schoolSubscriptions.id, status: schoolSubscriptions.status,
    periodEnd: schoolSubscriptions.currentPeriodEnd, planId: subscriptionPlans.id,
    amount: subscriptionPlans.amount, currency: subscriptionPlans.currency,
    interval: subscriptionPlans.billingInterval, pricingModel: subscriptionPlans.pricingModel, isTrial: subscriptionPlans.isTrial,
    schoolId: schools.id, schoolName: schools.name, schoolEmail: schools.email,
  }).from(schoolSubscriptions).innerJoin(schools, eq(schools.id, schoolSubscriptions.schoolId))
    .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, schoolSubscriptions.planId))
    .where(eq(schoolSubscriptions.schoolId, parsed.data.schoolId)).limit(1);
  if (!current || current.isTrial || Number(current.amount) <= 0) return { error: "Assign a paid plan before creating an invoice." };
  const now = new Date();
  const start = current.periodEnd && current.periodEnd > now ? current.periodEnd : now;
  const end = getSubscriptionPeriodEnd(start, current.interval);
  const [duplicate] = await db.select({ id: subscriptionInvoices.id }).from(subscriptionInvoices)
    .where(and(eq(subscriptionInvoices.subscriptionId, current.id), eq(subscriptionInvoices.periodStart, start), eq(subscriptionInvoices.periodEnd, end))).limit(1);
  if (duplicate) return { error: "An invoice already exists for that billing period." };
  const dueAt = new Date(now);
  dueAt.setDate(dueAt.getDate() + 14);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
  const invoiceNumber = `SO-${now.getFullYear()}-${suffix}`;
  let invoiceAmount = Number(current.amount);
  if (current.pricingModel === "per_student") {
    const [enrollmentCount] = await db.select({ total: countDistinct(studentEnrollments.studentId) }).from(studentEnrollments)
      .where(and(eq(studentEnrollments.schoolId, parsed.data.schoolId), eq(studentEnrollments.status, "enrolled")));
    const activeStudents = Number(enrollmentCount?.total ?? 0);
    if (!activeStudents) return { error: "This school has no enrolled students to bill yet." };
    invoiceAmount *= activeStudents;
  }
  await db.insert(subscriptionInvoices).values({
    publicId: randomUUID(), schoolId: parsed.data.schoolId, subscriptionId: current.id,
    invoiceNumber, amount: invoiceAmount.toFixed(2), currency: current.currency,
    periodStart: start, periodEnd: end, dueAt, status: "open",
  });
  revalidatePath("/platform/subscriptions");
  revalidatePath("/subscription");
  const invoice = {
    schoolName: current.schoolName,
    invoiceNumber,
    amount: invoiceAmount.toFixed(2),
    currency: current.currency,
    periodStart: start,
    periodEnd: end,
    dueAt,
    issuedAt: now,
  };
  try {
    const recipient = await deliverSubscriptionInvoiceEmail(invoice, current.schoolId, current.schoolEmail);
    return { success: `Subscription invoice created and PDF emailed to ${recipient}.` };
  } catch (error) {
    if (error instanceof MissingSubscriptionInvoiceRecipientError) {
      return {
        success: "Subscription invoice created with a 14-day payment term.",
        warning: "No valid school contact or administrator email is on file, so the invoice could not be emailed.",
      };
    }
    console.error("Subscription invoice email delivery failed", {
      invoiceNumber,
      schoolId: current.schoolId,
      error: error instanceof Error ? error.message : "Unknown email delivery error",
    });
    return {
      success: "Subscription invoice created with a 14-day payment term.",
      warning: error instanceof FinancialPdfGenerationError
        ? "The invoice was created, but its PDF could not be generated. Use the invoice email action to retry."
        : "The invoice was created, but its email could not be sent. Check SMTP settings and use the invoice email action to retry.",
    };
  }
}

export async function emailSubscriptionInvoice(_previous: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  await requirePlatformAdmin();
  const parsed = z.object({ invoiceId: positiveId }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Choose an invoice to email." };
  const [invoice] = await db.select({
    schoolId: schools.id,
    schoolName: schools.name,
    schoolEmail: schools.email,
    invoiceNumber: subscriptionInvoices.invoiceNumber,
    amount: subscriptionInvoices.amount,
    currency: subscriptionInvoices.currency,
    periodStart: subscriptionInvoices.periodStart,
    periodEnd: subscriptionInvoices.periodEnd,
    dueAt: subscriptionInvoices.dueAt,
    issuedAt: subscriptionInvoices.createdAt,
  }).from(subscriptionInvoices)
    .innerJoin(schools, eq(schools.id, subscriptionInvoices.schoolId))
    .where(and(
      eq(subscriptionInvoices.id, parsed.data.invoiceId),
      eq(subscriptionInvoices.status, "open"),
    ))
    .limit(1);
  if (!invoice) return { error: "That open invoice could not be found." };
  const { schoolId, schoolEmail, ...emailDetails } = invoice;
  let recipient: string;
  try {
    recipient = await deliverSubscriptionInvoiceEmail(emailDetails, schoolId, schoolEmail);
  } catch (error) {
    if (error instanceof MissingSubscriptionInvoiceRecipientError) {
      return { error: "No valid school contact or administrator email is on file." };
    }
    console.error("Subscription invoice email retry failed", {
      invoiceNumber: invoice.invoiceNumber,
      schoolId,
      error: error instanceof Error ? error.message : "Unknown email delivery error",
    });
    if (error instanceof FinancialPdfGenerationError) {
      return { error: "The invoice PDF could not be generated, so no email was sent." };
    }
    return { error: "The invoice email could not be sent. Check the SMTP settings and try again." };
  }
  revalidatePath("/platform/subscriptions");
  return { success: `Invoice ${invoice.invoiceNumber} PDF emailed to ${recipient}.` };
}

export async function confirmSubscriptionInvoice(_previous: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  const actor = await requirePlatformAdmin();
  const parsed = z.object({ invoiceId: positiveId, paymentMethod: z.enum(["mpesa", "bank", "other"]), paymentReference: z.string().trim().min(2).max(120) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter the payment method and transaction reference." };
  const [invoice] = await db.select({ id: subscriptionInvoices.id, subscriptionId: subscriptionInvoices.subscriptionId, status: subscriptionInvoices.status, periodStart: subscriptionInvoices.periodStart, periodEnd: subscriptionInvoices.periodEnd })
    .from(subscriptionInvoices).where(eq(subscriptionInvoices.id, parsed.data.invoiceId)).limit(1);
  if (!invoice || invoice.status !== "open") return { error: "Only open invoices can be marked paid." };
  await db.transaction(async (tx) => {
    await tx.update(subscriptionInvoices).set({ status: "paid", paidAt: new Date(), paymentMethod: parsed.data.paymentMethod, paymentReference: parsed.data.paymentReference, confirmedBy: actor.id }).where(eq(subscriptionInvoices.id, invoice.id));
    if (invoice.subscriptionId !== null) {
      await tx.update(schoolSubscriptions).set({ status: "active", currentPeriodStart: invoice.periodStart, currentPeriodEnd: invoice.periodEnd, trialEndsAt: null, graceUntil: null, cancelAtPeriodEnd: false }).where(eq(schoolSubscriptions.id, invoice.subscriptionId));
    }
  });
  revalidatePath("/platform/subscriptions");
  revalidatePath("/subscription");
  return { success: "Payment confirmed and subscription activated." };
}
