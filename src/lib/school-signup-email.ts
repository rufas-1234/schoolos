import { sendTransactionalEmail } from "./email";
import { escapeEmailHtml } from "./email-html";

export type SchoolApprovalRequestReceipt = {
  adminName: string;
  schoolName: string;
  planName?: string | null;
};

export function buildSchoolApprovalRequestEmail({
  adminName,
  schoolName,
  planName,
}: SchoolApprovalRequestReceipt) {
  const planLine = planName ? `Requested plan: ${planName}` : undefined;
  const text = [
    `Hello ${adminName},`,
    "",
    `The approval request for ${schoolName} has been submitted to Kamlytics SchoolOS.`,
    "Your school workspace is pending platform review and will be available after approval.",
    ...(planLine ? [planLine] : []),
    "",
    "Kamlytics SchoolOS",
  ].join("\n");
  const planDetails = planName
    ? `<p><strong>Requested plan:</strong> ${escapeEmailHtml(planName)}</p>`
    : "";

  return {
    subject: "School approval request received - Kamlytics SchoolOS",
    text,
    html: `<h1>School application received</h1><p>Hello ${escapeEmailHtml(adminName)},</p><p>The approval request for <strong>${escapeEmailHtml(schoolName)}</strong> has been submitted to Kamlytics SchoolOS.</p><p>Your school workspace is pending platform review and will be available after approval.</p>${planDetails}<p>Kamlytics SchoolOS</p>`,
  };
}

export async function sendSchoolApprovalRequestEmail({
  recipient,
  replyTo,
  ...receipt
}: SchoolApprovalRequestReceipt & {
  recipient: string;
  replyTo?: string;
}): Promise<void> {
  await sendTransactionalEmail({
    to: recipient,
    ...(replyTo ? { replyTo } : {}),
    ...buildSchoolApprovalRequestEmail(receipt),
  });
}
