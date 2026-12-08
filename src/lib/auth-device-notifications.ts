import { createHash, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { authKnownDevices } from "@/db/schema";
import { buildNewDeviceSignInEmail, normalizeUserAgent } from "@/lib/auth-device-notification-email";
import { isDuplicateEntryError } from "@/lib/db-errors";
import { sendTransactionalEmail } from "@/lib/email";
import { getAuthRedirectUrl } from "@/lib/supabase/auth-redirect";

const deviceCookieName = "schoolos_known_device";
const deviceIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function notifyOnNewDeviceSignIn(input: {
  userId: string;
  email: string;
  name: string;
  userAgent: string | null;
  fallbackOrigin: string;
}): Promise<void> {
  let cookieStore: Awaited<ReturnType<typeof cookies>>;
  try {
    cookieStore = await cookies();
  } catch (error) {
    console.error("Could not access device state for a successful sign-in.", error);
    return;
  }

  const knownDeviceId = cookieStore.get(deviceCookieName)?.value;
  const deviceId = typeof knownDeviceId === "string" && deviceIdPattern.test(knownDeviceId)
    ? knownDeviceId
    : randomUUID();
  if (deviceId !== knownDeviceId) {
    try {
      cookieStore.set(deviceCookieName, deviceId, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    } catch (error) {
      console.error("Could not save device state for a successful sign-in.", error);
      return;
    }
  }

  const deviceHash = createHash("sha256").update(deviceId).digest("hex");
  const userAgent = normalizeUserAgent(input.userAgent);
  let deviceRecord: { id: string } | undefined;
  try {
    [deviceRecord] = await db.select({ id: authKnownDevices.id })
      .from(authKnownDevices)
      .where(and(
        eq(authKnownDevices.userId, input.userId),
        eq(authKnownDevices.deviceHash, deviceHash),
      ))
      .limit(1);
  } catch (error) {
    console.error("Could not check the known-device record for a successful sign-in.", error);
    return;
  }

  if (deviceRecord) {
    try {
      await db.update(authKnownDevices)
        .set({ lastSeenAt: new Date(), userAgent })
        .where(eq(authKnownDevices.id, deviceRecord.id));
    } catch (error) {
      console.error("Could not update the known-device record for a successful sign-in.", error);
    }
    return;
  }

  const deviceRecordId = randomUUID();
  try {
    await db.insert(authKnownDevices).values({
      id: deviceRecordId,
      userId: input.userId,
      deviceHash,
      userAgent,
    });
  } catch (error) {
    if (!isDuplicateEntryError(error)) {
      console.error("Could not record a new sign-in device.", error);
    }
    return;
  }

  const signInTime = new Date();
  const email = buildNewDeviceSignInEmail({
    name: input.name,
    userAgent: input.userAgent,
    signInTime,
    resetUrl: getAuthRedirectUrl("/forgot-password", input.fallbackOrigin),
  });
  try {
    await sendTransactionalEmail({
      to: input.email,
      ...email,
    });
  } catch (error) {
    console.error("Could not send a new-device sign-in notification.", error);
    try {
      await db.delete(authKnownDevices).where(eq(authKnownDevices.id, deviceRecordId));
    } catch (deleteError) {
      console.error("Could not remove a pending new-device notification record.", deleteError);
    }
  }
}
