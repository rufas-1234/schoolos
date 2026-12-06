import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { db } from "@/db";
import { academicYears, examGradeBands, examGradingScales, examOnlyCandidates, examOnlyMarks, examOnlySubjects, examinations } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { gradeForPercentage, rankScores } from "@/lib/examination-policy";
import { formatCalendarDateLabel } from "@/lib/school-date";
import { ExamOnlyCandidateForm, ExamOnlyMarksForm, ExamOnlySubjectForm, PublishExamOnlyForm } from "../../exam-only-forms";

export const dynamic = "force-dynamic";

export default async function ExamOnlyPage({ params }: { params: Promise<{ examId: string }> }) {
  const context = await requireSchoolPermission(["examinations.create", "results.enter", "results.publish"]);
  const parsedId = Number((await params).examId);
  if (!Number.isSafeInteger(parsedId) || parsedId <= 0) notFound();
  const [exam] = await db.select({ id: examinations.id, name: examinations.name, status: examinations.status,
    startDate: examinations.startDate, endDate: examinations.endDate, entryMode: examinations.entryMode,
    yearName: academicYears.name, scaleId: examGradingScales.id, scaleName: examGradingScales.name })
    .from(examinations)
    .innerJoin(academicYears, and(eq(academicYears.id, examinations.academicYearId), eq(academicYears.schoolId, context.schoolId)))
    .innerJoin(examGradingScales, and(eq(examGradingScales.id, examinations.gradingScaleId), eq(examGradingScales.schoolId, context.schoolId)))
    .where(and(eq(examinations.id, parsedId), eq(examinations.schoolId, context.schoolId), eq(examinations.entryMode, "exam_only"))).limit(1);
  if (!exam) notFound();
  const [candidates, subjects, markRows, gradeRows] = await Promise.all([
    db.select({ id: examOnlyCandidates.id, candidateNumber: examOnlyCandidates.candidateNumber, firstName: examOnlyCandidates.firstName,
      lastName: examOnlyCandidates.lastName, groupName: examOnlyCandidates.groupName })
      .from(examOnlyCandidates).where(and(eq(examOnlyCandidates.schoolId, context.schoolId), eq(examOnlyCandidates.examinationId, exam.id)))
      .orderBy(asc(examOnlyCandidates.groupName), asc(examOnlyCandidates.candidateNumber)),
    db.select({ id: examOnlySubjects.id, name: examOnlySubjects.name, code: examOnlySubjects.code, maxMarks: examOnlySubjects.maxMarks,
      weight: examOnlySubjects.weight, sortOrder: examOnlySubjects.sortOrder })
      .from(examOnlySubjects).where(and(eq(examOnlySubjects.schoolId, context.schoolId), eq(examOnlySubjects.examinationId, exam.id)))
      .orderBy(asc(examOnlySubjects.sortOrder), asc(examOnlySubjects.name)),
    db.select({ candidateId: examOnlyMarks.candidateId, subjectId: examOnlyMarks.subjectId, marks: examOnlyMarks.marks,
      resultCode: examOnlyMarks.resultCode, remark: examOnlyMarks.remark })
      .from(examOnlyMarks).where(and(eq(examOnlyMarks.schoolId, context.schoolId), eq(examOnlyMarks.examinationId, exam.id))),
    db.select({ minPercent: examGradeBands.minPercent, maxPercent: examGradeBands.maxPercent, grade: examGradeBands.grade,
      description: examGradeBands.description, performanceRemark: examGradeBands.performanceRemark })
      .from(examGradeBands).where(eq(examGradeBands.gradingScaleId, exam.scaleId)),
  ]);
  const gradeBands = gradeRows.map((band) => ({ ...band, minPercent: Number(band.minPercent), maxPercent: Number(band.maxPercent) }));
  const marksByCandidateSubject = new Map(markRows.map((row) => [`${row.candidateId}:${row.subjectId}`, row]));
  const permissions = context.grantedPermissions;
  const canEditSetup = exam.status === "open" && permissions.includes("examinations.create");
  const canEnterMarks = exam.status === "open" && permissions.includes("results.enter");
  const reportCandidates = candidates.map((candidate) => {
    const perSubject = subjects.map((subject) => marksByCandidateSubject.get(`${candidate.id}:${subject.id}`));
    const total = perSubject.reduce((sum, row) => sum + (row?.marks ? Number(row.marks) : 0), 0);
    const maximum = perSubject.reduce((sum, _row, index) => sum + Number(subjects[index].maxMarks), 0);
    const complete = subjects.length > 0 && perSubject.every((row) => row?.marks !== null && row?.marks !== undefined);
    const weightSum = subjects.reduce((sum, subject) => sum + Number(subject.weight), 0);
    const weighted = complete && weightSum > 0
      ? subjects.reduce((sum, subject, index) => sum + (Number(perSubject[index]?.marks) / Number(subject.maxMarks)) * Number(subject.weight), 0) / weightSum * 100
      : null;
    return { ...candidate, fullName: `${candidate.firstName} ${candidate.lastName}`, total, maximum,
      percentage: weighted, grade: weighted === null ? null : gradeForPercentage(weighted, gradeBands)?.grade ?? null };
  });
  const ranks = rankScores(reportCandidates.filter((candidate) => candidate.percentage !== null)
    .map((candidate) => ({ id: candidate.id, score: candidate.percentage! })));

  return <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><Link href="/admin/examinations?section=setup" className="text-sm text-violet-700 hover:underline">← Examinations</Link>
        <h1 className="mt-2 text-2xl font-bold">{exam.name}</h1>
        <p className="mt-1 text-sm text-slate-600">Exam-only candidates · {exam.yearName} · {formatCalendarDateLabel(exam.startDate)} to {formatCalendarDateLabel(exam.endDate)} · {exam.status}</p></div>
      <PrintButton label="Print results / Save PDF" targetId="exam-only-report" pageOrientation="landscape" orientationSelector />
    </div>

    {(canEditSetup || canEnterMarks) && <div className="grid gap-6 xl:grid-cols-2">
      {canEditSetup && <section className="space-y-3"><div><h2 className="text-lg font-semibold">Add candidate</h2><p className="text-sm text-slate-600">These exam records do not create student accounts, enrolments, or fee records.</p></div><ExamOnlyCandidateForm examId={exam.id} /></section>}
      {canEditSetup && <section className="space-y-3"><div><h2 className="text-lg font-semibold">Set up subjects</h2><p className="text-sm text-slate-600">Set each subject’s maximum score and contribution to the overall percentage.</p></div><ExamOnlySubjectForm examId={exam.id} /></section>}
    </div>}

    <section className="space-y-4">
      <div><h2 className="text-lg font-semibold">Candidate register and results</h2><p className="text-sm text-slate-600">{candidates.length} candidates · {subjects.length} subjects · Grading scale: {exam.scaleName}</p></div>
      {!subjects.length && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Add subjects to begin entering marks and produce the results report.</p>}
      {canEnterMarks && subjects.map((subject) => {
        const values = new Map<number, { marks: string | null; resultCode: string | null; remark: string | null }>();
        for (const candidate of candidates) {
          const row = marksByCandidateSubject.get(`${candidate.id}:${subject.id}`);
          if (row) values.set(candidate.id, { marks: row.marks, resultCode: row.resultCode, remark: row.remark });
        }
        return <details key={subject.id} className="rounded-xl border border-slate-200 bg-white p-4" open={subjects.length === 1}>
          <summary className="cursor-pointer font-semibold">{subject.name}{subject.code ? ` (${subject.code})` : ""} <span className="font-normal text-slate-500">· max {subject.maxMarks} · weight {subject.weight}</span></summary>
          <div className="mt-4"><ExamOnlyMarksForm examId={exam.id} subjectId={subject.id} candidates={candidates.map((candidate) => ({ id: candidate.id,
            candidateNumber: candidate.candidateNumber, name: `${candidate.firstName} ${candidate.lastName}`, groupName: candidate.groupName }))} values={values} /></div>
        </details>;
      })}
      <div id="exam-only-report" className="print-report-content overflow-x-auto rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-4 text-center"><h2 className="text-lg font-bold uppercase">{exam.name} · Results</h2><p>{exam.yearName} · {formatCalendarDateLabel(exam.startDate)} to {formatCalendarDateLabel(exam.endDate)}</p></div>
        <table className="w-full min-w-[800px] border-collapse text-left text-xs sm:text-sm"><thead><tr className="border-b-2 border-black">
          <th className="p-2">Rank</th><th className="p-2">Candidate number</th><th className="p-2">Candidate name</th><th className="p-2">Group</th>
          {subjects.map((subject) => <th key={subject.id} className="p-2 text-center">{subject.name}<span className="block font-normal">/{subject.maxMarks}</span></th>)}
          <th className="p-2 text-center">Total</th><th className="p-2 text-center">Average</th><th className="p-2 text-center">Grade</th>
        </tr></thead><tbody>{reportCandidates.map((candidate) => <tr key={candidate.id} className="border-b border-slate-300">
          <td className="p-2">{ranks.get(candidate.id) ?? "—"}</td><td className="p-2">{candidate.candidateNumber}</td><td className="p-2">{candidate.fullName}</td><td className="p-2">{candidate.groupName}</td>
          {subjects.map((subject) => { const mark = marksByCandidateSubject.get(`${candidate.id}:${subject.id}`); return <td key={subject.id} className="p-2 text-center">{mark?.marks ?? mark?.resultCode ?? "—"}</td>; })}
          <td className="p-2 text-center">{candidate.total.toFixed(2)} / {candidate.maximum.toFixed(2)}</td><td className="p-2 text-center">{candidate.percentage === null ? "—" : `${candidate.percentage.toFixed(1)}%`}</td><td className="p-2 text-center">{candidate.grade ?? "—"}</td>
        </tr>)}{!reportCandidates.length && <tr><td colSpan={subjects.length + 7} className="p-5 text-center text-slate-500">No candidates have been added.</td></tr>}</tbody></table>
        <p className="mt-3 text-xs">Weighted average is calculated from each subject’s maximum marks and configured weight. A grade is shown after marks are entered for every subject.</p>
      </div>
    </section>
    {exam.status === "open" && permissions.includes("results.publish") && <section className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="mb-2 font-semibold">Finalize results</h2><PublishExamOnlyForm examId={exam.id} examName={exam.name} /></section>}
  </main>;
}
