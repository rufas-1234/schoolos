"use server";

import { and, eq } from "drizzle-orm";
import { headers, cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { roles, schoolMemberships, schools, user, userRoles } from "@/db/schema";
import { consumePublicDemoRateLimit } from "@/lib/public-admission-rate-limit";
import { getConfiguredPublicDemoRole, getPublicDemoSchoolPublicId } from "@/lib/public-demo-config";
import { activeSchoolCookieName } from "@/lib/school-context-policy";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

export type PublicDemoActionState = { error?: string };

export async function enterPublicDemo(_previous: PublicDemoActionState, formData: FormData): Promise<PublicDemoActionState> {
  const role = getConfiguredPublicDemoRole(String(formData.get("role") ?? ""));
  const schoolPublicId = getPublicDemoSchoolPublicId();
  if (!role || !schoolPublicId) return { error: "The interactive demo is being prepared. Please check back soon." };

  const requestHeaders = await headers();
  const forwardedFor = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim();
  const clientAddress = requestHeaders.get("x-real-ip")?.trim() || forwardedFor || "";
  try {
    const allowed = await consumePublicDemoRateLimit({ clientAddress, role: role.key, maxRequests: 8, windowMs: 60 * 60 * 1000 });
    if (!allowed) return { error: "Too many demo sign-in attempts. Please wait before trying again." };

    const [school] = await db.select({ id: schools.id })
      .from(schools)
      .where(and(eq(schools.publicId, schoolPublicId), eq(schools.isPracticeWorkspace, true), eq(schools.status, "active")))
      .limit(1);
    const [demoUser] = await db.select({ id: user.id, isActive: user.isActive })
      .from(user).where(eq(user.email, role.email)).limit(1);
    if (!school || !demoUser?.isActive) return { error: "This demo role is not available right now." };

    const [membership] = await db.select({ id: schoolMemberships.id })
      .from(schoolMemberships).where(and(
        eq(schoolMemberships.schoolId, school.id),
        eq(schoolMemberships.userId, demoUser.id),
        eq(schoolMemberships.status, "active"),
      )).limit(1);
    const [roleAssignment] = membership ? await db.select({ roleId: userRoles.roleId })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(eq(userRoles.membershipId, membership.id), eq(roles.schoolId, school.id), eq(roles.name, role.roleName)))
      .limit(1) : [];
    if (!membership || !roleAssignment) return { error: "This demo role has not been configured yet." };

    const origin = process.env.PUBLIC_DEMO_ORIGIN?.trim().replace(/\/$/, "");
    if (!origin) return { error: "The interactive demo is not configured yet." };
    const adminSupabase = createSupabaseAdminClient();
    const { data: linkData, error: linkError } = await adminSupabase.auth.admin.generateLink({
      type: "magiclink",
      email: role.email,
    });
    if (linkError || !linkData.properties.hashed_token) {
      console.error("Could not generate public demo sign-in token.", {
        status: linkError?.status,
        code: linkError?.code,
      });
      return { error: "Could not start the demo session. Please try again." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: verifiedSession, error: verificationError } = await supabase.auth.verifyOtp({
      token_hash: linkData.properties.hashed_token,
      type: "magiclink",
    });
    if (
      verificationError ||
      !verifiedSession.session ||
      !verifiedSession.user ||
      verifiedSession.user.email?.toLowerCase() !== role.email
    ) {
      console.error("Could not verify public demo sign-in token.", {
        status: verificationError?.status,
        code: verificationError?.code,
        hasSession: Boolean(verifiedSession.session),
      });
      if (verifiedSession.session) await supabase.auth.signOut();
      return { error: "Could not start the demo session. Please try again." };
    }

    const cookieStore = await cookies();
    cookieStore.set(activeSchoolCookieName, schoolPublicId, {
      httpOnly: true,
      secure: origin.startsWith("https://"),
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 8,
    });
    redirect("/select-school");
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Public demo sign-in could not be started.", error);
    return { error: "Could not start the demo session. Please try again." };
  }
}
