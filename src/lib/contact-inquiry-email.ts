export type ContactInquiry = {
  name: string;
  school: string;
  email: string;
  topic: string;
  message: string;
};

function escapeHtml(value: string): string {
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

export function buildContactInquiryEmail(inquiry: ContactInquiry) {
  const rows = [
    ["Name", inquiry.name],
    ["School", inquiry.school],
    ["Reply to", inquiry.email],
    ["Topic", inquiry.topic],
  ];
  const text = [
    "New contact inquiry for Kamlytics SchoolOS",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    inquiry.message,
  ].join("\n");
  const details = rows
    .map(([label, value]) => `<p><strong>${label}:</strong> ${escapeHtml(value)}</p>`)
    .join("");

  return {
    subject: `New inquiry: ${inquiry.topic}`,
    text,
    html: `<h1>New contact inquiry</h1>${details}<p><strong>Message:</strong></p><p>${escapeHtml(inquiry.message).replace(/\r?\n/g, "<br>")}</p>`,
  };
}
