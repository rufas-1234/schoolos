import { cookies } from "next/headers";
import { getBoundedRequest, maxApiRequestBodyBytes } from "@/lib/request-body-limit";
import { consumePublicSchoolSignupRateLimit } from "@/lib/public-admission-rate-limit";
import { isMultiSchoolEnabled } from "@/lib/school-context-policy";
import {
  createGoogleSchoolSignupCookieValue,
  googleSchoolSignupCookieMaxAge,
  googleSchoolSignupCookieName,
} from "@/lib/google-school-signup-policy";
import { getAuthRedirectUrl } from "@/lib/supabase/auth-redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const publicIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  if (!isMultiSchoolEnabled() || !process.env.DATABASE_URL?.trim()) {
    return Response.json({ error: "School signup is currently unavailable. Please contact support." }, { status: 503 });
  }

  const bounded = await getBoundedRequest(request, maxApiRequestBodyBytes);
  if (!bounded.ok) return bounded.response;

  let body: { planPublicId?: unknown } = {};
  try {
    const parsed: unknown = await bounded.request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed as { planPublicId?: unknown };
    }
  } catch {
    return Response.json({ error: "The school signup request was invalid." }, { status: 400 });
  }
  if (body.planPublicId !== undefined && body.planPublicId !== null && body.planPublicId !== ""
    && (typeof body.planPublicId !== "string" || !publicIdPattern.test(body.planPublicId))) {
    return Response.json({ error: "The selected plan is invalid. Refresh the page and try again." }, { status: 400 });
  }

  const clientAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || (process.env.NODE_ENV === "development" ? "local-development" : "");
  if (!await consumePublicSchoolSignupRateLimit({
    clientAddress,
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
  })) {
    return Response.json({ error: "Too many signup attempts. Please wait and try again." }, { status: 429 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: getAuthRedirectUrl("/auth/callback", new URL(request.url).origin),
      },
    });
    if (error || !data.url) {
      console.error("Could not start Google school signup.", error);
      return Response.json({
        error: "Google signup could not be started. Confirm Google is enabled in Supabase Auth and try again.",
      }, { status: 503 });
    }

    const cookieStore = await cookies();
    cookieStore.set(
      googleSchoolSignupCookieName,
      createGoogleSchoolSignupCookieValue(typeof body.planPublicId === "string" ? body.planPublicId : undefined),
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: googleSchoolSignupCookieMaxAge,
      },
    );
    return Response.json({ url: data.url });
  } catch (error) {
    console.error("Could not prepare Google school signup.", error);
    return Response.json({ error: "Google signup is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
