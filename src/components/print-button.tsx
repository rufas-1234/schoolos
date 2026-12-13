"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { ChevronDown, Printer } from "lucide-react";
import {
  printDocumentTypeSchema,
  printRuntimeConfigSchema,
  resolvePrintPreferences,
  type PrintColorMode,
  type PrintOrientation,
  type PrintPageSize,
  type PrintRuntimeConfig,
} from "@/lib/tools-policy";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type PrintOptions = {
  title?: string;
  targetId?: string;
  pageOrientation?: PrintOrientation;
  pageSize?: PrintPageSize | "ID-1";
  pageMargin?: string;
  includeQrCode?: boolean;
  printColorMode?: PrintColorMode;
};

const printHiddenAttribute = "data-print-hidden";
const printStructureAttribute = "data-print-structure";
const printTargetAttribute = "data-print-target";

function getPrintTarget(targetId?: string): HTMLElement | null {
  return targetId
    ? document.getElementById(targetId)
    : document.querySelector<HTMLElement>(".fee-receipt-page")
      ?? document.querySelector<HTMLElement>(".print-report-content")
      ?? document.querySelector<HTMLElement>(".admin-data-table")
      ?? document.querySelector<HTMLElement>("main");
}

export function usePrintDocumentMarker(targetId?: string) {
  useEffect(() => {
    const target = getPrintTarget(targetId);
    if (!target) return;

    const previousValue = target.getAttribute("data-print-document");
    target.setAttribute("data-print-document", "");
    return () => {
      if (previousValue === null) target.removeAttribute("data-print-document");
      else target.setAttribute("data-print-document", previousValue);
    };
  }, [targetId]);
}

