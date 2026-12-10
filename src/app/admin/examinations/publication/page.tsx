import Link from "next/link";
import { getExamWorkflowQueueRows, groupExamWorkflowQueueRows } from "../exam-workflow-queue";
import { PublishExamClassForm } from "../examination-forms";
import { requireSchoolPermission } from "@/lib/access-control";

export const dynamic = "force-dynamic";

export default async function ExaminationPublicationPage() {
  const context = await requireSchoolPermission("results.publish");
  const classGroups = groupExamWorkflowQueueRows(await getExamWorkflowQueueRows(context));

  return (
    <main className="w-full space-y-6 p-6">
      <header>
        <p className="text-sm font-semibold text-violet-700">{context.schoolName} · Examinations</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Exam publication</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Publish class results only after every subject has been approved. Publication releases the results and locks marks.
        </p>
      </header>
      {classGroups.length ? (
        <section className="grid gap-4 lg:grid-cols-2" aria-label="Class results for publication">
          {classGroups.map((group) => {
            const approvedCount = group.subjects.filter((subject) => subject.status === "approved").length;
            const publishedCount = group.subjects.filter((subject) => subject.status === "published").length;
            const allApproved = group.subjects.length > 0 && approvedCount === group.subjects.length;
            const allPublished = group.subjects.length > 0 && publishedCount === group.subjects.length;
            return (
              <article key={group.examClassId} className="rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                  {group.yearName} · {group.className} · {group.examStartDate}
                </p>
                <h2 className="mt-1 text-lg font-bold text-slate-950">{group.examName}</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {publishedCount} of {group.subjects.length} subjects published · {approvedCount} approved
                </p>
                {allPublished ? (
                  <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
                    Results published — marks are locked.
                  </p>
                ) : allApproved ? (
                  <>
                    <Link
                      href={`/admin/examinations/${group.examId}/reports/${group.examClassId}?preview=publication`}
                      className="mt-4 inline-flex min-h-10 items-center font-semibold text-violet-700 hover:text-violet-900"
                    >
                      Inspect class results before publishing →
                    </Link>
                    <div className="mt-4">
                      <PublishExamClassForm
                        examClassId={group.examClassId}
                        examName={group.examName}
                        className={group.className}
                        disabled={false}
                      />
                    </div>
                  </>
                ) : (
                  <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    Waiting for approval: {approvedCount} of {group.subjects.length} subjects approved.
                    <Link href={`/admin/examinations/approval?examId=${group.examId}`} className="ml-1 font-semibold underline">
                      Open approval queue
                    </Link>
                  </div>
                )}
                <Link
                  href={`/admin/examinations/${group.examId}?classLevelId=${group.classLevelId}&pageSize=100#assessments`}
                  className="mt-4 inline-flex min-h-10 items-center font-semibold text-violet-700 hover:text-violet-900"
                >
                  Review class details →
                </Link>
              </article>
            );
          })}
        </section>
      ) : (
        <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          No open class results are available for publication.
        </p>
      )}
    </main>
  );
}
