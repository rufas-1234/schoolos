"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { SearchableSelect } from "@/components/searchable-select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { printCurrentPage } from "@/components/print-button";
import { PAGE_SIZE_OPTIONS } from "@/components/pagination-utils";
import { getDefaultBranchFilterValue } from "@/lib/branch-selection-policy";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Plus,
  Pencil,
  Printer,
  Search,
  Trash2,
  X,
  SlidersHorizontal,
} from "lucide-react";

export type AdminTableColumn = {
  key: string;
  label: string;
};

export type AdminTableFilter = {
  key: string;
  label: string;
  options: { value: string; label: string }[];
};

export type AdminTableRow = {
  id: string | number;
  values: Record<string, string>;
  searchableText?: string;
  clickableColumns?: string[];
  mobileProfileParam?: { name: string; value: string };
  actions?: ReactNode;
};

function observeDialogFeedback(dialog: HTMLDialogElement) {
  let animationFrame = 0;
  const feedbackSelector = '[role="alert"], [role="status"]';
  const scrollToFeedback = () => {
    const messages = dialog.querySelectorAll<HTMLElement>(feedbackSelector);
    const feedback = messages.item(messages.length - 1);
    if (!feedback) return;

    const content = dialog.querySelector<HTMLElement>(".admin-dialog-content");
    const scrollContainer = [content, dialog].find((element) => {
      if (!element || element.scrollHeight <= element.clientHeight + 1) return false;
      const overflowY = window.getComputedStyle(element).overflowY;
      return overflowY === "auto" || overflowY === "scroll";
    });
    if (!scrollContainer) return;

    const containerBounds = scrollContainer.getBoundingClientRect();
    const feedbackBounds = feedback.getBoundingClientRect();
    const visibleTop = containerBounds.top + 12;
    let visibleBottom = containerBounds.bottom - 12;
    const stickyActions = dialog.querySelector<HTMLElement>(".admin-dialog-form-actions");
    const actionsBounds = stickyActions?.getBoundingClientRect();
    if (actionsBounds && actionsBounds.top > visibleTop && actionsBounds.top < visibleBottom) {
      visibleBottom = actionsBounds.top - 12;
    }
    if (feedbackBounds.top >= visibleTop && feedbackBounds.bottom <= visibleBottom) return;

    const visibleHeight = Math.max(0, visibleBottom - visibleTop);
    const targetTop = scrollContainer.scrollTop +
      feedbackBounds.top - visibleTop -
      Math.max(0, (visibleHeight - feedbackBounds.height) / 2);
    scrollContainer.scrollTo({
      top: Math.max(0, targetTop),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };
  const scheduleScroll = () => {
    window.cancelAnimationFrame(animationFrame);
    animationFrame = window.requestAnimationFrame(scrollToFeedback);
  };
  const isFeedbackElement = (element: Element) =>
    element.matches(feedbackSelector) || element.querySelector(feedbackSelector) !== null;
  const feedbackObserver = new MutationObserver((records) => {
    const feedbackChanged = records.some((record) => {
      const target = record.target instanceof Element
        ? record.target
        : record.target.parentElement;
      return Boolean(
        target?.closest(feedbackSelector) ||
        Array.from(record.addedNodes).some(
          (node) => node instanceof Element && isFeedbackElement(node),
        ),
      );
    });
    if (feedbackChanged) scheduleScroll();
  });
  feedbackObserver.observe(dialog, { subtree: true, childList: true, characterData: true });
  scheduleScroll();

  return () => {
    feedbackObserver.disconnect();
    window.cancelAnimationFrame(animationFrame);
  };
}

function useDialogFeedback(dialogRef: { current: HTMLDialogElement | null }) {
  const cleanupRef = useRef<(() => void) | null>(null);
  const stopObserving = useCallback(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;
  }, []);
  const openDialog = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    stopObserving();
    cleanupRef.current = observeDialogFeedback(dialog);
  }, [dialogRef, stopObserving]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.addEventListener("close", stopObserving);
    return () => {
      dialog.removeEventListener("close", stopObserving);
      stopObserving();
    };
  }, [dialogRef, stopObserving]);

  return { openDialog, stopObserving };
}

function hasHiddenAncestor(element: HTMLElement): boolean {
  let ancestor = element.parentElement;
  while (ancestor) {
    if (window.getComputedStyle(ancestor).display === "none") return true;
    ancestor = ancestor.parentElement;
  }
  return false;
}

