"use server";

import { headers } from "next/headers";
import { z } from "zod";
import {
  buildContactInquiryEmail,
  buildContactInquiryReceiptEmail,
  type ContactInquiry,
} from "../../lib/contact-inquiry-email";
import { sendTransactionalEmail } from "../../lib/email";
import {
  consumePublicContactInquiryRateLimit,
  consumePublicContactReceiptRateLimit,
} from "../../lib/public-admission-rate-limit";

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

const demoBookingSchema = z.object({
  name: z.string().trim().min(1).max(120),
  school: z.string().trim().min(1).max(160),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().max(40).optional(),
  preferredDate: z.iso.date(),
  preferredTime: z.enum(["morning", "afternoon", "flexible"]),
  interests: z.string().trim().max(1000).optional(),
});

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function deliverInquiry(
  inquiry: ContactInquiry,
  isDemoBooking = false,
): Promise<ContactFormState> {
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

  const inquiryEmail = buildContactInquiryEmail(inquiry);
  try {
    await sendTransactionalEmail({
      to: recipient,
      replyTo: inquiry.email,
      ...inquiryEmail,
    });
  } catch (error) {
    console.error("Contact inquiry email could not be sent.", error);
    return { error: "We couldn't send your inquiry. Please try again later." };
  }

  const receivedMessage = isDemoBooking
    ? "Your demo request was sent to our team. We'll email you to confirm the time."
    : "Your inquiry was sent to our team.";

  let canSendReceipt: boolean;
  try {
    canSendReceipt = await consumePublicContactReceiptRateLimit({
      email: inquiry.email,
      maxRequests: 4,
      windowMs: 60 * 60 * 1000,
    });
  } catch (error) {
    console.error("Could not apply the contact receipt rate limit.", error);
    return {
      success: `${receivedMessage} We couldn't send a confirmation email right now.`,
    };
  }

  if (!canSendReceipt) {
    return {
      success: `${receivedMessage} A confirmation email was not sent because too many recent requests used this email address.`,
    };
  }

  const receiptEmail = buildContactInquiryReceiptEmail(inquiry, isDemoBooking);
  try {
    await sendTransactionalEmail({
      to: inquiry.email,
      replyTo: recipient,
      ...receiptEmail,
    });
  } catch (error) {
    console.error("Contact inquiry receipt email could not be sent.", error);
    return {
      success: `${receivedMessage} We couldn't send a confirmation email to ${inquiry.email}; please check the address.`,
    };
  }

  return {
    success: `${receivedMessage} A confirmation email was sent to ${inquiry.email}.`,
  };
}

export async function submitContactInquiry(
  _previousState: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  const result = contactInquirySchema.safeParse(Object.fromEntries(formData));
  if (!result.success) {
    return { error: "Please check the form details and try again." };
  }
  return deliverInquiry(result.data);
}

export async function submitDemoBooking(
  _previousState: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  const result = demoBookingSchema.safeParse(Object.fromEntries(formData));
  if (!result.success) {
    return { error: "Please check the form details and try again." };
  }

  const { interests, ...booking } = result.data;
  return deliverInquiry(
    {
      ...booking,
      topic: "Book a demo",
      message: interests || "Please contact me to confirm a suitable demo time.",
    },
    true,
  );
}
