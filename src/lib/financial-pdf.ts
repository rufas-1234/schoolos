import { Buffer } from "node:buffer";
import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";

export type FinancialPdfDocument = {
  issuerName: string;
  issuerAddress?: string | null;
  issuerPhone?: string | null;
  issuerEmail?: string | null;
  issuerLogoPng?: Buffer;
  poweredByLogoPng?: Buffer;
  recipientLabel: string;
  recipientName: string;
  documentTitle: string;
  documentNumber: string;
  statusLabel: string;
  issuedAt: string;
  dueAt?: string | null;
  amountLabel: string;
  amount: string;
  currency: string;
  details: Array<{ label: string; value: string }>;
  note?: string;
  printLayout?: FeeDocumentPrintLayout;
};

export type FeeDocumentPrintLayout =
  | {
      type: "fee-invoice";
      billToName: string;
      billToAddress?: string | null;
      billToPhone?: string | null;
      admissionNumber: string;
      invoiceDate: string;
      academicYear: string;
      term: string;
      feeName: string;
      items?: Array<{
        description: string;
        amount: string;
        discountAmount?: string | null;
        fineAmount?: string | null;
      }>;
      feeAmount: string;
      discountAmount?: string | null;
      fineAmount?: string | null;
      total: string;
      amountPaid: string;
      balanceDue: string;
      status: string;
      dueDate: string;
    }
  | {
      type: "fee-receipt";
      admissionNumber: string;
      feeName: string;
      invoiceNumber: string;
      paymentDate: string;
      paymentMethod: string;
      reference: string;
      paidToward?: string | null;
      amountReceived: string;
      reversedAmount: string;
      netAmount: string;
      lateFine: string;
      currentBalance: string;
      notes?: string | null;
      reversals: Array<{
        type: string;
        amount: string;
        reason: string;
        reference?: string | null;
      }>;
      dueDate: string;
    }
  | {
      type: "advance-receipt";
      admissionNumber: string;
      paymentDate: string;
      paymentMethod: string;
      reference?: string | null;
      amountReceived: string;
      notes?: string | null;
    };

export class FinancialPdfGenerationError extends Error {
  constructor(readonly originalError: unknown) {
    super("Could not generate the financial document PDF.");
    this.name = "FinancialPdfGenerationError";
  }
}

export function financialPdfFilename(prefix: string, documentNumber: string) {
  const safeNumber = documentNumber.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 80);
  return `${prefix}-${safeNumber || "document"}.pdf`;
}

const colors = {
  violet: rgb(0.31, 0.12, 0.51),
  orange: rgb(0.95, 0.5, 0.13),
  ink: rgb(0.1, 0.12, 0.17),
  muted: rgb(0.39, 0.43, 0.5),
  border: rgb(0.89, 0.9, 0.93),
  surface: rgb(0.97, 0.96, 0.99),
  white: rgb(1, 1, 1),
};

const pageMargin = 44;
const footerHeight = 42;

function splitLongWord(word: string, font: PDFFont, size: number, maxWidth: number) {
  const parts: string[] = [];
  let part = "";
  for (const character of word) {
    const candidate = `${part}${character}`;
    if (part && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      parts.push(part);
      part = character;
    } else {
      part = candidate;
    }
  }
  if (part) parts.push(part);
  return parts;
}

function wrapText(value: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of value.split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const pieces = font.widthOfTextAtSize(word, size) > maxWidth
        ? splitLongWord(word, font, size, maxWidth)
        : [word];
      for (const piece of pieces) {
        const candidate = line ? `${line} ${piece}` : piece;
        if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) {
          lines.push(line);
          line = piece;
        } else {
          line = candidate;
        }
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function drawText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  font: PDFFont,
  size: number,
  color = colors.ink,
  maxWidth = page.getWidth() - x - pageMargin,
) {
  const lines = wrapText(text, font, size, maxWidth);
  lines.forEach((line, index) => {
    page.drawText(line, { x, y: y - index * (size + 3), font, size, color });
  });
  return y - lines.length * (size + 3);
}

