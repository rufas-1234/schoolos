export type FeeInvoiceEmail = {
  schoolName: string;
  studentName: string;
  guardianName: string | null;
  invoiceNumber: string;
  feeName: string;
  currency: string;
  amount: string;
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
  rows: Array<[string, string]>,
) {
  const greeting = recipientName?.trim() || "Parent or guardian";
  const text = [
    `Hello ${greeting},`,
    "",
    `${title} from ${schoolName}.`,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    "Please contact the school if you have questions about this document.",
  ].join("\n");
  const htmlRows = rows.map(([label, value]) =>
    `<tr><th align="left" style="padding:8px;border-bottom:1px solid #e2e8f0">${escapeHtml(label)}</th><td style="padding:8px;border-bottom:1px solid #e2e8f0">${escapeHtml(value)}</td></tr>`,
  ).join("");
  const html = `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;color:#0f172a"><main style="max-width:640px;margin:auto;padding:24px"><p>Hello ${escapeHtml(greeting)},</p><h1 style="font-size:22px">${escapeHtml(title)}</h1><p>${escapeHtml(schoolName)}</p><table style="width:100%;border-collapse:collapse">${htmlRows}</table><p style="margin-top:24px">Please contact the school if you have questions about this document.</p></main></body></html>`;
  return { subject, text, html };
}

export function buildFeeInvoiceEmail(invoice: FeeInvoiceEmail) {
  return buildEmail(
    "Fee invoice",
    invoice.schoolName,
    invoice.guardianName,
    `Invoice ${invoice.invoiceNumber} from ${invoice.schoolName}`,
    [
      ["Invoice number", invoice.invoiceNumber],
      ["Student", invoice.studentName],
      ["Fee", invoice.feeName],
      ["Amount", `${invoice.currency} ${invoice.amount}`],
      ["Discount", `${invoice.currency} ${invoice.discountAmount}`],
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
    [
      ["Receipt number", receipt.receiptNumber],
      ["Invoice number", receipt.invoiceNumber],
      ["Student", receipt.studentName],
      ["Fee", receipt.feeName],
      ["Amount received", `${receipt.currency} ${receipt.amount}`],
      ["Payment date", receipt.paidAt],
      ["Payment method", receipt.paymentMethod.replaceAll("_", " ")],
      ...(receipt.reference ? [["Reference", receipt.reference] as [string, string]] : []),
    ],
  );
}
