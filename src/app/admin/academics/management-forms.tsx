"use client";

import { useActionState, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AdminActionDialog,
  AdminConfirmSubmitButton,
  AdminDeleteButton,
  AdminDataTable,
  AdminRecordDialog,
  type AdminTableFilter,
} from "@/components/admin-data-table";
import { RequiredMark } from "@/components/required-mark";
import { SearchableSelect } from "@/components/searchable-select";
import { deleteClassLevel, type AcademicActionState } from "./actions";
import {
  ActionForm,
  Field,
  SelectField,
  type Option,
} from "./academic-forms";
import {
  createAcademicHoliday,
  createClassRoom,
  createClassRoutine,
  createClassRoutineBlock,
  generateTimetablePreview,
  publishGeneratedTimetable,
  rollbackGeneratedTimetable,
  createSchoolBranch,
  assignSubjectTeacherToSection,
  deleteClassRoom,
  deleteClassRoutine,
  deleteClassRoutineBlock,
  removeSubjectTeacherFromSection,
  placeStudent,
  recordEnrollmentOperation,
  recordEnrollmentOperationsBulk,
  setSchoolBranchStatus,
  setAcademicYearStatus,
  setClassLevelStatus,
  updateSectionAssignment,
  updateClassTeacherAssignment,
  updateSubjectTeacher,
  type TimetableGenerationActionState,
} from "./management-actions";

export function ClassLevelDeleteForm({ classLevelId }: { classLevelId: number }) {
  const [state, formAction, pending] = useActionState<AcademicActionState, FormData>(deleteClassLevel, {});

  return (
    <form action={formAction} className="flex flex-col items-start gap-1">
      <input type="hidden" name="recordId" value={classLevelId} />
      <AdminDeleteButton label="Delete class" disabled={pending} />
      {state.error && <p role="alert" className="max-w-64 text-xs text-rose-700">{state.error}</p>}
      {pending && <span role="status" className="text-xs text-slate-500">Deleting class...</span>}
    </form>
  );
}

export function ClassLevelStatusForm({
  classLevelId,
  status,
}: {
  classLevelId: number;
  status: string;
}) {
  return (
    <ActionForm
      title={status === "active" ? "Archive class" : "Restore class"}
      action={setClassLevelStatus}
      submitLabel={status === "active" ? "Archive class" : "Restore class"}
      confirmation={{
        title: status === "active" ? "Confirm class archive" : "Confirm class restoration",
        message: status === "active"
          ? "Archive this class? It will be unavailable for new placements and fee setup, while existing student history and invoices remain available."
          : "Restore this class so it is available for new placements and fee setup?",
      }}
    >
      <input type="hidden" name="classLevelId" value={classLevelId} />
      <input type="hidden" name="status" value={status === "active" ? "archived" : "active"} />
      <p className="text-sm text-slate-600">
        {status === "active"
          ? "Archiving hides this class from new placements and fee setup, while keeping its sections, student history, and invoices."
          : "Restoring makes this class available for new placements and fee setup again."}
      </p>
    </ActionForm>
  );
}

export function AcademicYearStatusForm({ years }: { years: Option[] }) {
  return (
    <ActionForm
      title="Activate or archive an academic year"
      action={setAcademicYearStatus}
      submitLabel="Save year status"
      confirmation={{
        title: "Confirm academic year status change",
        message: "Apply the selected status to the chosen academic year? This may change its availability for school operations.",
      }}
    >
      <SelectField label="Academic year" name="academicYearId" options={years} />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Action <RequiredMark />
        <select
          name="status"
          required
          defaultValue="active"
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white"
        >
          <option value="active">Set as active year</option>
          <option value="archived">Archive year</option>
        </select>
      </label>
      <p className="text-xs text-slate-500">
        Only one year can be active. Complete years with enrollments before changing or archiving.
      </p>
    </ActionForm>
  );
}

export function SchoolBranchForm({
  record,
}: {
  record?: {
    id: number;
    name: string;
    code: string;
    contactNumber: string | null;
    email: string | null;
    address: string | null;
  };
} = {}) {
  return (
    <ActionForm
      title={record ? "Edit branch" : "Add branch"}
      action={createSchoolBranch}
      submitLabel={record ? "Save changes" : "Add branch"}
      recordId={record?.id}
    >
      <Field label="Branch name" name="name" placeholder="North campus" defaultValue={record?.name} />
      <Field label="Branch code" name="code" placeholder="NORTH" defaultValue={record?.code} />
      <Field label="Contact number (optional)" name="contactNumber" type="tel" required={false} defaultValue={record?.contactNumber} />
      <Field label="Email (optional)" name="email" type="email" required={false} defaultValue={record?.email} />
      <Field label="Address (optional)" name="address" required={false} defaultValue={record?.address} />
    </ActionForm>
  );
}

export function ClassRoomForm({
  branches,
  record,
}: {
  branches: Option[];
  record?: { id: number; branchId: number; roomNumber: string; capacity: number; location: string | null };
}) {
  return (
    <ActionForm
      title={record ? "Edit classroom" : "Add classroom"}
      action={createClassRoom}
      submitLabel={record ? "Save changes" : "Add classroom"}
      recordId={record?.id}
    >
      <SelectField label="Branch" name="branchId" options={branches} defaultValue={record?.branchId} />
      <Field label="Room number / name" name="roomNumber" placeholder="Room 204" defaultValue={record?.roomNumber} />
      <Field label="Student capacity" name="capacity" type="number" defaultValue={record?.capacity} />
      <Field label="Building or location (optional)" name="location" required={false} defaultValue={record?.location} />
    </ActionForm>
  );
}

export function ClassRoutineForm({
  branches,
  sections,
  assignments,
  rooms,
  record,
  defaultSectionId,
  defaultDayOfWeek = 1,
}: {
  branches: Option[];
  sections: (Option & { branchId: number; classLevelId: number })[];
  assignments: (Option & { classLevelId: number })[];
  rooms: (Option & { branchId: number })[];
  defaultSectionId?: number;
  defaultDayOfWeek?: number;
  record?: {
    id: number;
    branchId: number;
    classSectionId: number;
    classSubjectId: number;
    classRoomId: number | null;
    dayOfWeek: number;
    startsAt: string;
    endsAt: string;
  };
}) {
  const [branchId, setBranchId] = useState(String(
    record?.branchId ??
      sections.find((section) => section.id === defaultSectionId)?.branchId ??
      "",
  ));
  const [sectionId, setSectionId] = useState(String(record?.classSectionId ?? defaultSectionId ?? ""));
  const [assignmentId, setAssignmentId] = useState(String(record?.classSubjectId ?? ""));
  const [roomId, setRoomId] = useState(String(record?.classRoomId ?? ""));
  const availableSections = sections.filter((section) => String(section.branchId) === branchId);
  const selectedSection = availableSections.find((section) => String(section.id) === sectionId);
  const availableAssignments = selectedSection
    ? assignments.filter((assignment) => assignment.classLevelId === selectedSection.classLevelId)
    : [];
  const availableRooms = selectedSection
    ? rooms.filter((room) => room.branchId === selectedSection.branchId)
    : [];

  return (
    <ActionForm
      title={record ? "Edit timetable period" : "Add timetable period"}
      action={createClassRoutine}
      submitLabel={record ? "Save changes" : "Add to routine"}
      recordId={record?.id}
    >
      <SearchableSelect
        label="Branch"
        name="branchId"
        options={branches.map((branch) => ({ value: String(branch.id), label: branch.label }))}
        defaultValue={branchId}
        required
        disabled={branches.length === 0}
        placeholder={branches.length === 0 ? "Create a branch first" : "Search branches..."}
        onValueChange={(value) => {
          setBranchId(value);
          setSectionId("");
          setAssignmentId("");
          setRoomId("");
        }}
      />
      <SearchableSelect
        key={branchId}
        label="Class section"
        name="sectionId"
        options={availableSections.map((section) => ({ value: String(section.id), label: section.label }))}
        defaultValue={sectionId}
        required
        disabled={!branchId || availableSections.length === 0}
        placeholder={!branchId ? "Choose a branch first" : "Search sections..."}
        onValueChange={(value) => {
          setSectionId(value);
          setAssignmentId("");
          setRoomId("");
        }}
      />
      <SearchableSelect
        key={`subject-${sectionId}`}
        label="Subject for this class"
        name="classSubjectId"
        options={availableAssignments.map((assignment) => ({ value: String(assignment.id), label: assignment.label }))}
        defaultValue={availableAssignments.some((assignment) => String(assignment.id) === assignmentId) ? assignmentId : ""}
        required
        disabled={availableAssignments.length === 0}
        placeholder={!selectedSection ? "Choose a class section first" : "Search subjects..."}
        onValueChange={setAssignmentId}
      />
      <SearchableSelect
        key={`room-${sectionId}`}
        label="Classroom (optional)"
        name="classRoomId"
        options={[
          { value: "", label: "No room assigned" },
          ...availableRooms.map((room) => ({ value: String(room.id), label: room.label })),
        ]}
        defaultValue={availableRooms.some((room) => String(room.id) === roomId) ? roomId : ""}
        disabled={!selectedSection || availableRooms.length === 0}
        placeholder="Search classrooms..."
        onValueChange={setRoomId}
      />
      <p className="text-xs text-slate-500">
        Choose a branch and section first; only subjects assigned to that class and classrooms at that branch are available.
      </p>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Day <RequiredMark />
        <select
          name="dayOfWeek"
          required
          defaultValue={String(record?.dayOfWeek ?? defaultDayOfWeek)}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white"
        >
          <option value="1">Monday</option>
          <option value="2">Tuesday</option>
          <option value="3">Wednesday</option>
          <option value="4">Thursday</option>
          <option value="5">Friday</option>
          <option value="6">Saturday</option>
          <option value="7">Sunday</option>
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Starts at" name="startsAt" type="time" defaultValue={record?.startsAt} />
        <Field label="Ends at" name="endsAt" type="time" defaultValue={record?.endsAt} />
      </div>
      <p className="text-xs text-slate-500">
        A class, assigned teacher, or room cannot be scheduled for overlapping periods.
      </p>
    </ActionForm>
  );
}