function drawPageHeading(
  page: PDFPage,
  data: FinancialPdfDocument,
  regularFont: PDFFont,
  boldFont: PDFFont,
  continuation: boolean,
) {
  const width = page.getWidth();
  const height = page.getHeight();
  page.drawRectangle({ x: 0, y: height - 9, width, height: 9, color: colors.violet });
  page.drawRectangle({ x: 0, y: height - 9, width: 58, height: 9, color: colors.orange });

  const issuerDetails = [
    data.issuerAddress,
    [data.issuerPhone, data.issuerEmail].filter(Boolean).join(" | "),
  ].filter((value): value is string => Boolean(value));
  drawText(page, data.issuerName, pageMargin, height - 49, boldFont, 16, colors.ink, 285);
  let issuerY = height - 67;
  for (const detail of issuerDetails) {
    issuerY = drawText(page, detail, pageMargin, issuerY, regularFont, 8.5, colors.muted, 285) - 2;
  }

  const title = continuation ? `${data.documentTitle} (continued)` : data.documentTitle;
  const titleWidth = boldFont.widthOfTextAtSize(title.toUpperCase(), 13);
  page.drawText(title.toUpperCase(), {
    x: width - pageMargin - titleWidth,
    y: height - 49,
    font: boldFont,
    size: 13,
    color: colors.violet,
  });
  const numberWidth = regularFont.widthOfTextAtSize(data.documentNumber, 9);
  page.drawText(data.documentNumber, {
    x: width - pageMargin - numberWidth,
    y: height - 66,
    font: regularFont,
    size: 9,
    color: colors.muted,
  });

  if (!continuation) {
    const statusWidth = boldFont.widthOfTextAtSize(data.statusLabel.toUpperCase(), 8) + 20;
    const statusX = width - pageMargin - statusWidth;
    page.drawRectangle({
      x: statusX,
      y: height - 94,
      width: statusWidth,
      height: 18,
      color: colors.surface,
      borderColor: colors.border,
      borderWidth: 0.7,
    });
    page.drawText(data.statusLabel.toUpperCase(), {
      x: statusX + 10,
      y: height - 88,
      font: boldFont,
      size: 8,
      color: colors.violet,
    });
  }

  page.drawLine({
    start: { x: pageMargin, y: height - 111 },
    end: { x: width - pageMargin, y: height - 111 },
    color: colors.border,
    thickness: 1,
  });
}

export async function buildFinancialDocumentPdf(data: FinancialPdfDocument): Promise<Buffer> {
  try {
    return await generateFinancialDocumentPdf(data);
  } catch (error) {
    throw new FinancialPdfGenerationError(error);
  }
}

