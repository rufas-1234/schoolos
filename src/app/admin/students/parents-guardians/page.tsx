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

  const summaryCards = [
    {
      label: "Students shown",
      value: records.length,
      detail: search ? "Matching this search" : "In this school",
      accent: "bg-violet-50 text-violet-700",
    },
    {
      label: "Guardian phone numbers",
      value: records.filter((student) => Boolean(student.guardianPhone)).length,
      detail: "Primary guardian contact",
      accent: "bg-sky-50 text-sky-700",
    },
    {
      label: "Parent phone numbers",
      value: records.filter((student) => Boolean(student.fatherPhone || student.motherPhone)).length,
      detail: "Father or mother contact",
      accent: "bg-emerald-50 text-emerald-700",
    },
  ];

  return (
    <main className="print-report-page space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-slate-200 bg-gradient-to-br from-white via-white to-violet-50/70 p-6 shadow-sm sm:p-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-700">Student information</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Family contacts</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            A clear directory of student, parent, and guardian details for your school.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full border border-violet-100 bg-white/80 px-3 py-1.5 text-xs font-semibold text-violet-800">
            {records.length} {records.length === 1 ? "student" : "students"}
          </span>
          <PrintReportButton
            title="Parents and guardians report"
            targetId="parents-guardians-print-report"
            pageOrientation="landscape"
            pageMargin="8mm"
          />
        </div>
      </header>

      <div className="print:hidden grid gap-3 sm:grid-cols-3">
        {summaryCards.map((card) => (
          <article key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-600">{card.label}</p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{card.value}</p>
                <p className="mt-1 text-xs text-slate-500">{card.detail}</p>
              </div>
              <span className={`rounded-xl px-3 py-2 text-xs font-bold ${card.accent}`} aria-hidden="true">
                {card.value === 0 ? "—" : "✓"}
              </span>
            </div>
          </article>
        ))}
      </div>

      <SmartFilterForm method="get" className="print:hidden flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="min-w-64 flex-1">
          <label htmlFor="family-contact-search" className="block text-sm font-semibold text-slate-800">
            Find a student or contact
          </label>
          <p className="mt-1 text-xs text-slate-500">Search names, admission numbers, phone numbers, or email addresses.</p>
          <input
            id="family-contact-search"
            type="search"
            name="search"
            maxLength={120}
            defaultValue={search}
            placeholder="Start typing to filter..."
            className="mt-3 block w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100"
          />
        </div>
        <button className="rounded-xl bg-violet-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-800 focus:outline-none focus:ring-4 focus:ring-violet-200">
          Update results
        </button>
      </SmartFilterForm>

      <section
        id="parents-guardians-print-report"
        className="print-report-content space-y-5 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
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
          <h2>Parents &amp; guardians</h2>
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
          <>
            <div className="space-y-4 print:hidden">
              {records.map((student) => (
                <article key={student.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-4 sm:px-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-sm font-bold text-violet-800">
                        {student.firstName.charAt(0)}{student.lastName.charAt(0)}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-slate-950">
                          {student.firstName} {student.lastName}
                        </h3>
                        <p className="mt-0.5 text-xs font-medium text-slate-500">
                          Admission no. {student.admissionNumber || "—"}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                      {[student.fatherPhone, student.motherPhone, student.guardianPhone]
                        .some(Boolean)
                        ? "Phone contact available"
                        : "No phone recorded"}
                    </span>
                  </header>
                  <div className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-3">
                    <ContactCard
                      title="Father / guardian 1"
                      name={student.fatherName}
                      details={[
                        { label: "Phone", value: student.fatherPhone },
                        { label: "Occupation", value: student.fatherOccupation },
                      ]}
                    />
                    <ContactCard
                      title="Mother / guardian 2"
                      name={student.motherName}
                      details={[
                        { label: "Phone", value: student.motherPhone },
                        { label: "Occupation", value: student.motherOccupation },
                      ]}
                    />
                    <ContactCard
                      title="Primary guardian"
                      name={student.guardianName}
                      details={[
                        { label: "Relationship", value: student.guardianRelation },
                        { label: "Phone", value: student.guardianPhone },
                        { label: "Email", value: student.guardianEmail },
                        { label: "Occupation", value: student.guardianOccupation },
                        { label: "Address", value: student.guardianAddress },
                      ]}
                    />
                  </div>
                </article>
              ))}
            </div>

            <div className="hidden overflow-x-auto print:block print:overflow-visible">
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
          </>
        )}
      </section>
    </main>
  );
}

function ContactCard({
  title,
  name,
  details,
}: {
  title: string;
  name: string | null;
  details: { label: string; value: string | null }[];
}) {
  const providedDetails = details.filter(
    (detail): detail is { label: string; value: string } => Boolean(detail.value),
  );

  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-violet-700">{title}</p>
      <h4 className="mt-2 break-words text-sm font-semibold text-slate-900">
        {name || "Name not provided"}
      </h4>
      {providedDetails.length > 0 ? (
        <dl className="mt-3 space-y-2.5">
          {providedDetails.map((detail) => (
            <div key={detail.label} className="min-w-0">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{detail.label}</dt>
              <dd className="mt-0.5 break-words text-sm leading-5 text-slate-700">{detail.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-xs text-slate-400">No additional contact details recorded.</p>
      )}
    </section>
  );
}