export async function printCurrentPage(options: PrintOptions = {}) {
  const { title, targetId, includeQrCode = true, printColorMode = "color" } = options;
  const isTouchLayout = window.matchMedia("(pointer: coarse), (max-width: 767px)").matches;
  const target = getPrintTarget(targetId);
  if (targetId && !target) {
    window.alert("The selected report content could not be found. Refresh the page and try again.");
    return;
  }
  if (!target) {
    window.alert("Printable report content could not be found. Refresh the page and try again.");
    return;
  }

  let runtimeConfig: PrintRuntimeConfig | null = null;
  const configElement = document.querySelector<HTMLElement>("[data-school-print-config]");
  if (configElement?.dataset.schoolPrintConfig) {
    try {
      runtimeConfig = printRuntimeConfigSchema.parse(JSON.parse(configElement.dataset.schoolPrintConfig));
    } catch (error) {
      console.error("Could not read the school's print configuration.", error);
      window.alert("The school's print configuration is invalid. Ask a school administrator to review Print Settings.");
      return;
    }
  }
  const printTypeElement = target.closest<HTMLElement>("[data-print-type]")
    ?? target.querySelector<HTMLElement>("[data-print-type]");
  const rawDocumentType = printTypeElement?.dataset.printType ?? "generic";
  const parsedDocumentType = printDocumentTypeSchema.safeParse(rawDocumentType);
  if (!parsedDocumentType.success) {
    console.error("The printable document has an unsupported print type.", rawDocumentType);
    window.alert("This document's print format is not supported. Ask a school administrator to review Print Format Builder.");
    return;
  }
  const preferences = runtimeConfig
    ? resolvePrintPreferences(runtimeConfig, parsedDocumentType.data)
    : {
      pageSize: "A4" as const,
      orientation: "portrait" as const,
      marginMm: 12,
      showSchoolLogo: true,
      footerText: null,
      showFooterLogo: false,
      heading: null,
    };
  const pageSize = options.pageSize ?? preferences.pageSize;
  const pageOrientation = options.pageOrientation ?? preferences.orientation;
  const pageMargin = options.pageMargin ?? `${preferences.marginMm}mm`;

  const printHeader = document.querySelector<HTMLElement>(".admin-print-header");
  const schoolWorkspaceName = printHeader?.querySelector(".admin-print-identity h1")?.textContent?.trim()
    || target.querySelector<HTMLElement>(".school-print-letterhead h1, .exam-report-school-name, .academic-progress-school p")?.textContent?.trim()
    || "School workspace";
  const isExamReport = Boolean(target.closest(".exam-report-document"));
  const targetHasLetterhead = Boolean(target.closest("[data-print-self-contained-letterhead]"));
  const injectedHeader = !isExamReport && !targetHasLetterhead && printHeader
    ? printHeader.cloneNode(true) as HTMLElement
    : null;
  if (!preferences.showSchoolLogo) {
    injectedHeader?.querySelectorAll('img[alt*="logo" i]').forEach((image) => image.remove());
  }

  const qrStamps: HTMLElement[] = [];
  const qrImages: HTMLImageElement[] = [];
  if (includeQrCode && !isTouchLayout) {
    const qrValue = new URL(window.location.pathname, window.location.origin).toString();
    let qrDataUrl: string;
    try {
      qrDataUrl = await QRCode.toDataURL(qrValue, {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 512,
      });
    } catch (error) {
      console.error("Could not generate the print QR code.", error);
      window.alert("The QR code could not be generated, so this report was not printed. Please try again.");
      return;
    }
    for (const qrTarget of getQrTargets(target, pageSize)) {
      const stamp = document.createElement("div");
      stamp.className = "print-qr-stamp";
      const image = document.createElement("img");
      image.src = qrDataUrl;
      image.alt = "QR code to open this school record online";
      stamp.append(image);
      if (pageSize !== "ID-1") {
        const label = document.createElement("span");
        label.textContent = "Scan to open online";
        stamp.append(label);
      }
      const qrHeader = qrTarget.querySelector<HTMLElement>("[data-print-qr-header]")
        ?? (qrTarget === target ? injectedHeader : null)
        ?? qrTarget.querySelector<HTMLElement>(".school-print-letterhead, .exam-report-heading, .print-report-heading");
      const qrHost = qrHeader ?? qrTarget;
      if (qrHeader && !qrHeader.matches("[data-print-qr-header]")) {
        stamp.classList.add("print-qr-stamp-in-header");
      }
      if (qrHost === injectedHeader) injectedHeader?.classList.add("print-header-has-qr");
      qrHost.append(stamp);
      qrStamps.push(stamp);
      qrImages.push(image);
    }
    try {
      await Promise.all(qrImages.map((image) => image.decode()));
    } catch (error) {
      for (const stamp of qrStamps) stamp.remove();
      console.error("Could not load the generated print QR code.", error);
      window.alert("The QR code could not be loaded, so this report was not printed. Please try again.");
      return;
    }
  }

  const letterheadHost = target.matches(".print-report-content")
    ? target
    : target.querySelector<HTMLElement>(".print-report-content") ?? target;
  const configuredHeading = preferences.heading?.title.trim()
    ? document.createElement("header")
    : null;
  if (configuredHeading && preferences.heading) {
    configuredHeading.className = "print-configured-heading";
    const heading = document.createElement("h2");
    heading.textContent = preferences.heading.title;
    configuredHeading.append(heading);
    if (preferences.heading.subtitle) {
      const subtitle = document.createElement("p");
      subtitle.textContent = preferences.heading.subtitle;
      configuredHeading.append(subtitle);
    }
  }
  const hiddenLetterheadDuplicates: Array<{ element: HTMLElement; previousValue: string | null }> = [];
  const hiddenPrintLogos: Array<{ element: HTMLElement; previousValue: string | null }> = [];
  if (!preferences.showSchoolLogo) {
    for (const image of target.querySelectorAll<HTMLElement>('img[alt*="logo" i]')) {
      hiddenPrintLogos.push({
        element: image,
        previousValue: image.getAttribute("data-print-hide-school-logo"),
      });
      image.setAttribute("data-print-hide-school-logo", "true");
    }
  }
  if (injectedHeader) {
    injectedHeader.classList.add("print-injected-school-letterhead");
    injectedHeader.querySelectorAll("img").forEach((image) => { image.loading = "eager"; });
    letterheadHost.prepend(injectedHeader);
    const schoolName = printHeader?.querySelector(".admin-print-identity h1")?.textContent?.trim().toLocaleLowerCase();
    const contactLines = Array.from(printHeader?.querySelectorAll(".admin-print-contact > div") ?? [])
      .map((element) => element.textContent?.replace(/\s+/g, " ").trim().toLocaleLowerCase())
      .filter((value): value is string => Boolean(value));
    const duplicateValues = new Set([schoolName, ...contactLines].filter((value): value is string => Boolean(value)));
    for (const element of target.querySelectorAll<HTMLElement>("h1, h2, h3, p, span, strong, small, dt, dd")) {
      if (injectedHeader.contains(element)) continue;
      const text = element.textContent?.replace(/\s+/g, " ").trim().toLocaleLowerCase();
      if (!text || !duplicateValues.has(text)) continue;
      hiddenLetterheadDuplicates.push({ element, previousValue: element.getAttribute("data-print-duplicate-letterhead") });
      element.setAttribute("data-print-duplicate-letterhead", "true");
    }
    for (const image of target.querySelectorAll<HTMLElement>('img[alt*="logo" i]')) {
      if (injectedHeader.contains(image)) continue;
      hiddenLetterheadDuplicates.push({ element: image, previousValue: image.getAttribute("data-print-duplicate-letterhead") });
      image.setAttribute("data-print-duplicate-letterhead", "true");
    }
    if (!isTouchLayout) {
      await Promise.all(Array.from(injectedHeader.querySelectorAll("img"), (image) => image.decode().catch(() => undefined)));
    }
  }
  if (configuredHeading) {
    const existingLetterhead = letterheadHost.querySelector<HTMLElement>(".school-print-letterhead");
    const header = injectedHeader ?? existingLetterhead;
    if (header?.parentElement === letterheadHost) {
      letterheadHost.insertBefore(configuredHeading, header.nextSibling);
    } else {
      letterheadHost.prepend(configuredHeading);
    }
  }
  const printFooter = pageSize === "ID-1" ? null : document.createElement("footer");
  if (printFooter) {
    printFooter.className = "print-document-footer";
    if (preferences.showFooterLogo) {
      const schoolLogo = printHeader?.querySelector<HTMLImageElement>(".admin-print-crest img")
        ?? target.querySelector<HTMLImageElement>(".school-print-letterhead img");
      const logoSource = schoolLogo?.currentSrc || schoolLogo?.src;
      if (logoSource) {
        const footerLogo = document.createElement("img");
        footerLogo.className = "print-document-footer-logo";
        footerLogo.src = logoSource;
        footerLogo.alt = "School logo";
        footerLogo.loading = "eager";
        printFooter.append(footerLogo);
      }
    }
    if (preferences.footerText?.trim()) {
      const content = document.createElement("span");
      content.textContent = preferences.footerText.trim();
      printFooter.append(content);
    } else {
      const printIdentity = document.createElement("span");
      const schoolName = printHeader?.querySelector(".admin-print-identity h1")?.textContent?.trim()
        ?? target.querySelector<HTMLElement>(".school-print-letterhead h1, .exam-report-school-name, .academic-progress-school p")?.textContent?.trim();
      printIdentity.textContent = schoolName || "Kamlytics SchoolOS";
      const generatedAt = document.createElement("span");
      generatedAt.textContent = `Official school record - ${new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date())}`;
      printFooter.append(printIdentity, generatedAt);
    }
    const poweredBy = document.createElement("span");
    poweredBy.className = "print-document-powered-by";
    const schoolOsLogo = document.createElement("img");
    schoolOsLogo.className = "print-document-powered-logo";
    schoolOsLogo.src = "/api/platform/branding/logo";
    schoolOsLogo.alt = "Kamlytics SchoolOS logo";
    schoolOsLogo.addEventListener("error", () => {
      schoolOsLogo.src = "/schoolos-favicon.svg";
    }, { once: true });
    poweredBy.append(schoolOsLogo, document.createTextNode("Powered by Kamlytics SchoolOS"));
    printFooter.append(poweredBy);
    target.append(printFooter);
  }
  const changedAttributes: Array<{
    element: Element;
    hidden: string | null;
    structure: string | null;
    target: string | null;
  }> = [];
  const printImages = pageSize === "ID-1"
    ? target.querySelectorAll<HTMLImageElement>('[data-selected="true"] img')
    : target.querySelectorAll<HTMLImageElement>("img");
  const changedImageLoading = Array.from(printImages, (image) => ({
    image,
    loading: image.getAttribute("loading"),
    fetchPriority: image.getAttribute("fetchpriority"),
  }));
  for (const { image } of changedImageLoading) {
    image.loading = "eager";
    image.fetchPriority = "high";
  }
  if (!isTouchLayout) {
    await Promise.all(changedImageLoading.map(({ image }) => image.decode().catch(() => undefined)));
  }
  const printRowNumberCells = addPrintRowNumbers(target);
  const previousTitle = document.title;
  const rootWasDark = document.documentElement.classList.contains("dark");
  const bodyWasDark = document.body.classList.contains("dark");
  const previousPrintPageSize = document.body.getAttribute("data-print-page-size");
  const previousPrintOrientation = document.body.getAttribute("data-print-orientation");
  const previousPrintColorMode = document.body.getAttribute("data-print-color-mode");
  const previousPrintWorkspace = document.body.getAttribute("data-print-workspace");
  const pageStyle = document.createElement("style");
  pageStyle.dataset.adminPrintPage = "true";
  const pageSizeRule = pageSize === "ID-1" ? "85.6mm 53.98mm" : `${pageSize} ${pageOrientation}`;
  const pageMargins = pageSize === "ID-1" ? "0" : isExamReport ? "5mm" : pageMargin;
  pageStyle.textContent = `@page { size: ${pageSizeRule}; margin: ${pageMargins}; }`;
  document.head.append(pageStyle);
  document.documentElement.classList.remove("dark");
  document.body.classList.remove("dark");
  document.body.classList.add("print-target-active");
  if (isExamReport) document.body.classList.add("print-exam-report");
  document.body.setAttribute("data-print-page-size", pageSize);
  document.body.setAttribute("data-print-orientation", pageOrientation);
  document.body.setAttribute("data-print-color-mode", printColorMode);
  document.body.setAttribute("data-print-workspace", schoolWorkspaceName);

  if (target) {
    const heading = target.querySelector(".exam-report-heading h2, .print-report-heading h2, .payroll-record-print-kicker, h1, h2");
    document.title = heading?.textContent?.trim() || title || previousTitle;

    let pathElement: HTMLElement | null = target;
    while (pathElement && pathElement !== document.body) {
      const parent: HTMLElement | null = pathElement.parentElement;
      if (!parent) break;
      for (const sibling of parent.children) {
        if (sibling === pathElement) continue;
        changedAttributes.push({
          element: sibling,
          hidden: sibling.getAttribute(printHiddenAttribute),
          structure: sibling.getAttribute(printStructureAttribute),
          target: sibling.getAttribute(printTargetAttribute),
        });
        sibling.setAttribute(printHiddenAttribute, "true");
      }
      if (pathElement !== target) {
        changedAttributes.push({
          element: pathElement,
          hidden: pathElement.getAttribute(printHiddenAttribute),
          structure: pathElement.getAttribute(printStructureAttribute),
          target: pathElement.getAttribute(printTargetAttribute),
        });
        pathElement.setAttribute(printStructureAttribute, "true");
      }
      pathElement = parent;
    }

    const oldTargetAttribute = target.getAttribute(printTargetAttribute);
    if (!changedAttributes.some((change) => change.element === target)) {
      changedAttributes.push({
        element: target,
        hidden: target.getAttribute(printHiddenAttribute),
        structure: target.getAttribute(printStructureAttribute),
        target: oldTargetAttribute,
      });
    }
    target.setAttribute(printTargetAttribute, "true");
  } else {
    const heading = document.querySelector("main h1, main h2");
    document.title = heading?.textContent?.trim() || title || previousTitle;
  }

  const restore = () => {
    window.removeEventListener("afterprint", restore);
    for (const stamp of qrStamps) stamp.remove();
    injectedHeader?.remove();
    printFooter?.remove();
    configuredHeading?.remove();
    for (const { element, previousValue } of hiddenPrintLogos) {
      if (previousValue === null) element.removeAttribute("data-print-hide-school-logo");
      else element.setAttribute("data-print-hide-school-logo", previousValue);
    }
    for (const { element, previousValue } of hiddenLetterheadDuplicates) {
      if (previousValue === null) element.removeAttribute("data-print-duplicate-letterhead");
      else element.setAttribute("data-print-duplicate-letterhead", previousValue);
    }
    for (const cell of printRowNumberCells) cell.remove();
    for (const { image, loading, fetchPriority } of changedImageLoading) {
      if (loading === null) image.removeAttribute("loading");
      else image.setAttribute("loading", loading);
      if (fetchPriority === null) image.removeAttribute("fetchpriority");
      else image.setAttribute("fetchpriority", fetchPriority);
    }
    for (const change of changedAttributes) {
      if (change.hidden === null) change.element.removeAttribute(printHiddenAttribute);
      else change.element.setAttribute(printHiddenAttribute, change.hidden);
      if (change.structure === null) change.element.removeAttribute(printStructureAttribute);
      else change.element.setAttribute(printStructureAttribute, change.structure);
      if (change.target === null) change.element.removeAttribute(printTargetAttribute);
      else change.element.setAttribute(printTargetAttribute, change.target);
    }
    document.body.classList.remove("print-target-active");
    document.body.classList.remove("print-exam-report");
    if (rootWasDark) document.documentElement.classList.add("dark");
    if (bodyWasDark) document.body.classList.add("dark");
    if (previousPrintPageSize === null) document.body.removeAttribute("data-print-page-size");
    else document.body.setAttribute("data-print-page-size", previousPrintPageSize);
    if (previousPrintOrientation === null) document.body.removeAttribute("data-print-orientation");
    else document.body.setAttribute("data-print-orientation", previousPrintOrientation);
    if (previousPrintColorMode === null) document.body.removeAttribute("data-print-color-mode");
    else document.body.setAttribute("data-print-color-mode", previousPrintColorMode);
    if (previousPrintWorkspace === null) document.body.removeAttribute("data-print-workspace");
    else document.body.setAttribute("data-print-workspace", previousPrintWorkspace);
    document.title = previousTitle;
    pageStyle.remove();
  };

  window.addEventListener("afterprint", restore);
  window.print();
}