async function generateFinancialDocumentPdf(data: FinancialPdfDocument): Promise<Buffer> {
  if (data.printLayout) return generateFeePrintDocumentPdf(data, data.printLayout);

  const document = await PDFDocument.create();
  document.setTitle(`${data.documentTitle} ${data.documentNumber}`);
  document.setAuthor(data.issuerName);
  document.setSubject(`${data.documentTitle} for ${data.recipientName}`);
  const regularFont = await document.embedFont(StandardFonts.Helvetica);
  const boldFont = await document.embedFont(StandardFonts.HelveticaBold);
  const poweredByLogo = data.poweredByLogoPng ? await document.embedPng(data.poweredByLogoPng) : null;
  const pages: PDFPage[] = [];

  const addPage = (continuation: boolean) => {
    const page = document.addPage(PageSizes.A4);
    pages.push(page);
    drawPageHeading(page, data, regularFont, boldFont, continuation);
    return page;
  };

  let page = addPage(false);
  let y = page.getHeight() - 139;
  drawText(page, data.recipientLabel.toUpperCase(), pageMargin, y, boldFont, 8, colors.muted);
  y -= 18;
  y = drawText(page, data.recipientName, pageMargin, y, boldFont, 12, colors.ink, 310) - 5;
  drawText(page, `Issued ${data.issuedAt}`, pageMargin, y, regularFont, 9, colors.muted, 310);
  if (data.dueAt) {
    const dueLabel = `Due ${data.dueAt}`;
    const dueWidth = regularFont.widthOfTextAtSize(dueLabel, 9);
    page.drawText(dueLabel, {
      x: page.getWidth() - pageMargin - dueWidth,
      y,
      font: regularFont,
      size: 9,
      color: colors.muted,
    });
  }

  const panelY = page.getHeight() - 282;
  const panelWidth = page.getWidth() - pageMargin * 2;
  page.drawRectangle({
    x: pageMargin,
    y: panelY,
    width: panelWidth,
    height: 82,
    color: colors.surface,
    borderColor: colors.border,
    borderWidth: 0.7,
  });
  page.drawRectangle({ x: pageMargin, y: panelY, width: 4, height: 82, color: colors.orange });
  page.drawText(data.amountLabel.toUpperCase(), {
    x: pageMargin + 20,
    y: panelY + 57,
    font: boldFont,
    size: 8,
    color: colors.muted,
  });
  drawText(page, `${data.currency} ${data.amount}`, pageMargin + 20, panelY + 31, boldFont, 21, colors.violet, panelWidth - 40);

  let rowY = panelY - 38;
  page.drawText("DOCUMENT DETAILS", {
    x: pageMargin,
    y: rowY,
    font: boldFont,
    size: 8,
    color: colors.muted,
  });
  rowY -= 13;

  const labelX = pageMargin + 14;
  const valueX = pageMargin + 174;
  const valueWidth = page.getWidth() - pageMargin - valueX - 14;
  for (const [index, detail] of data.details.entries()) {
    const valueLines = wrapText(detail.value, regularFont, 9.5, valueWidth);
    const rowHeight = Math.max(27, valueLines.length * 13 + 13);
    if (rowY - rowHeight < footerHeight + 20) {
      page = addPage(true);
      rowY = page.getHeight() - 137;
      page.drawText("DOCUMENT DETAILS", {
        x: pageMargin,
        y: rowY,
        font: boldFont,
        size: 8,
        color: colors.muted,
      });
      rowY -= 13;
    }
    if (index % 2 === 0) {
      page.drawRectangle({
        x: pageMargin,
        y: rowY - rowHeight + 3,
        width: panelWidth,
        height: rowHeight,
        color: colors.surface,
      });
    }
    page.drawText(detail.label, {
      x: labelX,
      y: rowY - 14,
      font: boldFont,
      size: 8.5,
      color: colors.muted,
    });
    valueLines.forEach((line, lineIndex) => {
      page.drawText(line, {
        x: valueX,
        y: rowY - 14 - lineIndex * 13,
        font: regularFont,
        size: 9.5,
        color: colors.ink,
      });
    });
    rowY -= rowHeight;
  }

  if (data.note) {
    const noteLines = wrapText(data.note, regularFont, 8.5, panelWidth - 24);
    const noteHeight = noteLines.length * 12 + 20;
    if (rowY - noteHeight < footerHeight + 20) {
      page = addPage(true);
      rowY = page.getHeight() - 137;
    }
    page.drawRectangle({
      x: pageMargin,
      y: rowY - noteHeight + 4,
      width: panelWidth,
      height: noteHeight,
      color: colors.white,
      borderColor: colors.border,
      borderWidth: 0.7,
    });
    noteLines.forEach((line, index) => {
      page.drawText(line, {
        x: pageMargin + 12,
        y: rowY - 12 - index * 12,
        font: regularFont,
        size: 8.5,
        color: colors.muted,
      });
    });
  }

  pages.forEach((currentPage, index) => {
    currentPage.drawLine({
      start: { x: pageMargin, y: 34 },
      end: { x: currentPage.getWidth() - pageMargin, y: 34 },
      color: colors.border,
      thickness: 0.7,
    });
    currentPage.drawText("Official document", {
      x: pageMargin,
      y: 20,
      font: regularFont,
      size: 7.5,
      color: colors.muted,
    });
    const pageLabel = `${index + 1} / ${pages.length}`;
    const pageLabelWidth = regularFont.widthOfTextAtSize(pageLabel, 7.5);
    const poweredByText = "Powered by Kamlytics SchoolOS";
    const poweredByTextWidth = boldFont.widthOfTextAtSize(poweredByText, 7.5);
    const logoBox = 10;
    const logoScale = poweredByLogo
      ? Math.min(logoBox / poweredByLogo.width, logoBox / poweredByLogo.height)
      : 0;
    const logoWidth = poweredByLogo ? poweredByLogo.width * logoScale : 0;
    const logoGap = poweredByLogo ? 3 : 0;
    const poweredByX = currentPage.getWidth() - pageMargin - pageLabelWidth - 14 -
      poweredByTextWidth - logoGap - logoWidth;
    if (poweredByLogo) {
      currentPage.drawImage(poweredByLogo, {
        x: poweredByX,
        y: 17,
        width: logoWidth,
        height: poweredByLogo.height * logoScale,
      });
    }
    currentPage.drawText(poweredByText, {
      x: poweredByX + logoWidth + logoGap,
      y: 20,
      font: boldFont,
      size: 7.5,
      color: colors.muted,
    });
    currentPage.drawText(pageLabel, {
      x: currentPage.getWidth() - pageMargin - pageLabelWidth,
      y: 20,
      font: regularFont,
      size: 7.5,
      color: colors.muted,
    });
  });

  return Buffer.from(await document.save());
}

const printColors = {
  ink: rgb(0.09, 0.1, 0.14),
  muted: rgb(0.35, 0.4, 0.47),
  border: rgb(0.84, 0.87, 0.91),
  violet: rgb(0.42, 0.16, 0.85),
  violetDark: rgb(0.19, 0.18, 0.5),
  violetSoft: rgb(0.96, 0.95, 1),
  green: rgb(0.08, 0.45, 0.3),
  greenDark: rgb(0.02, 0.25, 0.17),
  greenSoft: rgb(0.93, 0.99, 0.96),
  white: rgb(1, 1, 1),
};

const millimeters = (value: number) => value * 72 / 25.4;
const printCardWidth = millimeters(148);
const printCardPadding = millimeters(2);
const printInnerPadding = millimeters(1.5);

