import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema";
import { notifyOnNewDeviceSignIn } from "@/lib/auth-device-notifications";
import { getDisabledFamilyPortalForUser } from "@/lib/family-portal-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isRecoveryCallbackWithoutCode } from "@/lib/supabase/recovery-session";
import { publicDemoSignInCookieName } from "@/lib/public-demo-config";
import {
  googleSchoolSignupCookieName,
  isGoogleProvider,
  parseGoogleSchoolSignupCookie,
} from "@/lib/google-school-signup-policy";

function loginRedirect(request: NextRequest, reason: string) {
  const response = NextResponse.redirect(new URL(`/login?reason=${reason}`, request.url));
  response.cookies.set(googleSchoolSignupCookieName, "", { path: "/", maxAge: 0 });
  response.cookies.set(publicDemoSignInCookieName, "", { path: "/", maxAge: 0 });
  return response;
}

function callbackFailure(request: NextRequest, reason: string, isPublicDemoSignIn: boolean) {
  if (!isPublicDemoSignIn) return loginRedirect(request, reason);
  const response = NextResponse.redirect(new URL("/try-demo?reason=sign-in-failed", request.url));
  response.cookies.set(googleSchoolSignupCookieName, "", { path: "/", maxAge: 0 });
  response.cookies.set(publicDemoSignInCookieName, "", { path: "/", maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest) {
  const isPublicDemoSignIn = request.cookies.get(publicDemoSignInCookieName)?.value === "1";
  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    if (isRecoveryCallbackWithoutCode(code, request.nextUrl.searchParams.get("type"))) {
      return NextResponse.redirect(new URL("/reset-password", request.url));
    }
    return callbackFailure(request, "oauth-failed", isPublicDemoSignIn);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) {
      console.error("Auth callback code exchange failed.", { status: exchangeError.status, code: exchangeError.code });
      return callbackFailure(request, "oauth-failed", isPublicDemoSignIn);
    }

    const { data: { user: providerUser }, error: userError } = await supabase.auth.getUser();
    if (userError || !providerUser?.email) {
      await supabase.auth.signOut();
      return callbackFailure(request, "oauth-failed", isPublicDemoSignIn);
    }
    if (!providerUser.email_confirmed_at) {
      await supabase.auth.signOut();
      return callbackFailure(request, "oauth-failed", isPublicDemoSignIn);
    }

    const googleSignupFlow = parseGoogleSchoolSignupCookie(
      request.cookies.get(googleSchoolSignupCookieName)?.value,
    );
    if (googleSignupFlow) {
      if (!isGoogleProvider(providerUser.app_metadata)) {
        await supabase.auth.signOut();
        return callbackFailure(request, "oauth-failed", isPublicDemoSignIn);
      }

      const email = providerUser.email.trim().toLowerCase();
      const [emailUser] = await db.select({
        id: user.id,
        isActive: user.isActive,
      }).from(user).where(eq(user.email, email)).limit(1);
      const mappedUserId = typeof providerUser.app_metadata?.schoolos_user_id === "string"
        ? providerUser.app_metadata.schoolos_user_id
        : null;
      if ((mappedUserId && (!emailUser || mappedUserId !== emailUser.id)) || (emailUser && !emailUser.isActive)) {
        await supabase.auth.signOut();
        return loginRedirect(request, emailUser ? "account-disabled" : "account-not-found");
      }

      const signupUrl = new URL("/signup", request.url);
      signupUrl.searchParams.set("google", "1");
      if (googleSignupFlow.planPublicId) {
        signupUrl.searchParams.set("plan", googleSignupFlow.planPublicId);
      }
      return NextResponse.redirect(signupUrl);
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
      const response = NextResponse.redirect(new URL("/reset-password", request.url));
      response.cookies.set(publicDemoSignInCookieName, "", { path: "/", maxAge: 0 });
      return response;
    }
    if (await getDisabledFamilyPortalForUser(localUser.id)) {
      await supabase.auth.signOut();
      return callbackFailure(request, "family-portal-disabled", isPublicDemoSignIn);
    }

    if (providerUser.email_confirmed_at && !isPublicDemoSignIn) {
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

    const response = NextResponse.redirect(new URL("/select-school", request.url));
    response.cookies.set(publicDemoSignInCookieName, "", { path: "/", maxAge: 0 });
    return response;
  } catch (error) {
    console.error("Auth callback handler failed.", error instanceof Error ? error.name : "Unknown error");
    return callbackFailure(request, "oauth-failed", isPublicDemoSignIn);
  }
}
