export type ContactInquiry = {
  name: string;
  school: string;
  email: string;
  topic: string;
  message: string;
  phone?: string;
  preferredDate?: string;
  preferredTime?: string;
};

const preferredTimes: Record<string, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  flexible: "I'm flexible",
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
  const rows: Array<[string, string]> = [
    ["Name", inquiry.name],
    ["School", inquiry.school],
    ["Reply to", inquiry.email],
    ["Topic", inquiry.topic],
  ];
  if (inquiry.phone) rows.push(["Phone", inquiry.phone]);
  if (inquiry.preferredDate) rows.push(["Preferred date", inquiry.preferredDate]);
  if (inquiry.preferredTime) {
    rows.push([
      "Preferred time",
      preferredTimes[inquiry.preferredTime] ?? inquiry.preferredTime,
    ]);
  }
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
