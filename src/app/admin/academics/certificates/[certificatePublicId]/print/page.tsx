import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import Image from "next/image";
import type { CSSProperties } from "react";
import {
  Award,
  Atom,
  BookOpenCheck,
  CalendarDays,
  Hash,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  Trophy,
  TrendingUp,
  Palette,
  BookMarked,
  Heart,
  type LucideIcon,
} from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { db } from "@/db";
import { academicYears, studentCertificates, students, user } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { schoolLogoSource } from "@/lib/school-logo";
import { resolveStudentCertificateDesign } from "@/lib/student-certificate-categories";
import styles from "./student-certificate.module.css";

const designIcons: Record<string, LucideIcon> = {
  academic: BookOpenCheck,
  subject: Award,
  growth: TrendingUp,
  attendance: CalendarDays,
  leadership: ShieldCheck,
  sports: Trophy,
  arts: Palette,
  service: HeartHandshake,
  participation: Sparkles,
  reading: BookMarked,
  science: Atom,
  citizenship: ShieldCheck,
  completion: Award,
  kindness: Heart,
};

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

  const logo = schoolLogoSource(context.schoolLogoUrl);
  const issueDate = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${certificate.issuedAt}T00:00:00.000Z`));
  const studentName = `${certificate.firstName} ${certificate.lastName}`;
  const design = resolveStudentCertificateDesign(certificate.category);
  const DesignIcon = designIcons[design.icon];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <p className="text-sm text-slate-500">Certificate · {certificate.academicYearName}</p>
          <h1 className="text-xl font-bold text-slate-900">Print student certificate</h1>
        </div>
        <PrintButton
          label="Print certificate"
          targetId="certificate-sheet"
          pageOrientation="landscape"
          pageMargin="5mm"
        />
      </div>

      <article
        id="certificate-sheet"
        className={`student-certificate-document ${styles.certificate}`}
        style={{
          "--certificate-accent": design.accent,
          "--certificate-soft": design.soft,
          "--certificate-wash": design.wash,
        } as CSSProperties}
        data-design={design.design}
        data-print-qr-document
        data-print-self-contained-letterhead
      >
        <div className={styles.paper}>
          <span aria-hidden="true" className={`${styles.frame} ${styles.frameOuter}`} />
          <span aria-hidden="true" className={`${styles.frame} ${styles.frameInner}`} />
          <span aria-hidden="true" className={`${styles.corner} ${styles.cornerTop}`} />
          <span aria-hidden="true" className={`${styles.corner} ${styles.cornerBottom}`} />

          <header className={styles.masthead} data-print-qr-header>
            <div className={styles.schoolIdentity}>
              {logo ? (
                <Image
                  src={logo}
                  alt={`${context.schoolName} logo`}
                  width={72}
                  height={72}
                  unoptimized
                  className={styles.schoolLogo}
                />
              ) : (
                <div aria-hidden="true" className={styles.schoolMonogram}>
                  {context.schoolName.trim().charAt(0).toUpperCase() || "S"}
                </div>
              )}
              <div className={styles.schoolNameBlock}>
                <p className={styles.schoolEyebrow}>Official student recognition</p>
                <h2 className={styles.schoolName}>{context.schoolName}</h2>
                {context.schoolAddress && <p className={styles.schoolAddress}>{context.schoolAddress}</p>}
              </div>
            </div>
          </header>

          <main className={styles.certificateBody}>
            <div className={styles.categoryRibbon}>
              <span>{certificate.category}</span>
            </div>
            <p className={styles.designDescriptor}>{design.descriptor}</p>
            <h1 className={styles.certificateTitle}>{certificate.title}</h1>
            <p className={styles.presentedLabel}>This certificate is proudly presented to</p>
            <p className={styles.studentName}>{studentName}</p>
            <span className={styles.nameRule} aria-hidden="true" />
            {certificate.admissionNumber && (
              <p className={styles.admissionNumber}>Student no. {certificate.admissionNumber}</p>
            )}
            <p className={styles.achievement}>{certificate.achievement}</p>
          </main>

          <footer className={styles.certificateFooter}>
            <div className={`${styles.signatureBlock} ${styles.signatureLeft}`}>
              <span className={styles.signatureLine} aria-hidden="true" />
              <p>{certificate.issuerName}</p>
              <small>Awarding officer</small>
            </div>
            <div className={styles.awardSeal} aria-label={`Awarded for ${certificate.academicYearName}`}>
              <span className={styles.sealIcon}><DesignIcon size={22} strokeWidth={1.6} /></span>
              <strong>{certificate.academicYearName}</strong>
              <small>AWARD</small>
            </div>
            <div className={styles.issueDetails}>
              <p><Hash size={12} aria-hidden="true" />Certificate no. {certificate.certificateNumber}</p>
              <p><CalendarDays size={12} aria-hidden="true" />Issued {issueDate}</p>
            </div>
            <div className={`${styles.signatureBlock} ${styles.signatureRight}`}>
              <span className={styles.signatureLine} aria-hidden="true" />
              <p>Head of school</p>
              <small>Authorized signature</small>
            </div>
          </footer>
        </div>
      </article>
    </div>
  );
}
