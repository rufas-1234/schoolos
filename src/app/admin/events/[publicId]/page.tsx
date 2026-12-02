import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { AdminRecordDialog } from "@/components/admin-data-table";
import { db } from "@/db";
import { schoolEvents } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { schoolEventCategoryLabels } from "@/lib/school-event-policy";
import { SchoolEventForm } from "../event-forms";

const audienceLabels: Record<string, string> = {
  all: "Whole school",
  staff: "Staff",
  students: "Students",
  parents: "Parents and guardians",
};

const statusLabels: Record<string, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  cancelled: "Cancelled",
  completed: "Completed",
  archived: "Archived",
};

export default async function SchoolEventDetailsPage({ params }: { params: Promise<{ publicId: string }> }) {
  const context = await requireSchoolPermission([
    "dashboard.view", "academics.manage", "school.settings.manage", "examinations.create",
    "results.enter", "results.publish", "communications.manage", "roles.manage",
  ]);
  const { publicId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(publicId)) notFound();
  const [event] = await db.select().from(schoolEvents).where(and(
    eq(schoolEvents.publicId, publicId),
    eq(schoolEvents.schoolId, context.schoolId),
  )).limit(1);
  if (!event) notFound();

  const canManage = ["communications.manage", "school.settings.manage", "roles.manage"]
    .some((permission) => context.grantedPermissions.includes(permission));
  const eventCategory = schoolEventCategoryLabels[event.category as keyof typeof schoolEventCategoryLabels] ?? "Other";

  return <main className="mx-auto max-w-4xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-violet-700">School events</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{event.title}</h1>
        <p className="mt-2 text-sm text-slate-600">{eventCategory} · {statusLabels[event.status] ?? event.status}</p>
      </div>
      <div className="flex gap-2">
        <Link href="/admin/events" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Event register</Link>
        {canManage && event.status !== "archived" && <AdminRecordDialog title={`Edit ${event.title}`}>
          <SchoolEventForm initial={event} />
        </AdminRecordDialog>}
      </div>
    </header>
    <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <Detail label="Date">{event.endDate !== event.startDate ? `${event.startDate} to ${event.endDate}` : event.startDate}</Detail>
      <Detail label="Time">{[event.startTime, event.endTime].filter(Boolean).join(" - ") || "Not set"}</Detail>
      <Detail label="Venue">{event.venue || "Not set"}</Detail>
      <Detail label="Organizer">{event.organizer || "Not set"}</Detail>
      <Detail label="Audience">{audienceLabels[event.audience] ?? "Whole school"}</Detail>
      <div className="sm:col-span-2"><Detail label="Description">{event.description || "No description provided."}</Detail></div>
    </section>
  </main>;
}

function Detail({ label, children }: { label: string; children: string }) {
  return <div>
    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</h2>
    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-900">{children}</p>
  </div>;
}