export function AdminActionDialog({
  label,
  title,
  children,
  initialOpen = false,
  openWhenSearchParam,
  className = "",
}: {
  label: string;
  title: string;
  children: ReactNode;
  initialOpen?: boolean;
  openWhenSearchParam?: { name: string; value: string };
  className?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { openDialog, stopObserving } = useDialogFeedback(dialogRef);
  const searchParams = useSearchParams();
  const shouldOpen = openWhenSearchParam
    ? searchParams.get(openWhenSearchParam.name) === openWhenSearchParam.value
    : initialOpen;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (shouldOpen) openDialog();
    else {
      stopObserving();
      if (dialog.open) dialog.close();
    }
  }, [openDialog, shouldOpen, stopObserving]);

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        aria-label={label}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
      >
        <Plus size={16} aria-hidden="true" />
        {label}
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className={`admin-record-dialog admin-resizable-dialog m-auto flex max-h-[90dvh] w-[min(94vw,48rem)] max-w-none flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-slate-950/40 ${className}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
          <h2 id={titleId} className="font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            aria-label={`Close ${title}`}
            onClick={() => dialogRef.current?.close()}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
          >
            Close
          </button>
        </div>
        <div className="admin-dialog-content min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">{children}</div>
      </dialog>
    </>
  );
}

export function DashboardActionPopup({
  label,
  title,
  trigger,
  children,
  className = "",
}: {
  label: string;
  title: string;
  trigger: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [hasOpened, setHasOpened] = useState(false);
  const { openDialog } = useDialogFeedback(dialogRef);

  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => {
          setHasOpened(true);
          openDialog();
        }}
        className={className}
      >
        {trigger}
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="admin-record-dialog m-auto flex max-h-[96dvh] w-[calc(100vw-0.75rem)] max-w-none flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-slate-950/40 sm:max-h-[90dvh] sm:w-[min(94vw,52rem)] sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-white px-3 py-2.5 sm:px-5 sm:py-4">
          <h2 id={titleId} className="font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            aria-label={`Close ${title}`}
            onClick={() => dialogRef.current?.close()}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
          >
            Close
          </button>
        </div>
        <div className="admin-dialog-content min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
          {hasOpened && children}
        </div>
      </dialog>
    </>
  );
}

export function AdminRecordDialog({
  title,
  mode = "edit",
  wide = false,
  showLabel = false,
  triggerLabel,
  triggerClassName = "",
  initialOpen = false,
  openWhenSearchParam,
  children,
}: {
  title: string;
  mode?: "view" | "edit";
  wide?: boolean;
  showLabel?: boolean;
  triggerLabel?: ReactNode;
  triggerClassName?: string;
  initialOpen?: boolean;
  openWhenSearchParam?: { name: string; value: string };
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const previousPathname = useRef(pathname);
  const { openDialog } = useDialogFeedback(dialogRef);
  const Icon = mode === "view" ? Eye : Pencil;
  const actionLabel = mode === "view" ? "View" : "Edit";
  const shouldOpen = openWhenSearchParam
    ? searchParams.get(openWhenSearchParam.name) === openWhenSearchParam.value
    : initialOpen;

  function handleDialogClosed() {
    if (!openWhenSearchParam || searchParams.get(openWhenSearchParam.name) !== openWhenSearchParam.value) return;
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete(openWhenSearchParam.name);
    const query = nextParams.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (shouldOpen && !hasHiddenAncestor(dialog)) openDialog();
    else if (dialog.open) dialog.close();
  }, [shouldOpen, openDialog]);

  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    if (dialogRef.current?.open) dialogRef.current.close();
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        aria-label={`${actionLabel} ${title}`}
        title={`${actionLabel} ${title}`}
        className={triggerLabel
          ? `cursor-pointer text-left text-slate-700 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${triggerClassName}`
          : `inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${showLabel ? "px-2.5" : "w-9"}`}
      >
        {triggerLabel ? triggerLabel : (
          <>
            <Icon size={16} aria-hidden="true" />
            <span className={showLabel ? "" : "sr-only"}>{actionLabel}</span>
          </>
        )}
      </button>
      <dialog
        ref={dialogRef}
        onClose={handleDialogClosed}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        aria-labelledby={titleId}
        className={`admin-record-dialog admin-resizable-dialog m-auto flex max-h-[90dvh] flex-col overflow-hidden ${
          wide ? "w-[min(96vw,72rem)]" : "w-[min(94vw,48rem)]"
        } max-w-none rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-slate-950/40`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
          <h2 id={titleId} className="font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            aria-label={`Close ${mode} dialog`}
            onClick={() => dialogRef.current?.close()}
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X size={18} />
          </button>
        </div>
        <div className="admin-dialog-content min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">{children}</div>
      </dialog>
    </>
  );
}

export function AdminConfirmSubmitButton({
  label,
  buttonText = label,
  confirmationTitle = "Confirm action",
  confirmationMessage,
  disabled = false,
  variant = "neutral",
  showIcon = false,
  showLabel = true,
  className = "",
  name,
  value,
}: {
  label: string;
  buttonText?: string;
  confirmationTitle?: string;
  confirmationMessage: string;
  disabled?: boolean;
  variant?: "danger" | "primary" | "neutral";
  showIcon?: boolean;
  showLabel?: boolean;
  className?: string;
  name?: string;
  value?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const submitterRef = useRef<HTMLButtonElement | null>(null);
  const confirmationId = useId();
  const buttonClass = variant === "danger"
    ? "border-rose-200 bg-white text-rose-700 hover:bg-rose-50 hover:text-rose-800"
    : variant === "primary"
      ? "border-blue-700 bg-blue-700 text-white hover:bg-blue-800 hover:text-white"
      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50";
  const confirmClass = variant === "danger"
    ? "bg-rose-700 hover:bg-rose-800 focus-visible:ring-rose-500"
    : variant === "primary"
      ? "bg-blue-700 hover:bg-blue-800 focus-visible:ring-blue-500"
      : "bg-slate-700 hover:bg-slate-800 focus-visible:ring-slate-500";

  return (
    <>
      <button
        type="submit"
        aria-label={label}
        title={label}
        name={name}
        value={value}
        disabled={disabled}
        onClick={(event) => {
          event.preventDefault();
          formRef.current = event.currentTarget.form;
          submitterRef.current = event.currentTarget;
          dialogRef.current?.showModal();
        }}
        className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${buttonClass} ${showIcon ? "w-9" : "px-3"} ${className}`}
      >
        {showIcon && <Trash2 size={16} aria-hidden="true" />}
        {showLabel && buttonText}
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={`${confirmationId}-title`}
        aria-describedby={`${confirmationId}-description`}
        className="m-auto max-h-[90dvh] w-[min(92vw,28rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/40"
      >
        <div className="p-5 sm:p-6">
          <h2 id={`${confirmationId}-title`} className="text-lg font-semibold">{confirmationTitle}</h2>
          <p id={`${confirmationId}-description`} className="mt-2 text-sm leading-6 text-slate-600">
            {confirmationMessage}
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const form = formRef.current;
                const submitter = submitterRef.current;
                dialogRef.current?.close();
                if (form && submitter) form.requestSubmit(submitter);
                else form?.requestSubmit();
              }}
              className={`rounded-lg px-4 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 ${confirmClass}`}
            >
              {buttonText}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

