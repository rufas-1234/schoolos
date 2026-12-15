import Link from "next/link";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { AdminActionDialog, AdminDataTable, AdminRecordDialog, type AdminTableFilter, type AdminTableRow } from "@/components/admin-data-table";
import { DownloadCsv } from "@/components/download-csv";
import { PrintButton } from "@/components/print-button";
import { SearchableSelect } from "@/components/searchable-select";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { TablePagination } from "@/components/table-pagination";
import { DateInput } from "@/components/ui/date-input";
import { db } from "@/db";
import { schoolEvents } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { parsePageSize } from "@/components/pagination-utils";
import {
  schoolEventAudiences,
  schoolEventCategories,
  schoolEventCategoryLabel,
  schoolEventStatuses,
} from "@/lib/school-event-policy";
import { isCalendarDate } from "@/lib/academic-policy";
import { ArchiveSchoolEventForm, SchoolEventForm } from "./event-forms";

const statusLabels: Record<string, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  cancelled: "Cancelled",
  completed: "Completed",
  archived: "Archived",
};

const audienceLabels: Record<string, string> = {
  all: "Whole school",
  staff: "Staff",
  students: "Students",
  parents: "Parents and guardians",
};

type SearchParams = {
  section?: string | string[];
  q?: string | string[];
  category?: string | string[];
  status?: string | string[];
  audience?: string | string[];
  from?: string | string[];
  to?: string | string[];
  page?: string | string[];
  pageSize?: string | string[];
  action?: string | string[];
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function displayStatus(status: string) {
  return statusLabels[status] ?? status;
}

function requestedPage(value: string | string[] | undefined) {
  const parsed = Number(first(value));
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

export default async function SchoolEventsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const context = await requireSchoolPermission(["communications.manage", "school.settings.manage", "roles.manage"]);
  const params = await searchParams;
  const section = first(params.section) === "reports" ? "reports" : "register";
  const initialQuery = first(params.q).trim().slice(0, 120);
  const statusOptions = [...schoolEventStatuses.map((status) => statusLabels[status]), "Archived"];
  const initialStatus = statusOptions.includes(first(params.status)) ? first(params.status) : "";
  const fromValue = first(params.from);
  const toValue = first(params.to);
  const fromDate = fromValue && isCalendarDate(fromValue) ? fromValue : "";
  const toDate = toValue && isCalendarDate(toValue) ? toValue : "";
  const reportError = fromValue && !fromDate
    ? "Enter a valid start date for the report."
    : toValue && !toDate
      ? "Enter a valid end date for the report."
      : fromDate && toDate && fromDate > toDate
        ? "The report start date must be on or before the end date."
        : "";
  const requestedReportCategory = first(params.category).slice(0, 40);
  const reportStatus = [...schoolEventStatuses, "archived"].find((status) => status === first(params.status)) ?? "";
  const reportAudience = schoolEventAudiences.find((audience) => audience === first(params.audience)) ?? "";
  const pageSize = parsePageSize(params.pageSize);
  const categoryRecords = await db.selectDistinct({ category: schoolEvents.category }).from(schoolEvents)
    .where(eq(schoolEvents.schoolId, context.schoolId));
  const categoryValues = [...new Set([...schoolEventCategories, ...categoryRecords.map(({ category }) => category)])];
  const categoryOptions = categoryValues.map((category) => ({
    value: category,
    label: schoolEventCategoryLabel(category),
  }));
  const requestedRegisterCategory = first(params.category);
  const initialCategory = categoryValues.includes(requestedRegisterCategory)
    ? requestedRegisterCategory
    : categoryOptions.find(({ label }) => label === requestedRegisterCategory)?.value ?? "";
  const reportCategory = categoryValues.includes(requestedReportCategory) ? requestedReportCategory : "";
  const reportFilterSummary = [
    reportCategory ? `Category: ${schoolEventCategoryLabel(reportCategory)}` : "",
    reportStatus ? `Status: ${displayStatus(reportStatus)}` : "",
    reportAudience ? `Audience: ${audienceLabels[reportAudience]}` : "",
  ].filter(Boolean).join(" · ") || "All categories, statuses, and audiences";
  const [records, reportRecords] = await Promise.all([
    section === "register"
      ? db.select().from(schoolEvents)
        .where(eq(schoolEvents.schoolId, context.schoolId))
        .orderBy(asc(schoolEvents.startDate), desc(schoolEvents.createdAt))
        .limit(1000)
      : Promise.resolve([]),
    section === "reports" && !reportError
      ? db.select().from(schoolEvents)
        .where(and(
          eq(schoolEvents.schoolId, context.schoolId),
          ...(fromDate ? [gte(schoolEvents.endDate, fromDate)] : []),
          ...(toDate ? [lte(schoolEvents.startDate, toDate)] : []),
          ...(reportCategory ? [eq(schoolEvents.category, reportCategory)] : []),
          ...(reportStatus ? [eq(schoolEvents.status, reportStatus)] : []),
          ...(reportAudience ? [eq(schoolEvents.audience, reportAudience)] : []),
        ))
        .orderBy(asc(schoolEvents.startDate), asc(schoolEvents.title))
        .limit(2001)
      : Promise.resolve([]),
  ]);
  const reportLimitReached = reportRecords.length > 2000;
  const printableRecords = reportLimitReached ? [] : reportRecords;
  const reportPageCount = Math.max(1, Math.ceil(printableRecords.length / pageSize));
  const reportPage = Math.min(requestedPage(params.page), reportPageCount);
  const visibleRecords = printableRecords.slice((reportPage - 1) * pageSize, reportPage * pageSize);
  const reportPageHref = (targetPage: number) => {
    const query = new URLSearchParams({ section: "reports" });
    if (fromDate) query.set("from", fromDate);
    if (toDate) query.set("to", toDate);
    if (reportCategory) query.set("category", reportCategory);
    if (reportStatus) query.set("status", reportStatus);
    if (reportAudience) query.set("audience", reportAudience);
    query.set("page", String(targetPage));
    query.set("pageSize", String(pageSize));
    return `/admin/events?${query.toString()}`;
  };

  const rows: AdminTableRow[] = records.map((event) => {
    const category = schoolEventCategoryLabel(event.category);
    const status = displayStatus(event.status);
    return {
      id: event.publicId,
      values: {
        title: event.title,
        category,
        categoryFilter: event.category,
        date: `${event.startDate}${event.endDate !== event.startDate ? ` to ${event.endDate}` : ""}`,
        time: [event.startTime, event.endTime].filter(Boolean).join(" - ") || "Not set",
        venue: event.venue ?? "Not set",
        audience: audienceLabels[event.audience] ?? "Whole school",
        status,
      },
      searchableText: [event.title, event.description, category, event.venue, event.organizer, event.audience, status].filter(Boolean).join(" "),
      actions: <div className="flex flex-wrap items-center gap-2">
        <Link href={`/admin/events/${event.publicId}`} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50">View</Link>
        {event.status !== "archived" && <>
          <AdminRecordDialog title={`Edit ${event.title}`}>
            <SchoolEventForm initial={event} categories={categoryOptions} />
          </AdminRecordDialog>
          <ArchiveSchoolEventForm publicId={event.publicId} title={event.title} />
        </>}
      </div>,
    };
  });

  const filters: AdminTableFilter[] = [
    {
      key: "categoryFilter",
      label: "category",
      options: categoryOptions,
    },
    {
      key: "status",
      label: "status",
      options: statusOptions.map((label) => ({ value: label, label })),
    },
  ];

  return <main className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4 print:hidden">
      <div>
        <p className="text-sm font-semibold text-violet-700">School operations</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {section === "reports" ? "Events reports & printouts" : "School events"}
        </h1>
      </div>
      <AdminActionDialog
        label="Create event"
        title="Create a school event"
        className="w-[min(96vw,48rem)]"
        openWhenSearchParam={{ name: "action", value: "create" }}
      >
        <SchoolEventForm categories={categoryOptions} />
      </AdminActionDialog>
    </header>
    <nav aria-label="Event sections" className="print:hidden flex flex-wrap gap-2">
      <Link href="/admin/events" aria-current={section === "register" ? "page" : undefined}
        className={`rounded-xl px-3 py-2 text-sm font-semibold ${section === "register" ? "bg-violet-100 text-violet-800" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
        Event register
      </Link>
      <Link href="/admin/events?section=reports" aria-current={section === "reports" ? "page" : undefined}
        className={`rounded-xl px-3 py-2 text-sm font-semibold ${section === "reports" ? "bg-violet-100 text-violet-800" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
        Reports &amp; printouts
      </Link>
    </nav>
    {section === "register" ? (
      <AdminDataTable
        title="Event register"
        mobileCardView
        columns={[
          { key: "title", label: "Event" },
          { key: "category", label: "Category" },
          { key: "date", label: "Date" },
          { key: "time", label: "Time" },
          { key: "venue", label: "Venue" },
          { key: "audience", label: "Audience" },
          { key: "status", label: "Status" },
        ]}
        rows={rows}
        filters={filters}
        initialQuery={initialQuery}
        initialFilters={{ categoryFilter: initialCategory, status: initialStatus }}
        emptyMessage="No school events have been created yet. Create an event to begin."
      />
    ) : (
      <>
        <SmartFilterForm method="get" className="print:hidden grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-5">
          <input type="hidden" name="section" value="reports" />
          <label className="block space-y-1.5 text-sm font-medium text-slate-700">
            From date
            <DateInput name="from" defaultValue={fromDate} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900" />
          </label>
          <label className="block space-y-1.5 text-sm font-medium text-slate-700">
            To date
            <DateInput name="to" defaultValue={toDate} min={fromDate || undefined} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900" />
          </label>
          <SearchableSelect
            label="Category"
            name="category"
            options={categoryOptions}
            defaultValue={reportCategory}
            placeholder="All categories"
          />
          <SearchableSelect
            label="Status"
            name="status"
            options={[...schoolEventStatuses.map((status) => ({ value: status, label: statusLabels[status] })), { value: "archived", label: "Archived" }]}
            defaultValue={reportStatus}
            placeholder="All statuses"
          />
          <SearchableSelect
            label="Audience"
            name="audience"
            options={schoolEventAudiences.map((audience) => ({ value: audience, label: audienceLabels[audience] }))}
            defaultValue={reportAudience}
            placeholder="All audiences"
          />
        </SmartFilterForm>
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Events overlapping the selected date range are included. Leave dates blank to include all dates.
          </p>
          <div className="flex flex-wrap gap-2">
            <DownloadCsv
              fileName="school-events-report.csv"
              headers={["Event", "Category", "Start date", "End date", "Start time", "End time", "Venue", "Audience", "Organizer", "Status", "Description"]}
              rows={printableRecords.map((event) => [
                event.title,
                schoolEventCategoryLabel(event.category),
                event.startDate,
                event.endDate,
                event.startTime ?? "",
                event.endTime ?? "",
                event.venue ?? "",
                audienceLabels[event.audience] ?? "Whole school",
                event.organizer ?? "",
                displayStatus(event.status),
                event.description,
              ])}
            />
            <PrintButton
              label="Print events report"
              targetId="school-events-report"
              disabled={Boolean(reportError) || reportLimitReached || printableRecords.length === 0}
            />
          </div>
        </div>
        {reportError ? (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{reportError}</p>
        ) : reportLimitReached ? (
          <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            More than 2,000 events match these filters. Add a date range or another filter before exporting or printing.
          </p>
        ) : printableRecords.length ? (
          <>
            <section className="print:hidden space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
              <EventReportHeading
                fromDate={fromDate}
                toDate={toDate}
                filterSummary={reportFilterSummary}
                totalEvents={printableRecords.length}
              />
              <EventsReportTable events={visibleRecords} />
              <TablePagination
                ariaLabel="School events report"
                currentPage={reportPage}
                pageSize={pageSize}
                totalRows={printableRecords.length}
                hrefForPage={reportPageHref}
              />
            </section>
            <section id="school-events-report" data-print-type="school-events" className="print-report-content hidden print:block space-y-5">
              <EventReportHeading
                fromDate={fromDate}
                toDate={toDate}
                filterSummary={reportFilterSummary}
                totalEvents={printableRecords.length}
              />
              <EventsReportTable events={printableRecords} />
            </section>
          </>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
            No school events match these filters.
          </p>
        )}
      </>
    )}
  </main>;
}

function EventReportHeading({
  fromDate,
  toDate,
  filterSummary,
  totalEvents,
}: {
  fromDate: string;
  toDate: string;
  filterSummary: string;
  totalEvents: number;
}) {
  return (
    <header className="print-report-heading">
      <p className="print-report-kicker">School operations · Events</p>
      <h2>School events report</h2>
      <p>{fromDate || toDate ? `${fromDate || "Any date"} to ${toDate || "Any date"}` : "All event dates"}</p>
      <p>{filterSummary} · {totalEvents} event{totalEvents === 1 ? "" : "s"}</p>
    </header>
  );
}

function EventsReportTable({ events }: { events: (typeof schoolEvents.$inferSelect)[] }) {
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table className="print-report-table w-full min-w-[900px] border-collapse text-left text-xs">
        <thead>
          <tr>
            <th className="px-2 py-2">Event</th>
            <th className="px-2 py-2">Category</th>
            <th className="px-2 py-2">Date</th>
            <th className="px-2 py-2">Time</th>
            <th className="px-2 py-2">Venue</th>
            <th className="px-2 py-2">Audience</th>
            <th className="px-2 py-2">Organizer</th>
            <th className="px-2 py-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <tr key={event.publicId} className="break-inside-avoid align-top">
              <td className="max-w-64 px-2 py-2">
                <p className="font-semibold text-slate-900">{event.title}</p>
                {event.description && <p className="mt-1 whitespace-pre-wrap text-slate-600">{event.description}</p>}
              </td>
              <td className="px-2 py-2">{schoolEventCategoryLabel(event.category)}</td>
              <td className="whitespace-nowrap px-2 py-2">{event.startDate}{event.endDate !== event.startDate ? ` – ${event.endDate}` : ""}</td>
              <td className="whitespace-nowrap px-2 py-2">{[event.startTime, event.endTime].filter(Boolean).join(" – ") || "Not set"}</td>
              <td className="px-2 py-2">{event.venue || "Not set"}</td>
              <td className="px-2 py-2">{audienceLabels[event.audience] ?? "Whole school"}</td>
              <td className="px-2 py-2">{event.organizer || "Not set"}</td>
              <td className="px-2 py-2">{displayStatus(event.status)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