export function ClassRoutineBlockForm({
  branches,
  sections,
  record,
  defaultSectionId,
  defaultDayOfWeek = 1,
}: {
  branches: Option[];
  sections: (Option & { branchId: number; classLevelId: number })[];
  defaultSectionId?: number;
  defaultDayOfWeek?: number;
  record?: {
    id: number;
    branchId: number;
    classSectionId: number;
    blockType: string;
    label: string;
    dayOfWeek: number;
    startsAt: string;
    endsAt: string;
  };
}) {
  const [branchId, setBranchId] = useState(String(
    record?.branchId ??
      sections.find((section) => section.id === defaultSectionId)?.branchId ??
      "",
  ));
  const [sectionId, setSectionId] = useState(String(record?.classSectionId ?? defaultSectionId ?? ""));
  const [blockType, setBlockType] = useState(record?.blockType ?? "break");
  const [label, setLabel] = useState(record?.label ?? "Break");
  const [mealPreset, setMealPreset] = useState("custom");
  const [startsAt, setStartsAt] = useState(record?.startsAt ?? "");
  const [endsAt, setEndsAt] = useState(record?.endsAt ?? "");
  const availableSections = sections.filter((section) => String(section.branchId) === branchId);

  return (
    <ActionForm
      title={record ? "Edit break or free period" : "Add break or free period"}
      action={createClassRoutineBlock}
      submitLabel={record ? "Save changes" : "Add block"}
      recordId={record?.id}
    >
      <SearchableSelect
        label="Branch"
        name="branchId"
        options={branches.map((branch) => ({ value: String(branch.id), label: branch.label }))}
        defaultValue={branchId}
        required
        disabled={branches.length === 0}
        placeholder={branches.length === 0 ? "Create a branch first" : "Search branches..."}
        onValueChange={(value) => {
          setBranchId(value);
          setSectionId("");
        }}
      />
      <SearchableSelect
        key={branchId}
        label="Class section"
        name="sectionId"
        options={availableSections.map((section) => ({ value: String(section.id), label: section.label }))}
        defaultValue={sectionId}
        required
        disabled={!branchId || availableSections.length === 0}
        placeholder={!branchId ? "Choose a branch first" : "Search sections..."}
        onValueChange={setSectionId}
      />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Type <RequiredMark />
        <select
          name="blockType"
          required
          value={blockType}
          onChange={(event) => {
            const nextType = event.target.value;
            setBlockType(nextType);
            setMealPreset("custom");
            if (label === "Break" || label === "Free period") {
              setLabel(nextType === "break" ? "Break" : "Free period");
            }
          }}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white"
        >
          <option value="break">Break</option>
          <option value="free_period">Free period</option>
        </select>
      </label>
      {!record && blockType === "break" && (
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">
          Meal break preset
          <select
            value={mealPreset}
            onChange={(event) => {
              const nextPreset = event.target.value;
              setMealPreset(nextPreset);
              if (nextPreset === "breakfast") {
                setLabel("Breakfast break");
                setStartsAt("10:20");
                setEndsAt("10:50");
              } else if (nextPreset === "lunch") {
                setLabel("Lunch break");
                setStartsAt("12:20");
                setEndsAt("13:00");
              }
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white"
          >
            <option value="custom">Custom break</option>
            <option value="breakfast">Breakfast · 10:20–10:50</option>
            <option value="lunch">Lunch · 12:20–13:00</option>
          </select>
        </label>
      )}
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Label <RequiredMark />
        <input
          name="label"
          required
          maxLength={120}
          value={label}
          onChange={(event) => {
            setLabel(event.target.value);
            setMealPreset("custom");
          }}
          placeholder={blockType === "break" ? "Morning break" : "Free period"}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white"
        />
      </label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Day <RequiredMark />
        <select
          name="dayOfWeek"
          required
          defaultValue={String(record?.dayOfWeek ?? defaultDayOfWeek)}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white"
        >
          <option value="1">Monday</option>
          <option value="2">Tuesday</option>
          <option value="3">Wednesday</option>
          <option value="4">Thursday</option>
          <option value="5">Friday</option>
          <option value="6">Saturday</option>
          <option value="7">Sunday</option>
        </select>
      </label>
      {!record && (
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            name="repeatWeekdays"
            value="true"
            className="mt-0.5 size-4 rounded border-slate-300 text-violet-700 focus:ring-violet-500"
          />
          <span>Repeat Monday–Friday for this section</span>
        </label>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Starts at"
          name="startsAt"
          type="time"
          defaultValue={startsAt}
          onChange={(value) => {
            setStartsAt(value);
            setMealPreset("custom");
          }}
        />
        <Field
          label="Ends at"
          name="endsAt"
          type="time"
          defaultValue={endsAt}
          onChange={(value) => {
            setEndsAt(value);
            setMealPreset("custom");
          }}
        />
      </div>
      <p className="text-xs text-slate-500">
        Breakfast and lunch presets use suggested Koya times; adjust them to your school&apos;s schedule. Add each as a separate fixed block; they cannot overlap lessons or other blocks.
      </p>
    </ActionForm>
  );
}

export function SchoolBranchList({
  branches,
  filters,
  toolbarActions,
  initialQuery = "",
}: {
  branches: {
    id: number;
    publicId: string;
    name: string;
    code: string;
    status: string;
    contactNumber: string | null;
    email: string | null;
    address: string | null;
  }[];
  filters: AdminTableFilter[];
  toolbarActions?: ReactNode;
  initialQuery?: string;
}) {
  return (
    <AdminDataTable
      title="Branches"
      columns={[
        { key: "name", label: "Branch" },
        { key: "code", label: "Code" },
        { key: "contact", label: "Contact number" },
        { key: "email", label: "Email" },
        { key: "address", label: "Address" },
        { key: "status", label: "Status" },
      ]}
      emptyMessage="No branches have been added."
      filters={filters}
      requireSearchCriteria
      initialQuery={initialQuery}
      toolbarActions={toolbarActions}
      rows={branches.map((branch) => ({
        id: branch.id,
        searchableText: `${branch.name} ${branch.code}`,
        values: {
          name: branch.name,
          code: branch.code,
          contact: branch.contactNumber ?? "",
          email: branch.email ?? "",
          address: branch.address ?? "",
          status: branch.status,
        },
        actions: <div className="flex items-center gap-3">
            <AdminRecordDialog title={`Edit ${branch.name}`}>
              <SchoolBranchForm record={branch} />
            </AdminRecordDialog>
            <form action={setSchoolBranchStatus}>
              <input type="hidden" name="branchId" value={branch.id} />
              <input
                type="hidden"
                name="status"
                value={branch.status === "active" ? "inactive" : "active"}
              />
              <AdminConfirmSubmitButton
                label={`${branch.status === "active" ? "Deactivate" : "Activate"} ${branch.name}`}
                buttonText={branch.status === "active" ? "Deactivate" : "Activate"}
                confirmationTitle={branch.status === "active" ? "Confirm branch deactivation" : "Confirm branch activation"}
                confirmationMessage={branch.status === "active"
                  ? `Deactivate ${branch.name}? It will no longer be available for new school records.`
                  : `Reactivate ${branch.name}?`}
                variant={branch.status === "active" ? "danger" : "primary"}
              />
            </form>
          </div>,
      }))}
    />
  );
}

export function ClassRoomList({
  rooms,
  branches,
  filters,
  toolbarActions,
  canDelete,
}: {
  rooms: {
    id: number;
    publicId: string;
    branchId: number;
    branchName: string;
    roomNumber: string;
    capacity: number;
    location: string | null;
  }[];
  branches: Option[];
  filters: AdminTableFilter[];
  toolbarActions?: ReactNode;
  canDelete: boolean;
}) {
  return (
    <AdminDataTable
      title="Classrooms"
      columns={[
        { key: "branch", label: "Branch" },
        { key: "room", label: "Room" },
        { key: "capacity", label: "Capacity" },
        { key: "location", label: "Location" },
      ]}
      emptyMessage="No classrooms have been added."
      filters={filters}
      requireSearchCriteria
      toolbarActions={toolbarActions}
      rows={rooms.map((room) => ({
        id: room.id,
        values: {
          branch: room.branchName,
          branchId: String(room.branchId),
          room: room.roomNumber,
          capacity: String(room.capacity),
          location: room.location ?? "",
        },
        actions: <div className="flex items-center gap-3">
            <AdminRecordDialog title={`Edit room ${room.roomNumber}`}>
              <ClassRoomForm branches={branches} record={room} />
            </AdminRecordDialog>
            {canDelete && (
              <form action={deleteClassRoom}>
                <input type="hidden" name="publicId" value={room.publicId} />
                <AdminDeleteButton label="Delete classroom" />
              </form>
            )}
          </div>,
      }))}
    />
  );
}

export function TimetableGenerationForm({
  sectionId,
  rollbackBatchId,
  rollbackCount,
}: {
  sectionId: number;
  rollbackBatchId: string | null;
  rollbackCount: number;
}) {
  const [generationState, generateAction, generating] =
    useActionState<TimetableGenerationActionState, FormData>(generateTimetablePreview, {});
  const [publishState, publishAction, publishing] =
    useActionState<AcademicActionState, FormData>(publishGeneratedTimetable, {});
  const [rollbackState, rollbackAction, rollingBack] =
    useActionState<AcademicActionState, FormData>(rollbackGeneratedTimetable, {});
  const preview = generationState.preview;
  const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-violet-100 bg-violet-50 p-4 text-sm text-slate-700">
        <p className="font-semibold text-slate-900">Generate a reviewable timetable</p>
        <p className="mt-1">
          Set each subject&apos;s weekly lesson count under Academics → Subjects. Add a “Free period” block
          for every slot available to this section. The generator fills those slots only; existing lessons
          and breaks stay in place.
        </p>
      </div>
      <form action={generateAction} className="space-y-3">
        <input type="hidden" name="sectionId" value={sectionId} />
        {generationState.error && (
          <p role="alert" className="text-sm text-rose-700">{generationState.error}</p>
        )}
        <button
          type="submit"
          disabled={generating}
          className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
        >
          {generating ? "Building preview..." : "Preview generated timetable"}
        </button>
      </form>

      {preview && (
        <section className="space-y-3 rounded-xl border border-slate-200 p-4">
          <div>
            <h3 className="font-semibold text-slate-900">Preview</h3>
            <p className="mt-1 text-sm text-slate-600">
              {preview.entries.length} lesson{preview.entries.length === 1 ? "" : "s"} proposed
            </p>
          </div>
          {preview.searchLimitReached && (
            <p role="status" className="text-sm text-amber-800">
              The search limit was reached before finding a complete timetable. Reduce the scheduling
              scope or adjust the available periods and try again.
            </p>
          )}
          {preview.unplaced.length > 0 && (
            <div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-semibold">The full weekly requirement does not fit yet:</p>
              <ul className="mt-1 list-inside list-disc">
                {preview.unplaced.map((item) => (
                  <li key={item.classSubjectId}>
                    {item.subjectName}: {item.count} lesson{item.count === 1 ? "" : "s"} still unplaced
                  </li>
                ))}
              </ul>
            </div>
          )}
          {preview.entries.length > 0 ? (
            <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto text-sm">
              {preview.entries.map((entry, index) => (
                <li
                  key={`${entry.openSlotId}-${entry.classSubjectId}`}
                  className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2"
                >
                  <span className="font-medium text-slate-800">
                    {entry.subjectName}
                    {entry.doubleGroupKey && (
                      <span className="ml-2 text-xs font-semibold text-violet-700">Double period</span>
                    )}
                  </span>
                  <span className="text-slate-600">
                    {weekdays[entry.dayOfWeek - 1]} · {entry.startsAt}–{entry.endsAt}
                  </span>
                  <span className="sr-only">Proposed lesson {index + 1}</span>
                </li>
              ))}
            </ul>
          ) : preview.complete ? (
            <p role="status" className="text-sm text-slate-600">
              All configured weekly lesson counts are already met; there is nothing to publish.
            </p>
          ) : (
            <p className="text-sm text-slate-600">
              No lessons could be placed. Add available free-period blocks or review teacher conflicts.
            </p>
          )}
          {publishState.error && (
            <p role="alert" className="text-sm text-rose-700">{publishState.error}</p>
          )}
          {publishState.message && (
            <p role="status" className="text-sm text-emerald-700">{publishState.message}</p>
          )}
          {preview.complete && preview.entries.length > 0 && (
            <form action={publishAction} className="space-y-2 border-t border-slate-100 pt-3">
              <input type="hidden" name="sectionId" value={preview.sectionId} />
              <input type="hidden" name="previewToken" value={preview.token} />
              <AdminConfirmSubmitButton
                label="Publish the generated timetable"
                buttonText={publishing ? "Publishing..." : "Publish timetable"}
                confirmationTitle="Publish generated timetable?"
                confirmationMessage={`This will add ${preview.entries.length} generated lessons to the selected section and replace only the free-period blocks used by those lessons. Existing lessons and breaks will remain unchanged.`}
                variant="primary"
                disabled={publishing || publishState.success}
              />
            </form>
          )}
        </section>
      )}

      {rollbackBatchId && (
        <form action={rollbackAction} className="space-y-2 border-t border-slate-200 pt-4">
          <input type="hidden" name="sectionId" value={sectionId} />
          <input type="hidden" name="batchId" value={rollbackBatchId} />
          {rollbackState.error && (
            <p role="alert" className="text-sm text-rose-700">{rollbackState.error}</p>
          )}
          {rollbackState.message && (
            <p role="status" className="text-sm text-emerald-700">{rollbackState.message}</p>
          )}
          <AdminConfirmSubmitButton
            label="Undo the latest generated timetable batch"
            buttonText={rollingBack ? "Undoing..." : `Undo last generated batch (${rollbackCount} lessons)`}
            confirmationTitle="Undo generated lessons?"
            confirmationMessage="This removes only the generated lessons in the latest batch and restores their original free periods. Manually entered lessons are not affected."
            variant="danger"
            disabled={rollingBack || Boolean(rollbackState.success)}
          />
        </form>
      )}
    </div>
  );
}

export function ClassRoutineList({
  branches,
  classes,
  sections,
  assignments,
  rooms,
  routines,
  blocks,
  canDelete,
}: {
  branches: Option[];
  classes: { id: number; branchId: number; label: string }[];
  sections: { id: number; branchId: number; classLevelId: number; label: string }[];
  assignments: (Option & { classLevelId: number })[];
  rooms: (Option & { branchId: number })[];
  routines: {
    id: number;
    publicId: string;
    branchId: number;
    classLevelId: number;
    classSectionId: number;
    classSubjectId: number;
    classRoomId: number | null;
    generationBatchId: string | null;
    doubleGroupId: string | null;
    createdAt: string;
    dayOfWeek: number;
    startsAt: string;
    endsAt: string;
    branchName: string;
    yearName: string;
    sectionName: string;
    className: string;
    subjectName: string;
    teacherName: string;
    roomNumber: string;
  }[];
  blocks: {
    id: number;
    publicId: string;
    branchId: number;
    classLevelId: number;
    classSectionId: number;
    blockType: string;
    label: string;
    dayOfWeek: number;
    startsAt: string;
    endsAt: string;
    branchName: string;
    yearName: string;
    sectionName: string;
    className: string;
  }[];
  canDelete: boolean;
}) {
  const firstScheduledSection = [...routines, ...blocks].find(
    (routine) =>
      classes.some(
        (classLevel) =>
          classLevel.id === routine.classLevelId &&
          classLevel.branchId === routine.branchId,
      ) &&
      sections.some(
        (section) =>
          section.id === routine.classSectionId &&
          section.classLevelId === routine.classLevelId &&
          section.branchId === routine.branchId,
      ),
  );
  const [branchId, setBranchId] = useState(
    firstScheduledSection ? String(firstScheduledSection.branchId) : "",
  );
  const [classLevelId, setClassLevelId] = useState(
    firstScheduledSection ? String(firstScheduledSection.classLevelId) : "",
  );
  const [classSectionId, setClassSectionId] = useState(
    firstScheduledSection ? String(firstScheduledSection.classSectionId) : "",
  );
  const visibleClasses = classes.filter((classLevel) => !branchId || String(classLevel.branchId) === branchId);
  const visibleSections = sections.filter(
    (section) =>
      (!branchId || String(section.branchId) === branchId) &&
      (!classLevelId || String(section.classLevelId) === classLevelId),
  );
  const filteredRoutines = routines.filter(
    (routine) =>
      (!branchId || String(routine.branchId) === branchId) &&
      (!classLevelId || String(routine.classLevelId) === classLevelId) &&
      (!classSectionId || String(routine.classSectionId) === classSectionId),
  );
  const filteredBlocks = blocks.filter(
    (block) =>
      (!branchId || String(block.branchId) === branchId) &&
      (!classLevelId || String(block.classLevelId) === classLevelId) &&
      (!classSectionId || String(block.classSectionId) === classSectionId),
  );
  const selectedSection = visibleSections.find((section) => String(section.id) === classSectionId);
  const selectedRoutines = filteredRoutines
    .filter((routine) => String(routine.classSectionId) === classSectionId)
    .sort((first, second) =>
      first.startsAt.localeCompare(second.startsAt) ||
      first.endsAt.localeCompare(second.endsAt),
    );
  const selectedBlocks = filteredBlocks
    .filter((block) => String(block.classSectionId) === classSectionId)
    .sort((first, second) =>
      first.startsAt.localeCompare(second.startsAt) ||
      first.endsAt.localeCompare(second.endsAt),
    );
  const generatedRoutines = selectedRoutines
    .filter((routine) => routine.generationBatchId)
    .sort((first, second) =>
      second.createdAt.localeCompare(first.createdAt) || second.id - first.id,
    );
  const latestGeneratedBatchId = generatedRoutines[0]?.generationBatchId ?? null;
  const latestGeneratedBatchCount = latestGeneratedBatchId
    ? selectedRoutines.filter((routine) => routine.generationBatchId === latestGeneratedBatchId).length
    : 0;
  const timeSlots = Array.from(
    new Map(
      [...filteredRoutines, ...filteredBlocks].map((routine) => [
        `${routine.startsAt}-${routine.endsAt}`,
        { startsAt: routine.startsAt, endsAt: routine.endsAt },
      ]),
    ).values(),
  ).sort((first, second) => first.startsAt.localeCompare(second.startsAt));
  const weekdays = [
    { value: 1, label: "Monday" },
    { value: 2, label: "Tuesday" },
    { value: 3, label: "Wednesday" },
    { value: 4, label: "Thursday" },
    { value: 5, label: "Friday" },
    { value: 6, label: "Saturday" },
    { value: 7, label: "Sunday" },
  ];
  const criteriaSelected = Boolean(branchId && classLevelId && classSectionId);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-violet-100 bg-violet-50/60 px-4 py-3">
        <p className="text-sm font-semibold text-slate-800">Build the weekly timetable</p>
        <p className="mt-1 text-sm text-slate-600">
          Select a branch, class, and section to view lessons, breaks, and free periods. Empty cells indicate free periods.
        </p>
      </div>
      <div className="print:hidden grid gap-3 sm:grid-cols-3">
        <RoutineFilter
          label="Branch"
          value={branchId}
          options={branches}
          onChange={(value) => {
            setBranchId(value);
            setClassLevelId("");
            setClassSectionId("");
          }}
        />
        <RoutineFilter
          label="Class"
          value={classLevelId}
          options={visibleClasses}
          onChange={(value) => {
            setClassLevelId(value);
            setClassSectionId("");
          }}
        />
        <RoutineFilter
          label="Section"
          value={classSectionId}
          options={visibleSections}
          onChange={setClassSectionId}
        />
      </div>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-900">Weekly timetable</h2>
            <p className="mt-1 text-sm text-slate-500">
              {criteriaSelected && selectedSection
                ? `${selectedSection.label} · ${selectedRoutines.length + selectedBlocks.length} scheduled ${selectedRoutines.length + selectedBlocks.length === 1 ? "period" : "periods"}`
                : "Select a branch, class, and section to open its weekly timetable."}
            </p>
          </div>
          {criteriaSelected && selectedSection && (
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <AdminActionDialog label="Generate timetable" title={`Generate timetable for ${selectedSection.label}`}>
                <TimetableGenerationForm
                  sectionId={selectedSection.id}
                  rollbackBatchId={latestGeneratedBatchId}
                  rollbackCount={latestGeneratedBatchCount}
                />
              </AdminActionDialog>
              <Link
                href={`/admin/academics/routines/print?sectionId=${selectedSection.id}`}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Print timetable
              </Link>
            </div>
          )}
        </div>
        {!criteriaSelected ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            Select a branch, class, and section above to view or create the timetable.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="w-36 border-b border-r border-slate-200 px-4 py-3 font-semibold">
                    Period
                  </th>
                  {weekdays.map((day) => (
                    <th key={day.value} scope="col" className="min-w-40 border-b border-slate-200 px-3 py-2 text-center font-semibold">
                      <span className="block">{day.label}</span>
                      {selectedSection && (
                        <div className="mt-2 flex flex-wrap justify-center gap-1">
                          <AdminActionDialog label="Add lesson" title={`Add ${day.label} lesson`}>
                            <ClassRoutineForm
                              branches={branches}
                              sections={sections}
                              assignments={assignments}
                              rooms={rooms}
                              defaultSectionId={selectedSection.id}
                              defaultDayOfWeek={day.value}
                            />
                          </AdminActionDialog>
                          <AdminActionDialog label="Add break/free" title={`Add ${day.label} break or free period`}>
                            <ClassRoutineBlockForm
                              branches={branches}
                              sections={sections}
                              defaultSectionId={selectedSection.id}
                              defaultDayOfWeek={day.value}
                            />
                          </AdminActionDialog>
                        </div>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {timeSlots.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-12 text-center">
                      <p className="font-medium text-slate-800">No periods scheduled for this section yet.</p>
                      <p className="mt-1 text-sm text-slate-500">
                        Add a lesson, break, or free period using the controls above.
                      </p>
                    </td>
                  </tr>
                ) : (
                  timeSlots.map((slot) => (
                    <tr key={`${slot.startsAt}-${slot.endsAt}`} className="align-top">
                      <th scope="row" className="whitespace-nowrap border-r border-slate-200 bg-slate-50/70 px-4 py-4 font-semibold text-slate-700">
                        <span className="block text-xs font-medium uppercase tracking-wide text-slate-400">Time</span>
                        <span className="mt-1 block">{slot.startsAt}–{slot.endsAt}</span>
                      </th>
                      {weekdays.map((day) => {
                        const routine = selectedRoutines.find(
                          (entry) =>
                            entry.dayOfWeek === day.value &&
                            entry.startsAt === slot.startsAt &&
                            entry.endsAt === slot.endsAt,
                        );
                        const block = selectedBlocks.find(
                          (entry) =>
                            entry.dayOfWeek === day.value &&
                            entry.startsAt === slot.startsAt &&
                            entry.endsAt === slot.endsAt,
                        );

                        return (
                          <td key={day.value} className="border-l border-slate-100 p-2">
                            {routine ? (
                              <div className="min-h-28 rounded-xl border border-violet-100 bg-violet-50/60 p-3">
                                <p className="font-semibold text-violet-950">{routine.subjectName}</p>
                                {routine.doubleGroupId && (
                                  <p className="mt-1 text-xs font-semibold text-violet-700">Double period · paired</p>
                                )}
                                <p className="mt-1 text-xs text-slate-600">{routine.teacherName}</p>
                                <p className="mt-1 text-xs text-slate-500">
                                  {routine.roomNumber ? `Room ${routine.roomNumber}` : "No room assigned"}
                                </p>
                                {routine.doubleGroupId ? (
                                  <p className="mt-3 text-xs text-slate-500">
                                    Undo its generated batch to change both periods together.
                                  </p>
                                ) : (
                                  <div className="mt-3 flex items-center gap-2">
                                    <AdminRecordDialog title={`Edit ${routine.subjectName} routine`}>
                                      <ClassRoutineForm
                                        branches={branches}
                                        sections={sections}
                                        assignments={assignments}
                                        rooms={rooms}
                                        record={routine}
                                      />
                                    </AdminRecordDialog>
                                    {canDelete && (
                                    <form action={deleteClassRoutine}>
                                      <input type="hidden" name="publicId" value={routine.publicId} />
                                      <AdminDeleteButton label={`Delete ${routine.subjectName} routine`} />
                                    </form>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : block ? (
                              <div className="min-h-28 rounded-xl border border-amber-200 bg-amber-50 p-3">
                                <p className="font-semibold text-amber-950">
                                  {block.blockType === "break" ? "Break" : "Free period"}
                                </p>
                                <p className="mt-1 text-xs text-amber-900">{block.label}</p>
                                <div className="mt-3 flex items-center gap-2">
                                  <AdminRecordDialog title={`Edit ${block.label}`}>
                                    <ClassRoutineBlockForm
                                      branches={branches}
                                      sections={sections}
                                      record={block}
                                    />
                                  </AdminRecordDialog>
                                  {canDelete && (
                                    <form action={deleteClassRoutineBlock}>
                                      <input type="hidden" name="publicId" value={block.publicId} />
                                      <AdminDeleteButton label={`Delete ${block.label}`} />
                                    </form>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="flex min-h-28 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs font-medium text-slate-400">
                                Free period
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function RoutineFilter({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  const allLabel = label === "Branch" ? "branches" : `${label.toLowerCase()}s`;

  return (
    <SearchableSelect
      label={label}
      name={`${label.toLocaleLowerCase()}Filter`}
      options={[
        { value: "", label: `All ${allLabel}` },
        ...options.map((option) => ({ value: String(option.id), label: option.label })),
      ]}
      defaultValue={value}
      placeholder={`Search ${allLabel}...`}
      onValueChange={onChange}
    />
  );
}

export function AcademicHolidayForm({
  years,
  terms,
  record,
}: {
  years: Option[];
  terms: Option[];
  record?: {
    id: number;
    academicYearId: number;
    academicTermId: number | null;
    name: string;
    startDate: string;
    endDate: string;
  };
}) {
  return (
    <ActionForm
      title={record ? "Edit school holiday" : "Add school holiday"}
      action={createAcademicHoliday}
      submitLabel={record ? "Save changes" : "Add holiday"}
      recordId={record?.id}
    >
      <SelectField label="Academic year" name="academicYearId" options={years} defaultValue={record?.academicYearId} />
      <SelectField
        label="Term (optional)"
        name="academicTermId"
        options={terms}
        required={false}
        allowEmpty
        emptyLabel="Whole year or not term-specific"
        defaultValue={record?.academicTermId}
      />
      <Field label="Holiday or break name" name="name" placeholder="Winter break" defaultValue={record?.name} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Starts" name="startDate" type="date" defaultValue={record?.startDate} />
        <Field label="Ends" name="endDate" type="date" defaultValue={record?.endDate} />
      </div>
    </ActionForm>
  );
}

export function SectionAssignmentForm({
  branches,
  sections,
  record,
}: {
  branches: Option[];
  sections: (Option & { branchId: number })[];
  record?: { sectionId: number; capacity: number | null };
}) {
  const [branchId, setBranchId] = useState(
    String(sections.find((section) => section.id === record?.sectionId)?.branchId ?? ""),
  );
  const [sectionId, setSectionId] = useState(String(record?.sectionId ?? ""));
  const availableSections = sections.filter((section) => String(section.branchId) === branchId);

  return (
    <ActionForm
      title="Set section capacity"
      action={updateSectionAssignment}
      submitLabel="Save capacity"
    >
      <SearchableSelect
        label="Branch"
        name="branchId"
        options={branches.map((branch) => ({ value: String(branch.id), label: branch.label }))}
        defaultValue={branchId}
        required
        disabled={branches.length === 0}
        placeholder={branches.length === 0 ? "Create a branch first" : "Search branches..."}
        onValueChange={(value) => {
          setBranchId(value);
          setSectionId("");
        }}
      />
      <SearchableSelect
        key={branchId}
        label="Class section / stream"
        name="sectionId"
        options={availableSections.map((section) => ({ value: String(section.id), label: section.label }))}
        defaultValue={sectionId}
        required
        disabled={!branchId || availableSections.length === 0}
        placeholder={!branchId ? "Choose a branch first" : "Search class sections..."}
        onValueChange={setSectionId}
      />
      <Field label="Student capacity (leave blank for unlimited)" name="capacity" type="number" required={false} defaultValue={record?.capacity} />
    </ActionForm>
  );
}

export function ClassTeacherAssignmentForm({
  branches,
  years,
  classes,
  teachers,
}: {
  branches: Option[];
  years: Option[];
  classes: (Option & { branchId: number })[];
  teachers: (Option & { branchId: number })[];
}) {
  const [branchId, setBranchId] = useState("");
  const [classLevelId, setClassLevelId] = useState("");
  const availableClasses = classes.filter((item) => String(item.branchId) === branchId);
  const availableTeachers = teachers.filter((item) => String(item.branchId) === branchId);
  return (
    <ActionForm title="Appoint one class teacher across all sections" action={updateClassTeacherAssignment} submitLabel="Save class teacher">
      <SelectField label="Academic year" name="academicYearId" options={years} />
      <SearchableSelect
        label="Branch"
        name="branchId"
        options={branches.map((item) => ({ value: String(item.id), label: item.label }))}
        defaultValue={branchId}
        required
        disabled={!branches.length}
        placeholder={branches.length ? "Search branches..." : "Create a branch first"}
        onValueChange={(value) => { setBranchId(value); setClassLevelId(""); }}
      />
      <SearchableSelect
        key={branchId}
        label="Class"
        name="classLevelId"
        options={availableClasses.map((item) => ({ value: String(item.id), label: item.label }))}
        defaultValue={classLevelId}
        required
        disabled={!branchId || !availableClasses.length}
        placeholder={!branchId ? "Choose a branch first" : "Search classes..."}
        onValueChange={setClassLevelId}
      />
      <SearchableSelect
        key={`class-teacher-${branchId}`}
        label="Class teacher"
        name="teacherId"
        options={[{ value: "", label: "Unassigned" }, ...availableTeachers.map((item) => ({ value: String(item.id), label: item.label }))]}
        defaultValue=""
        disabled={!classLevelId}
        placeholder="Search teachers..."
      />
      <p className="text-xs text-slate-500">This appointment applies to every section in the class for the selected academic year.</p>
    </ActionForm>
  );
}

export function SubjectTeacherForm({
  branches,
  assignments,
  teachers,
  record,
}: {
  branches: Option[];
  assignments: (Option & { branchId: number })[];
  teachers: (Option & { branchId: number })[];
  record?: { assignmentId: number; teacherId: number | null };
}) {
  const [branchId, setBranchId] = useState(
    String(assignments.find((assignment) => assignment.id === record?.assignmentId)?.branchId ?? ""),
  );
  const [assignmentId, setAssignmentId] = useState(String(record?.assignmentId ?? ""));
  const [teacherId, setTeacherId] = useState(String(record?.teacherId ?? ""));
  const availableAssignments = assignments.filter((assignment) => String(assignment.branchId) === branchId);
  const availableTeachers = teachers.filter((teacher) => String(teacher.branchId) === branchId);

  return (
    <ActionForm
      title="Assign a subject teacher"
      action={updateSubjectTeacher}
      submitLabel="Save subject teacher"
    >
      <SearchableSelect
        label="Branch"
        name="branchId"
        options={branches.map((branch) => ({ value: String(branch.id), label: branch.label }))}
        defaultValue={branchId}
        required
        disabled={branches.length === 0}
        placeholder={branches.length === 0 ? "Create a branch first" : "Search branches..."}
        onValueChange={(value) => {
          setBranchId(value);
          setAssignmentId("");
          setTeacherId("");
        }}
      />
      <SearchableSelect
        key={branchId}
        label="Class subject"
        name="assignmentId"
        options={availableAssignments.map((assignment) => ({ value: String(assignment.id), label: assignment.label }))}
        defaultValue={assignmentId}
        required
        disabled={!branchId || availableAssignments.length === 0}
        placeholder={!branchId ? "Choose a branch first" : "Search class subjects..."}
        onValueChange={(value) => {
          setAssignmentId(value);
          setTeacherId("");
        }}
      />
      <SearchableSelect
        key={`teacher-${branchId}-${assignmentId}`}
        label="Teacher"
        name="teacherId"
        options={[
          { value: "", label: "Unassigned" },
          ...availableTeachers.map((teacher) => ({ value: String(teacher.id), label: teacher.label })),
        ]}
        defaultValue={availableTeachers.some((teacher) => String(teacher.id) === teacherId) ? teacherId : ""}
        disabled={!assignmentId || availableTeachers.length === 0}
        placeholder="Search teachers..."
        onValueChange={setTeacherId}
      />
    </ActionForm>
  );
}

export function SectionSubjectTeacherForm({
  branches,
  assignments,
  sections,
  teachers,
  defaultAssignmentId,
  record,
}: {
  branches: Option[];
  assignments: (Option & { branchId: number; classLevelId: number })[];
  sections: (Option & { branchId: number; classLevelId: number })[];
  teachers: (Option & { branchId: number })[];
  defaultAssignmentId?: number;
  record?: {
    id: number;
    assignmentId: number;
    sectionId: number;
    teacherId: number;
  };
}) {
  const initialAssignmentId = record?.assignmentId ?? defaultAssignmentId;
  const [branchId, setBranchId] = useState(
    String(assignments.find((assignment) => assignment.id === initialAssignmentId)?.branchId ?? ""),
  );
  const [assignmentId, setAssignmentId] = useState(String(initialAssignmentId ?? ""));
  const [sectionId, setSectionId] = useState(String(record?.sectionId ?? ""));
  const [teacherId, setTeacherId] = useState(String(record?.teacherId ?? ""));
  const availableAssignments = assignments.filter((assignment) => String(assignment.branchId) === branchId);
  const selectedAssignment = availableAssignments.find((assignment) => String(assignment.id) === assignmentId);
  const availableSections = selectedAssignment
    ? sections.filter((section) => section.classLevelId === selectedAssignment.classLevelId)
    : [];
  const availableTeachers = teachers.filter((teacher) => String(teacher.branchId) === branchId);

  return (
    <ActionForm
      title={record ? "Edit subject teacher for stream" : "Assign subject teacher to stream"}
      action={assignSubjectTeacherToSection}
      submitLabel={record ? "Save stream assignment" : "Assign teacher"}
      recordId={record?.id}
    >
      <SearchableSelect
        label="Branch"
        name="branchId"
        options={branches.map((branch) => ({ value: String(branch.id), label: branch.label }))}
        defaultValue={branchId}
        required
        disabled={branches.length === 0 || Boolean(defaultAssignmentId || record)}
        placeholder={branches.length === 0 ? "Create a branch first" : "Search branches..."}
        onValueChange={(value) => {
          setBranchId(value);
          setAssignmentId("");
          setSectionId("");
          setTeacherId("");
        }}
      />
      <SearchableSelect
        key={branchId}
        label="Class subject"
        name="classSubjectId"
        options={availableAssignments.map((assignment) => ({ value: String(assignment.id), label: assignment.label }))}
        defaultValue={assignmentId}
        required
        disabled={!branchId || Boolean(defaultAssignmentId || record) || availableAssignments.length === 0}
        placeholder={!branchId ? "Choose a branch first" : "Search class subjects..."}
        onValueChange={(value) => {
          setAssignmentId(value);
          setSectionId("");
          setTeacherId("");
        }}
      />
      {(defaultAssignmentId || record) && (
        <input type="hidden" name="classSubjectId" value={assignmentId} />
      )}
      <SearchableSelect
        key={`section-${assignmentId}`}
        label="Stream / section"
        name="sectionId"
        options={availableSections.map((section) => ({ value: String(section.id), label: section.label }))}
        defaultValue={sectionId}
        required
        disabled={!selectedAssignment || Boolean(record) || availableSections.length === 0}
        placeholder={!selectedAssignment ? "Choose a class subject first" : "Search streams..."}
        onValueChange={(value) => {
          setSectionId(value);
          setTeacherId("");
        }}
      />
      {record && <input type="hidden" name="sectionId" value={sectionId} />}
      <SearchableSelect
        key={`section-teacher-${branchId}-${sectionId}`}
        label="Teacher"
        name="teacherId"
        options={availableTeachers.map((teacher) => ({ value: String(teacher.id), label: teacher.label }))}
        defaultValue={teacherId}
        required
        disabled={!sectionId || availableTeachers.length === 0}
        placeholder="Search teachers..."
        onValueChange={setTeacherId}
      />
      <p className="text-xs text-slate-500">
        Assign teachers independently for each stream. You can add more than one teacher to the same subject and stream.
      </p>
    </ActionForm>
  );
}

export function RemoveSectionSubjectTeacherForm({ id, label }: { id: number; label: string }) {
  return (
    <form action={removeSubjectTeacherFromSection}>
      <input type="hidden" name="recordId" value={id} />
      <AdminDeleteButton label={`Remove ${label}`} buttonText="Remove assignment" showLabel />
    </form>
  );
}

export function StudentPlacementForm({
  branches,
  students,
  sections,
  fixedStudentId,
  fixedStudentLabel,
  fixedBranchId,
}: {
  branches: Option[];
  students: Option[];
  sections: (Option & { branchId: number })[];
  fixedStudentId?: number;
  fixedStudentLabel?: string;
  fixedBranchId?: number | null;
}) {
  const [eventType, setEventType] = useState("initial_placement");
  const [branchId, setBranchId] = useState(fixedBranchId ? String(fixedBranchId) : "");
  const [sectionId, setSectionId] = useState("");
  const availableSections = sections.filter((section) => String(section.branchId) === branchId);

  return (
    <ActionForm title="Place a student in a class" action={placeStudent} submitLabel="Place student">
      {fixedStudentId ? (
        <>
          <input type="hidden" name="studentId" value={fixedStudentId} />
          <p className="text-sm text-slate-600">Student: <span className="font-semibold text-slate-900">{fixedStudentLabel}</span></p>
        </>
      ) : (
        <SelectField label="Admitted / active student" name="studentId" options={students} />
      )}
      {!fixedBranchId && (
        <SearchableSelect
          label="Branch"
          name="branchId"
          options={branches.map((branch) => ({ value: String(branch.id), label: branch.label }))}
          defaultValue={branchId}
          required
          disabled={branches.length === 0}
          placeholder={branches.length === 0 ? "Create a branch first" : "Search branches..."}
          onValueChange={(value) => {
            setBranchId(value);
            setSectionId("");
          }}
        />
      )}
      <SearchableSelect
        key={branchId}
        label="Active-year class section"
        name="sectionId"
        options={availableSections.map((section) => ({ value: String(section.id), label: section.label }))}
        defaultValue={sectionId}
        required
        disabled={!branchId || availableSections.length === 0}
        placeholder={!branchId ? "Choose a branch first" : "Search class sections..."}
        onValueChange={setSectionId}
      />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Placement type <RequiredMark />
        <select
          name="eventType"
          required
          defaultValue="initial_placement"
          onChange={(event) => setEventType(event.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white"
        >
          <option value="initial_placement">Initial placement</option>
          <option value="transfer_in">Transfer in from another school</option>
          <option value="in_school_transfer">Move an enrolled student to another class</option>
        </select>
      </label>
      {eventType === "transfer_in" && (
        <Field label="Previous school" name="externalInstitution" required />
      )}
      <Field label="Placement / transfer date" name="eventDate" type="date" />
      <Field
        label="Reason / notes"
        name="reason"
        placeholder={eventType === "in_school_transfer" ? "Reason for class change" : "Admission placement"}
      />
      {eventType !== "in_school_transfer" ? (
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">
          Billing category
          <select
            name="billingCategory"
            required
            defaultValue="day_scholar"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white"
          >
            <option value="day_scholar">Day scholar</option>
            <option value="boarder">Boarder</option>
          </select>
        </label>
      ) : <input type="hidden" name="billingCategory" value="day_scholar" />}
    </ActionForm>
  );
}

export function EnrollmentOperationForm({
  branches,
  enrollments,
  promotionClasses,
  years,
  sections,
  allowBulkSelection = false,
}: {
  branches: Option[];
  enrollments: (Option & { classLevelId?: number })[];
  promotionClasses?: (Option & {
    branchId: number;
    yearId: number;
    yearStartDate: string;
    yearName: string;
  })[];
  years: (Option & { startDate?: string })[];
  sections: (Option & { branchId: number; academicYearId: number })[];
  allowBulkSelection?: boolean;
}) {
  const [operation, setOperation] = useState("promote");
  const needsDestination = operation !== "transfer_out" && operation !== "graduate";
  const [yearId, setYearId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [sourceClassLevelId, setSourceClassLevelId] = useState("");
  const [rosterSearch, setRosterSearch] = useState("");
  const [showStudentList, setShowStudentList] = useState(false);
  const [selectedEnrollmentIds, setSelectedEnrollmentIds] = useState(() => new Set<string>());
  const [state, formAction, pending] = useActionState<AcademicActionState, FormData>(
    allowBulkSelection ? recordEnrollmentOperationsBulk : recordEnrollmentOperation,
    {},
  );
  const selectedClass = promotionClasses?.find((item) => String(item.id) === sourceClassLevelId);
  const classEnrollments = useMemo(() => allowBulkSelection
    ? enrollments.filter((enrollment) => String(enrollment.classLevelId) === sourceClassLevelId)
    : enrollments,
  [allowBulkSelection, enrollments, sourceClassLevelId]);
  const filteredEnrollments = useMemo(() => {
    const query = rosterSearch.trim().toLocaleLowerCase();
    return query
      ? classEnrollments.filter((enrollment) => enrollment.label.toLocaleLowerCase().includes(query))
      : classEnrollments;
  }, [classEnrollments, rosterSearch]);
  const allStudentsSelected = classEnrollments.length > 0 &&
    classEnrollments.every((enrollment) => selectedEnrollmentIds.has(String(enrollment.id)));
  const targetYearOptions = !allowBulkSelection
    ? years
    : operation === "transfer_in_school"
    ? years.filter((year) => String(year.id) === String(selectedClass?.yearId))
    : operation === "promote" || operation === "repeat"
      ? years.filter((year) => (year.startDate ?? "") > (selectedClass?.yearStartDate ?? ""))
        .sort((first, second) => (first.startDate ?? "").localeCompare(second.startDate ?? ""))
        .slice(0, 1)
      : years;
  const targetBranchOptions = (operation === "promote" || operation === "repeat") && selectedClass
    ? branches.filter((branch) => String(branch.id) === String(selectedClass.branchId))
    : branches;
  const availableSections = sections.filter(
    (section) =>
      String(section.academicYearId) === yearId &&
      String(section.branchId) === branchId &&
      (operation !== "promote" && operation !== "repeat" || String(section.branchId) === String(selectedClass?.branchId)),
  );

  return (
    <form action={formAction} className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
      <h2 className="text-base font-semibold leading-6 text-slate-900">Record promotion, repetition, transfer, or graduation</h2>
      <p className="text-xs text-slate-500"><RequiredMark /> Required fields</p>
      {allowBulkSelection ? (
        <fieldset className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-3 sm:p-4">
          <legend className="px-1 text-sm font-medium text-slate-700">Choose a class to process <RequiredMark /></legend>
          <label className="block space-y-1.5 text-sm font-medium text-slate-700">
            Current class <RequiredMark />
            <select
              value={sourceClassLevelId}
              required
              onChange={(event) => {
                const nextClassId = event.target.value;
                const nextClass = promotionClasses?.find((item) => String(item.id) === nextClassId);
                const nextPromotionYear = years
                  .filter((year) => (year.startDate ?? "") > (nextClass?.yearStartDate ?? ""))
                  .sort((first, second) => (first.startDate ?? "").localeCompare(second.startDate ?? ""))[0];
                setSourceClassLevelId(nextClassId);
                const classEnrollmentIds = enrollments
                  .filter((enrollment) => String(enrollment.classLevelId) === nextClassId)
                  .map((enrollment) => String(enrollment.id));
                setSelectedEnrollmentIds(new Set(classEnrollmentIds));
                setYearId(nextPromotionYear ? String(nextPromotionYear.id) : "");
                setBranchId(nextClass ? String(nextClass.branchId) : "");
                setSectionId("");
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-400 focus:bg-white"
            >
              <option value="">Choose a current class</option>
              {(promotionClasses ?? []).map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </label>
          {Array.from(selectedEnrollmentIds, (enrollmentId) => (
            <input key={enrollmentId} type="hidden" name="enrollmentIds" value={enrollmentId} />
          ))}
          <p className="text-xs text-slate-500">
            {selectedClass
              ? `All active students in ${selectedClass.label} start selected. Exclude students who are repeating, transferring, graduating, or otherwise not eligible; record those outcomes separately.`
              : "Choose a current class to load its active students."}
          </p>
          <label className="flex min-w-0 items-start gap-2 text-sm font-semibold leading-5 text-slate-700">
            <input
              type="checkbox"
              checked={allStudentsSelected}
              disabled={!selectedClass}
              onChange={(event) => setSelectedEnrollmentIds(() => {
                return event.target.checked
                  ? new Set(classEnrollments.map((enrollment) => String(enrollment.id)))
                  : new Set<string>();
              })}
              className="size-4 rounded border-slate-300 text-violet-700 focus:ring-violet-500"
            />
            <span>Select all {classEnrollments.length} students in this class</span>
          </label>
          <p aria-live="polite" className="text-xs font-medium text-slate-600">
            {selectedEnrollmentIds.size} of {classEnrollments.length} students selected
          </p>
          <button
            type="button"
            aria-expanded={showStudentList}
            aria-controls="enrollment-student-list"
            disabled={!selectedClass}
            onClick={() => setShowStudentList((shown) => !shown)}
            className="text-sm font-medium text-violet-700 underline decoration-violet-300 underline-offset-4 hover:text-violet-900"
          >
            {showStudentList ? "Hide student list" : "Review or exclude students"}
          </button>
          {showStudentList && (
            <div id="enrollment-student-list" className="space-y-3">
              <input
                type="search"
                value={rosterSearch}
                onChange={(event) => setRosterSearch(event.target.value)}
                placeholder="Search students..."
                aria-label="Search students in the selected class"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-400"
              />
              <div className="max-h-64 min-w-0 space-y-1 overflow-x-hidden overflow-y-auto border-y border-slate-100 py-2">
                {filteredEnrollments.map((enrollment) => (
                  <label key={enrollment.id} className="flex min-w-0 items-start gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      value={enrollment.id}
                      checked={selectedEnrollmentIds.has(String(enrollment.id))}
                      onChange={(event) => setSelectedEnrollmentIds((current) => {
                        const next = new Set(current);
                        if (event.target.checked) next.add(String(enrollment.id));
                        else next.delete(String(enrollment.id));
                        return next;
                      })}
                      className="mt-0.5 size-4 rounded border-slate-300 text-violet-700 focus:ring-violet-500"
                    />
                    <span className="min-w-0 break-words">{enrollment.label}</span>
                  </label>
                ))}
                {filteredEnrollments.length === 0 && (
                  <p className="px-2 py-3 text-sm text-slate-500">No students match this search.</p>
                )}
              </div>
            </div>
          )}
        </fieldset>
      ) : (
        <SelectField label="Current enrollment" name="enrollmentId" options={enrollments} />
      )}
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Operation <RequiredMark />
        <select
          name="operation"
          required
          defaultValue="promote"
          onChange={(event) => {
            const nextOperation = event.target.value;
            setOperation(nextOperation);
            const nextYear = !allowBulkSelection
              ? undefined
              : nextOperation === "transfer_in_school"
              ? selectedClass?.yearId
              : nextOperation === "promote" || nextOperation === "repeat"
                ? years
                  .filter((year) => (year.startDate ?? "") > (selectedClass?.yearStartDate ?? ""))
                  .sort((first, second) => (first.startDate ?? "").localeCompare(second.startDate ?? ""))[0]?.id
                : undefined;
            setYearId(nextYear ? String(nextYear) : "");
            setSectionId("");
          }}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white"
        >
          <option value="promote">Promote this class to the next class in the next academic year</option>
          <option value="repeat">Repeat the same class in a later year</option>
          <option value="transfer_in_school">Transfer to another class or section this year</option>
          <option value="transfer_out">Transfer out to another school</option>
          <option value="graduate">Graduate</option>
        </select>
      </label>
      <SearchableSelect
        key={`destination-year-${selectedClass?.id ?? "single"}-${operation}`}
        label="Destination academic year (not needed for transfer-out / graduation)"
        name="targetYearId"
        options={[
          { value: "", label: needsDestination ? "Choose a destination year" : "No destination year" },
          ...targetYearOptions.map((year) => ({ value: String(year.id), label: year.label })),
        ]}
        required={needsDestination}
        defaultValue={yearId}
        disabled={!needsDestination || !targetYearOptions.length}
        placeholder="Search academic years..."
        onValueChange={(value) => {
          setYearId(value);
          setSectionId("");
        }}
      />
      <SearchableSelect
        key={`destination-branch-${selectedClass?.id ?? "single"}-${operation}`}
        label="Destination branch"
        name="branchId"
        options={[
          { value: "", label: needsDestination ? "Choose a branch" : "No destination branch" },
          ...targetBranchOptions.map((branch) => ({ value: String(branch.id), label: branch.label })),
        ]}
        required={needsDestination}
        defaultValue={branchId}
        disabled={!needsDestination || !branches.length}
        placeholder="Search branches..."
        onValueChange={(value) => {
          setBranchId(value);
          setSectionId("");
        }}
      />
      <SearchableSelect
        key={`destination-section-${yearId}-${branchId}-${needsDestination}`}
        label="Destination class section (choose the next class for promotion)"
        name="targetSectionId"
        options={[
          {
            value: "",
            label: !needsDestination
              ? "No destination section"
              : !yearId || !branchId
                ? "Choose a year and branch first"
                : "No class sections for this year and branch",
          },
          ...availableSections.map((section) => ({ value: String(section.id), label: section.label })),
        ]}
        required={needsDestination}
        defaultValue={sectionId}
        disabled={!needsDestination || !yearId || !branchId || !availableSections.length}
        placeholder="Search class sections..."
        onValueChange={setSectionId}
      />
      <Field
        label="Destination school"
        name="externalInstitution"
        required={operation === "transfer_out"}
      />
      <Field label="Operation date" name="eventDate" type="date" />
      <Field label="Reason / notes" name="reason" placeholder="End-of-year result" />
      <p className="text-xs text-slate-500">
        Same-year transfers allow any class or section. Later-year moves start a new enrollment in a section for that year.
      </p>
      {state.error && <p role="alert" className="text-sm text-rose-600">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-700">{state.message ?? "Saved successfully."}</p>}
      <div className="admin-dialog-form-actions flex justify-end">
        <button type="submit" disabled={pending || (allowBulkSelection && selectedEnrollmentIds.size === 0)}
          className="inline-flex w-full items-center justify-center rounded-xl bg-violet-700 px-4 py-2.5 text-center text-sm font-semibold leading-5 text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:bg-violet-400 sm:w-auto">
          {pending ? "Processing..." : allowBulkSelection ? `Process ${selectedEnrollmentIds.size} selected students` : "Record academic operation"}
        </button>
      </div>
    </form>
  );
}

export function AcademicEventList({
  events,
}: {
  events: {
    id: number;
    student: string;
    type: string;
    date: string;
    fromSection: string;
    toSection: string;
    externalInstitution: string;
    reason: string;
  }[];
}) {
  return (
    <AdminDataTable
      title="Recent student academic history"
      columns={[
        { key: "student", label: "Student" },
        { key: "type", label: "Event" },
        { key: "date", label: "Date" },
        { key: "fromSection", label: "From section" },
        { key: "toSection", label: "To section" },
        { key: "externalInstitution", label: "Other school" },
        { key: "reason", label: "Reason" },
      ]}
      rows={events.map((event) => ({
        id: event.id,
        values: {
          student: event.student,
          type: event.type,
          date: event.date,
          fromSection: event.fromSection,
          toSection: event.toSection,
          externalInstitution: event.externalInstitution,
          reason: event.reason,
        },
      }))}
      filters={[{
        key: "type",
        label: "event type",
        options: uniqueValues(events.map((event) => event.type)),
      }]}
      requireSearchCriteria
      emptyMessage="No placement or progression events yet."
    />
  );
}

export function EnrollmentRecordList({
  enrollments,
  toolbarActions,
  selectedAcademicYear,
}: {
  enrollments: {
    id: number;
    student: string;
    className: string;
    section: string;
    academicYear: string;
    status: string;
    enrolledAt: string;
  }[];
  toolbarActions?: ReactNode;
  selectedAcademicYear?: string;
}) {
  return (
    <AdminDataTable
      title="Enrollment register"
      columns={[
        { key: "student", label: "Student" },
        { key: "className", label: "Class" },
        { key: "section", label: "Section" },
        { key: "academicYear", label: "Academic year" },
        { key: "status", label: "Status" },
        { key: "enrolledAt", label: "Enrolled on" },
      ]}
      rows={enrollments.map((enrollment) => ({
        id: enrollment.id,
        values: {
          student: enrollment.student,
          className: enrollment.className,
          section: enrollment.section,
          academicYear: enrollment.academicYear,
          status: enrollment.status,
          enrolledAt: enrollment.enrolledAt,
          classFilter: enrollment.className,
          yearFilter: enrollment.academicYear,
          statusFilter: enrollment.status,
        },
      }))}
      filters={[
        {
          key: "classFilter",
          label: "class",
          options: uniqueValues(enrollments.map((enrollment) => enrollment.className)),
        },
        {
          key: "yearFilter",
          label: "academic year",
          options: uniqueValues(enrollments.map((enrollment) => enrollment.academicYear)),
        },
        {
          key: "statusFilter",
          label: "status",
          options: uniqueValues(enrollments.map((enrollment) => enrollment.status)),
        },
      ]}
      initialFilters={selectedAcademicYear ? { yearFilter: selectedAcademicYear } : {}}
      requireSearchCriteria
      emptyMessage="No student enrollments yet."
      toolbarActions={toolbarActions}
    />
  );
}

function uniqueValues(values: string[]) {
  return [...new Set(values)]
    .sort((first, second) => first.localeCompare(second))
    .map((value) => ({ value, label: value }));
}
