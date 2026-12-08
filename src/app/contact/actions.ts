"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { buildContactInquiryEmail } from "../../lib/contact-inquiry-email";
import { sendTransactionalEmail } from "../../lib/email";
import { consumePublicContactInquiryRateLimit } from "../../lib/public-admission-rate-limit";

type ContactFormState = { error?: string; success?: string };

const contactInquirySchema = z.object({
  name: z.string().trim().min(1).max(120),
  school: z.string().trim().min(1).max(160),
  email: z.string().trim().email().max(320),
  topic: z.enum([
    "Book a demo",
    "Plan recommendation",
    "School onboarding",
    "Other question",
    "Report an issue or security concern",
  ]),
  message: z.string().trim().min(10).max(2000),
});

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function submitContactInquiry(
  _previousState: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  const result = contactInquirySchema.safeParse(Object.fromEntries(formData));
  if (!result.success) {
    return { error: "Please check the form details and try again." };
  }

  const recipient =
    process.env.CONTACT_EMAIL?.trim() || process.env.SMTP_FROM_EMAIL?.trim();
  if (!recipient || !emailPattern.test(recipient)) {
    console.error("Contact inquiry recipient is not configured.");
    return { error: "We can't receive inquiries right now. Please try again later." };
  }

  const requestHeaders = await headers();
  const clientAddress =
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim()
    || requestHeaders.get("x-real-ip")?.trim()
    || (process.env.NODE_ENV === "development" ? "local-development" : "");

  let isAllowed: boolean;
  try {
    isAllowed = await consumePublicContactInquiryRateLimit({
      clientAddress,
      maxRequests: 5,
      windowMs: 60 * 60 * 1000,
    });
  } catch (error) {
    console.error("Could not apply the contact inquiry rate limit.", error);
    return { error: "We couldn't send your inquiry. Please try again later." };
  }

  if (!isAllowed) {
    return { error: "Too many inquiries have been sent. Please try again later." };
  }

  const inquiryEmail = buildContactInquiryEmail(result.data);
  try {
    await sendTransactionalEmail({
      to: recipient,
      replyTo: result.data.email,
      ...inquiryEmail,
    });
  } catch (error) {
    console.error("Contact inquiry email could not be sent.", error);
    return { error: "We couldn't send your inquiry. Please try again later." };
  }

  return { success: "Thanks for contacting Kamlytics. Your inquiry has been sent." };
}
