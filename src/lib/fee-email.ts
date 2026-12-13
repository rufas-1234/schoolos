export type FeeInvoiceEmail = {
  schoolName: string;
  studentName: string;
  guardianName: string | null;
  invoiceNumber: string;
  feeName: string;
  currency: string;
  amount: string;
  balanceDue?: string;
  discountAmount: string;
  dueDate: string;
};

export type FeeReceiptEmail = {
  schoolName: string;
  studentName: string;
  guardianName: string | null;
  receiptNumber: string;
  invoiceNumber: string;
  feeName: string;
  currency: string;
  amount: string;
  currentBalance: string;
  paidAt: string;
  paymentMethod: string;
  reference: string | null;
};

export function isValidEmailAddress(value: string | null): value is string {
  return Boolean(value && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()));
}

export function resolveFeeEmailRecipient(
  guardianEmail: string | null,
  studentEmail: string | null,
): string | null {
  for (const candidate of [guardianEmail, studentEmail]) {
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

function buildEmail(
  title: string,
  schoolName: string,
  recipientName: string | null,
  subject: string,
  documentNumber: string,
  amountLabel: string,
  amount: string,
  rows: Array<[string, string]>,
) {
  const greeting = recipientName?.trim() || "Parent or guardian";
  const text = [
    `Hello ${greeting},`,
    "",
    `${title} from ${schoolName} is attached as a PDF.`,
    "",
    `Document number: ${documentNumber}`,
    `${amountLabel}: ${amount}`,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    "Keep the attached PDF for your records. Please contact the school if you have questions.",
  ].join("\n");
  const htmlRows = rows.map(([label, value]) =>
    `<tr><td style="padding:11px 0;border-bottom:1px solid #ddd;color:#555;font-size:13px">${escapeHtml(label)}</td><td align="right" style="padding:11px 0;border-bottom:1px solid #ddd;color:#111;font-size:13px;font-weight:600">${escapeHtml(value)}</td></tr>`,
  ).join("");
  const html = `<!doctype html><html lang="en"><body style="margin:0;font-family:Arial,Helvetica,sans-serif;color:#111"><main style="margin:0 auto;max-width:540px">
    <p style="margin:0 0 8px;color:#333;font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase">Official finance document · PDF attached</p>
    <h1 style="margin:0;color:#111;font-size:25px;line-height:1.3">${escapeHtml(title)}</h1>
    <p style="margin:9px 0 22px;color:#444;font-size:14px;line-height:1.6">${escapeHtml(schoolName)} has sent you the official document. A copy is attached as a PDF.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;border:1px solid #ccc;border-radius:8px;background:#fff">
      <tr><td style="padding:17px 18px 5px;color:#444;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase">${escapeHtml(amountLabel)}</td></tr>
      <tr><td style="padding:0 18px 16px;color:#111;font-size:25px;font-weight:700;letter-spacing:-.4px">${escapeHtml(amount)}</td></tr>
      <tr><td style="padding:11px 18px;border-top:1px solid #ccc;color:#444;font-size:12px">Document <strong style="color:#111">${escapeHtml(documentNumber)}</strong></td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${htmlRows}</table>
    <p style="margin:22px 0 0;color:#444;font-size:13px;line-height:1.65">Keep the attached PDF for your records. If you have a question about this document, contact the school directly.</p>
  </main></body></html>`;
  return { subject, text, html };
}

export function buildFeeInvoiceEmail(invoice: FeeInvoiceEmail) {
  const amountLabel = invoice.balanceDue ? "Balance due" : "Invoice amount";
  const emailAmount = invoice.balanceDue ?? invoice.amount;
  return buildEmail(
    "Fee invoice",
    invoice.schoolName,
    invoice.guardianName,
    `Invoice ${invoice.invoiceNumber} from ${invoice.schoolName}`,
    invoice.invoiceNumber,
    amountLabel,
    `${invoice.currency} ${emailAmount}`,
    [
      ["Invoice number", invoice.invoiceNumber],
      ["Student", invoice.studentName],
      ["Fee", invoice.feeName],
      ["Amount", `${invoice.currency} ${invoice.amount}`],
      ["Discount", `${invoice.currency} ${invoice.discountAmount}`],
      ...(invoice.balanceDue ? [["Balance due", `${invoice.currency} ${invoice.balanceDue}`] as [string, string]] : []),
      ["Due date", invoice.dueDate],
    ],
  );
}

export function buildFeeReceiptEmail(receipt: FeeReceiptEmail) {
  return buildEmail(
    "Fee payment receipt",
    receipt.schoolName,
    receipt.guardianName,
    `Receipt ${receipt.receiptNumber} from ${receipt.schoolName}`,
    receipt.receiptNumber,
    "Payment received",
    `${receipt.currency} ${receipt.amount}`,
    [
      ["Receipt number", receipt.receiptNumber],
      ["Invoice number", receipt.invoiceNumber],
      ["Student", receipt.studentName],
      ["Fee", receipt.feeName],
      ["Amount received", `${receipt.currency} ${receipt.amount}`],
      ["Current invoice balance", `${receipt.currency} ${receipt.currentBalance}`],
      ["Payment date", receipt.paidAt],
      ["Payment method", receipt.paymentMethod.replaceAll("_", " ")],
      ...(receipt.reference ? [["Reference", receipt.reference] as [string, string]] : []),
    ],
  );
}

export function buildFeeAdvanceReceiptEmail(receipt: {
  schoolName: string;
  studentName: string;
  guardianName: string | null;
  receiptNumber: string;
  currency: string;
  amount: string;
  paidAt: string;
  paymentMethod: string;
  reference: string | null;
}) {
  return buildEmail(
    "Advance payment receipt",
    receipt.schoolName,
    receipt.guardianName,
    `Receipt ${receipt.receiptNumber} from ${receipt.schoolName}`,
    receipt.receiptNumber,
    "Advance received",
    `${receipt.currency} ${receipt.amount}`,
    [
      ["Receipt number", receipt.receiptNumber],
      ["Student", receipt.studentName],
      ["Payment date", receipt.paidAt],
      ["Payment method", receipt.paymentMethod.replaceAll("_", " ")],
      ...(receipt.reference ? [["Reference", receipt.reference] as [string, string]] : []),
    ],
  );
}
