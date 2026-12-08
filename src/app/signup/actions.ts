"use server";

import { randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { verifySupabasePassword } from "@/lib/supabase/password";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { account, subscriptionPlans, user } from "@/db/schema";
import { db } from "@/db";
import { isDuplicateEntryError } from "@/lib/db-errors";
import { consumePublicSchoolSignupRateLimit } from "@/lib/public-admission-rate-limit";
import { isMultiSchoolEnabled } from "@/lib/school-context-policy";
import { getNewSchoolAdminPasswordError, schoolSignupInputSchema } from "@/lib/school-signup-policy";
import { provisionSchoolWorkspace, SchoolNameConflictError } from "@/lib/school-provisioning";
import { getAuthRedirectUrl } from "@/lib/supabase/auth-redirect";
import { schoolWorkspaceStatuses } from "@/lib/school-lifecycle-policy";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sendSchoolApprovalRequestEmail } from "@/lib/school-signup-email";
import { sendPlatformSchoolSignupNotification } from "@/lib/platform-school-signup-notification";

export type SchoolSignupState = { error?: string; success?: string; verificationEmail?: string };

class SchoolSignupError extends Error {}

export async function signupSchool(
  _previousState: SchoolSignupState,
  formData: FormData,
): Promise<SchoolSignupState> {
  if (!isMultiSchoolEnabled()) {
    return { error: "School signup is currently unavailable. Please contact Kamlytics SchoolOS support." };
  }

  const requestHeaders = await headers();
  const clientAddress = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim()
    || requestHeaders.get("x-real-ip")?.trim()
    || (process.env.NODE_ENV === "development" ? "local-development" : "");
  const isAllowed = await consumePublicSchoolSignupRateLimit({
    clientAddress,
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
  });
  if (!isAllowed) {
    return { error: "Too many signup attempts. Please wait and try again." };
  }

  const parsed = schoolSignupInputSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Check the form fields and make sure both password entries match." };
  }

  const values = parsed.data;
  const email = values.adminEmail;
  let newAdministratorUserId: string | null = null;
  let requestedPlanName: string | null = null;
  let requestedPlanId: number | undefined;
  let requestedTrialDays = 0;
  try {
    await db.transaction(async (tx) => {
      if (values.planPublicId) {
        const [plan] = await tx.select({
          id: subscriptionPlans.id,
          name: subscriptionPlans.name,
        }).from(subscriptionPlans)
          .where(and(
            eq(subscriptionPlans.publicId, values.planPublicId),
            eq(subscriptionPlans.isActive, true),
            eq(subscriptionPlans.isTrial, false),
          ))
          .for("share")
          .limit(1);
        if (!plan) throw new SchoolSignupError("That plan is no longer available. Return to pricing and choose an active plan.");
        requestedPlanId = plan.id;
        requestedPlanName = plan.name;
        const [trialPlan] = await tx.select({
          trialDays: subscriptionPlans.trialDays,
        }).from(subscriptionPlans)
          .where(and(
            eq(subscriptionPlans.isActive, true),
            eq(subscriptionPlans.isTrial, true),
          ))
          .limit(1);
        requestedTrialDays = trialPlan ? Math.max(trialPlan.trialDays, 1) : 0;
      }

      const [existingUser] = await tx.select({
        id: user.id,
        isActive: user.isActive,
      }).from(user)
        .where(eq(user.email, email))
        .for("update")
        .limit(1);

      let administratorUserId = existingUser?.id;
      if (existingUser) {
        if (!existingUser.isActive) {
          throw new SchoolSignupError("We couldn't create the school with those details. Please check the account and try again.");
        }
        const [credentialAccount] = await tx.select({ password: account.password })
          .from(account)
          .where(and(
            eq(account.userId, existingUser.id),
            eq(account.providerId, "credential"),
          ))
          .for("update")
          .limit(1);
        const verifiedAgainstLegacyHash = Boolean(credentialAccount?.password) && await verifyPassword({
          hash: credentialAccount!.password!,
          password: values.password,
        });
        if (!verifiedAgainstLegacyHash && !(await verifySupabasePassword(email, values.password))) {
          throw new SchoolSignupError("We couldn't verify the administrator account. Check the email and password, or contact support.");
        }
      } else {
        const passwordError = getNewSchoolAdminPasswordError(values.password);
        if (passwordError) throw new SchoolSignupError(passwordError);

        administratorUserId = randomUUID();
        newAdministratorUserId = administratorUserId;
        const passwordHash = await hashPassword(values.password);
        await tx.insert(user).values({
          id: administratorUserId,
          name: values.adminName,
          email,
          emailVerified: false,
          isActive: true,
        });
        await tx.insert(account).values({
          id: randomUUID(),
          accountId: administratorUserId,
          providerId: "credential",
          userId: administratorUserId,
          password: passwordHash,
        });
      }

      if (!administratorUserId) throw new Error("The new administrator account could not be established.");
      await provisionSchoolWorkspace(tx, {
        name: values.schoolName,
        email: values.schoolEmail ?? null,
        phone: values.schoolPhone || null,
        address: values.schoolAddress || null,
        administratorUserId,
        actorUserId: administratorUserId,
        requestedPlanId,
        status: schoolWorkspaceStatuses.pending,
      });
    });
  } catch (error) {
    if (error instanceof SchoolSignupError || error instanceof SchoolNameConflictError) {
      return { error: error.message };
    }
    if (isDuplicateEntryError(error)) {
      return { error: "We couldn't create the school with those details. Check the email and try again." };
    }
    throw error;
  }

  let verificationNotice: string | null = null;
  if (newAdministratorUserId) {
    const emailRedirectTo = getAuthRedirectUrl(
      "/auth/callback?type=email-confirmation",
      requestHeaders.get("origin") || "http://localhost:3000",
    );
    try {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase.auth.signUp({
        email,
        password: values.password,
        options: { emailRedirectTo, data: { name: values.adminName } },
      });
      if (error || !data.user) {
        console.error("Could not start Supabase email confirmation for school signup.", error);
        verificationNotice = "We could not start email confirmation.";
      } else {
        await db.update(account).set({ password: null })
          .where(and(eq(account.userId, newAdministratorUserId), eq(account.providerId, "credential")));
        if (data.session) {
          await supabase.auth.signOut();
          verificationNotice = "Supabase email confirmation is disabled.";
        }
      }
    } catch (error) {
      console.error("Supabase email confirmation for school signup failed.", error);
      verificationNotice = "Email confirmation could not be started.";
    }
  }

  let platformNotificationNotice = "";
  try {
    await sendPlatformSchoolSignupNotification({
      schoolName: values.schoolName,
      schoolEmail: values.schoolEmail,
      administratorName: values.adminName,
      administratorEmail: email,
      planName: requestedPlanName,
    });
  } catch (error) {
    console.error("Could not notify platform admins about the school signup.", error);
    platformNotificationNotice =
      " The platform team could not be notified automatically; please contact Kamlytics SchoolOS support.";
  }

  let approvalReceiptNotice: string;
  try {
    await sendSchoolApprovalRequestEmail({
      recipient: email,
      replyTo:
        process.env.CONTACT_EMAIL?.trim()
        || process.env.SMTP_FROM_EMAIL?.trim(),
      adminName: values.adminName,
      schoolName: values.schoolName,
      planName: requestedPlanName,
    });
    approvalReceiptNotice = `A confirmation email was sent to ${email}, confirming that the approval request was submitted.`;
  } catch (error) {
    console.error("Could not send school approval request receipt.", error);
    approvalReceiptNotice = `The school application was submitted, but we couldn't send a confirmation email to ${email}. Please check the address or contact support.`;
  }

  revalidatePath("/login");
  const successMessage = newAdministratorUserId
    ? `${verificationNotice ? `Your school application was saved. ${verificationNotice}` : `We requested a verification link for ${email}.`} Email verification is not required for platform approval; after independently reviewing the request, an operator can confirm administrator sign-in. ${requestedPlanName ? requestedTrialDays > 0 ? `Your ${requestedTrialDays}-day trial starts after approval. No payment is collected during signup.` : "No payment is collected during signup; the Kamlytics SchoolOS team will contact you about billing after approval." : ""}`
    : `${values.schoolName} was submitted for platform review${requestedPlanName ? ` with a request for the ${requestedPlanName} plan` : ""}. ${requestedPlanName ? requestedTrialDays > 0 ? `Your ${requestedTrialDays}-day trial starts after approval. The platform team will confirm the amount before manual billing; no automatic charge is made.` : "The platform team will contact you about billing after approval; no payment is collected during signup." : "School access will be available after approval."}`;
  return {
    success: `${successMessage} ${approvalReceiptNotice}${platformNotificationNotice}`,
    verificationEmail: newAdministratorUserId ? email : undefined,
  };
}
