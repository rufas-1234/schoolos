import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { db } from "@/db";
import { academicYears, studentCertificates, students, user } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { StudentCertificateDocument } from "./student-certificate-document";

export default async function PrintCertificatePage({
  params,
}: {
  params: Promise<{ certificatePublicId: string }>;
}) {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const { certificatePublicId } = await params;
  const [certificate] = await db
    .select({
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
      eq(studentCertificates.publicId, certificatePublicId),
      eq(studentCertificates.schoolId, context.schoolId),
    ))
    .limit(1);

  if (!certificate) notFound();

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <p className="text-sm text-slate-500">Certificate · {certificate.academicYearName}</p>
          <h1 className="text-xl font-bold text-slate-900">Print student certificate</h1>
        </div>
        <PrintButton
          label="Print certificate"
          targetId={`certificate-${certificatePublicId}`}
          pageOrientation="landscape"
          pageMargin="5mm"
        />
      </div>
      <StudentCertificateDocument
        certificate={{ ...certificate, publicId: certificatePublicId }}
        schoolName={context.schoolName}
        schoolAddress={context.schoolAddress}
        schoolLogoUrl={context.schoolLogoUrl}
      />
    </div>
  );
}