type FeePrintCursor = {
  page: PDFPage;
  x: number;
  width: number;
  y: number;
  regularFont: PDFFont;
  boldFont: PDFFont;
  logo: Awaited<ReturnType<PDFDocument["embedPng"]>> | null;
  poweredByLogo: Awaited<ReturnType<PDFDocument["embedPng"]>> | null;
};

function centeredText(
  page: PDFPage,
  text: string,
  centerX: number,
  y: number,
  font: PDFFont,
  size: number,
  color: ReturnType<typeof rgb>,
) {
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: centerX - width / 2, y, font, size, color });
}

function drawSchoolLetterhead(
  page: PDFPage,
  schoolName: string,
  address: string | null | undefined,
  phone: string | null | undefined,
  email: string | null | undefined,
  logo: FeePrintCursor["logo"],
  regularFont: PDFFont,
  boldFont: PDFFont,
  left: number,
  width: number,
) {
  const centerX = page.getWidth() / 2;
  let y = page.getHeight() - millimeters(4);
  if (logo) {
    const box = millimeters(17);
    const scale = Math.min(box / logo.width, box / logo.height);
    const imageWidth = logo.width * scale;
    const imageHeight = logo.height * scale;
    page.drawImage(logo, {
      x: centerX - imageWidth / 2,
      y: y - imageHeight,
      width: imageWidth,
      height: imageHeight,
    });
    y -= box + millimeters(1);
  }

  const schoolLines = wrapText(schoolName.toUpperCase(), boldFont, 13, width - printCardPadding * 2);
  schoolLines.forEach((line) => {
    centeredText(page, line, centerX, y - 13, boldFont, 13, printColors.ink);
    y -= 15;
  });
  const contacts = [
    address,
    [phone, email].filter(Boolean).join(" · "),
  ].filter((line): line is string => Boolean(line));
  for (const contact of contacts) {
    const lines = wrapText(contact, regularFont, 7.5, width - printCardPadding * 2);
    lines.forEach((line) => {
      centeredText(page, line, centerX, y - 7.5, regularFont, 7.5, printColors.muted);
      y -= 9;
    });
  }

  y -= millimeters(1);
  page.drawLine({
    start: { x: left, y },
    end: { x: left + width, y },
    color: printColors.ink,
    thickness: millimeters(0.45),
  });
  return y - millimeters(2);
}

function drawPrintWrappedText(
  cursor: FeePrintCursor,
  text: string,
  x: number,
  maxWidth: number,
  font: PDFFont,
  size: number,
  color = printColors.ink,
  lineGap = 2,
) {
  const lines = wrapText(text, font, size, maxWidth);
  for (const [index, line] of lines.entries()) {
    cursor.page.drawText(line, {
      x,
      y: cursor.y - size - index * (size + lineGap),
      font,
      size,
      color,
    });
  }
  cursor.y -= Math.max(size + 2, lines.length * (size + lineGap));
}

function drawPrintField(
  cursor: FeePrintCursor,
  label: string,
  value: string,
  x: number,
  width: number,
  labelColor = printColors.muted,
) {
  cursor.page.drawText(label.toUpperCase(), {
    x,
    y: cursor.y - 6,
    font: cursor.boldFont,
    size: 6.5,
    color: labelColor,
  });
  const valueLines = wrapText(value, cursor.regularFont, 7.5, width);
  valueLines.forEach((line, index) => {
    cursor.page.drawText(line, {
      x,
      y: cursor.y - 15 - index * 9,
      font: cursor.boldFont,
      size: 7.5,
      color: printColors.ink,
    });
  });
  return Math.max(25, 18 + valueLines.length * 9);
}

function createFeePrintCursor(
  document: PDFDocument,
  data: FinancialPdfDocument,
  logo: FeePrintCursor["logo"],
  poweredByLogo: FeePrintCursor["poweredByLogo"],
  regularFont: PDFFont,
  boldFont: PDFFont,
): FeePrintCursor {
  const page = document.addPage(PageSizes.A4);
  const x = (page.getWidth() - printCardWidth) / 2 + printCardPadding;
  const width = printCardWidth - printCardPadding * 2;
  const y = drawSchoolLetterhead(
    page,
    data.issuerName,
    data.issuerAddress,
    data.issuerPhone,
    data.issuerEmail,
    logo,
    regularFont,
    boldFont,
    (page.getWidth() - printCardWidth) / 2,
    printCardWidth,
  );
  return {
    page,
    x,
    width,
    y,
    regularFont,
    boldFont,
    logo,
    poweredByLogo,
  };
}

