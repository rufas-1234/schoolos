"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

export type TeacherMarkAssessmentOption = {
  assessmentId: number;
  examId: number;
  examName: string;
  examDate: string;
  className: string;
  sectionNames: string[];
  subjectName: string;
};

export function TeacherMarksEntryPicker({
  assessments,
}: {
  assessments: TeacherMarkAssessmentOption[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchTerm, setSearchTerm] = useState<string | null>(null);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<number | null>(null);

  const results = useMemo(() => {
    if (searchTerm === null) return [];
    const normalizedSearch = searchTerm.toLocaleLowerCase();
    return assessments.filter((assessment) =>
      `${assessment.examName} ${assessment.examDate} ${assessment.className} ${assessment.sectionNames.join(" ")} ${assessment.subjectName}`
        .toLocaleLowerCase()
        .includes(normalizedSearch),
    );
  }, [assessments, searchTerm]);
  const selectedAssessment = results.find((assessment) => assessment.assessmentId === selectedAssessmentId);

  function searchAssessments(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchTerm(query.trim());
    setSelectedAssessmentId(null);
  }

  return (
    <div>
      {assessments.length ? (
        <>
          <form onSubmit={searchAssessments} role="search" aria-label="Search open assessments" className="mt-4 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="teacher-marks-exam-search" className="sr-only">Search by exam, class, or subject</label>
            <input
              id="teacher-marks-exam-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by exam, class, or subject"
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="submit"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-blue-700 px-4 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Search size={16} aria-hidden="true" />
              Search
            </button>
          </form>

          {searchTerm === null ? (
            <p className="mt-3 text-xs text-slate-500">Search your open assessments to choose where to add marks.</p>
          ) : results.length ? (
            <fieldset className="mt-4 space-y-2">
              <legend className="mb-2 text-sm font-semibold text-slate-800">
                {results.length} {results.length === 1 ? "matching assessment" : "matching assessments"}
              </legend>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {results.map((assessment) => (
                  <label
                    key={assessment.assessmentId}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 transition has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50/60"
                  >
                    <input
                      type="radio"
                      name="teacher-mark-assessment"
                      value={assessment.assessmentId}
                      checked={selectedAssessmentId === assessment.assessmentId}
                      onChange={() => setSelectedAssessmentId(assessment.assessmentId)}
                      className="mt-1 accent-blue-700"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-xs text-slate-500">{assessment.examName} · {assessment.examDate}</span>
                      <span className="mt-1 block truncate text-sm font-semibold text-slate-900">{assessment.subjectName}</span>
                      <span className="mt-0.5 block truncate text-xs text-slate-600">
                        {assessment.className}{assessment.sectionNames.length ? ` · ${assessment.sectionNames.join(", ")}` : ""}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <p className="mt-4 rounded-lg bg-slate-50 px-3 py-3 text-sm text-slate-600">
              No open assessments match “{searchTerm}”. Try another exam, class, or subject.
            </p>
          )}

          <button
            type="button"
            disabled={!selectedAssessment}
            onClick={() => {
              if (!selectedAssessment) return;
              router.push(`/admin/examinations/${selectedAssessment.examId}/subjects/${selectedAssessment.assessmentId}`);
            }}
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            Add marks
          </button>
        </>
      ) : (
        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-3 text-sm text-slate-600">
          No open assessments assigned to you are ready for marks entry.
        </p>
      )}
    </div>
  );
}