export function AdminDeleteButton({
  label,
  disabled = false,
  showLabel = false,
  buttonText,
  confirmationMessage,
}: {
  label: string;
  disabled?: boolean;
  showLabel?: boolean;
  buttonText?: string;
  confirmationMessage?: string;
}) {
  const isDelete = /^(delete|permanently delete)\b/i.test(label);
  const action = isDelete ? "delete" : "remove";
  const subject = label.replace(/^(delete|remove|permanently delete)\s+/i, "");
  return (
    <AdminConfirmSubmitButton
      label={label}
      buttonText={buttonText ?? (isDelete ? "Delete" : "Remove")}
      confirmationTitle={isDelete ? "Confirm deletion" : "Confirm removal"}
      confirmationMessage={confirmationMessage ??
        `Are you sure you want to ${action} “${subject}”? This action cannot be undone.`}
      disabled={disabled}
      variant="danger"
      showIcon={!showLabel}
      showLabel={showLabel}
    />
  );
}

function RecordDetails({
  columns,
  values,
  horizontal = false,
}: {
  columns: AdminTableColumn[];
  values: Record<string, string>;
  horizontal?: boolean;
}) {
  return (
    <dl className={horizontal ? "divide-y divide-slate-100" : "grid gap-x-6 gap-y-4 sm:grid-cols-2"}>
      {columns.map((column) => (
        <div
          key={column.key}
          className={horizontal
            ? "grid min-w-0 grid-cols-[minmax(6rem,0.35fr)_minmax(0,1fr)] items-start gap-4 py-3 first:pt-0 last:pb-0"
            : "min-w-0 border-b border-slate-100 pb-3 last:border-0"}
        >
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {column.label}
          </dt>
          <dd className={`${horizontal ? "min-w-0" : "mt-1"} break-words text-sm text-slate-900`}>
            {values[column.key] || "Not provided"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function AdminDataTable({
  title,
  columns,
  rows,
  filters = [],
  toolbarActions,
  requireSearchCriteria = false,
  searchCriteriaSelected,
  showAllRecordsLabel,
  toolbarLayout = "inline",
  initialQuery = "",
  initialFilters = {},
  emptyMessage,
  hideDefaultView = false,
  showRowNumber = true,
  showActionLabels = false,
  printButtonLabel = "Print",
  printPageOrientation,
  mobileCardView = false,
  compactMobileCards = false,
  fitTableToContainer = false,
  nowrapActions = false,
  detailsOnlyColumns = [],
  nowrapColumns = [],
  horizontalRecordDetails = false,
}: {
  title: string;
  columns: AdminTableColumn[];
  rows: AdminTableRow[];
  filters?: AdminTableFilter[];
  toolbarActions?: ReactNode;
  requireSearchCriteria?: boolean;
  searchCriteriaSelected?: boolean;
  showAllRecordsLabel?: string;
  toolbarLayout?: "inline" | "grid";
  initialQuery?: string;
  initialFilters?: Record<string, string>;
  emptyMessage: string;
  hideDefaultView?: boolean;
  showRowNumber?: boolean;
  showActionLabels?: boolean;
  printButtonLabel?: string;
  printPageOrientation?: "portrait" | "landscape";
  mobileCardView?: boolean;
  compactMobileCards?: boolean;
  fitTableToContainer?: boolean;
  nowrapActions?: boolean;
  detailsOnlyColumns?: string[];
  nowrapColumns?: string[];
  horizontalRecordDetails?: boolean;
}) {
  const visibleColumns = columns.filter((column) => !detailsOnlyColumns.includes(column.key));
  const [query, setQuery] = useState(initialQuery);
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const defaultBranchFilters = Object.fromEntries(filters
    .filter((filter) => filter.key.toLocaleLowerCase().includes("branch"))
    .map((filter) => [filter.key, getDefaultBranchFilterValue(filter.options)]));
  const [filterValues, setFilterValues] = useState<Record<string, string>>({
    ...defaultBranchFilters,
    ...initialFilters,
  });
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [printAll, setPrintAll] = useState(false);
  const [showAllRecords, setShowAllRecords] = useState(false);
  const printTargetId = useId();
  const hasActions = rows.length > 0;
  const hasActiveFilters = filters.some((filter) => Boolean(filterValues[filter.key]));
  const criteriaReady =
    !requireSearchCriteria ||
    rows.length === 0 ||
    showAllRecords ||
    (searchCriteriaSelected ?? (hasActiveFilters || Boolean(query.trim())));

  useEffect(() => {
    if (!printAll) return;
    const resetPrint = () => setPrintAll(false);
    window.addEventListener("afterprint", resetPrint);
    const timer = window.setTimeout(() => printCurrentPage({
      targetId: printTargetId,
      title,
      pageOrientation: printPageOrientation,
    }), 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", resetPrint);
    };
  }, [printAll, printTargetId, title, printPageOrientation]);

  const filteredRows = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const matches = normalizedQuery
      ? rows.filter((row) =>
          row.searchableText?.toLocaleLowerCase().includes(normalizedQuery) ||
          columns.some((column) =>
            row.values[column.key]?.toLocaleLowerCase().includes(normalizedQuery),
          ),
        )
      : rows;
    const categoryMatches = matches.filter((row) =>
      filters.every((filter) => {
        const selectedValue = filterValues[filter.key];
        const rowValues = row.values[filter.key]?.split("|") ?? [];
        return !selectedValue || rowValues.includes(selectedValue);
      }),
    );

    if (!sortKey) return categoryMatches;
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    return [...categoryMatches].sort((first, second) => {
      const comparison = collator.compare(first.values[sortKey] ?? "", second.values[sortKey] ?? "");
      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [columns, filterValues, filters, query, rows, sortDirection, sortKey]);
  const visibleRows = criteriaReady ? filteredRows : [];

  const pageCount = Math.ceil(filteredRows.length / pageSize);
  const currentPage = Math.min(page, Math.max(pageCount, 1));
  const firstRowNumber = filteredRows.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const lastRowNumber = Math.min(currentPage * pageSize, filteredRows.length);
  const pageRows = visibleRows.slice(firstRowNumber - 1, lastRowNumber);
  const pageRangeStart = Math.max(1, Math.min(currentPage - 2, pageCount - 4));
  const pageRangeEnd = Math.min(pageCount, pageRangeStart + 4);
  const pageNumbers = Array.from(
    { length: Math.max(0, pageRangeEnd - pageRangeStart + 1) },
    (_, index) => pageRangeStart + index,
  );

  function changeSort(key: string) {
    if (sortKey === key) {
      setSortDirection((direction) => (direction === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
    setPage(1);
  }

  function downloadCsv() {
    const escapeCell = (value: string) => {
      const safeValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
      return `"${safeValue.replaceAll('"', '""')}"`;
    };
    const csvRows = [
      [...(showRowNumber ? ["No."] : []), ...columns.map((column) => column.label)],
      ...filteredRows.map((row, index) => [
        ...(showRowNumber ? [String(index + 1)] : []),
        ...columns.map((column) => row.values[column.key] ?? ""),
      ]),
    ];
    const csv = csvRows.map((row) => row.map(escapeCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${title.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const showAllButton = showAllRecordsLabel ? (
    <button
      type="button"
      aria-pressed={showAllRecords}
      onClick={() => {
        setShowAllRecords((current) => !current);
        setFilterValues({});
        setQuery("");
        setPage(1);
      }}
      className="inline-flex items-center justify-center rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm font-medium text-blue-800 transition hover:bg-blue-100"
    >
      {showAllRecords ? "Showing all sections" : showAllRecordsLabel}
    </button>
  ) : null;
  const exportCsvButton = (
    <button
      type="button"
      onClick={downloadCsv}
      disabled={visibleRows.length === 0}
      className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Download size={16} aria-hidden="true" />
      Export CSV
    </button>
  );
  const printButton = (
    <button
      type="button"
      onClick={() => setPrintAll(true)}
      disabled={visibleRows.length === 0}
      className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Printer size={16} aria-hidden="true" />
      {printButtonLabel}
    </button>
  );

  return (
    <section
      id={printTargetId}
      className={`admin-data-table min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm${printPageOrientation === "landscape" ? " admin-data-table-print-landscape" : ""}`}
    >
      <h2 className="admin-table-print-title">{title}</h2>
      <div className={`print:hidden flex flex-col gap-4 border-b border-slate-100 p-5 ${toolbarLayout === "grid" ? "items-stretch" : "lg:flex-row lg:items-center lg:justify-between"}`}>
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {criteriaReady
              ? `${filteredRows.length} ${filteredRows.length === 1 ? "record" : "records"}`
              : "Select search criteria to display records"}
            {query.trim() ? ` matching “${query.trim()}”` : ""}
          </p>
        </div>
        <div className={toolbarLayout === "grid"
          ? "grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          : "flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"}>
          <label className={`relative min-w-0 ${toolbarLayout === "grid" ? "sm:col-span-2 xl:col-span-2" : ""}`}>
            <span className="sr-only">Search {title.toLocaleLowerCase()}</span>
            <Search
              aria-hidden="true"
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setShowAllRecords(false);
                setPage(1);
              }}
              placeholder="Search records..."
              className={`w-full min-w-0 rounded-md border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 ${toolbarLayout === "inline" ? "sm:w-56" : ""}`}
            />
          </label>
          <div className="hidden sm:contents">
          {filters.map((filter) => (
              <SearchableSelect
                key={filter.key}
                label={`Filter by ${filter.label.toLocaleLowerCase()}`}
                name={`filter-${filter.key}`}
                options={[
                  { value: "", label: `All ${filter.label.toLocaleLowerCase()}` },
                  ...filter.options,
                ]}
                defaultValue={filterValues[filter.key] ?? ""}
                placeholder={`Search ${filter.label.toLocaleLowerCase()}...`}
                onValueChange={(value) => {
                  setFilterValues((current) => ({ ...current, [filter.key]: value }));
                  setShowAllRecords(false);
                  setPage(1);
                }}
              />
          ))}
          </div>
          {filters.length > 0 && (
            <div className="sm:hidden">
              <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                <SheetTrigger asChild>
                  <button type="button" className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700">
                    <SlidersHorizontal size={16} aria-hidden="true" />
                    Filter students{hasActiveFilters ? ` · ${filters.filter((filter) => filterValues[filter.key]).length} selected` : ""}
                  </button>
                </SheetTrigger>
                <SheetContent side="bottom" className="h-[94dvh] max-h-[94dvh] w-full max-w-none gap-0 rounded-t-2xl p-0 sm:h-[90dvh] sm:max-h-[90dvh] sm:w-full sm:max-w-none">
                  <SheetHeader className="relative border-b border-slate-100 px-5 pb-4 pt-5 pr-14">
                    <span aria-hidden="true" className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-slate-300" />
                    <SheetTitle>Filter students</SheetTitle>
                    <SheetDescription>Choose an option. Results update automatically.</SheetDescription>
                  </SheetHeader>
                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                    {filters.map((filter) => {
                      const selectedValue = filterValues[filter.key] ?? "";
                      const selectedLabel = filter.options.find((option) => option.value === selectedValue)?.label;
                      const options = [{ value: "", label: `All ${filter.label.toLocaleLowerCase()}` }, ...filter.options];
                      return (
                        <details key={filter.key} className="group rounded-xl border border-slate-200 bg-white" open={Boolean(selectedValue)}>
                          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold text-slate-800 [&::-webkit-details-marker]:hidden">
                            <span>{filter.label}</span>
                            <span className="flex items-center gap-2 text-sm font-normal text-slate-600">{selectedLabel ?? "Any"}<ChevronRight size={16} className="rotate-90 transition group-open:-rotate-90" aria-hidden="true" /></span>
                          </summary>
                          <div className="max-h-[48dvh] space-y-1 overflow-y-auto border-t border-slate-100 p-2">
                            {options.map((option) => (
                              <label key={option.value || "all"} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                                <input type="radio" name={`mobile-filter-${filter.key}`} value={option.value} checked={selectedValue === option.value} onChange={() => {
                                  setFilterValues((current) => ({ ...current, [filter.key]: option.value }));
                                  setShowAllRecords(false);
                                  setPage(1);
                                }} className="size-4 accent-blue-700" />
                                <span className="flex-1">{option.label}</span>
                              </label>
                            ))}
                          </div>
                        </details>
                      );
                    })}
                    {hasActiveFilters && <button type="button" onClick={() => {
                      setFilterValues(Object.fromEntries(filters.map((filter) => [filter.key, ""])));
                      setPage(1);
                    }} className="min-h-11 px-3 text-sm font-semibold text-blue-700 underline underline-offset-2">Clear all filters</button>}
                    <p className="border-t border-slate-100 pt-3 text-sm font-medium text-slate-700" aria-live="polite">{filteredRows.length} matching {filteredRows.length === 1 ? "student" : "students"}</p>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          )}
          {filters.some((filter) => /status/i.test(filter.key)) && (
            <div className="-mx-1 flex gap-2 overflow-x-auto pb-1 sm:hidden">
              {(() => {
                const filter = filters.find((item) => /status/i.test(item.key))!;
                return [{ value: "", label: "All" }, ...filter.options].map((option) => {
                  const active = (filterValues[filter.key] ?? "") === option.value;
                  return <button key={option.value} type="button" aria-pressed={active} onClick={() => {
                    setFilterValues((current) => ({ ...current, [filter.key]: option.value }));
                    setShowAllRecords(false);
                    setPage(1);
                  }} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${active ? "border-blue-700 bg-blue-700 text-white" : "border-slate-200 bg-white text-slate-600"}`}>{option.label}</button>;
                });
              })()}
            </div>
          )}
          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-2 sm:hidden" aria-label="Applied filters">
              {filters.filter((filter) => Boolean(filterValues[filter.key]) && !/status/i.test(filter.key)).map((filter) => {
                const value = filterValues[filter.key];
                const label = filter.options.find((option) => option.value === value)?.label ?? value;
                return <button key={filter.key} type="button" onClick={() => {
                  setFilterValues((current) => ({ ...current, [filter.key]: "" }));
                  setPage(1);
                }} aria-label={`Remove ${filter.label} filter: ${label}`} className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800">{filter.label}: {label}<X size={13} aria-hidden="true" /></button>;
              })}
              <button type="button" onClick={() => {
                setFilterValues(Object.fromEntries(filters.map((filter) => [filter.key, ""])));
                setPage(1);
              }} className="px-2 py-1.5 text-xs font-semibold text-slate-600 underline underline-offset-2">Clear all</button>
            </div>
          )}
          {toolbarLayout !== "grid" && (
            <>
              {showAllButton}
              {toolbarActions}
              {exportCsvButton}
              {printButton}
            </>
          )}
          {toolbarLayout === "grid" && (
            <div className="col-span-full flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {showAllButton}
                {toolbarActions}
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {exportCsvButton}
                {printButton}
              </div>
            </div>
          )}
        </div>
      </div>

      {!criteriaReady ? (
        <p className="border-t border-slate-100 px-5 py-10 text-center text-sm text-slate-500">
          Select at least one search filter above to display records.
        </p>
      ) : visibleRows.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-500">
          {query.trim() || hasActiveFilters ? "No records match your search and filters." : emptyMessage}
        </p>
      ) : (
        <>
          {mobileCardView && (
            <div className="grid gap-3 p-3 sm:hidden print:hidden">
              {(printAll ? visibleRows : pageRows).map((row) => {
                const primaryColumn = visibleColumns.find((column) =>
                  row.clickableColumns?.includes(column.key),
                ) ?? visibleColumns[0];
                const mobileProfileParam = row.mobileProfileParam;
                if (!primaryColumn) return null;
                const admissionColumn = visibleColumns.find((column) => column.key === "admissionNumber");
                const detailColumns = visibleColumns.filter((column) =>
                  column.key !== primaryColumn.key && column.key !== admissionColumn?.key,
                );
                return (
                  <article key={row.id} className={`rounded-xl border border-slate-200 bg-white shadow-sm ${compactMobileCards ? "p-3" : "p-4"}`}>
                    <header className="flex min-w-0 items-start justify-between gap-3">
                      <div className="min-w-0">
                        {mobileProfileParam ? (
                          <button
                            type="button"
                            onClick={() => {
                              const nextParams = new URLSearchParams(searchParams.toString());
                              nextParams.set(mobileProfileParam.name, mobileProfileParam.value);
                              router.push(`${pathname}?${nextParams.toString()}`, { scroll: false });
                            }}
                            className="break-words text-left font-semibold text-blue-800 underline decoration-blue-300 underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                          >
                            {row.values[primaryColumn.key] || "Record"}
                          </button>
                        ) : row.clickableColumns?.includes(primaryColumn.key) ? (
                          <AdminRecordDialog
                            mode="view"
                            title={row.values[primaryColumn.key]}
                            triggerLabel={row.values[primaryColumn.key]}
                          >
                            <RecordDetails columns={columns} values={row.values} horizontal={horizontalRecordDetails} />
                          </AdminRecordDialog>
                        ) : (
                          <h3 className="break-words font-semibold text-slate-900">
                            {row.values[primaryColumn.key] || "Record"}
                          </h3>
                        )}
                        {admissionColumn && (
                          <p className="mt-1 break-words text-xs text-slate-500">
                            {admissionColumn.label}: {row.values[admissionColumn.key] || "—"}
                          </p>
                        )}
                      </div>
                      {row.values.status && (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                          {row.values.status}
                        </span>
                      )}
                    </header>
                    <dl className={`grid grid-cols-2 gap-x-3 border-t border-slate-100 ${compactMobileCards ? "mt-2 gap-y-2 pt-2" : "mt-3 gap-y-3 pt-3"}`}>
                      {detailColumns.map((column) => (
                        <div key={column.key} className="min-w-0">
                          <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{column.label}</dt>
                          <dd className={`mt-0.5 break-words text-slate-800 ${compactMobileCards ? "text-xs" : "text-sm"}`}>{row.values[column.key] || "—"}</dd>
                        </div>
                      ))}
                    </dl>
                    {(row.actions || !hideDefaultView) && (
                      <div className={`flex items-center gap-2 border-t border-slate-100 ${compactMobileCards ? "mt-2 pt-2" : "mt-3 pt-3"} ${nowrapActions ? "flex-nowrap" : "flex-wrap"}`}>
                        {!hideDefaultView && (
                          <AdminRecordDialog mode="view" showLabel={showActionLabels} title={`View ${title.toLocaleLowerCase()} record`}>
                            <RecordDetails columns={columns} values={row.values} horizontal={horizontalRecordDetails} />
                          </AdminRecordDialog>
                        )}
                        {row.actions}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
          <div className={`${mobileCardView ? "hidden " : ""}overflow-x-auto sm:block print:block`}>
            <table className={`w-full ${fitTableToContainer ? "table-fixed" : "min-w-max"} border-collapse text-left text-sm`}>
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  {showRowNumber && (
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">No.</th>
                  )}
                  {visibleColumns.map((column) => (
                    <th
                      scope="col"
                      key={column.key}
                      className={`${fitTableToContainer && !nowrapColumns.includes(column.key) ? "whitespace-normal px-3" : "whitespace-nowrap px-4"} py-3 font-semibold`}
                    >
                      <button
                        type="button"
                        onClick={() => changeSort(column.key)}
                        className={`inline-flex items-center gap-1 text-left hover:text-blue-700 ${fitTableToContainer ? "flex-wrap" : ""}`}
                        aria-label={`Sort by ${column.label}${sortKey === column.key ? `, currently ${sortDirection === "asc" ? "ascending" : "descending"}` : ""}`}
                      >
                        {column.label}
                        {sortKey === column.key && <span aria-hidden="true">{sortDirection === "asc" ? "↑" : "↓"}</span>}
                      </button>
                    </th>
                  ))}
                  {hasActions && (
                    <th scope="col" className={`whitespace-nowrap ${fitTableToContainer ? "px-3" : "px-4"} py-3 font-semibold print:hidden`}>
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(printAll ? visibleRows : pageRows).map((row, index) => (
                  <tr key={row.id} className="align-top text-slate-700 hover:bg-blue-50/40">
                    {showRowNumber && (
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-500">
                        {(printAll ? 0 : firstRowNumber - 1) + index + 1}
                      </td>
                    )}
                    {visibleColumns.map((column) => {
                      const value = row.values[column.key];
                      const noWrap = nowrapColumns.includes(column.key);
                      const cellContent = !value
                        ? <span className="text-slate-400">—</span>
                        : row.clickableColumns?.includes(column.key)
                          ? (
                            <AdminRecordDialog
                              mode="view"
                              title={value}
                              triggerLabel={value}
                              triggerClassName={noWrap ? "block max-w-full truncate" : ""}
                            >
                              <RecordDetails columns={columns} values={row.values} horizontal={horizontalRecordDetails} />
                            </AdminRecordDialog>
                          )
                          : noWrap
                            ? <span className="block truncate" title={value}>{value}</span>
                            : value;

                      return (
                        <td
                          key={column.key}
                          className={`${fitTableToContainer ? noWrap ? "overflow-hidden px-3" : "break-words px-3" : "px-4"} py-3`}
                        >
                          {cellContent}
                        </td>
                      );
                    })}
                    {hasActions && (
                      <td className={`${fitTableToContainer ? "px-3" : "px-4"} py-3 print:hidden`}>
                        <div className={`flex items-center gap-2 ${nowrapActions ? "min-w-0 flex-nowrap" : fitTableToContainer ? "min-w-0 flex-wrap" : "min-w-max"}`}>
                          {!hideDefaultView && (
                            <AdminRecordDialog mode="view" showLabel={showActionLabels} title={`View ${title.toLocaleLowerCase()} record`}>
                              <RecordDetails columns={columns} values={row.values} horizontal={horizontalRecordDetails} />
                            </AdminRecordDialog>
                          )}
                          {row.actions}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="print:hidden flex flex-col gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
              <span>
                Showing <span className="font-medium text-slate-700">{firstRowNumber}–{lastRowNumber}</span> of{" "}
                <span className="font-medium text-slate-700">{filteredRows.length}</span>
              </span>
              <label className="inline-flex items-center gap-2">
                Rows per page
                <select
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-700"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </label>
            </div>
            {pageCount > 1 && (
              <nav aria-label={`${title} pages`} className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                </button>
                {pageRangeStart > 1 && (
                  <>
                    <PageButton number={1} currentPage={currentPage} onSelect={setPage} />
                    {pageRangeStart > 2 && <span className="px-1 text-slate-400">…</span>}
                  </>
                )}
                {pageNumbers.map((number) => (
                  <PageButton key={number} number={number} currentPage={currentPage} onSelect={setPage} />
                ))}
                {pageRangeEnd < pageCount && (
                  <>
                    {pageRangeEnd < pageCount - 1 && <span className="px-1 text-slate-400">…</span>}
                    <PageButton number={pageCount} currentPage={currentPage} onSelect={setPage} />
                  </>
                )}
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={currentPage === pageCount}
                  onClick={() => setPage(currentPage + 1)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight size={16} />
                </button>
              </nav>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function PageButton({
  number,
  currentPage,
  onSelect,
}: {
  number: number;
  currentPage: number;
  onSelect: (page: number) => void;
}) {
  return (
    <button
      type="button"
      aria-current={currentPage === number ? "page" : undefined}
      onClick={() => onSelect(number)}
      className={`min-w-9 rounded-lg border px-2.5 py-2 text-sm font-medium ${
        currentPage === number
          ? "border-blue-700 bg-blue-700 text-white"
          : "border-slate-200 text-slate-600 hover:bg-slate-50"
      }`}
    >
      {number}
    </button>
  );
}
