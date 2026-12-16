"use client";

import { useMemo, useState, type ReactNode } from "react";

type AssessmentOption = {
  id: number;
  classLevelId: number;
  className: string;
  subjectName: string;
  examName: string;
  sectionAttendance: Array<{
    sectionId: number;
    sectionName: string;
    studentCount: number;
    attendanceRecordedCount: number;
    complete: boolean;
  }>;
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
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
            <p className="font-semibold text-slate-900">Attendance by section</p>
            <p className="mt-1 text-slate-700">Each section has its own attendance and marks entry. Saving one section does not change another.</p>
            {selectedAssessment.sectionAttendance.length > 0 && (
              <ul className="mt-2 space-y-1">
                {selectedAssessment.sectionAttendance.map((section) => (
                  <li key={section.sectionId} className="flex flex-wrap justify-between gap-2">
                    <span>Section {section.sectionName}</span>
                    <span className={section.complete ? "font-medium text-emerald-800" : "font-medium text-amber-800"}>
                      {section.studentCount === 0
                        ? "No students taking this subject"
                        : `${section.attendanceRecordedCount}/${section.studentCount} recorded · ${section.complete ? "complete" : "incomplete"}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {selectedAssessment.content}
        </section>
      )}
    </div>
  );
}
