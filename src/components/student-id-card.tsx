import Image from "next/image";
import styles from "@/components/student-id-card.module.css";
import { StudentIdBarcode } from "@/components/student-id-barcode";

export type StudentIdCardRecord = {
  id: number;
  publicId: string;
  name: string;
  admissionNumber: string | null;
  rollNumber?: string | null;
  className: string | null;
  yearName: string | null;
  photoUrl: string | null;
};

type Props = {
  record: StudentIdCardRecord;
  schoolName: string;
  schoolLogo: string | null;
  schoolPhone: string | null;
  schoolAddress: string | null;
};

export function StudentIdCard({ record, schoolName, schoolLogo, schoolPhone, schoolAddress }: Props) {
  return (
    <div className={styles.idCard}>
      <div className={styles.cardBorder}>
        <div className={styles.cardTopArt} aria-hidden="true" />
        <header className={styles.cardHeader}>
          <div className={styles.schoolCopy}>
            <h2 className={styles.schoolTitle}>{schoolName}</h2>
            {schoolAddress && <p className={styles.schoolSubtitle}>{schoolAddress}</p>}
            {schoolPhone && <p className={styles.schoolPhone}>{schoolPhone}</p>}
          </div>
          <div className={styles.yearBlock}>
            {record.yearName && <span className={styles.yearTag}>{record.yearName}</span>}
          </div>
        </header>

        <main className={styles.cardBody}>
          <div className={styles.studentPortrait}>
            {record.photoUrl && <Image src={record.photoUrl} alt={`${record.name} portrait`} fill loading="lazy" fetchPriority="low" decoding="async" unoptimized sizes="130px" />}
          </div>
          <div className={styles.studentInfo}>
            <h3 className={styles.studentName}>{record.name}</h3>
            <div className={styles.studentIdBlock}>
              <span className={styles.detailLabel}>Student ID #</span>
              <strong className={styles.admissionNumber}>{record.admissionNumber ?? "Not assigned"}</strong>
            </div>
            <div className={styles.classBlock}>
              <span className={styles.detailLabel}>Year</span>
              <strong className={styles.classValue}>{record.className ?? "—"}</strong>
            </div>
          </div>
          <div className={styles.logoFrame} aria-label={`${schoolName} logo`}>
            {schoolLogo && <Image src={schoolLogo} alt={`${schoolName} logo`} fill unoptimized sizes="100px" />}
          </div>
        </main>

        <div className={styles.bottomRibbon} aria-hidden="true" />
        {record.admissionNumber && (
          <div className={styles.barcodePlate}>
            <StudentIdBarcode value={record.admissionNumber} />
          </div>
        )}
        <span className={styles.printAttribution}>
          <Image src="/api/platform/branding/logo" alt="" width={16} height={16} unoptimized />
          <span>Powered by Kamlytics SchoolOS</span>
        </span>
      </div>
    </div>
  );
}
