import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { ensureSupabaseIdentityForLocalUser } from "@/lib/supabase/local-account";
import { getBoundedRequest, maxApiRequestBodyBytes } from "@/lib/request-body-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthRedirectUrl } from "@/lib/supabase/auth-redirect";
import { normalizeGoogleSignInEmail } from "@/lib/supabase/google-sign-in-policy";
import { consumeAuthEmailRateLimit } from "@/lib/public-admission-rate-limit";

export async function POST(request: Request) {
  const bounded = await getBoundedRequest(request, maxApiRequestBodyBytes);
  if (!bounded.ok) return bounded.response;

  let body: { email?: unknown };
  try {
    body = await bounded.request.json() as { email?: unknown };
  } catch {
    return Response.json({ error: "Enter your account email to continue with Google." }, { status: 400 });
  }
  const email = normalizeGoogleSignInEmail(body.email);
  if (!email) {
    return Response.json({ error: "Enter a valid account email to continue with Google." }, { status: 400 });
  }

  const clientAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || (process.env.NODE_ENV === "development" ? "local-development" : "");
  if (!await consumeAuthEmailRateLimit({
    clientAddress,
    operation: "google-sign-in",
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
  })) {
    return Response.json({
      error: "Google sign-in is temporarily unavailable. Please try again later.",
    }, { status: 429 });
  }

  const [localUser] = await db.select({ id: user.id, name: user.name, email: user.email, isActive: user.isActive })
    .from(user).where(eq(user.email, email)).limit(1);
  if (!localUser?.isActive) {
    return Response.json({
      error: "We couldn't start Google sign-in for that account. Check the email or contact your school administrator.",
    }, { status: 401 });
  }

  try {
    await ensureSupabaseIdentityForLocalUser(localUser);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: getAuthRedirectUrl("/auth/callback", new URL(request.url).origin),
      },
    });
    if (error || !data.url) {
      console.error("Could not start Google OAuth sign-in.", error);
      return Response.json({
        error: "Google sign-in could not be started. Confirm Google is enabled in Supabase Auth and try again.",
      }, { status: 503 });
    }
    return Response.json({ url: data.url });
  } catch (error) {
    console.error("Could not prepare Google sign-in for the active account.", error);
    return Response.json({
      error: "Google sign-in is not configured correctly. Please contact your school administrator.",
    }, { status: 503 });
  }
}
