"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SearchableSelect } from "@/components/searchable-select";
import {
  getFilteredTeacherMarkAssessments,
  type TeacherMarkAssessmentOption,
  type TeacherMarkAssessmentFilters,
} from "@/lib/teacher-mark-assessment-picker";

export function TeacherMarksEntryPicker({
  assessments,
}: {
  assessments: TeacherMarkAssessmentOption[];
}) {
  const router = useRouter();
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<number | null>(null);
  const [pickerKey, setPickerKey] = useState(0);
  const [filters, setFilters] = useState<TeacherMarkAssessmentFilters>({
    search: "",
    examId: "",
    classLevelId: "",
    sectionId: "",
    sortBy: "exam",
  });
  const filteredAssessments = getFilteredTeacherMarkAssessments(assessments, filters);
  const selectedAssessment = filteredAssessments.find((assessment) => assessment.assessmentId === selectedAssessmentId);
  const examOptions = [...new Map(assessments.map((assessment) => [
    String(assessment.examId),
    `${assessment.examName} · ${assessment.examDate}`,
  ])).entries()].sort((first, second) => first[1].localeCompare(second[1]));
  const classOptions = [...new Map(assessments
    .filter((assessment) => !filters.examId || String(assessment.examId) === filters.examId)
    .map((assessment) => [String(assessment.classLevelId), assessment.className])).entries()]
    .sort((first, second) => first[1].localeCompare(second[1]));
  const sectionOptions = [...new Map(assessments
    .filter((assessment) =>
      (!filters.examId || String(assessment.examId) === filters.examId) &&
      (!filters.classLevelId || String(assessment.classLevelId) === filters.classLevelId),
    )
    .flatMap((assessment) => assessment.sections.map((section) => [
      String(section.id),
      section.name,
    ] as const))).entries()]
    .sort((first, second) => first[1].localeCompare(second[1]));
  const assessmentOptions = filteredAssessments.map((assessment) => ({
    value: String(assessment.assessmentId),
    label: `${assessment.subjectName} · ${assessment.className}${assessment.sections.length ? ` · ${assessment.sections.map((section) => section.name).join(", ")}` : ""} · ${assessment.examName} · ${assessment.examDate}`,
  }));

  function updateFilters(nextFilters: Partial<TeacherMarkAssessmentFilters>) {
    setFilters((current) => ({ ...current, ...nextFilters }));
    setSelectedAssessmentId(null);
    setPickerKey((current) => current + 1);
  }

  return (
    <div>
      {assessments.length ? (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1.5 text-sm font-medium text-slate-700">
              Search
              <input
                type="search"
                value={filters.search}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, search: event.target.value }));
                  if (selectedAssessmentId !== null) {
                    setSelectedAssessmentId(null);
                    setPickerKey((current) => current + 1);
                  }
                }}
                placeholder="Exam, class, section, or subject"
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium text-slate-700">
              Exam
              <select
                value={filters.examId}
                onChange={(event) => updateFilters({
                  examId: event.target.value,
                  classLevelId: "",
                  sectionId: "",
                })}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              >
                <option value="">All exams</option>
                {examOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5 text-sm font-medium text-slate-700">
              Class
              <select
                value={filters.classLevelId}
                onChange={(event) => updateFilters({
                  classLevelId: event.target.value,
                  sectionId: "",
                })}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              >
                <option value="">All classes</option>
                {classOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5 text-sm font-medium text-slate-700">
              Section
              <select
                value={filters.sectionId}
                onChange={(event) => updateFilters({ sectionId: event.target.value })}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              >
                <option value="">All sections</option>
                {sectionOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          </div>
          <label className="mt-3 block max-w-xs space-y-1.5 text-sm font-medium text-slate-700">
            Sort by
            <select
              value={filters.sortBy}
              onChange={(event) => {
                const sortBy = event.target.value;
                if (sortBy !== "exam" && sortBy !== "class" && sortBy !== "section") return;
                setFilters((current) => ({ ...current, sortBy }));
              }}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="exam">Exam</option>
              <option value="class">Class</option>
              <option value="section">Section</option>
            </select>
          </label>
          <p className="mt-3 text-xs text-slate-500" aria-live="polite">
            Showing {filteredAssessments.length} of {assessments.length} assessments.
          </p>
          <SearchableSelect
            key={pickerKey}
            label="Subject / assessment"
            name="teacherMarkAssessment"
            options={assessmentOptions}
            placeholder="Search or choose your subject..."
            onValueChange={(value) => setSelectedAssessmentId(value ? Number(value) : null)}
            inputClassName="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 pr-10 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
          {filteredAssessments.length === 0 && (
            <p className="mt-2 text-sm text-slate-600">No assessments match these search and filter options.</p>
          )}

          <button
            type="button"
            disabled={!selectedAssessment?.hasRoster}
            onClick={() => {
              if (!selectedAssessment?.hasRoster) return;
              const nextRoute = selectedAssessment.attendanceComplete
                ? "subjects"
                : "attendance";
              router.push(`/admin/examinations/${selectedAssessment.examId}/${nextRoute}/${selectedAssessment.assessmentId}`);
            }}
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {selectedAssessment && !selectedAssessment.hasRoster
              ? "No student roster"
              : selectedAssessment && !selectedAssessment.attendanceComplete
                ? "Take attendance"
                : "Add marks"}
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
