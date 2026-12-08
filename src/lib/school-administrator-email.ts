export type SchoolAdministratorEmailData = {
  schoolName: string;
  setupUrl: string | null;
  requiresApproval: boolean;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;",
    };
    return entities[character]!;
  });
}

export function buildSchoolAdministratorEmail({
  schoolName,
  setupUrl,
  requiresApproval,
}: SchoolAdministratorEmailData) {
  const setupMessage = setupUrl
    ? "Use the one-time link below to choose your password. It expires in 24 hours and works once."
    : "Sign in with your existing Kamlytics SchoolOS password.";
  const approvalMessage = requiresApproval
    ? "This workspace is still awaiting platform approval; access will be available after approval."
    : "Your school workspace is active.";
  const text = [
    "Hello,",
    "",
    `You have been set up as the Kamlytics SchoolOS administrator for ${schoolName}.`,
    approvalMessage,
    setupMessage,
    ...(setupUrl ? ["", setupUrl] : []),
    "",
    "If you did not expect this message, contact the Kamlytics SchoolOS platform team.",
  ].join("\n");
  const setupLink = setupUrl
    ? `<p><a href="${escapeHtml(setupUrl)}" style="display:inline-block;padding:12px 18px;background:#6d28d9;color:#fff;text-decoration:none;border-radius:8px">Set your password</a></p><p style="font-size:13px;color:#475569">This one-time link expires in 24 hours.</p>`
    : "<p>Sign in with your existing Kamlytics SchoolOS password.</p>";
  const html = `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;color:#0f172a"><main style="max-width:640px;margin:auto;padding:24px"><h1 style="font-size:22px">School administrator access</h1><p>You have been set up as the Kamlytics SchoolOS administrator for <strong>${escapeHtml(schoolName)}</strong>.</p><p>${escapeHtml(approvalMessage)}</p><p>${escapeHtml(setupMessage)}</p>${setupLink}<p style="margin-top:24px">If you did not expect this message, contact the Kamlytics SchoolOS platform team.</p></main></body></html>`;

  return {
    subject: "Kamlytics SchoolOS school administrator access",
    text,
    html,
  };
}
