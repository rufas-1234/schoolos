import { sendTransactionalEmail } from "./email";
import { escapeEmailHtml } from "./email-html";
import { getPlatformAdminEmails } from "./platform-admin-policy";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getPlatformSchoolSignupRecipients(): string[] {
  const configuredAdmins = getPlatformAdminEmails()
    .filter((email) => emailPattern.test(email));
  if (configuredAdmins.length) return configuredAdmins;

  const smtpMailbox = process.env.SMTP_FROM_EMAIL?.trim().toLowerCase();
  return smtpMailbox && emailPattern.test(smtpMailbox) ? [smtpMailbox] : [];
}

export async function sendPlatformSchoolSignupNotification({
  schoolName,
  schoolEmail,
  administratorName,
  administratorEmail,
  planName,
}: {
  schoolName: string;
  schoolEmail?: string;
  administratorName: string;
  administratorEmail: string;
  planName?: string | null;
}): Promise<void> {
  const recipients = getPlatformSchoolSignupRecipients();
  if (!recipients.length) {
    throw new Error(
      "No valid platform signup notification recipients are configured.",
    );
  }

  const rows: Array<[string, string]> = [
    ["School", schoolName],
    ["Administrator", administratorName],
    ["Administrator email", administratorEmail],
  ];
  if (schoolEmail) rows.push(["School email", schoolEmail]);
  if (planName) rows.push(["Requested plan", planName]);

  const detailsText = rows.map(([label, value]) => `${label}: ${value}`);
  const detailsHtml = rows
    .map(
      ([label, value]) =>
        `<p><strong>${label}:</strong> ${escapeEmailHtml(value)}</p>`,
    )
    .join("");

  const email = {
    replyTo: administratorEmail,
    subject: "New school approval request - Kamlytics SchoolOS",
    text: [
      "A new school workspace has been created and is pending platform approval.",
      "",
      ...detailsText,
      "",
      "Review the application in the Kamlytics SchoolOS platform admin area.",
    ].join("\n"),
    html: `<h1>New school approval request</h1><p>A new school workspace has been created and is pending platform approval.</p>${detailsHtml}<p>Review the application in the Kamlytics SchoolOS platform admin area.</p>`,
  };
  const results = await Promise.allSettled(
    recipients.map((to) => sendTransactionalEmail({ to, ...email })),
  );
  const failedCount = results.filter((result) => result.status === "rejected").length;
  if (failedCount) {
    throw new Error(
      `Could not notify ${failedCount} of ${recipients.length} platform admin recipients.`,
    );
  }
}