function drawFeePrintFooter(cursor: FeePrintCursor) {
  const { page, x, width, boldFont, poweredByLogo } = cursor;
  const lineY = cursor.y - millimeters(2);
  page.drawLine({
    start: { x, y: lineY },
    end: { x: x + width, y: lineY },
    color: printColors.border,
    thickness: 0.6,
  });

  const text = "Powered by Kamlytics SchoolOS";
  const fontSize = 6.5;
  const textWidth = boldFont.widthOfTextAtSize(text, fontSize);
  const logoBox = millimeters(4);
  const logoScale = poweredByLogo
    ? Math.min(logoBox / poweredByLogo.width, logoBox / poweredByLogo.height)
    : 0;
  const logoWidth = poweredByLogo ? poweredByLogo.width * logoScale : 0;
  const gap = poweredByLogo ? millimeters(1) : 0;
  const startX = x + width - textWidth - logoWidth - gap;
  const textY = lineY - millimeters(5);
  if (poweredByLogo) {
    page.drawImage(poweredByLogo, {
      x: startX,
      y: textY - millimeters(0.5),
      width: logoWidth,
      height: poweredByLogo.height * logoScale,
    });
  }
  page.drawText(text, {
    x: startX + logoWidth + gap,
    y: textY,
    font: boldFont,
    size: fontSize,
    color: printColors.muted,
  });
}

