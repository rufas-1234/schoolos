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
  const document = await PDFDocument.create();
  document.setTitle(`${data.documentTitle} ${data.documentNumber}`);
  document.setAuthor(data.issuerName);
  document.setSubject(`${data.documentTitle} for ${data.recipientName}`);
  const regularFont = await document.embedFont(StandardFonts.Helvetica);
  const boldFont = await document.embedFont(StandardFonts.HelveticaBold);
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
    currentPage.drawText("Official document generated by SchoolOS", {
      x: pageMargin,
      y: 20,
      font: regularFont,
      size: 7.5,
      color: colors.muted,
    });
    const pageLabel = `${index + 1} / ${pages.length}`;
    const pageLabelWidth = regularFont.widthOfTextAtSize(pageLabel, 7.5);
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
