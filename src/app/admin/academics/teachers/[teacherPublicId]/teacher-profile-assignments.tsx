"use client";

import { useActionState, useState } from "react";
import { AdminDeleteButton } from "@/components/admin-data-table";
import { SearchableSelect } from "@/components/searchable-select";
import {
  assignSubjectTeacherToSection,
  removeSubjectTeacherFromSection,
  updateClassTeacherAssignment,
  updateSubjectTeacher,
} from "../../management-actions";

type ClassTeacherTarget = {
  yearId: number;
  yearName: string;
  classLevelId: number;
  className: string;
  sectionLabels: string[];
  assignedTeacherIds: number[];
  assignedSectionLabels: string[];
};

type TeacherSubject = {
  id: number;
  classLevelId: number;
  label: string;
  teacherId: number | null;
};

type TeacherSection = {
  id: number;
  classLevelId: number;
  label: string;
};

type Props = {
  teacherId: number;
  teacherIsActive: boolean;
  years: { id: number; label: string }[];
  defaultYearId: number | null;
  classTeacherTargets: ClassTeacherTarget[];
  currentClassTeacherAssignments: ClassTeacherTarget[];
  subjects: TeacherSubject[];
  currentSubjectAssignments: { id: number; label: string }[];
  sections: TeacherSection[];
  sectionSubjectAssignments: {
    id: number;
    classSubjectId: number;
    sectionId: number;
    label: string;
  }[];
};

const buttonClass = "inline-flex min-h-10 items-center justify-center rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50";

