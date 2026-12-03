"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SearchableSelect } from "@/components/searchable-select";

export type TeacherMarkAssessmentOption = {
  assessmentId: number;
  examId: number;
  examName: string;
  examDate: string;
  className: string;
  sectionNames: string[];
  subjectName: string;
  hasRoster: boolean;
  attendanceComplete: boolean;
};

export function TeacherMarksEntryPicker({
  assessments,
}: {
  assessments: TeacherMarkAssessmentOption[];
}) {
  const router = useRouter();
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<number | null>(null);
  const selectedAssessment = assessments.find((assessment) => assessment.assessmentId === selectedAssessmentId);
  const assessmentOptions = assessments.map((assessment) => ({
    value: String(assessment.assessmentId),
    label: `${assessment.subjectName} · ${assessment.className}${assessment.sectionNames.length ? ` · ${assessment.sectionNames.join(", ")}` : ""} · ${assessment.examName} · ${assessment.examDate}`,
  }));

  return (
    <div>
      {assessments.length ? (
        <>
          <SearchableSelect
            label="Subject / assessment"
            name="teacherMarkAssessment"
            options={assessmentOptions}
            placeholder="Search or choose your subject..."
            onValueChange={(value) => setSelectedAssessmentId(value ? Number(value) : null)}
            inputClassName="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 pr-10 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />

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
