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

export function buildContactInquiryReceiptEmail(
  inquiry: Pick<
    ContactInquiry,
    "name" | "topic" | "preferredDate" | "preferredTime"
  >,
  isDemoBooking: boolean,
) {
  const demoTime = [
    inquiry.preferredDate,
    inquiry.preferredTime
      ? preferredTimes[inquiry.preferredTime] ?? inquiry.preferredTime
      : undefined,
  ].filter(Boolean).join(" at ");
  const subject = "We received your inquiry - Kamlytics SchoolOS";
  const message = isDemoBooking
    ? "Our team will contact you to confirm a suitable demo time."
    : "Our team has received your message and will follow up by email.";
  const text = [
    `Hello ${inquiry.name},`,
    "",
    "Thanks for contacting Kamlytics SchoolOS. We've received your inquiry.",
    `Topic: ${inquiry.topic}`,
    ...(isDemoBooking && demoTime ? [`Preferred demo time: ${demoTime}`] : []),
    "",
    message,
    "",
    "Kamlytics SchoolOS",
  ].join("\n");
  const bookingDetails = isDemoBooking && demoTime
    ? `<p><strong>Preferred demo time:</strong> ${escapeHtml(demoTime)}</p>`
    : "";

  return {
    subject,
    text,
    html: `<h1>We received your inquiry</h1><p>Hello ${escapeHtml(inquiry.name)},</p><p>Thanks for contacting Kamlytics SchoolOS. We've received your inquiry.</p><p><strong>Topic:</strong> ${escapeHtml(inquiry.topic)}</p>${bookingDetails}<p>${message}</p><p>Kamlytics SchoolOS</p>`,
  };
}
