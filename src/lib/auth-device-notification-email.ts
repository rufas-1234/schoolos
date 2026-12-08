type NewDeviceSignInEmailInput = {
  name: string;
  userAgent: string | null;
  signInTime: Date;
  resetUrl: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function normalizeUserAgent(value: string | null): string | null {
  const normalized = value?.replace(/[\u0000-\u001f\u007f]/g, " ").trim().replace(/\s+/g, " ").slice(0, 500);
  return normalized || null;
}

export function buildNewDeviceSignInEmail(input: NewDeviceSignInEmailInput) {
  const name = input.name.trim() || "there";
  const userAgent = normalizeUserAgent(input.userAgent) || "Not available";
  const signInTime = input.signInTime.toISOString();
  const safeName = escapeHtml(name);
  const safeUserAgent = escapeHtml(userAgent);
  const safeResetUrl = escapeHtml(input.resetUrl);

  return {
    subject: "New sign-in to your Kamlytics SchoolOS account",
    text: [
      `Hello ${name},`,
      "",
      "A successful sign-in to your Kamlytics SchoolOS account was detected on a new browser or device.",
      `Time (UTC): ${signInTime}`,
      `Browser/device: ${userAgent}`,
      "",
      "If this was you, no action is needed. If you do not recognize this sign-in, reset your password:",
      input.resetUrl,
    ].join("\n"),
    html: [
      `<p>Hello ${safeName},</p>`,
      "<p>A successful sign-in to your Kamlytics SchoolOS account was detected on a new browser or device.</p>",
      `<p><strong>Time (UTC):</strong> ${signInTime}<br><strong>Browser/device:</strong> ${safeUserAgent}</p>`,
      `<p>If this was you, no action is needed. If you do not recognize this sign-in, <a href="${safeResetUrl}">reset your password</a>.</p>`,
      "<p>Kamlytics SchoolOS</p>",
    ].join("\n"),
  };
}
