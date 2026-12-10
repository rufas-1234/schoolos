import Image from "next/image";
import type { CSSProperties } from "react";
import {
  Award,
  Atom,
  BookMarked,
  BookOpenCheck,
  CalendarDays,
  Hash,
  Heart,
  HeartHandshake,
  Palette,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from "lucide-react";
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

export type StudentCertificateDocumentRecord = {
  publicId: string;
  certificateNumber: string;
  category: string;
  title: string;
  achievement: string;
  issuedAt: string;
  academicYearName: string;
  firstName: string;
  lastName: string;
  admissionNumber: string | null;
  issuerName: string;
};

export function StudentCertificateDocument({
  certificate,
  schoolName,
  schoolAddress,
  schoolLogoUrl,
  pageBreakBefore = false,
}: {
  certificate: StudentCertificateDocumentRecord;
  schoolName: string;
  schoolAddress: string | null;
  schoolLogoUrl: string | null;
  pageBreakBefore?: boolean;
}) {
  const logo = schoolLogoSource(schoolLogoUrl);
  const issueDate = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${certificate.issuedAt}T00:00:00.000Z`));
  const studentName = `${certificate.firstName} ${certificate.lastName}`;
  const design = resolveStudentCertificateDesign(certificate.category);
  const DesignIcon = designIcons[design.icon];

  return (
    <article
      id={`certificate-${certificate.publicId}`}
      className={`student-certificate-document ${styles.certificate}${pageBreakBefore ? ` ${styles.pageBreakBefore}` : ""}`}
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
                alt={`${schoolName} logo`}
                width={72}
                height={72}
                unoptimized
                className={styles.schoolLogo}
              />
            ) : (
              <div aria-hidden="true" className={styles.schoolMonogram}>
                {schoolName.trim().charAt(0).toUpperCase() || "S"}
              </div>
            )}
            <div className={styles.schoolNameBlock}>
              <p className={styles.schoolEyebrow}>Official student recognition</p>
              <h2 className={styles.schoolName}>{schoolName}</h2>
              {schoolAddress && <p className={styles.schoolAddress}>{schoolAddress}</p>}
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
  );
}
