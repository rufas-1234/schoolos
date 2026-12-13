import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema";
import { notifyOnNewDeviceSignIn } from "@/lib/auth-device-notifications";
import { getDisabledFamilyPortalForUser } from "@/lib/family-portal-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isRecoveryCallbackWithoutCode } from "@/lib/supabase/recovery-session";

function loginRedirect(request: NextRequest, reason: string) {
  return NextResponse.redirect(new URL(`/login?reason=${reason}`, request.url));
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    if (isRecoveryCallbackWithoutCode(code, request.nextUrl.searchParams.get("type"))) {
      return NextResponse.redirect(new URL("/reset-password", request.url));
    }
    return loginRedirect(request, "oauth-failed");
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) return loginRedirect(request, "oauth-failed");

    const { data: { user: providerUser }, error: userError } = await supabase.auth.getUser();
    if (userError || !providerUser?.email) {
      await supabase.auth.signOut();
      return loginRedirect(request, "oauth-failed");
    }
    if (!providerUser.email_confirmed_at) {
      await supabase.auth.signOut();
      return loginRedirect(request, "oauth-failed");
    }

    const mappedUserId = typeof providerUser.app_metadata?.schoolos_user_id === "string"
      ? providerUser.app_metadata.schoolos_user_id
      : null;
    const [localUser] = await db.select({
      id: user.id,
      email: user.email,
      name: user.name,
      isActive: user.isActive,
    })
      .from(user)
      .where(mappedUserId ? eq(user.id, mappedUserId) : eq(user.email, providerUser.email.toLowerCase()))
      .limit(1);
    if (!localUser) {
      await supabase.auth.signOut();
      return loginRedirect(request, "account-not-found");
    }
    if (providerUser.email_confirmed_at) {
      await db.update(user).set({ emailVerified: true }).where(eq(user.id, localUser.id));
    }
    if (!localUser.isActive) {
      await supabase.auth.signOut();
      return loginRedirect(request, "account-disabled");
    }

    const authType = request.nextUrl.searchParams.get("type");
    if (authType === "recovery") {
      return NextResponse.redirect(new URL("/reset-password", request.url));
    }
    if (await getDisabledFamilyPortalForUser(localUser.id)) {
      await supabase.auth.signOut();
      return loginRedirect(request, "family-portal-disabled");
    }

    if (providerUser.email_confirmed_at) {
      try {
        await notifyOnNewDeviceSignIn({
          userId: localUser.id,
          email: localUser.email,
          name: localUser.name,
          userAgent: request.headers.get("user-agent"),
          fallbackOrigin: request.nextUrl.origin,
        });
      } catch (notificationError) {
        console.error("New-device notification failed after successful sign-in.", notificationError);
      }
    }

    return NextResponse.redirect(new URL("/select-school", request.url));
  } catch {
    return loginRedirect(request, "oauth-failed");
  }
}
