import { asc, eq } from "drizzle-orm";
import { AdminDataTable } from "@/components/admin-data-table";
import { db } from "@/db";
import { students } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";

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

  const records = await db.select({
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
      .where(eq(students.schoolId, context.schoolId))
      .orderBy(asc(students.lastName), asc(students.firstName), asc(students.admissionNumber));

  return (
    <div className="space-y-8">
      <div className="print:hidden flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Parents &amp; guardians
          </h1>
        </div>
      </div>

      <AdminDataTable
        title="Parents and guardians directory"
        printButtonLabel="Print / Save PDF"
        printPageOrientation="landscape"
        columns={[
          { key: "admissionNumber", label: "Admission No" },
          { key: "studentName", label: "Student" },
          { key: "fatherContact", label: "Father / guardian 1" },
          { key: "motherContact", label: "Mother / guardian 2" },
          { key: "primaryGuardian", label: "Primary guardian" },
          { key: "guardianEmail", label: "Guardian email" },
          { key: "fatherPhone", label: "Father phone" },
          { key: "fatherOccupation", label: "Father occupation" },
          { key: "motherPhone", label: "Mother phone" },
          { key: "motherOccupation", label: "Mother occupation" },
          { key: "guardianRelation", label: "Guardian relationship" },
          { key: "guardianPhone", label: "Guardian phone" },
          { key: "guardianOccupation", label: "Guardian occupation" },
          { key: "guardianAddress", label: "Guardian address" },
        ]}
        detailsOnlyColumns={[
          "fatherPhone",
          "fatherOccupation",
          "motherPhone",
          "motherOccupation",
          "guardianRelation",
          "guardianPhone",
          "guardianOccupation",
          "guardianAddress",
        ]}
        showRowNumber={false}
        mobileCardView
        fitTableToContainer
        horizontalRecordDetails
        initialQuery={search}
        emptyMessage="No parent or guardian records have been added yet."
        rows={records.map((student) => ({
          id: student.id,
          searchableText: [
            student.firstName,
            student.lastName,
            student.admissionNumber,
            student.fatherName,
            student.fatherPhone,
            student.fatherOccupation,
            student.motherName,
            student.motherPhone,
            student.motherOccupation,
            student.guardianName,
            student.guardianRelation,
            student.guardianEmail,
            student.guardianPhone,
            student.guardianOccupation,
            student.guardianAddress,
          ].filter(Boolean).join(" "),
          clickableColumns: ["studentName"],
          values: {
            admissionNumber: student.admissionNumber ?? "",
            studentName: `${student.firstName} ${student.lastName}`,
            fatherContact: [student.fatherName, student.fatherPhone].filter(Boolean).join(" · "),
            motherContact: [student.motherName, student.motherPhone].filter(Boolean).join(" · "),
            primaryGuardian: [student.guardianName, student.guardianRelation, student.guardianPhone]
              .filter(Boolean)
              .join(" · "),
            guardianEmail: student.guardianEmail ?? "",
            fatherPhone: student.fatherPhone ?? "",
            fatherOccupation: student.fatherOccupation ?? "",
            motherPhone: student.motherPhone ?? "",
            motherOccupation: student.motherOccupation ?? "",
            guardianRelation: student.guardianRelation ?? "",
            guardianPhone: student.guardianPhone ?? "",
            guardianOccupation: student.guardianOccupation ?? "",
            guardianAddress: student.guardianAddress ?? "",
          },
        }))}
      />
    </div>
  );
}
