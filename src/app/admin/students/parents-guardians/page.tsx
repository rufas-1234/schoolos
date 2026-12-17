import { and, asc, eq, like, or, sql } from "drizzle-orm";
import { SchoolPrintLetterhead } from "@/components/school-print-letterhead";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { db } from "@/db";
import { schools, students } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { PrintReportButton } from "@/app/admin/hr/reports/print-report-button";

type SearchParams = { search?: string | string[] };

export default async function ParentsGuardiansReportPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [context, params] = await Promise.all([
    requireSchoolPermission("students.view"),
    searchParams,
  ]);
  const search = typeof params.search === "string" ? params.search.trim().slice(0, 120) : "";

  const conditions = [eq(students.schoolId, context.schoolId)];
  if (search) {
    const pattern = `%${search.toLocaleLowerCase()}%`;
    conditions.push(or(
      like(sql`lower(concat(${students.firstName}, ' ', ${students.lastName}))`, pattern),
      like(sql`lower(${students.admissionNumber})`, pattern),
      like(sql`lower(${students.fatherName})`, pattern),
      like(sql`lower(${students.fatherPhone})`, pattern),
      like(sql`lower(${students.motherName})`, pattern),
      like(sql`lower(${students.motherPhone})`, pattern),
      like(sql`lower(${students.guardianName})`, pattern),
      like(sql`lower(${students.guardianRelation})`, pattern),
      like(sql`lower(${students.guardianEmail})`, pattern),
      like(sql`lower(${students.guardianPhone})`, pattern),
    )!);
  }

  const [school, records] = await Promise.all([
    db.select({
      name: schools.name,
      motto: schools.motto,
      logoUrl: schools.logoUrl,
      address: schools.address,
      phone: schools.phone,
      email: schools.email,
    }).from(schools).where(eq(schools.id, context.schoolId)).limit(1)
      .then((rows) => rows[0]),
    db.select({
      id: students.id,
      firstName: students.firstName,
      lastName: students.lastName,
      admissionNumber: students.admissionNumber,
      fatherName: students.fatherName,
      fatherOccupation: students.fatherOccupation,
      fatherPhone: students.fatherPhone,
      motherName: students.motherName,
      motherOccupation: students.motherOccupation,
      motherPhone: students.motherPhone,
      guardianName: students.guardianName,
      guardianRelation: students.guardianRelation,
      guardianEmail: students.guardianEmail,
      guardianPhone: students.guardianPhone,
      guardianOccupation: students.guardianOccupation,
      guardianAddress: students.guardianAddress,
    }).from(students)
      .where(and(...conditions))
      .orderBy(asc(students.lastName), asc(students.firstName), asc(students.admissionNumber)),
  ]);
  if (!school) throw new Error("School settings could not be loaded.");

  return (
    <main className="print-report-page space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-violet-700">Student Info</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Parents &amp; guardians report</h1>
          <p className="mt-2 text-sm text-slate-500">Review parent and guardian contacts recorded for each student.</p>
        </div>
        <PrintReportButton
          title="Parents and guardians report"
          targetId="parents-guardians-print-report"
          pageOrientation="landscape"
          pageMargin="8mm"
        />
      </header>

      <SmartFilterForm method="get" className="print:hidden flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="block min-w-64 flex-1 space-y-1.5 text-sm font-medium text-slate-700">
          Search student or contact
          <input
            type="search"
            name="search"
            maxLength={120}
            defaultValue={search}
            placeholder="Name, admission number, phone, or email"
            className="block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
          />
        </label>
        <button className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800">
          View report
        </button>
      </SmartFilterForm>

      <section
        id="parents-guardians-print-report"
        className="print-report-content space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6"
      >
        <SchoolPrintLetterhead
          schoolName={school.name}
          motto={school.motto}
          logoUrl={school.logoUrl}
          address={school.address}
          phone={school.phone}
          email={school.email}
        />
        <header className="print-report-heading">
          <p className="print-report-kicker">Student Info · Family contacts</p>
          <h2>Parents &amp; guardians report</h2>
          <p>
            {records.length} student{records.length === 1 ? "" : "s"}
            {search ? ` · Search: ${search}` : " · All students"}
          </p>
        </header>

        {records.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
            No students match this search.
          </p>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="print-report-table w-full min-w-[64rem] table-fixed text-left text-sm print:min-w-0 print:text-xs">
              <colgroup>
                <col className="w-[18%]" />
                <col className="w-[22%]" />
                <col className="w-[22%]" />
                <col className="w-[38%]" />
              </colgroup>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Father / guardian 1</th>
                  <th>Mother / guardian 2</th>
                  <th>Guardian</th>
                </tr>
              </thead>
              <tbody>
                {records.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <strong>{student.firstName} {student.lastName}</strong>
                      <span className="block text-xs text-slate-500">Admission no. {student.admissionNumber || "—"}</span>
                    </td>
                    <td>
                      <strong>{student.fatherName || "Not provided"}</strong>
                      {student.fatherPhone && <span className="block">Phone: {student.fatherPhone}</span>}
                      {student.fatherOccupation && <span className="block">Occupation: {student.fatherOccupation}</span>}
                    </td>
                    <td>
                      <strong>{student.motherName || "Not provided"}</strong>
                      {student.motherPhone && <span className="block">Phone: {student.motherPhone}</span>}
                      {student.motherOccupation && <span className="block">Occupation: {student.motherOccupation}</span>}
                    </td>
                    <td>
                      <strong>{student.guardianName || "Not provided"}</strong>
                      {student.guardianRelation && <span className="block">Relationship: {student.guardianRelation}</span>}
                      {student.guardianPhone && <span className="block">Phone: {student.guardianPhone}</span>}
                      {student.guardianEmail && <span className="block">Email: {student.guardianEmail}</span>}
                      {student.guardianOccupation && <span className="block">Occupation: {student.guardianOccupation}</span>}
                      {student.guardianAddress && <span className="block">Address: {student.guardianAddress}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
