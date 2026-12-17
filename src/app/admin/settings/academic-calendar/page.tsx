import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { academicTerms, academicYears } from "@/db/schema";
import { AcademicTermForm, AcademicYearForm, DeleteAcademicTermForm } from "@/app/admin/academics/academic-forms";
import { getSchoolSettingsData } from "../school-settings-data";

export default async function AcademicCalendarSettingsPage() {
  const { context } = await getSchoolSettingsData();
  const [academicYearRows, academicTermRows] = await Promise.all([
    db.select({
      id: academicYears.id,
      name: academicYears.name,
      startDate: academicYears.startDate,
      endDate: academicYears.endDate,
      status: academicYears.status,
    }).from(academicYears)
      .where(eq(academicYears.schoolId, context.schoolId))
      .orderBy(asc(academicYears.startDate)),
    db.select({
      id: academicTerms.id,
      academicYearId: academicTerms.academicYearId,
      name: academicTerms.name,
      startDate: academicTerms.startDate,
      endDate: academicTerms.endDate,
      examStartDate: academicTerms.examStartDate,
      examEndDate: academicTerms.examEndDate,
    }).from(academicTerms)
      .where(eq(academicTerms.schoolId, context.schoolId))
      .orderBy(asc(academicTerms.startDate)),
  ]);
  const academicYearsForTerms = academicYearRows.map(({ id, name }) => ({ id, label: name }));

  return (
    <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Academic calendar</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          Configure academic-year and term date ranges. Terms must fit within their year, and date ranges cannot overlap.
        </p>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-800">Academic years</h3>
          <AcademicYearForm />
          {academicYearRows.map((year) => (
            <details key={year.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                {year.name} · {year.startDate} – {year.endDate} · {year.status}
              </summary>
              <div className="mt-4">
                <AcademicYearForm record={year} />
              </div>
            </details>
          ))}
        </div>
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-800">Academic terms</h3>
          {academicYearsForTerms.length > 0
            ? <AcademicTermForm years={academicYearsForTerms} />
            : <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">Add an academic year before configuring terms.</p>}
          {academicTermRows.map((term) => (
            <details key={term.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                {academicYearRows.find((year) => year.id === term.academicYearId)?.name ?? "Academic year"} · {term.name} · {term.startDate} – {term.endDate}
              </summary>
              <div className="mt-4 space-y-4">
                <AcademicTermForm years={academicYearsForTerms} record={term} />
                <DeleteAcademicTermForm termId={term.id} termName={term.name} />
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
