import nodemailer from "nodemailer";
import { Buffer } from "node:buffer";
import { buildBrandedEmailHtml } from "./branded-email";
import { SmtpConfigurationError } from "./smtp-errors";

export { SmtpConfigurationError } from "./smtp-errors";

const emailSenderDisplayName = "Kamlytics SchoolOS";

export type TransactionalEmailAttachment = {
  filename: string;
  content: Buffer;
  contentType: "application/pdf";
};

export type TransactionalEmail = {
  schoolId?: number;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: TransactionalEmailAttachment[];
};

async function getSmtpConfiguration(schoolId?: number) {
  if (schoolId !== undefined) {
    const { getSchoolSmtpConfiguration } = await import("./school-smtp-settings");
    const schoolConfiguration = await getSchoolSmtpConfiguration(schoolId);
    if (schoolConfiguration) return schoolConfiguration;
  }

  const host = process.env.SMTP_HOST?.trim();
  const portValue = process.env.SMTP_PORT?.trim();
  const username = process.env.SMTP_USERNAME?.trim();
  const password = process.env.SMTP_PASSWORD;
  const fromEmail = process.env.SMTP_FROM_EMAIL?.trim();
  const port = Number(portValue);

  if (
    !host ||
    !portValue ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !username ||
    !password ||
    !fromEmail
  ) {
    throw new SmtpConfigurationError(
      "SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD, and SMTP_FROM_EMAIL.",
    );
  }

  return {
    host,
    port,
    username,
    password,
    fromName: emailSenderDisplayName,
    fromEmail,
  };
}

export async function sendTransactionalEmail(email: TransactionalEmail): Promise<void> {
  const config = await getSmtpConfiguration(email.schoolId);
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: config.port === 587,
    auth: { user: config.username, pass: config.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  const result = await transport.sendMail({
    from: { name: config.fromName, address: config.fromEmail },
    to: email.to,
    ...(email.replyTo ? { replyTo: email.replyTo } : {}),
    subject: email.subject,
    text: email.text,
    html: buildBrandedEmailHtml(email.html),
    ...(email.attachments?.length ? { attachments: email.attachments } : {}),
  });

  if (!result.accepted.length || result.rejected.length) {
    throw new Error("The SMTP server did not accept the email recipient.");
  }
}
