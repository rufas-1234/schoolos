import { NextRequest, NextResponse } from "next/server";
import { getAuthRedirectUrl } from "@/lib/supabase/auth-redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { consumeAuthEmailRateLimit } from "@/lib/public-admission-rate-limit";

const genericResponse = {
  message: "If the address has a pending Kamlytics SchoolOS confirmation, a new email will be sent shortly.",
};

export async function POST(request: NextRequest) {
  let email = "";
  try {
    const body = await request.json() as { email?: unknown };
    if (typeof body.email === "string") email = body.email.trim().toLowerCase();
  } catch {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const clientAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || (process.env.NODE_ENV === "development" ? "local-development" : "");
  if (!await consumeAuthEmailRateLimit({
    clientAddress,
    operation: "confirmation-email",
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
  })) {
    return NextResponse.json(genericResponse, { status: 200 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: getAuthRedirectUrl(
          "/auth/callback?type=email-confirmation",
          request.nextUrl.origin,
        ),
      },
    });
  } catch {
    // Keep the response generic and avoid disclosing whether the address exists.
  }

  return NextResponse.json(genericResponse);
}