export function TeacherProfileAssignments({
  teacherId,
  teacherIsActive,
  years,
  defaultYearId,
  classTeacherTargets,
  currentClassTeacherAssignments,
  subjects,
  currentSubjectAssignments,
  sections,
  sectionSubjectAssignments,
}: Props) {
  const [classTeacherState, classTeacherAction, classTeacherPending] = useActionState(
    updateClassTeacherAssignment,
    {},
  );
  const [subjectState, subjectAction, subjectPending] = useActionState(
    updateSubjectTeacher,
    {},
  );
  const [sectionSubjectState, sectionSubjectAction, sectionSubjectPending] = useActionState(
    assignSubjectTeacherToSection,
    {},
  );
  const [selectedYearId, setSelectedYearId] = useState(String(defaultYearId ?? ""));
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [selectedSectionSubjectId, setSelectedSectionSubjectId] = useState("");
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const yearTargets = classTeacherTargets.filter((target) => String(target.yearId) === selectedYearId);
  const selectedSectionSubject = subjects.find(
    (subject) => String(subject.id) === selectedSectionSubjectId,
  );
  const availableSections = selectedSectionSubject
    ? sections.filter((section) => section.classLevelId === selectedSectionSubject.classLevelId)
    : [];
  const sectionAssignmentKeys = new Set(
    sectionSubjectAssignments.map((assignment) =>
      `${assignment.classSubjectId}:${assignment.sectionId}`,
    ),
  );

  return (
    <div className="space-y-6">
      {!teacherIsActive && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          This teacher is inactive. Existing assignments are shown below, but new assignments are disabled.
        </p>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Class teacher assignments</h2>
          <p className="mt-1 text-sm text-slate-600">
            Appoint this teacher for every section of a class in an academic year.
          </p>
        </div>
        <form action={classTeacherAction} className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <input type="hidden" name="teacherId" value={teacherId} />
          <SearchableSelect
            label="Academic year"
            name="academicYearId"
            options={years.map((year) => ({ value: String(year.id), label: year.label }))}
            defaultValue={selectedYearId}
            required
            disabled={!years.length || !teacherIsActive}
            placeholder="Search academic years..."
            onValueChange={(value) => setSelectedYearId(value)}
          />
          <SearchableSelect
            key={selectedYearId}
            label="Class"
            name="classLevelId"
            options={yearTargets.map((target) => {
              const status = target.assignedTeacherIds.includes(teacherId)
                ? " · already assigned"
                : target.assignedTeacherIds.length
                  ? " · another teacher assigned"
                  : "";
              return {
                value: String(target.classLevelId),
                label: `${target.className} · ${target.sectionLabels.length} section(s)${status}`,
              };
            })}
            required
            disabled={!selectedYearId || !yearTargets.length || !teacherIsActive}
            placeholder={!selectedYearId ? "Choose an academic year first" : "Search classes..."}
          />
          <button
            className={buttonClass}
            type="submit"
            disabled={!teacherIsActive || !years.length || !yearTargets.length || classTeacherPending}
          >
            {classTeacherPending ? "Saving..." : "Assign class"}
          </button>
        </form>
        <p className="mt-3 text-xs text-slate-500">
          This applies to every section in the selected class and replaces any current class-teacher appointment.
        </p>
        <ActionFeedback state={classTeacherState} />

        <div className="mt-5 space-y-2">
          <h3 className="text-sm font-semibold text-slate-800">Currently assigned classes</h3>
          {currentClassTeacherAssignments.length ? currentClassTeacherAssignments.map((target) => (
            <article
              key={`${target.yearId}:${target.classLevelId}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">{target.className} · {target.yearName}</p>
                <p className="mt-1 text-xs text-slate-600">
                  {target.assignedSectionLabels.join(", ")}
                  {target.assignedSectionLabels.length !== target.sectionLabels.length
                    ? ` · assigned to ${target.assignedSectionLabels.length} of ${target.sectionLabels.length} sections`
                    : ""}
                </p>
              </div>
              <form action={classTeacherAction}>
                <input type="hidden" name="academicYearId" value={target.yearId} />
                <input type="hidden" name="classLevelId" value={target.classLevelId} />
                <input type="hidden" name="teacherId" value="" />
                <button
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  type="submit"
                  disabled={classTeacherPending}
                >
                  Clear appointment
                </button>
              </form>
            </article>
          )) : (
            <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">No class-teacher appointments yet.</p>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Subject assignments</h2>
          <p className="mt-1 text-sm text-slate-600">
            Assign a class subject across all of its sections. Scheduled teacher conflicts are checked before saving.
          </p>
        </div>
        <form action={subjectAction} className="mt-4 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <input type="hidden" name="teacherId" value={teacherId} />
          <SearchableSelect
            label="Class and subject"
            name="assignmentId"
            options={subjects.map((subject) => ({
              value: String(subject.id),
              label: `${subject.label}${subject.teacherId === teacherId
                ? " · already assigned to this teacher"
                : subject.teacherId !== null ? " · another teacher is assigned" : ""}`,
            }))}
            defaultValue={selectedSubjectId}
            required
            disabled={!subjects.length || !teacherIsActive}
            placeholder="Search class subjects..."
            onValueChange={setSelectedSubjectId}
          />
          <button
            className={buttonClass}
            type="submit"
            disabled={
              !teacherIsActive ||
              !subjects.length ||
              subjectPending ||
              subjects.find((subject) => String(subject.id) === selectedSubjectId)?.teacherId === teacherId
            }
          >
            {subjectPending ? "Saving..." : "Assign subject"}
          </button>
        </form>
        <p className="mt-3 text-xs text-slate-500">
          Assigning a subject already held by another teacher replaces that class-wide assignment.
        </p>
        <ActionFeedback state={subjectState} />

        <div className="mt-5 space-y-2">
          <h3 className="text-sm font-semibold text-slate-800">Currently assigned subjects</h3>
          {currentSubjectAssignments.length ? currentSubjectAssignments.map((assignment) => (
            <article
              key={assignment.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
            >
              <p className="text-sm font-medium text-slate-800">{assignment.label}</p>
              <form action={subjectAction}>
                <input type="hidden" name="assignmentId" value={assignment.id} />
                <input type="hidden" name="teacherId" value="" />
                <button
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  type="submit"
                  disabled={subjectPending}
                >
                  Unassign
                </button>
              </form>
            </article>
          )) : (
            <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">No class-wide subject assignments yet.</p>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Subject assignments by section</h2>
          <p className="mt-1 text-sm text-slate-600">
            Add this teacher to one stream without replacing other teachers assigned to the same subject.
          </p>
        </div>
        <form action={sectionSubjectAction} className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <input type="hidden" name="teacherId" value={teacherId} />
          <SearchableSelect
            label="Class subject"
            name="classSubjectId"
            options={subjects.map((subject) => ({ value: String(subject.id), label: subject.label }))}
            defaultValue={selectedSectionSubjectId}
            required
            disabled={!subjects.length || !teacherIsActive}
            placeholder="Search class subjects..."
            onValueChange={(value) => {
              setSelectedSectionSubjectId(value);
              setSelectedSectionId("");
            }}
          />
          <SearchableSelect
            key={selectedSectionSubjectId}
            label="Class section"
            name="sectionId"
            defaultValue={selectedSectionId}
            options={availableSections.map((section) => {
              const assigned = sectionAssignmentKeys.has(`${selectedSectionSubjectId}:${section.id}`);
              return {
                value: String(section.id),
                label: `${section.label}${assigned ? " · already assigned" : ""}`,
              };
            })}
            required
            disabled={!availableSections.length || !teacherIsActive}
            placeholder={selectedSectionSubject
              ? "Search active-year sections..."
              : "Choose a class subject first"}
            onValueChange={setSelectedSectionId}
          />
          <button
            className={buttonClass}
            type="submit"
            disabled={
              !teacherIsActive ||
              !selectedSectionSubject ||
              !availableSections.length ||
              sectionSubjectPending ||
              !selectedSectionId ||
              sectionAssignmentKeys.has(`${selectedSectionSubjectId}:${selectedSectionId}`)
            }
          >
            {sectionSubjectPending ? "Saving..." : "Assign to section"}
          </button>
        </form>
        <p className="mt-3 text-xs text-slate-500">
          Only sections in active academic years are available. Subject and teacher schedule conflicts are checked before saving.
        </p>
        <ActionFeedback state={sectionSubjectState} />

        <div className="mt-5 space-y-2">
          <h3 className="text-sm font-semibold text-slate-800">Currently assigned sections</h3>
          {sectionSubjectAssignments.length ? sectionSubjectAssignments.map((assignment) => (
            <article
              key={assignment.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
            >
              <p className="text-sm font-medium text-slate-800">{assignment.label}</p>
              <form action={removeSubjectTeacherFromSection}>
                <input type="hidden" name="recordId" value={assignment.id} />
                <AdminDeleteButton
                  label={`Remove ${assignment.label}`}
                  buttonText="Remove"
                  showLabel
                />
              </form>
            </article>
          )) : (
            <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">No section-specific subject assignments yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}

function ActionFeedback({
  state,
}: {
  state: { error?: string; success?: boolean; message?: string };
}) {
  if (state.error) return <p className="mt-3 text-sm text-rose-700" role="alert">{state.error}</p>;
  if (state.success && state.message) {
    return <p className="mt-3 text-sm text-emerald-700" role="status">{state.message}</p>;
  }
  return null;
}