function drawFeeInvoicePrintLayout(
  cursor: FeePrintCursor,
  data: FinancialPdfDocument,
  layout: Extract<FeeDocumentPrintLayout, { type: "fee-invoice" }>,
) {
  const { page, x, width, boldFont, regularFont } = cursor;
  const dividerY = cursor.y - 40;
  drawPrintWrappedText(cursor, "OFFICIAL FEE INVOICE", x, width * 0.58, boldFont, 6, printColors.violet);
  drawPrintWrappedText(cursor, "INVOICE", x, width * 0.58, boldFont, 12, printColors.violetDark);
  const numberX = x + width * 0.67;
  page.drawLine({
    start: { x: numberX, y: dividerY + 2 },
    end: { x: numberX, y: dividerY + 30 },
    color: printColors.violet,
    thickness: millimeters(0.6),
  });
  page.drawText("Invoice no.", {
    x: numberX + millimeters(2),
    y: dividerY + 20,
    font: boldFont,
    size: 6.5,
    color: printColors.violet,
  });
  drawPrintWrappedText(cursor, data.documentNumber, numberX + millimeters(2), width * 0.3, boldFont, 8, printColors.ink);
  cursor.y = dividerY - 5;

  const columnGap = millimeters(3);
  const columnWidth = (width - columnGap) / 2;
  const partiesTop = cursor.y;
  const billToHeight = drawPrintField(cursor, "Bill to", layout.billToName, x, columnWidth, printColors.violet);
  cursor.y = partiesTop - 18;
  if (layout.billToAddress) {
    drawPrintWrappedText(cursor, layout.billToAddress, x, columnWidth, regularFont, 7.5, printColors.ink);
  }
  if (layout.billToPhone) {
    drawPrintWrappedText(cursor, layout.billToPhone, x, columnWidth, regularFont, 7.5, printColors.ink);
  }
  const billToBottom = cursor.y;

  cursor.y = partiesTop;
  const studentHeight = drawPrintField(
    cursor,
    "Student",
    `Admission No. ${layout.admissionNumber || "—"}`,
    x + columnWidth + columnGap,
    columnWidth,
    printColors.violet,
  );
  cursor.y = partiesTop - Math.max(billToHeight, studentHeight, partiesTop - billToBottom) - 5;

  const metaTop = cursor.y;
  page.drawLine({
    start: { x, y: metaTop },
    end: { x: x + width, y: metaTop },
    color: printColors.border,
    thickness: 0.6,
  });
  cursor.y -= millimeters(1.5);
  const meta = [
    ["Invoice date", layout.invoiceDate],
    ["Academic year", layout.academicYear],
    ["Term", layout.term || "—"],
    ["Due date", layout.dueDate],
  ];
  const metaGap = millimeters(2);
  const metaWidth = (width - metaGap * 3) / 4;
  const metaHeights = meta.map(([label, value], index) => drawPrintField(
    cursor,
    label,
    value,
    x + index * (metaWidth + metaGap),
    metaWidth,
  ));
  cursor.y -= Math.max(...metaHeights) + millimeters(1.5);
  cursor.y -= drawPrintField(
    cursor,
    "Fee group and types",
    layout.feeName,
    x,
    width,
    printColors.violet,
  ) + millimeters(1.5);
  page.drawLine({
    start: { x, y: cursor.y },
    end: { x: x + width, y: cursor.y },
    color: printColors.border,
    thickness: 0.6,
  });
  cursor.y -= millimeters(2);

  const tableTop = cursor.y;
  const amountColumnX = x + width * 0.7;
  page.drawRectangle({
    x,
    y: tableTop - millimeters(6),
    width,
    height: millimeters(6),
    color: printColors.violetSoft,
  });
  page.drawText("DESCRIPTION", {
    x: x + printInnerPadding,
    y: tableTop - millimeters(4.4),
    font: boldFont,
    size: 6.5,
    color: printColors.violetDark,
  });
  const amountLabel = "AMOUNT";
  page.drawText(amountLabel, {
    x: x + width - printInnerPadding - boldFont.widthOfTextAtSize(amountLabel, 6.5),
    y: tableTop - millimeters(4.4),
    font: boldFont,
    size: 6.5,
    color: printColors.violetDark,
  });
  cursor.y -= millimeters(6);
  const invoiceRows = layout.items?.length
    ? layout.items.flatMap((item) => [
      [item.description, `${data.currency} ${item.amount}`],
      ...(item.discountAmount ? [["Discount", `- ${data.currency} ${item.discountAmount}`]] : []),
      ...(item.fineAmount ? [["Late fine", `${data.currency} ${item.fineAmount}`]] : []),
    ])
    : [
      [layout.feeName, `${data.currency} ${layout.feeAmount}`],
      ...(layout.discountAmount ? [["Discount", `- ${data.currency} ${layout.discountAmount}`]] : []),
      ...(layout.fineAmount ? [["Late fine", `${data.currency} ${layout.fineAmount}`]] : []),
    ];
  for (const [description, amount] of invoiceRows) {
    const rowTop = cursor.y;
    const descriptionWidth = amountColumnX - x - printInnerPadding * 2;
    const descriptionLines = wrapText(description, regularFont, 7.5, descriptionWidth);
    const rowHeight = Math.max(
      millimeters(6),
      descriptionLines.length * 9 + millimeters(2),
    );
    page.drawLine({
      start: { x, y: rowTop - rowHeight },
      end: { x: x + width, y: rowTop - rowHeight },
      color: printColors.border,
      thickness: 0.5,
    });
    descriptionLines.forEach((line, index) => {
      page.drawText(line, {
        x: x + printInnerPadding,
        y: rowTop - 8 - index * 9,
        font: regularFont,
        size: 7.5,
        color: printColors.ink,
      });
    });
    const amountWidth = regularFont.widthOfTextAtSize(amount, 7.5);
    page.drawText(amount, {
      x: x + width - printInnerPadding - amountWidth,
      y: rowTop - 8,
      font: regularFont,
      size: 7.5,
      color: printColors.ink,
    });
    cursor.y = rowTop - rowHeight;
  }
  cursor.y -= millimeters(2);

  const totalsX = x + width - millimeters(80);
  const totalsWidth = millimeters(80);
  const totalRows = [
    ["Total", `${data.currency} ${layout.total}`],
    ["Amount paid", `${data.currency} ${layout.amountPaid}`],
    ["Balance due", `${data.currency} ${layout.balanceDue}`],
  ];
  for (const [index, [label, value]] of totalRows.entries()) {
    if (index === 2) {
      page.drawLine({
        start: { x: totalsX, y: cursor.y },
        end: { x: totalsX + totalsWidth, y: cursor.y },
        color: printColors.border,
        thickness: 0.7,
      });
      cursor.y -= millimeters(2);
    }
    page.drawText(label.toUpperCase(), {
      x: totalsX,
      y: cursor.y - 7.5,
      font: index === 2 ? boldFont : regularFont,
      size: index === 2 ? 7.5 : 7,
      color: index === 2 ? printColors.violetDark : printColors.muted,
    });
    const valueWidth = boldFont.widthOfTextAtSize(value, index === 2 ? 8 : 7.5);
    page.drawText(value, {
      x: totalsX + totalsWidth - valueWidth,
      y: cursor.y - 7.5,
      font: boldFont,
      size: index === 2 ? 8 : 7.5,
      color: printColors.violetDark,
    });
    cursor.y -= index === 2 ? millimeters(5) : millimeters(4);
  }

  cursor.y -= millimeters(2);
  const statusText = `PAYMENT STATUS: ${layout.status}`;
  page.drawRectangle({
    x,
    y: cursor.y - millimeters(9),
    width,
    height: millimeters(9),
    color: printColors.violetSoft,
    borderColor: rgb(0.87, 0.84, 0.96),
    borderWidth: 0.5,
  });
  page.drawText(statusText.toUpperCase(), {
    x: x + printInnerPadding,
    y: cursor.y - millimeters(6),
    font: boldFont,
    size: 7,
    color: printColors.violetDark,
  });
  cursor.y -= millimeters(13);

  page.drawLine({
    start: { x, y: cursor.y },
    end: { x: x + width, y: cursor.y },
    color: printColors.border,
    thickness: 0.6,
  });
  cursor.y -= millimeters(2);
  drawPrintWrappedText(cursor, "PAYMENT INFORMATION", x, width, boldFont, 6.5, printColors.violet);
  drawPrintWrappedText(
    cursor,
    `Use invoice number ${data.documentNumber} as your payment reference. Due ${layout.dueDate}.`,
    x,
    width,
    regularFont,
    7,
    printColors.ink,
  );
}

