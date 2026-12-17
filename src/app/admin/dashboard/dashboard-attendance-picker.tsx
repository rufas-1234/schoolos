"use client";

import { useActionState, useState } from "react";
import { SearchableSelect } from "@/components/searchable-select";
import { AttendanceWorkspace } from "@/app/admin/academics/attendance-workspace";
import { TeacherClassAttendance } from "@/app/portal/teacher/teacher-class-attendance";
import {
  loadDashboardAttendanceRoster,
  type DashboardAttendanceLoadState,
} from "@/app/admin/academics/attendance-actions";
import type {
  DashboardAttendanceSection,
  DashboardAttendanceStudent,
} from "./dashboard-attendance-data";

export function DashboardAttendancePicker({
  mode,
  sections,
  selectedSectionId,
  attendanceDate,
  schoolName,
  schoolMotto,
  schoolLogoUrl,
  initialRoster,
}: {
  mode: "manager" | "teacher";
  sections: DashboardAttendanceSection[];
  selectedSectionId: string;
  attendanceDate: string;
  schoolName: string;
  schoolMotto: string | null;
  schoolLogoUrl: string | null;
  initialRoster: DashboardAttendanceStudent[];
}) {
  const [state, formAction, pending] = useActionState<DashboardAttendanceLoadState, FormData>(
    loadDashboardAttendanceRoster,
    { selectedSectionId, roster: initialRoster },
  );
  const [requestedSectionId, setRequestedSectionId] = useState(selectedSectionId);
  const loadedSection = state.selectedSectionId === requestedSectionId;

  return (
    <div className="space-y-4">
      <form
        action={formAction}
        className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
      >
        <SearchableSelect
          label="Class and section"
          name="classSectionId"
          options={sections.map((section) => ({
            value: String(section.id),
            label: section.label,
          }))}
          required
          defaultValue={selectedSectionId}
          placeholder="Search assigned classes..."
          disabled={pending}
          onValueChange={setRequestedSectionId}
        />
        <input type="hidden" name="attendanceDate" value={attendanceDate} />
        <button
          type="submit"
          disabled={pending || !requestedSectionId}
          className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Loading register..." : "Load register"}
        </button>
      </form>

      {pending ? (
        <p role="status" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          Loading the selected class register...
        </p>
      ) : state.error && loadedSection ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {state.error}
        </p>
      ) : loadedSection ? (
        mode === "manager" ? (
          <AttendanceWorkspace
            key={`${state.selectedSectionId}:${attendanceDate}`}
            sections={sections}
            schoolName={schoolName}
            schoolMotto={schoolMotto}
            schoolLogoUrl={schoolLogoUrl}
            selectedSectionId={state.selectedSectionId}
            attendanceDate={attendanceDate}
            roster={state.roster.map((student) => ({
              studentId: student.studentId,
              firstName: student.firstName,
              lastName: student.lastName,
              admissionNumber: student.admissionNumber,
              status: student.status,
              note: student.note,
            }))}
            canManageAttendance
            dashboardMode
          />
        ) : (
          <TeacherClassAttendance
            key={`${state.selectedSectionId}:${attendanceDate}`}
            sections={sections}
            selectedSectionId={state.selectedSectionId}
            attendanceDate={attendanceDate}
            students={state.roster.map((student) => ({
              id: student.studentId,
              enrollmentId: student.enrollmentId,
              firstName: student.firstName,
              lastName: student.lastName,
              admissionNumber: student.admissionNumber,
              rollNumber: student.rollNumber,
              status: student.status,
              note: student.note,
              absencesInLast30Days: 0,
              publishedReports: [],
            }))}
            dashboardMode
          />
        )
      ) : (
        <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          Load a class section to show its attendance register.
        </p>
      )}
    </div>
  );
}
