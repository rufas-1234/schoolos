import nodemailer from "nodemailer";
import { Buffer } from "node:buffer";
import { buildBrandedEmailHtml } from "./branded-email";

export class SmtpConfigurationError extends Error {}

export type TransactionalEmailAttachment = {
  filename: string;
  content: Buffer;
  contentType: "application/pdf";
};

export type TransactionalEmail = {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: TransactionalEmailAttachment[];
};

function getSmtpConfiguration() {
  const host = process.env.SMTP_HOST?.trim();
  const portValue = process.env.SMTP_PORT?.trim();
  const username = process.env.SMTP_USERNAME?.trim();
  const password = process.env.SMTP_PASSWORD;
  const fromEmail = process.env.SMTP_FROM_EMAIL?.trim();
  const fromName = process.env.SMTP_FROM_NAME?.trim() || "Kamlytics SchoolOS";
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

  return { host, port, username, password, fromEmail, fromName };
}

export async function sendTransactionalEmail(email: TransactionalEmail): Promise<void> {
  const config = getSmtpConfiguration();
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