function addPrintRowNumbers(target: HTMLElement): HTMLTableCellElement[] {
  const insertedCells: HTMLTableCellElement[] = [];
  const existingNumberHeaders = new Set([
    "no",
    "no.",
    "#",
    "s/n",
    "sr no",
    "sr. no",
    "serial no",
    "serial number",
  ]);

  for (const table of target.querySelectorAll<HTMLTableElement>("table:not([data-print-no-numbers])")) {
    const headerRow = Array.from(table.tHead?.rows ?? []).find((row) =>
      row.cells.length > 1 || row.cells[0]?.colSpan === 1,
    );
    if (!headerRow) continue;

    const firstHeader = headerRow.cells[0]?.textContent?.trim().toLocaleLowerCase().replace(/\s+/g, " ");
    if (firstHeader && existingNumberHeaders.has(firstHeader)) continue;

    const dataRows = Array.from(table.tBodies)
      .flatMap((body) => Array.from(body.rows))
      .filter((row) => row.cells.length > 0 && !(row.cells.length === 1 && row.cells[0].colSpan > 1));
    if (dataRows.length === 0) continue;

    const numberHeader = document.createElement("th");
    numberHeader.className = "print-row-number-cell";
    numberHeader.scope = "col";
    numberHeader.textContent = "No.";
    headerRow.prepend(numberHeader);
    insertedCells.push(numberHeader);

    dataRows.forEach((row, index) => {
      const numberCell = document.createElement("td");
      numberCell.className = "print-row-number-cell";
      numberCell.textContent = String(index + 1);
      row.prepend(numberCell);
      insertedCells.push(numberCell);
    });
  }

  return insertedCells;
}

