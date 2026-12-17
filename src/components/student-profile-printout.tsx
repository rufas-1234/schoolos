import Image from "next/image";
import { schoolLogoSource } from "@/lib/school-logo";

export type StudentProfilePrintSection = {
  title: string;
  fields: Array<{ label: string; value: string | null | undefined }>;
  includeEmptyFields?: boolean;
};

export function StudentProfilePrintout({
  schoolName,
  schoolMotto,
  schoolLogoUrl,
  schoolAddress,
  schoolPhone,
  schoolEmail,
  studentName,
  admissionNumber,
  photoUrl,
  id,
  sections,
}: {
  schoolName: string;
  schoolMotto?: string | null;
  schoolLogoUrl?: string | null;
  schoolAddress?: string | null;
  schoolPhone?: string | null;
  schoolEmail?: string | null;
  studentName: string;
  admissionNumber: string | null;
  photoUrl?: string | null;
  id?: string;
  sections: StudentProfilePrintSection[];
}) {
  const logoSource = schoolLogoSource(schoolLogoUrl ?? null);
  return (
    <section id={id} data-print-self-contained-letterhead="true" className="student-profile-print-only student-admission-printout" aria-label={`${studentName} student profile printout`}>
      <header className="student-admission-printout-header">
        <div className="student-admission-letterhead">
          {logoSource ? <Image src={logoSource} alt={`${schoolName} logo`} width={82} height={82} unoptimized loading="eager" className="student-admission-school-logo" /> : null}
          <div className="student-admission-school-details">
            <h1 className="student-admission-school-name">{schoolName}</h1>
            {schoolMotto && <p className="student-admission-school-motto">{schoolMotto}</p>}
            {[schoolAddress, [schoolPhone, schoolEmail].filter(Boolean).join(" · ")].filter(Boolean).map((line) => <p key={line}>{line}</p>)}
          </div>
        </div>
        {photoUrl ? <Image src={photoUrl} alt={`${studentName} profile photo`} width={64} height={78} unoptimized loading="eager" className="student-admission-photo" /> : null}
      </header>
      <div className="student-admission-document-title"><h2>STUDENT PROFILE</h2><p>Admission number: {admissionNumber ?? ""}</p></div>
      <h2 className="student-admission-student-name">{studentName}</h2>
      <div className="student-admission-columns">
        {sections.filter((section) => section.includeEmptyFields || section.fields.some((field) => Boolean(field.value?.trim()))).map((section) => (
          <section key={section.title} className="student-admission-section">
            <h2>{section.title}</h2>
            {section.fields.filter((field) => section.includeEmptyFields || Boolean(field.value?.trim())).map((field) => (
              <div key={field.label} className="student-admission-field">
                <span>{field.label}:</span>
                <strong>{field.value?.trim() ?? ""}</strong>
              </div>
            ))}
          </section>
        ))}
      </div>
      <footer className="student-admission-printout-footer">Printed from the {schoolName} student portal.</footer>
    </section>
  );
}
