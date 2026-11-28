import Image from "next/image";

export type StudentProfilePrintSection = {
  title: string;
  fields: Array<{ label: string; value: string | null | undefined }>;
  includeEmptyFields?: boolean;
};

export function StudentProfilePrintout({
  schoolName,
  studentName,
  admissionNumber,
  photoUrl,
  id,
  sections,
}: {
  schoolName: string;
  studentName: string;
  admissionNumber: string | null;
  photoUrl?: string | null;
  id?: string;
  sections: StudentProfilePrintSection[];
}) {
  return (
    <section id={id} className="student-profile-print-only student-admission-printout" aria-label={`${studentName} student profile printout`}>
      <header className="student-admission-printout-header">
        <div>
          <p className="student-admission-school-name">{schoolName}</p>
          <h1>STUDENT PROFILE</h1>
          <p>Please review the student information below.</p>
          <p className="student-admission-number">Admission number: {admissionNumber ?? ""}</p>
        </div>
        {photoUrl ? <Image src={photoUrl} alt={`${studentName} profile photo`} width={88} height={104} unoptimized className="student-admission-photo" /> : null}
      </header>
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