function drawFeeReceiptPrintLayout(
  cursor: FeePrintCursor,
  data: FinancialPdfDocument,
  layout: Extract<FeeDocumentPrintLayout, { type: "fee-receipt" }>,
) {
  const { page, x, width, boldFont, regularFont } = cursor;
  drawPrintWrappedText(cursor, "OFFICIAL PAYMENT RECEIPT", x, width * 0.67, boldFont, 7, printColors.green);
  drawPrintWrappedText(cursor, `Receipt no. ${data.documentNumber}`, x, width, boldFont, 12, printColors.ink);
  cursor.y -= millimeters(2);

  const panelHeight = millimeters(20);
  page.drawRectangle({
    x,
    y: cursor.y - panelHeight,
    width,
    height: panelHeight,
    color: printColors.greenSoft,
    borderColor: rgb(0.65, 0.95, 0.82),
    borderWidth: 0.6,
  });
  page.drawText("AMOUNT RECEIVED", {
    x: x + printInnerPadding,
    y: cursor.y - millimeters(4),
    font: boldFont,
    size: 6.5,
    color: printColors.green,
  });
  page.drawText(`${data.currency} ${layout.amountReceived}`, {
    x: x + printInnerPadding,
    y: cursor.y - millimeters(11),
    font: boldFont,
    size: 18,
    color: printColors.ink,
  });
  page.drawText(`Payment recorded on ${layout.paymentDate}`, {
    x: x + printInnerPadding,
    y: cursor.y - millimeters(17),
    font: regularFont,
    size: 7.5,
    color: printColors.muted,
  });
  cursor.y -= panelHeight + millimeters(3);

  const fields = [
    ["Admission number", layout.admissionNumber || "—"],
    ["Fee", layout.feeName],
    ...(layout.paidToward ? [["Paid toward", layout.paidToward]] : []),
    ["Invoice", layout.invoiceNumber],
    ["Payment date", layout.paymentDate],
    ["Payment method", layout.paymentMethod],
    ["Reference", layout.reference || "—"],
  ];
  const colGap = millimeters(4);
  const colWidth = (width - colGap) / 2;
  for (let index = 0; index < fields.length; index += 2) {
    const leftHeight = drawPrintField(cursor, fields[index][0], fields[index][1], x, colWidth);
    const rightField = fields[index + 1];
    const rightHeight = rightField
      ? drawPrintField(cursor, rightField[0], rightField[1], x + colWidth + colGap, colWidth)
      : 0;
    cursor.y -= Math.max(leftHeight, rightHeight) - millimeters(2);
  }
  cursor.y -= millimeters(1);

  const summaryRows = [
    ["Payment amount", `${data.currency} ${layout.amountReceived}`],
    ["Reversed / refunded", `${data.currency} ${layout.reversedAmount}`],
    ["Net payment retained", `${data.currency} ${layout.netAmount}`],
    ["Late fine included", `${data.currency} ${layout.lateFine}`],
    ["Current invoice balance", `${data.currency} ${layout.currentBalance}`],
  ];
  const summaryHeight = millimeters(6) * summaryRows.length + millimeters(4);
  page.drawRectangle({
    x,
    y: cursor.y - summaryHeight,
    width,
    height: summaryHeight,
    color: rgb(0.97, 0.98, 0.99),
  });
  cursor.y -= millimeters(2);
  for (const [label, value] of summaryRows) {
    page.drawText(label, {
      x: x + printInnerPadding,
      y: cursor.y - 7.5,
      font: regularFont,
      size: 7.5,
      color: printColors.ink,
    });
    const valueWidth = boldFont.widthOfTextAtSize(value, 7.5);
    page.drawText(value, {
      x: x + width - printInnerPadding - valueWidth,
      y: cursor.y - 7.5,
      font: boldFont,
      size: 7.5,
      color: printColors.ink,
    });
    cursor.y -= millimeters(6);
  }
  cursor.y -= millimeters(4);

  if (layout.notes) {
    drawPrintWrappedText(cursor, "NOTES", x, width, boldFont, 7, printColors.ink);
    drawPrintWrappedText(cursor, layout.notes, x, width, regularFont, 7.5, printColors.muted);
    cursor.y -= millimeters(2);
  }
  if (layout.reversals.length) {
    drawPrintWrappedText(cursor, "REVERSALS AND REFUNDS", x, width, boldFont, 7.5, printColors.ink);
    cursor.y -= millimeters(1);
    for (const reversal of layout.reversals) {
      const description = [
        reversal.type,
        `${data.currency} ${reversal.amount}`,
        reversal.reason,
        reversal.reference ? `Ref ${reversal.reference}` : "",
      ].filter(Boolean).join(" · ");
      drawPrintWrappedText(cursor, description, x, width, regularFont, 7.5, printColors.muted);
    }
    cursor.y -= millimeters(1);
  }
  page.drawLine({
    start: { x, y: cursor.y },
    end: { x: x + width, y: cursor.y },
    color: printColors.border,
    thickness: 0.6,
  });
  cursor.y -= millimeters(2);
  drawPrintWrappedText(cursor, `Invoice due date: ${layout.dueDate}`, x, width, regularFont, 7, printColors.muted);
}

