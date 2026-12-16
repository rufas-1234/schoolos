"use client";

import { useMemo, useState, type ReactNode } from "react";

type AssessmentOption = {
  id: number;
  classLevelId: number;
  className: string;
  subjectName: string;
  examName: string;
  attendanceComplete: boolean;
  studentCount: number;
  attendanceRecordedCount: number;
  content: ReactNode;
};

export function DashboardMarksPicker({ options }: { options: AssessmentOption[] }) {
  const classes = useMemo(
    () => [...new Map(options.map((option) => [option.classLevelId, option.className])).entries()],
    [options],
  );
  const [classLevelId, setClassLevelId] = useState(String(classes[0]?.[0] ?? ""));
  const classOptions = options.filter((option) => String(option.classLevelId) === classLevelId);
  const [assessmentId, setAssessmentId] = useState(String(classOptions[0]?.id ?? ""));
  const selectedAssessment = classOptions.find((option) => String(option.id) === assessmentId) ?? classOptions[0];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-sm font-medium text-slate-700">
          Class
          <select
            value={classLevelId}
            onChange={(event) => {
              const nextClassId = event.target.value;
              setClassLevelId(nextClassId);
              const nextAssessment = options.find((option) => String(option.classLevelId) === nextClassId);
              setAssessmentId(String(nextAssessment?.id ?? ""));
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5"
          >
            {classes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm font-medium text-slate-700">
          Exam and subject
          <select
            value={selectedAssessment ? String(selectedAssessment.id) : ""}
            onChange={(event) => setAssessmentId(event.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5"
          >
            {classOptions.map((option) => (
              <option key={option.id} value={option.id}>{option.examName} · {option.subjectName}</option>
            ))}
          </select>
        </label>
      </div>
      {selectedAssessment && (
        <section className="space-y-3" aria-live="polite">
          <div className={`rounded-xl border p-3 text-sm ${selectedAssessment.attendanceComplete ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-950"}`}>
            <p className="font-semibold">{selectedAssessment.attendanceComplete ? "Attendance complete" : "Attendance needed"}</p>
            <p className="mt-1">
              {selectedAssessment.attendanceRecordedCount} of {selectedAssessment.studentCount} attendance records saved.
              {selectedAssessment.attendanceComplete ? " Continue to marks entry below." : " Review saved statuses and fill in any missing ones."}
            </p>
          </div>
          {selectedAssessment.content}
        </section>
      )}
    </div>
  );
}