function getQrTargets(target: HTMLElement, pageSize: PrintPageSize | "ID-1"): HTMLElement[] {
  if (pageSize === "ID-1") {
    const cardHosts = [
      ...(target.matches("[data-print-qr-host]") ? [target] : []),
      ...target.querySelectorAll<HTMLElement>("[data-print-qr-host]"),
    ];
    return cardHosts.length ? cardHosts : [target];
  }

  const documentTargets = [
    ...(target.matches("[data-print-qr-document]") ? [target] : []),
    ...target.querySelectorAll<HTMLElement>("[data-print-qr-document]"),
  ];
  return documentTargets.length ? documentTargets : [target];
}

export function printElementById(
  elementId: string,
  title: string,
  pageOrientation?: PrintOrientation,
  pageSize?: PrintPageSize | "ID-1",
) {
  printCurrentPage({ targetId: elementId, title, pageOrientation, pageSize });
}

export function PrintButton({
  label = "Print / Save PDF",
  targetId,
  pageOrientation,
  pageSize,
  pageMargin,
  includeQrCode = true,
  orientationSelector = false,
  colorModeSelector = true,
  disabled = false,
}: {
  label?: string;
  targetId?: string;
  pageOrientation?: PrintOrientation;
  pageSize?: PrintPageSize | "ID-1";
  pageMargin?: string;
  includeQrCode?: boolean;
  orientationSelector?: boolean;
  colorModeSelector?: boolean;
  disabled?: boolean;
}) {
  const [selectedOrientation, setSelectedOrientation] = useState<PrintOrientation>(pageOrientation ?? "landscape");
  const [selectedColorMode, setSelectedColorMode] = useState<PrintColorMode>("color");
  usePrintDocumentMarker(targetId);

  return (
    <span className="print:hidden relative ml-auto inline-flex h-8 items-stretch">
      <button
        type="button"
        disabled={disabled}
        aria-label={label}
        title={label}
        onClick={() => printCurrentPage({ targetId, title: label, pageOrientation: orientationSelector ? selectedOrientation : pageOrientation, pageSize, pageMargin, includeQrCode, printColorMode: selectedColorMode })}
        className="inline-flex items-center gap-1.5 rounded-l-lg border border-blue-700 bg-blue-700 px-2.5 text-xs font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Printer size={14} aria-hidden="true" />
        Print
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label={`Print settings for ${label}`}
            title="Print settings"
            className="inline-flex items-center rounded-r-lg border border-l-blue-600 border-blue-700 bg-blue-700 px-1.5 text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel>Print settings</DropdownMenuLabel>
          {orientationSelector && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Orientation</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={selectedOrientation}
                onValueChange={(value) => {
                  if (value === "portrait" || value === "landscape") setSelectedOrientation(value);
                }}
              >
                <DropdownMenuRadioItem value="portrait">Portrait</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="landscape">Landscape</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </>
          )}
          {colorModeSelector && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Print color</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={selectedColorMode}
                onValueChange={(value) => {
                  if (value === "color" || value === "monochrome") setSelectedColorMode(value);
                }}
              >
                <DropdownMenuRadioItem value="color">Color</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="monochrome">Black &amp; white</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
