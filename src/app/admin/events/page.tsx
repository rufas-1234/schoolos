import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { AdminActionDialog, AdminDataTable, AdminRecordDialog, type AdminTableFilter, type AdminTableRow } from "@/components/admin-data-table";
import { db } from "@/db";
import { schoolEvents } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import {
  schoolEventCategoryLabels,
  schoolEventStatuses,
} from "@/lib/school-event-policy";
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
  q?: string | string[];
  category?: string | string[];
  status?: string | string[];
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function displayStatus(status: string) {
  return statusLabels[status] ?? status;
}

export default async function SchoolEventsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const context = await requireSchoolPermission(["communications.manage", "school.settings.manage", "roles.manage"]);
  const params = await searchParams;
  const initialQuery = first(params.q).trim().slice(0, 120);
  const categoryLabels = Object.values(schoolEventCategoryLabels);
  const initialCategory = categoryLabels.includes(first(params.category)) ? first(params.category) : "";
  const statusOptions = [...schoolEventStatuses.map((status) => statusLabels[status]), "Archived"];
  const initialStatus = statusOptions.includes(first(params.status)) ? first(params.status) : "";
  const records = await db.select().from(schoolEvents)
    .where(eq(schoolEvents.schoolId, context.schoolId))
    .orderBy(asc(schoolEvents.startDate), desc(schoolEvents.createdAt))
    .limit(1000);

  const rows: AdminTableRow[] = records.map((event) => {
    const category = schoolEventCategoryLabels[event.category as keyof typeof schoolEventCategoryLabels] ?? "Other";
    const status = displayStatus(event.status);
    return {
      id: event.publicId,
      values: {
        title: event.title,
        category,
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
            <SchoolEventForm initial={event} />
          </AdminRecordDialog>
          <ArchiveSchoolEventForm publicId={event.publicId} title={event.title} />
        </>}
      </div>,
    };
  });

  const filters: AdminTableFilter[] = [
    {
      key: "category",
      label: "category",
      options: categoryLabels.map((label) => ({ value: label, label })),
    },
    {
      key: "status",
      label: "status",
      options: statusOptions.map((label) => ({ value: label, label })),
    },
  ];

  return <main className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-violet-700">School operations</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">School events</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">Schedule and manage school activities, meetings, trips, sports, and community events. Scheduled events also appear in the school calendar.</p>
      </div>
      <AdminActionDialog label="Create event" title="Create a school event" className="w-[min(96vw,48rem)]">
        <SchoolEventForm />
      </AdminActionDialog>
    </header>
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
      initialFilters={{ category: initialCategory, status: initialStatus }}
      emptyMessage="No school events have been created yet. Create an event to begin."
    />
  </main>;
}
