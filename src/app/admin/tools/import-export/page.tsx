import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, FileSpreadsheet } from "lucide-react";
import { requireSchoolPermission } from "@/lib/access-control";

export default async function ImportExportPage() {
  const context = await requireSchoolPermission([
    "school.settings.manage",
    "students.view",
    "students.create",
    "staff.manage",
    "fees.manage",
    "payments.record",
  ]);
  const permissions = new Set(context.grantedPermissions);
  const canExportStudents = permissions.has("students.view") || permissions.has("school.settings.manage");
  const canImportStudents = permissions.has("students.create");
  const canExportStaff = permissions.has("staff.manage") || permissions.has("school.settings.manage");
  const canExportPayments = permissions.has("fees.manage") || permissions.has("payments.record") || permissions.has("school.settings.manage");

  const exports = [
    ...(canExportStudents ? [{ dataset: "students", title: "Students", description: "Admission number, name, gender, status, and record date." }] : []),
    ...(canExportStaff ? [{ dataset: "staff", title: "Staff", description: "Employee number, name, email, phone, and status." }] : []),
    ...(canExportPayments ? [{ dataset: "payments", title: "Fee payments", description: "Receipt number, amount, method, reference, and payment date." }] : []),
  ];

  return (
    <main className="space-y-6">
      <header>
        <Link href="/admin/tools" className="text-sm font-semibold text-violet-700">← Tools</Link>
        <p className="mt-4 text-sm font-medium text-violet-700">Tools · Data</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Import / Export Data</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Import supported student records from CSV and export school-scoped data for offline reporting.
        </p>
      </header>

      {canImportStudents && (
        <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-violet-50 p-3 text-violet-700"><ArrowUpFromLine size={20} aria-hidden="true" /></span>
            <div>
              <h2 className="font-semibold text-slate-900">Import students</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">Use the validated student CSV template. Imports require active class and academic-year records.</p>
            </div>
          </div>
          <Link href="/admin/students?section=import"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800">
            <FileSpreadsheet size={16} aria-hidden="true" />
            Open student import
          </Link>
        </section>
      )}

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Export records</h2>
          <p className="mt-1 text-sm text-slate-500">CSV exports contain records from the active school only and are limited to 50,000 rows.</p>
        </div>
        {exports.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {exports.map((item) => (
              <article key={item.dataset} className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div>
                  <h3 className="font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-500">{item.description}</p>
                </div>
                <a href={`/admin/tools/import-export/export?dataset=${item.dataset}`}
                  className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-violet-700 hover:bg-violet-50">
                  <ArrowDownToLine size={16} aria-hidden="true" />
                  Export CSV
                </a>
              </article>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Your account does not have permission to export these records.</p>
        )}
      </section>
      {!canImportStudents && (
        <p className="text-sm text-slate-500">Student import is available to users with student creation permission.</p>
      )}
    </main>
  );
}
