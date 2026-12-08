import { isValidEmailAddress } from "./fee-email";

export type SubscriptionInvoiceEmailData = {
  schoolName: string;
  invoiceNumber: string;
  amount: string;
  currency: string;
  periodStart: Date;
  periodEnd: Date;
  dueAt: Date;
};

export function resolveSubscriptionInvoiceRecipient(
  schoolEmail: string | null,
  administratorEmail: string | null,
): string | null {
  for (const candidate of [schoolEmail, administratorEmail]) {
    const email = candidate?.trim();
    if (email && isValidEmailAddress(email)) return email;
  }
  return null;
}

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

function dateLabel(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export function buildSubscriptionInvoiceEmail(invoice: SubscriptionInvoiceEmailData) {
  const rows: Array<[string, string]> = [
    ["Invoice number", invoice.invoiceNumber],
    ["School", invoice.schoolName],
    ["Amount due", `${invoice.currency} ${invoice.amount}`],
    ["Billing period", `${dateLabel(invoice.periodStart)} – ${dateLabel(invoice.periodEnd)}`],
    ["Payment due", dateLabel(invoice.dueAt)],
    ["Status", "Open"],
  ];
  const text = [
    "Hello,",
    "",
    "A SchoolOS subscription invoice has been created for your school.",
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    "Please use the invoice number as your payment reference when arranging payment.",
  ].join("\n");
  const htmlRows = rows.map(([label, value]) =>
    `<tr><th align="left" style="padding:8px;border-bottom:1px solid #e2e8f0">${escapeHtml(label)}</th><td style="padding:8px;border-bottom:1px solid #e2e8f0">${escapeHtml(value)}</td></tr>`,
  ).join("");
  const html = `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;color:#0f172a"><main style="max-width:640px;margin:auto;padding:24px"><h1 style="font-size:22px">SchoolOS subscription invoice</h1><p>A subscription invoice has been created for your school.</p><table style="width:100%;border-collapse:collapse">${htmlRows}</table><p style="margin-top:24px">Please use the invoice number as your payment reference when arranging payment.</p></main></body></html>`;

  return {
    subject: `SchoolOS subscription invoice ${invoice.invoiceNumber}`,
    text,
    html,
  };
}
