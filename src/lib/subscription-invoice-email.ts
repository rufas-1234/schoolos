export type SubscriptionInvoiceEmailData = {
  schoolName: string;
  invoiceNumber: string;
  amount: string;
  currency: string;
  periodStart: Date;
  periodEnd: Date;
  dueAt: Date;
  issuedAt?: Date;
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
    "Your SchoolOS subscription invoice is attached as a PDF.",
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    "Keep the attached PDF for your records. Use the invoice number as your payment reference when arranging payment.",
  ].join("\n");
  const htmlRows = rows.map(([label, value]) =>
    `<tr><td style="padding:11px 0;border-bottom:1px solid #ececf1;color:#667085;font-size:13px">${escapeHtml(label)}</td><td align="right" style="padding:11px 0;border-bottom:1px solid #ececf1;color:#202433;font-size:13px;font-weight:600">${escapeHtml(value)}</td></tr>`,
  ).join("");
  const html = `<!doctype html><html lang="en"><body style="margin:0;font-family:Arial,Helvetica,sans-serif;color:#202433"><main style="margin:0 auto;max-width:540px">
    <p style="margin:0 0 8px;color:#6b3b91;font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase">Subscription billing · PDF attached</p>
    <h1 style="margin:0;color:#202433;font-size:25px;line-height:1.3">Your invoice is ready</h1>
    <p style="margin:9px 0 22px;color:#667085;font-size:14px;line-height:1.6">The official SchoolOS subscription invoice for ${escapeHtml(invoice.schoolName)} is attached as a PDF.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;border:1px solid #e8e5ee;border-radius:12px;background:#faf9fc">
      <tr><td style="padding:17px 18px 5px;color:#667085;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase">Amount due</td></tr>
      <tr><td style="padding:0 18px 16px;color:#4f1f7e;font-size:25px;font-weight:700;letter-spacing:-.4px">${escapeHtml(invoice.currency)} ${escapeHtml(invoice.amount)}</td></tr>
      <tr><td style="padding:11px 18px;border-top:1px solid #e8e5ee;color:#667085;font-size:12px">Invoice <strong style="color:#202433">${escapeHtml(invoice.invoiceNumber)}</strong></td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${htmlRows}</table>
    <p style="margin:22px 0 0;color:#667085;font-size:13px;line-height:1.65">Use the invoice number as your payment reference. Please contact SchoolOS if you have questions about this charge.</p>
  </main></body></html>`;

  return {
    subject: `SchoolOS subscription invoice ${invoice.invoiceNumber}`,
    text,
    html,
  };
}
