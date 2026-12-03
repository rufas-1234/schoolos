import Image from "next/image";
import type { ExamTeacherSignature } from "@/lib/exam-report-signatures";

export function ReportSignatureStrip({
  signatures,
  teacherSignatures = [],
  reportCard = false,
}: {
  signatures: { role: string; updatedAt: Date }[];
  teacherSignatures?: ExamTeacherSignature[];
  reportCard?: boolean;
}) {
  const headteacher = signatures.find((signature) => signature.role === "headteacher");
  const directorOfStudies = signatures.find((signature) => signature.role === "director_of_studies");
  const classTeacherSignatures = teacherSignatures.filter((signature) => signature.role === "Class teacher");
  if (reportCard) {
    const classTeacher = classTeacherSignatures[0];
    const slots = [
      { key: "headteacher", label: "Headteacher", src: headteacher ? `/api/admin/examinations/signatures/headteacher?v=${headteacher.updatedAt.getTime()}` : null, alt: "Headteacher signature" },
      { key: "class-teacher", label: classTeacher ? `Class Teacher: ${classTeacher.teacherName}` : "Class Teacher", src: classTeacher?.signatureId !== null && classTeacher?.signatureId !== undefined ? `/api/admin/examinations/teacher-signatures/${classTeacher.teacherId}?signatureId=${classTeacher.signatureId}` : null, alt: classTeacher ? `Class teacher ${classTeacher.teacherName} signature` : "Class teacher signature" },
      { key: "director-of-studies", label: "Director of Studies (DOS)", src: directorOfStudies ? `/api/admin/examinations/signatures/director_of_studies?v=${directorOfStudies.updatedAt.getTime()}` : null, alt: "Director of Studies signature" },
    ];
    return <section aria-label="Report signatures" className="report-signature-strip report-signature-strip--report-card grid grid-cols-1 gap-2 pt-2 text-center text-[10px] sm:grid-cols-3 print:grid-cols-3 print:break-inside-avoid">
      {slots.map((slot) => <div key={slot.key} className="report-signature-strip__slot mx-auto flex min-h-0 w-full max-w-[9rem] min-w-0 flex-col justify-end pt-1">
        <div className="report-signature-strip__image mb-1 flex h-7 shrink-0 items-end justify-center">
          {slot.src && <Image src={slot.src} unoptimized width={180} height={56} alt={slot.alt} className="max-h-full max-w-full object-contain" />}
        </div>
        <div className="report-signature-strip__label min-h-0 border-t border-slate-500 pt-1 leading-3">{slot.label}</div>
      </div>)}
    </section>;
  }

  return <section aria-label="Report signatures" className="report-signature-strip flex max-w-full flex-nowrap items-end gap-3 overflow-x-auto overscroll-x-contain pt-4 text-center text-xs print:break-inside-avoid print:overflow-visible">
    <div className="report-signature-strip__slot flex min-h-24 min-w-[9rem] flex-1 basis-0 flex-col justify-end pt-1 print:min-w-0">
      <div className="report-signature-strip__image mb-1 flex h-10 shrink-0 items-end justify-center">
        {headteacher && <Image src={`/api/admin/examinations/signatures/headteacher?v=${headteacher.updatedAt.getTime()}`} unoptimized width={180} height={56}
          alt="Headteacher signature" className="max-h-full max-w-full object-contain" />}
      </div>
      <div className="report-signature-strip__label h-12 overflow-hidden border-t border-slate-500 pt-1 leading-4">Headteacher</div>
    </div>
    {classTeacherSignatures.map((signature) => (
      <div key={`${signature.role}:${signature.teacherId}`} className="report-signature-strip__slot flex min-h-24 min-w-[9rem] flex-1 basis-0 flex-col justify-end pt-1 print:min-w-0">
        <div className="report-signature-strip__image mb-1 flex h-10 shrink-0 items-end justify-center">
          {signature.signatureId !== null && <Image
            src={`/api/admin/examinations/teacher-signatures/${signature.teacherId}?signatureId=${signature.signatureId}`}
            unoptimized width={180} height={56}
            alt={`${signature.role} ${signature.teacherName} signature`}
            className="max-h-full max-w-full object-contain"
          />}
        </div>
        <div className="report-signature-strip__label h-12 overflow-hidden border-t border-slate-500 pt-1 leading-4">
          <span className="line-clamp-2">{signature.role}: {signature.teacherName}</span>
          {signature.jobTitle ? <span className="block truncate text-[10px] leading-3 text-slate-500">{signature.jobTitle}</span> : null}
        </div>
      </div>
    ))}
  </section>;
}
