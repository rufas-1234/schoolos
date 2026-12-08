export type SchoolApprovalEmailData = {
  schoolName: string;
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

export function buildSchoolApprovalEmail({ schoolName }: SchoolApprovalEmailData) {
  const text = [
    "Hello,",
    "",
    `Your Kamlytics SchoolOS school workspace, ${schoolName}, has been approved.`,
    "Your workspace is now active. Sign in with the administrator email and password used during signup.",
    "",
    "If you need help accessing your account, reply to this email for assistance.",
  ].join("\n");
  const html = `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;color:#0f172a"><main style="max-width:640px;margin:auto;padding:24px"><h1 style="font-size:22px">Your school workspace is approved</h1><p>Your Kamlytics SchoolOS school workspace, <strong>${escapeHtml(schoolName)}</strong>, has been approved.</p><p>Your workspace is now active. Sign in with the administrator email and password used during signup.</p><p style="margin-top:24px">If you need help accessing your account, reply to this email for assistance.</p></main></body></html>`;

  return {
    subject: "Your Kamlytics SchoolOS school workspace is approved",
    text,
    html,
  };
}
