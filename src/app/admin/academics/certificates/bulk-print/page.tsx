import { and, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PrintButton } from "@/components/print-button";
import { db } from "@/db";
import { academicYears, studentCertificates, students, user } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { StudentCertificateDocument } from "../[certificatePublicId]/print/student-certificate-document";

const certificateIdsSchema = z.array(z.string().uuid()).min(1).max(100);

export default async function BulkPrintCertificatesPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string | string[] }>;
}) {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const { ids: rawIds } = await searchParams;
  if (typeof rawIds !== "string" || rawIds.length > 3699) notFound();

  const parsedIds = certificateIdsSchema.safeParse(rawIds.split(","));
  if (!parsedIds.success || new Set(parsedIds.data).size !== parsedIds.data.length) notFound();

  const certificates = await db
    .select({
      publicId: studentCertificates.publicId,
      certificateNumber: studentCertificates.certificateNumber,
      category: studentCertificates.category,
      title: studentCertificates.title,
      achievement: studentCertificates.achievement,
      issuedAt: studentCertificates.issuedAt,
      academicYearName: academicYears.name,
      firstName: students.firstName,
      lastName: students.lastName,
      admissionNumber: students.admissionNumber,
      issuerName: user.name,
    })
    .from(studentCertificates)
    .innerJoin(students, and(
      eq(students.id, studentCertificates.studentId),
      eq(students.schoolId, context.schoolId),
    ))
    .innerJoin(academicYears, and(
      eq(academicYears.id, studentCertificates.academicYearId),
      eq(academicYears.schoolId, context.schoolId),
    ))
    .innerJoin(user, eq(user.id, studentCertificates.issuedBy))
    .where(and(
      eq(studentCertificates.schoolId, context.schoolId),
      inArray(studentCertificates.publicId, parsedIds.data),
    ));

  const certificatesByPublicId = new Map(certificates.map((certificate) => [certificate.publicId, certificate]));
  const orderedCertificates = parsedIds.data.flatMap((publicId) => {
    const certificate = certificatesByPublicId.get(publicId);
    return certificate ? [certificate] : [];
  });
  if (orderedCertificates.length !== parsedIds.data.length) notFound();

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <p className="text-sm text-slate-500">Student certificate batch</p>
          <h1 className="text-xl font-bold text-slate-900">
            Print {orderedCertificates.length} certificates
          </h1>
        </div>
        <PrintButton
          label="Print all certificates"
          targetId="certificate-batch"
          pageOrientation="landscape"
          pageMargin="5mm"
        />
      </header>
      <div
        id="certificate-batch"
        className="grid gap-4"
        data-print-self-contained-letterhead
      >
        {orderedCertificates.map((certificate, index) => (
          <StudentCertificateDocument
            key={certificate.publicId}
            certificate={certificate}
            schoolName={context.schoolName}
            schoolAddress={context.schoolAddress}
            schoolLogoUrl={context.schoolLogoUrl}
            pageBreakBefore={index > 0}
          />
        ))}
      </div>
    </div>
  );
}
