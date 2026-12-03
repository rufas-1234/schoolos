import Link from "next/link";
import { getExamWorkflowQueueRows, groupExamWorkflowQueueRows } from "../exam-workflow-queue";
import { ReviewSubjectForm } from "../examination-forms";
import { requireSchoolPermission } from "@/lib/access-control";

export const dynamic = "force-dynamic";

export default async function ExaminationApprovalPage({
  searchParams,
}: {
  searchParams: Promise<{ examId?: string | string[] }>;
}) {
  const context = await requireSchoolPermission(["results.enter", "results.publish"]);
  const query = await searchParams;
  const requestedExamId = Array.isArray(query.examId) ? query.examId[0] : query.examId;
  const examId = requestedExamId && /^\d+$/.test(requestedExamId) && Number.isSafeInteger(Number(requestedExamId))
    ? Number(requestedExamId)
    : null;
  const rows = await getExamWorkflowQueueRows(context);
  const visibleRows = examId ? rows.filter((row) => row.examId === examId) : rows;
  const pendingGroups = groupExamWorkflowQueueRows(visibleRows)
    .map((group) => ({
      ...group,
      pendingSubjects: group.subjects.filter((subject) => subject.status === "submitted"),
      approvedCount: group.subjects.filter((subject) => subject.status === "approved").length,
    }))
    .filter((group) => group.pendingSubjects.length > 0);

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header>
        <p className="text-sm font-semibold text-violet-700">{context.schoolName} · Examinations</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Exam approvals</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Review submitted subject marks and approve them for publication. Class teachers only see classes they are appointed to; approval does not publish results.
        </p>
      </header>
      {pendingGroups.length ? (
        <section className="grid gap-4 lg:grid-cols-2" aria-label="Assessments awaiting approval">
          {pendingGroups.map((group) => (
            <article key={group.examClassId} className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                {group.yearName} · {group.className} · {group.examStartDate}
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-950">{group.examName}</h2>
              <p className="mt-1 text-sm text-slate-600">
                {group.pendingSubjects.length} subject{group.pendingSubjects.length === 1 ? "" : "s"} awaiting approval · {group.approvedCount} of {group.subjects.length} already approved
              </p>
              <div className="mt-4 space-y-4">
                {group.pendingSubjects.map((subject) => (
                  <section key={subject.id} className="rounded-xl border border-slate-200 p-4">
                    <h3 className="font-semibold text-slate-900">{subject.name}</h3>
                    <ReviewSubjectForm
                      examSubjectId={subject.id}
                      examName={group.examName}
                      className={group.className}
                      subjectName={subject.name}
                    />
                  </section>
                ))}
              </div>
              <Link
                href={`/admin/examinations/${group.examId}?classLevelId=${group.classLevelId}&pageSize=100#assessments`}
                className="mt-4 inline-flex min-h-10 items-center font-semibold text-violet-700 hover:text-violet-900"
              >
                Review full class assessment →
              </Link>
            </article>
          ))}
        </section>
      ) : (
        <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          No submitted assessments are waiting for your approval.
        </p>
      )}
    </main>
  );
}