function drawAdvanceReceiptPrintLayout(
  cursor: FeePrintCursor,
  data: FinancialPdfDocument,
  layout: Extract<FeeDocumentPrintLayout, { type: "advance-receipt" }>,
) {
  const { page, x, width, boldFont, regularFont } = cursor;
  drawPrintWrappedText(cursor, "ADVANCE FEE RECEIPT", x, width, boldFont, 7, printColors.green);
  drawPrintWrappedText(cursor, `Receipt no. ${data.documentNumber}`, x, width, boldFont, 9, printColors.muted);
  cursor.y -= millimeters(3);

  const colGap = millimeters(4);
  const colWidth = (width - colGap) / 2;
  const leftHeight = drawPrintField(cursor, "Admission number", layout.admissionNumber || "—", x, colWidth);
  const rightFields = [
    `Date: ${layout.paymentDate}`,
    `Method: ${layout.paymentMethod || "—"}`,
    ...(layout.reference ? [`Reference: ${layout.reference}`] : []),
  ];
  rightFields.forEach((value, index) => {
    page.drawText(value, {
      x: x + colWidth + colGap,
      y: cursor.y - 7.5 - index * 10,
      font: regularFont,
      size: 7.5,
      color: printColors.ink,
    });
  });
  cursor.y -= Math.max(leftHeight, rightFields.length * 10) + millimeters(2);

  const panelHeight = millimeters(15);
  page.drawRectangle({
    x,
    y: cursor.y - panelHeight,
    width,
    height: panelHeight,
    color: printColors.greenSoft,
  });
  page.drawText("Advance received for future fees", {
    x: x + printInnerPadding,
    y: cursor.y - millimeters(6),
    font: boldFont,
    size: 8,
    color: printColors.greenDark,
  });
  const amount = `${data.currency} ${layout.amountReceived}`;
  page.drawText(amount, {
    x: x + width - printInnerPadding - boldFont.widthOfTextAtSize(amount, 13),
    y: cursor.y - millimeters(6),
    font: boldFont,
    size: 13,
    color: printColors.greenDark,
  });
  cursor.y -= panelHeight + millimeters(3);

  if (layout.notes) {
    drawPrintWrappedText(cursor, `Notes: ${layout.notes}`, x, width, regularFont, 7.5, printColors.muted);
    cursor.y -= millimeters(2);
  }
  page.drawRectangle({
    x,
    y: cursor.y - millimeters(12),
    width,
    height: millimeters(12),
    color: printColors.white,
    borderColor: printColors.border,
    borderWidth: 0.6,
  });
  drawPrintWrappedText(
    cursor,
    "Advance credited to the student balance. Apply it when a fee invoice is available.",
    x + printInnerPadding,
    width - printInnerPadding * 2,
    regularFont,
    7.5,
    printColors.muted,
  );
}

async function generateFeePrintDocumentPdf(
  data: FinancialPdfDocument,
  layout: FeeDocumentPrintLayout,
) {
  const document = await PDFDocument.create();
  document.setTitle(`${data.documentTitle} ${data.documentNumber}`);
  document.setAuthor(data.issuerName);
  document.setSubject(`${data.documentTitle} for ${data.recipientName}`);
  const regularFont = await document.embedFont(StandardFonts.Helvetica);
  const boldFont = await document.embedFont(StandardFonts.HelveticaBold);
  const logo = data.issuerLogoPng ? await document.embedPng(data.issuerLogoPng) : null;
  const poweredByLogo = data.poweredByLogoPng ? await document.embedPng(data.poweredByLogoPng) : null;
  const cursor = createFeePrintCursor(document, data, logo, poweredByLogo, regularFont, boldFont);

  if (layout.type === "fee-invoice") {
    drawFeeInvoicePrintLayout(cursor, data, layout);
  } else if (layout.type === "fee-receipt") {
    drawFeeReceiptPrintLayout(cursor, data, layout);
  } else {
    drawAdvanceReceiptPrintLayout(cursor, data, layout);
  }

  drawFeePrintFooter(cursor);
  return Buffer.from(await document.save());
}
