import Link from "next/link";
import { SearchableSelect } from "@/components/searchable-select";
import { SmartFilterForm } from "@/components/smart-filter-form";
import {
  filterExamWorkflowQueueRows,
  getExamWorkflowQueueRows,
  groupExamWorkflowQueueRows,
  type ExamWorkflowQueueFilters,
} from "../exam-workflow-queue";
import { ReviewSubjectForm } from "../examination-forms";
import { requireSchoolPermission } from "@/lib/access-control";

export const dynamic = "force-dynamic";

type QueryValue = string | string[] | undefined;

function firstValue(value: QueryValue): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function validId(value: string): string {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? value : "";
}

function uniqueOptions(values: Array<{ value: string; label: string }>) {
  const options = new Map<string, string>();
  for (const option of values) options.set(option.value, option.label);
  return [...options].map(([value, label]) => ({ value, label }))
    .sort((left, right) => left.label.localeCompare(right.label, undefined, { numeric: true, sensitivity: "base" }));
}

export default async function ExaminationApprovalPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: QueryValue;
    yearName?: QueryValue;
    examId?: QueryValue;
    classLevelId?: QueryValue;
    subjectId?: QueryValue;
    sort?: QueryValue;
  }>;
}) {
  const context = await requireSchoolPermission(["results.enter", "results.approve"]);
  const query = await searchParams;
  const rows = await getExamWorkflowQueueRows(context);
  const pendingRows = rows.filter((row) => row.subjectStatus === "submitted");
  const requestedSort = firstValue(query.sort);
  const sort = ([
    "date-asc",
    "date-desc",
    "exam-asc",
    "class-asc",
    "subject-asc",
  ] as const).find((value) => value === requestedSort) ?? "date-asc";
  const filters: ExamWorkflowQueueFilters = {
    search: firstValue(query.search).slice(0, 120),
    yearName: firstValue(query.yearName),
    examId: validId(firstValue(query.examId)),
    classLevelId: validId(firstValue(query.classLevelId)),
    subjectId: validId(firstValue(query.subjectId)),
    sort,
  };
  const visibleRows = filterExamWorkflowQueueRows(pendingRows, filters);
  const pendingGroups = groupExamWorkflowQueueRows(visibleRows)
    .map((group) => ({
      ...group,
      pendingSubjects: group.subjects,
      approvedCount: rows.filter((row) => row.examClassId === group.examClassId && row.subjectStatus === "approved").length,
      totalSubjectCount: rows.filter((row) => row.examClassId === group.examClassId).length,
    }))
    .filter((group) => group.pendingSubjects.length > 0);
  const yearOptions = uniqueOptions(pendingRows.map((row) => ({ value: row.yearName, label: row.yearName })));
  const examOptions = uniqueOptions(pendingRows.map((row) => ({ value: String(row.examId), label: row.examName })));
  const classOptions = uniqueOptions(pendingRows.map((row) => ({ value: String(row.classLevelId), label: row.className })));
  const subjectOptions = uniqueOptions(pendingRows.map((row) => ({ value: String(row.examSubjectId), label: row.subjectName })));

  return (
    <main className="w-full space-y-6 p-6">
      <header>
        <p className="text-sm font-semibold text-violet-700">{context.schoolName} · Examinations</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Exam approvals</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Review submitted subject marks and approve them for publication. Class teachers only see classes they are appointed to; approval does not publish results.
        </p>
      </header>
      <SmartFilterForm method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">
          Search exams, classes, or subjects
          <input
            name="search"
            type="search"
            defaultValue={filters.search}
            autoComplete="off"
            placeholder="Type an exam, class, or subject..."
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
          />
          <span className="mt-1 block text-xs font-normal text-slate-500">Results update as you type.</span>
        </label>
        <SearchableSelect
          label="Academic year"
          name="yearName"
          options={yearOptions}
          defaultValue={filters.yearName}
          placeholder="Search years..."
          autoSubmit
        />
        <SearchableSelect
          label="Exam"
          name="examId"
          options={examOptions}
          defaultValue={filters.examId}
          placeholder="Search exams..."
          autoSubmit
        />
        <SearchableSelect
          label="Class"
          name="classLevelId"
          options={classOptions}
          defaultValue={filters.classLevelId}
          placeholder="Search classes..."
          autoSubmit
        />
        <SearchableSelect
          label="Subject"
          name="subjectId"
          options={subjectOptions}
          defaultValue={filters.subjectId}
          placeholder="Search subjects..."
          autoSubmit
        />
        <SearchableSelect
          label="Sort queue"
          name="sort"
          options={[
            { value: "date-asc", label: "Exam date: oldest first" },
            { value: "date-desc", label: "Exam date: newest first" },
            { value: "exam-asc", label: "Exam name: A–Z" },
            { value: "class-asc", label: "Class: A–Z" },
            { value: "subject-asc", label: "Subject: A–Z" },
          ]}
          defaultValue={filters.sort}
          placeholder="Choose sorting..."
          autoSubmit
        />
        <Link href="/admin/examinations/approval" className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
          Clear filters
        </Link>
      </SmartFilterForm>
      {pendingGroups.length ? (
        <section className="grid gap-4 lg:grid-cols-2" aria-label="Assessments awaiting approval">
          {pendingGroups.map((group) => (
            <article key={group.examClassId} className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                {group.yearName} · {group.className} · {group.examStartDate}
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-950">{group.examName}</h2>
              <p className="mt-1 text-sm text-slate-600">
                {group.pendingSubjects.length} subject{group.pendingSubjects.length === 1 ? "" : "s"} awaiting approval · {group.approvedCount} of {group.totalSubjectCount} already approved
              </p>
              <div className="mt-4 space-y-4">
                {group.pendingSubjects.map((subject) => (
                  <section key={subject.id} className="rounded-xl border border-slate-200 p-4">
                    <h3 className="font-semibold text-slate-900">{subject.name}</h3>
                    <Link
                      href={`/admin/examinations/${group.examId}/subjects/${subject.id}`}
                      className="mt-1 inline-flex min-h-9 items-center text-sm font-semibold text-violet-700 hover:text-violet-900"
                    >
                      Inspect all students, marks, and attendance →
                    </Link>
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
