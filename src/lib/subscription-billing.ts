import { and, countDistinct, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditLogs, schoolSubscriptions, studentEnrollments, subscriptionInvoices, subscriptionPlans } from "@/db/schema";
import { parseMoneyToMinorUnits } from "@/lib/fees-policy";

/** Refresh the current unpaid per-student invoice after the enrolled-student count changes. */
export async function refreshOpenPerStudentSubscriptionInvoice(schoolId: number, actorUserId: string) {
  const changed = await db.transaction(async (tx) => {
    const [subscription] = await tx.select({
      id: schoolSubscriptions.id,
      status: schoolSubscriptions.status,
      pricingModel: subscriptionPlans.pricingModel,
      unitAmount: subscriptionPlans.amount,
      currency: subscriptionPlans.currency,
    }).from(schoolSubscriptions)
      .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, schoolSubscriptions.planId))
      .where(eq(schoolSubscriptions.schoolId, schoolId))
      .for("update")
      .limit(1);
    if (!subscription || subscription.pricingModel !== "per_student" ||
      !["pending_payment", "active"].includes(subscription.status)) return false;

    const invoiceSelection = {
      id: subscriptionInvoices.id,
      publicId: subscriptionInvoices.publicId,
      amount: subscriptionInvoices.amount,
    };
    const [linkedInvoice] = await tx.select(invoiceSelection).from(subscriptionInvoices)
      .where(and(
        eq(subscriptionInvoices.schoolId, schoolId),
        eq(subscriptionInvoices.subscriptionId, subscription.id),
        eq(subscriptionInvoices.status, "open"),
      ))
      .orderBy(desc(subscriptionInvoices.createdAt), desc(subscriptionInvoices.id))
      .for("update")
      .limit(1);
    const [invoice] = linkedInvoice ? [linkedInvoice] : await tx.select(invoiceSelection).from(subscriptionInvoices)
      .where(and(
        eq(subscriptionInvoices.schoolId, schoolId),
        eq(subscriptionInvoices.status, "open"),
      ))
      .orderBy(desc(subscriptionInvoices.createdAt), desc(subscriptionInvoices.id))
      .for("update")
      .limit(1);
    if (!invoice) return false;

    const [studentCount] = await tx.select({
      total: countDistinct(studentEnrollments.studentId),
    }).from(studentEnrollments).where(and(
      eq(studentEnrollments.schoolId, schoolId),
      eq(studentEnrollments.status, "enrolled"),
    ));
    const unitAmountMinor = parseMoneyToMinorUnits(subscription.unitAmount);
    const totalMinor = (unitAmountMinor ?? -1) * Number(studentCount?.total ?? 0);
    if (unitAmountMinor === null || !Number.isSafeInteger(totalMinor) || totalMinor < 0) {
      throw new Error("The per-student subscription amount is invalid.");
    }
    const nextAmount = (totalMinor / 100).toFixed(2);
    if (Number(invoice.amount).toFixed(2) === nextAmount) return false;

    await tx.update(subscriptionInvoices).set({ amount: nextAmount, currency: subscription.currency })
      .where(and(
        eq(subscriptionInvoices.id, invoice.id),
        eq(subscriptionInvoices.schoolId, schoolId),
        eq(subscriptionInvoices.status, "open"),
      ));
    await tx.insert(auditLogs).values({
      schoolId,
      actorUserId,
      action: "subscription_invoice.amount_updated_on_enrollment",
      resourceType: "subscription_invoice",
      resourcePublicId: invoice.publicId,
      changedFields: ["amount", "currency", "enrolledStudentCount"],
    });
    return true;
  });

  if (changed) {
    revalidatePath("/subscription");
    revalidatePath("/platform/subscriptions");
  }
  return changed;
}
