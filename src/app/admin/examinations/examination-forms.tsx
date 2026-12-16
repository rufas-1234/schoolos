"use client";

import { DateInput } from "@/components/ui/date-input";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { AdminConfirmSubmitButton, AdminDeleteButton } from "@/components/admin-data-table";
import { SearchableSelect } from "@/components/searchable-select";
import { RequiredMark } from "@/components/required-mark";
import { PAGE_SIZE_OPTIONS } from "@/components/pagination-utils";
import {
  createExamType,
  createExamination,
  createGradingScale,
  changeExaminationGradingScale,
  deleteExamination,
  publishExamination,
  reopenApprovedExamSubject,
  reviewExamSubject,
  reviewMarkCorrection,
  saveExamMarks,
  saveExamAttendance,
  syncExamMarksRoster,
  savePrincipalRemark,
  submitExamSubject,
  updateGradingScale,
  updateExamination,
  updateExamSubjectSettings,
  type ExaminationActionState,
} from "./actions";
import { GRADING_SCALE_PRESETS } from "@/lib/grading-scale-presets";
import {
  calculateComponentTotal,
  examMarkEntryInputPattern,
  gradePerformanceLabel,
  gradeForPercentage,
  parseExamMarkEntry,
  type GradeBand,
} from "@/lib/examination-policy";
import { filterExamRosterBySection } from "@/lib/exam-section-roster";

function Feedback({ state }: { state: ExaminationActionState }) {
  if (!state.error && !state.success) return null;
  return (
    <p role={state.error ? "alert" : "status"} className={`mt-3 text-sm ${state.error ? "text-rose-700" : "text-emerald-700"}`}>
      {state.error ?? "Saved successfully."}
    </p>
  );
}

function SubmitButton({ children, pending }: { children: string; pending: boolean }) {
  return (
    <button disabled={pending} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
      {pending ? "Saving..." : children}
    </button>
  );
}

export function CreateExaminationForm({
  years,
  terms,
  branches,
  classes,
  gradingScales,
  defaultGradingScaleId,
  today,
  record,
}: {
  years: Array<{ id: number; name: string; status: string; startDate: string; endDate: string }>;
  terms: Array<{ id: number; academicYearId: number; name: string; startDate: string; endDate: string }>;
  branches: Array<{ id: number; name: string }>;
  classes: Array<{ id: number; name: string; branchId: number; branchName: string }>;
  gradingScales: Array<{ id: number; name: string }>;
  defaultGradingScaleId: number | null;
  today: string;
  record?: {
    id: number;
    name: string;
    branchId: number | null;
    entryMode: string;
    examSystem: string;
    startDate: string;
    endDate: string;
    academicYearId: number;
    academicTermId: number | null;
    classNames: string[];
    components: Array<{ title: string; maxMarks: number }>;
  };
}) {
  const formAction = record ? updateExamination : createExamination;
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(formAction, {});
  const defaultYear = years.find((year) => year.status === "active") ?? years[0];
  const initialTerm =
    terms.find((term) => term.academicYearId === defaultYear?.id && term.startDate <= today && term.endDate >= today) ??
    terms.find((term) => term.academicYearId === defaultYear?.id);
  const [academicYearId, setAcademicYearId] = useState(String(record?.academicYearId ?? defaultYear?.id ?? ""));
  const [academicTermId, setAcademicTermId] = useState(String(record?.academicTermId ?? initialTerm?.id ?? ""));
  const [examStartDate, setExamStartDate] = useState(record?.startDate ?? initialTerm?.startDate ?? defaultYear?.startDate ?? "");
  const [examEndDate, setExamEndDate] = useState(record?.endDate ?? initialTerm?.endDate ?? defaultYear?.endDate ?? "");
  const [branchId, setBranchId] = useState(String(record?.branchId ?? ""));
  const [entryMode, setEntryMode] = useState<"enrolled" | "exam_only">(record?.entryMode === "exam_only" ? "exam_only" : "enrolled");
  const [examSystem, setExamSystem] = useState<"single" | "multi">(record?.examSystem === "multi" ? "multi" : "single");
  const [components, setComponents] = useState<Array<{ title: string; maxMarks: string }>>(
    record?.components.map((component) => ({ title: component.title, maxMarks: String(component.maxMarks) })) ??
    [{ title: "Exam", maxMarks: "100" }],
  );
  const visibleTerms = terms.filter((term) => term.academicYearId === Number(academicYearId));
  const visibleClasses = branchId
    ? classes.filter((classLevel) => classLevel.branchId === Number(branchId))
    : classes;
  const totalMarks = components.reduce((total, component) => total + (Number(component.maxMarks) || 0), 0);
  const updateComponent = (index: number, patch: Partial<{ title: string; maxMarks: string }>) => {
    setComponents((current) => current.map((component, rowIndex) =>
      rowIndex === index ? { ...component, ...patch } : component,
    ));
  };
  const componentPayload = components.map((component) => `${component.title}|${component.maxMarks}`).join("\n");
  return (
    <form action={action} className="max-w-5xl space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">{record ? "Edit Exam" : "Add Exam"}</h2>
        <p className="mt-1 text-sm text-slate-600">
          Choose the branch and exam system, set the exam dates, and select classes to schedule their assigned subjects.
        </p>
      </div>
      {record && <input type="hidden" name="examinationId" value={record.id} />}
      {record && <input type="hidden" name="entryMode" value={entryMode} />}
      <label className="block max-w-2xl text-sm font-medium">Exam title *
        <input required name="name" maxLength={120} defaultValue={record?.name ?? ""} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" placeholder="First Term" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SearchableSelect label="Select branch *" name="branchId" defaultValue={branchId} required={!record}
          options={[...(record ? [{ value: "", label: "All branches" }] : []), ...branches.map((branch) => ({ value: String(branch.id), label: branch.name }))]}
          placeholder="Search branches..." onValueChange={setBranchId} />
        <label className="text-sm font-medium">Exam system
          <select name="examSystem" value={examSystem} onChange={(event) => {
            const nextSystem = event.target.value === "multi" ? "multi" : "single";
            setExamSystem(nextSystem);
            if (nextSystem === "multi" && components.length < 2) {
              setComponents([{ title: "Paper 1", maxMarks: "50" }, { title: "Paper 2", maxMarks: "50" }]);
            } else if (nextSystem === "single" && components.length > 1) {
              setComponents([{ title: "Exam", maxMarks: "100" }]);
            }
          }} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100">
            <option value="single">Single Exam</option>
            <option value="multi">Multi Exam</option>
          </select>
        </label>
        {!record ? (
          <label className="text-sm font-medium">Student records
            <select name="entryMode" value={entryMode} onChange={(event) => setEntryMode(event.target.value === "exam_only" ? "exam_only" : "enrolled")}
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100">
              <option value="enrolled">Use enrolled students</option>
              <option value="exam_only">Use exam-only candidates</option>
            </select>
          </label>
        ) : (
          <div className="rounded-lg bg-slate-50 p-3 text-sm"><p className="font-medium">Roster type</p><p className="mt-1 text-slate-600">{entryMode === "exam_only" ? "Exam-only candidates" : "Enrolled students"}</p></div>
        )}
        {record ? (
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <p className="font-medium">Academic year and term</p>
            <p className="mt-1 text-slate-600">
              {years.find((year) => year.id === record.academicYearId)?.name ?? "Academic year"}
              {terms.find((term) => term.id === record.academicTermId)?.name ? ` · ${terms.find((term) => term.id === record.academicTermId)?.name}` : ""}
              {` · Classes: ${record.classNames.join(", ") || "none"}.`}
            </p>
          </div>
        ) : <>
        <SearchableSelect key={academicYearId} label="Academic year *" name="academicYearId" defaultValue={academicYearId} required
          options={[{ value: "", label: "Select year" }, ...years.map((year) => ({ value: String(year.id), label: `${year.name}${year.status === "active" ? " (active)" : ""}` }))]}
          placeholder="Search academic years..." onValueChange={(nextYearId) => {
            const nextYear = years.find((year) => year.id === Number(nextYearId));
            const nextTerm = terms.find((term) => term.academicYearId === Number(nextYearId) && term.startDate <= today && term.endDate >= today) ??
              terms.find((term) => term.academicYearId === Number(nextYearId));
            setAcademicYearId(nextYearId);
            setAcademicTermId(String(nextTerm?.id ?? ""));
            setExamStartDate(nextTerm?.startDate ?? nextYear?.startDate ?? "");
            setExamEndDate(nextTerm?.endDate ?? nextYear?.endDate ?? "");
          }} />
        <SearchableSelect key={`${academicYearId}-${academicTermId}`} label="Term" name="academicTermId" defaultValue={academicTermId}
          options={[{ value: "", label: "No term" }, ...visibleTerms.map((term) => ({ value: String(term.id), label: term.name }))]}
          placeholder="Search terms..." onValueChange={(nextTermId) => {
            const nextTerm = visibleTerms.find((term) => term.id === Number(nextTermId));
            const year = years.find((item) => item.id === Number(academicYearId));
            setAcademicTermId(nextTermId);
            setExamStartDate(nextTerm?.startDate ?? year?.startDate ?? "");
            setExamEndDate(nextTerm?.endDate ?? year?.endDate ?? "");
          }} />
        </>}
        <label className="text-sm font-medium">Start date *
          <DateInput required name="startDate" value={examStartDate} onValueChange={setExamStartDate} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
        </label>
        <label className="text-sm font-medium">End date *
          <DateInput required name="endDate" value={examEndDate} onValueChange={setExamEndDate} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
        </label>
        <label className="text-sm font-medium">Exam Mark *
          <input readOnly value={totalMarks.toFixed(2)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold tabular-nums text-slate-700" />
        </label>
        {!record && (
          <label className="text-sm font-medium">Grading scale
            <select
              name="gradingScaleId"
              defaultValue={String(defaultGradingScaleId ?? "")}
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            >
              {!defaultGradingScaleId && <option value="">Use system fallback</option>}
              {gradingScales.map((scale) => (
                <option key={scale.id} value={scale.id}>
                  {scale.name}{scale.name.startsWith("TEST DATA - ") ? " (test data)" : ""}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs font-normal text-slate-500">
              New exams use this scale for subject and overall grades. Existing exams keep their assigned scale.
            </span>
          </label>
        )}
      </div>
      <fieldset className="rounded-xl border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold">Add Mark Distributions</legend>
        <div className="overflow-x-auto">
          <table className="w-full max-w-3xl table-fixed text-left text-sm">
            <colgroup><col className="w-[58%]" /><col className="w-[24%]" /><col className="w-[18%]" /></colgroup>
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="p-3">Exam title</th><th className="p-3">Exam mark</th><th className="p-3">Action</th></tr>
            </thead>
            <tbody>{components.map((component, index) => (
              <tr key={index} className="border-t">
                <td className="p-2">
                  <label className="sr-only" htmlFor={`exam-component-title-${index}`}>Distribution title</label>
                  <input id={`exam-component-title-${index}`} required maxLength={120} value={component.title} onChange={(event) => updateComponent(index, { title: event.target.value })} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" placeholder="First Term Exam" />
                </td>
                <td className="p-2">
                  <label className="sr-only" htmlFor={`exam-component-marks-${index}`}>Distribution maximum marks</label>
                  <input id={`exam-component-marks-${index}`} required type="number" min="0.01" max="999999" step="0.01" value={component.maxMarks} onChange={(event) => updateComponent(index, { maxMarks: event.target.value })} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
                </td>
                <td className="p-2">
                  <button type="button" disabled={examSystem === "single" || components.length <= 2} onClick={() => setComponents((current) => current.filter((_, rowIndex) => rowIndex !== index))} className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-40">Remove</button>
                </td>
              </tr>
            ))}</tbody>
            <tfoot><tr className="border-t font-semibold"><td className="p-3 text-right">Total</td><td className="p-3">{totalMarks.toFixed(2)}</td><td /></tr></tfoot>
          </table>
        </div>
        {examSystem === "multi" && (
          <button type="button" onClick={() => setComponents((current) => [...current, { title: `Paper ${current.length + 1}`, maxMarks: "50" }])} className="mt-3 rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-800">Add Mark Distribution</button>
        )}
      </fieldset>
      <input type="hidden" name="components" value={componentPayload} />
      {!record && entryMode === "enrolled" && <fieldset>
        <legend className="mb-2 text-sm font-semibold">Classes (all assigned subjects will be included)</legend>
        <div className="grid max-h-40 grid-cols-2 gap-2 overflow-auto rounded-lg border p-3 sm:grid-cols-3">
          {visibleClasses.map((classLevel) => (
            <label key={classLevel.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="classLevelIds" value={classLevel.id} />
              {classLevel.name}
            </label>
          ))}
          {visibleClasses.length === 0 && <p className="col-span-full text-sm text-slate-500">Add active classes and subject assignments first.</p>}
        </div>
      </fieldset>}
      {record && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Classes and subjects stay fixed. Change mark distributions before entry; preserve the roster when changing branches.</p>}
      {!record && <p className="text-xs text-slate-500">{entryMode === "exam_only"
        ? "This mode stores exam candidates only. Add candidate names and subjects after creating the exam. It does not create student profiles, enrollments, or fee records."
        : "Choose the classes that will take this exam. Currently enrolled students and assigned subjects are added automatically."}</p>}
      <SubmitButton pending={pending}>{record ? "Save changes" : "Save Exam"}</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function ChangeExaminationGradingScaleForm({
  examinationId,
  currentScaleId,
  gradingScales,
}: {
  examinationId: number;
  currentScaleId: number;
  gradingScales: Array<{ id: number; name: string }>;
}) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(
    changeExaminationGradingScale,
    {},
  );
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="examinationId" value={examinationId} />
      <label className="block text-sm font-medium text-slate-700">
        Grading scale for this exam
        <select
          required
          name="gradingScaleId"
          defaultValue={String(currentScaleId)}
          className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
        >
          {gradingScales.map((scale) => (
            <option key={scale.id} value={scale.id}>
              {scale.name}{scale.name.startsWith("TEST DATA - ") ? " (test data)" : ""}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs leading-5 text-amber-900">
        Changing this scale recalculates grade labels and rankings on this exam&apos;s published reports. Marks and publication status are not changed.
      </p>
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input required type="checkbox" name="confirmScaleChange" value="on" className="mt-1" />
        <span>I understand the published results for this exam will use the selected scale.</span>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="min-h-10 rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Updating scale..." : "Apply grading scale"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

export function DeleteExaminationForm({
  examinationId,
  examinationName,
  disabled,
}: {
  examinationId: number;
  examinationName: string;
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(deleteExamination, {});
  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="examinationId" value={examinationId} />
      <AdminDeleteButton
        label={`Delete ${examinationName}`}
        confirmationMessage={`Permanently delete "${examinationName}" and its examination setup? This cannot be undone. Deletion is blocked once marks, attendance, or review history exists.`}
        disabled={disabled || pending}
      />
      {disabled && <span className="max-w-40 text-xs text-slate-500">Deletion is available only before marks, attendance, or submission.</span>}
      {state.error && <p role="alert" className="max-w-56 text-xs text-rose-700">{state.error}</p>}
      {state.success && <p role="status" className="text-xs text-emerald-700">Examination deleted.</p>}
    </form>
  );
}

export function CreateExamTypeForm({ branches }: { branches: Array<{ id: number; name: string }> }) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(createExamType, {});
  const inputClass = "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100";
  return (
    <form action={action} className="w-full max-w-5xl space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Create exam type</h2>
        <p className="mt-1 text-sm text-slate-600">Set the exam name, branch, and passing threshold for reports.</p>
      </div>
      <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">Exam name <RequiredMark />
          <input required name="name" maxLength={120} className={inputClass} placeholder="First Term" />
        </label>
        <SearchableSelect label="Branch" name="branchId" defaultValue=""
          options={[{ value: "", label: "All branches" }, ...branches.map((branch) => ({ value: String(branch.id), label: branch.name }))]}
          placeholder="Search branches..." inputClassName={`${inputClass} pr-10`} />
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">Average passing mark <RequiredMark />
          <input required type="number" min="0" max="100" step="0.01" name="averageMark" defaultValue="0" className={`${inputClass} tabular-nums`} placeholder="0" />
        </label>
      </div>
      <label className="flex items-start gap-2.5 text-sm text-slate-700"><input type="checkbox" name="averagePassing" className="mt-0.5 h-4 w-4 accent-violet-700" /> <span>Use as the school&apos;s average-passing examination</span></label>
      <p className="text-xs text-slate-500">Exam types store a passing threshold; grades use the scale selected for each exam.</p>
      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-end">
        <Feedback state={state} />
        <SubmitButton pending={pending}>Save exam type</SubmitButton>
      </div>
    </form>
  );
}

type GradingScaleEditorData = {
  id: number;
  name: string;
  isDefault: boolean;
  allowRanking: boolean;
  bands: GradeBand[];
};

function GradingScaleForm({ scale }: { scale?: GradingScaleEditorData }) {
  const formAction = scale ? updateGradingScale : createGradingScale;
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(formAction, {});
  const defaultPreset = GRADING_SCALE_PRESETS[0];
  const [name, setName] = useState(scale?.name ?? defaultPreset.name);
  const [presetId, setPresetId] = useState(scale ? "" : defaultPreset.id);
  const [bands, setBands] = useState<GradeBand[]>(scale?.bands ?? defaultPreset.bands);
  const preset = GRADING_SCALE_PRESETS.find((item) => item.id === presetId);
  const serializedBands = bands.map((band) => [
    band.minPercent,
    band.maxPercent,
    band.grade,
    band.description,
    band.performanceRemark,
  ].join("|")).join("\n");
  const updateBand = (index: number, patch: Partial<GradeBand>) => {
    setBands((current) => current.map((band, rowIndex) =>
      rowIndex === index ? { ...band, ...patch } : band,
    ));
    setPresetId("");
  };
  const addBand = () => {
    setBands((current) => {
      const last = current[current.length - 1];
      if (!last || last.maxPercent - last.minPercent < 0.02) return current;
      const midpoint = Math.round(((last.minPercent + last.maxPercent) / 2) * 100) / 100;
      return [
        ...current.slice(0, -1),
        { ...last, maxPercent: midpoint, grade: `New${current.length}`, description: "New grade" },
        { ...last, minPercent: midpoint },
      ];
    });
    setPresetId("");
  };
  const removeBand = (index: number) => {
    setBands((current) => {
      if (current.length <= 1) return current;
      if (index === 0) {
        return current.slice(1).map((band, rowIndex) =>
          rowIndex === 0 ? { ...band, minPercent: 0 } : band,
        );
      }
      return current.filter((_, rowIndex) => rowIndex !== index).map((band, rowIndex) =>
        rowIndex === index - 1
          ? { ...band, maxPercent: current[index].maxPercent }
          : band,
      );
    });
    setPresetId("");
  };
  return (
    <form action={action} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      {scale && <input type="hidden" name="scaleId" value={scale.id} />}
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block text-sm font-medium">Grading system
          <select
            value={presetId}
            onChange={(event) => {
              const nextPreset = GRADING_SCALE_PRESETS.find((item) => item.id === event.target.value);
              setPresetId(event.target.value);
              if (nextPreset) {
                setBands(nextPreset.bands);
                if (!scale) setName(nextPreset.name);
              }
            }}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3"
          >
            {scale && <option value="">Keep current / custom bands</option>}
            {GRADING_SCALE_PRESETS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            {!scale && <option value="">Custom scale</option>}
          </select>
        </label>
        <label className="block text-sm font-medium">Scale name
          <input required name="name" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" placeholder="School grading scale" />
        </label>
      </div>
      {preset && <p className="rounded-lg bg-violet-50 p-3 text-sm text-violet-900">{preset.note} The grade ranges, letters, descriptions, and comments below are editable.</p>}
      {scale && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Saving changes affects every examination that uses this scale, including published report cards.</p>}
      <input type="hidden" name="bands" value={serializedBands} />
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="p-2">From %</th><th className="p-2">Up to %</th><th className="p-2">Grade</th><th className="p-2">Description</th><th className="p-2">Suggested comment</th><th className="p-2">Action</th></tr>
          </thead>
          <tbody>{bands.map((band, index) => (
            <tr key={`${index}-${band.grade}`} className="border-t">
              <td className="p-2"><input aria-label={`Grade ${band.grade} minimum percentage`} type="number" min="0" max="100" step="0.01" value={Number.isNaN(band.minPercent) ? "" : band.minPercent} onChange={(event) => updateBand(index, { minPercent: event.target.value === "" ? Number.NaN : Number(event.target.value) })} className="w-24 rounded border p-2" /></td>
              <td className="p-2"><input aria-label={`Grade ${band.grade} maximum percentage`} type="number" min="0" max="100" step="0.01" value={Number.isNaN(band.maxPercent) ? "" : band.maxPercent} onChange={(event) => updateBand(index, { maxPercent: event.target.value === "" ? Number.NaN : Number(event.target.value) })} className="w-24 rounded border p-2" /></td>
              <td className="p-2"><input required aria-label="Grade letter" maxLength={8} value={band.grade} onChange={(event) => updateBand(index, { grade: event.target.value })} className="w-20 rounded border p-2" /></td>
              <td className="p-2"><input required aria-label="Grade description" maxLength={255} value={band.description} onChange={(event) => updateBand(index, { description: event.target.value })} className="w-40 rounded border p-2" /></td>
              <td className="p-2"><input required aria-label="Suggested grade comment" maxLength={255} value={band.performanceRemark} onChange={(event) => updateBand(index, { performanceRemark: event.target.value })} className="w-56 rounded border p-2" /></td>
              <td className="p-2"><button type="button" disabled={bands.length <= 1} onClick={() => removeBand(index)} className="rounded border px-2 py-1 text-xs font-medium text-rose-700 disabled:opacity-50">Remove</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <button type="button" onClick={addBand} className="rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-800">Add grade band</button>
      <p className="text-xs text-slate-500">Ranges must cover 0% to 100% without gaps or overlaps. A score at a boundary starts the higher grade.</p>
      <div className="flex flex-wrap gap-4 text-sm">
        {scale?.isDefault
          ? <><input type="hidden" name="isDefault" value="on" /><p className="text-slate-600">This is the default scale for new exams. To change it, make another scale the default.</p></>
          : <label className="flex items-center gap-2"><input type="checkbox" name="isDefault" /> Use as the default for new exams</label>}
        <label className="flex items-center gap-2"><input type="checkbox" name="allowRanking" defaultChecked={scale?.allowRanking ?? false} /> Show class positions and ranking</label>
      </div>
      <SubmitButton pending={pending}>{scale ? "Save grading scale changes" : "Create grading scale"}</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function CreateGradingScaleForm() {
  return (
    <section className="max-w-5xl space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">Create a grading scale</h2>
      <p className="text-sm text-slate-600">Choose a ready-made system, review its bands, and adjust them to match your school.</p>
      <GradingScaleForm />
    </section>
  );
}

export function EditGradingScaleForm({ scale }: { scale: GradingScaleEditorData }) {
  return (
    <details className="mt-4 rounded-lg border border-slate-200">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-violet-800">Edit this grading scale</summary>
      <div className="p-3">
        <GradingScaleForm scale={scale} />
      </div>
    </details>
  );
}

export function SaveExamAttendanceForm({
  examSubjectId,
  sectionId,
  sectionLabel,
  students,
  editable,
  approvedAssessment = false,
  submittedAssessment = false,
  continueToMarksHref,
}: {
  examSubjectId: number;
  sectionId?: number;
  sectionLabel?: string;
  editable: boolean;
  approvedAssessment?: boolean;
  submittedAssessment?: boolean;
  continueToMarksHref?: string;
  students: Array<{
    enrollmentId: number;
    name: string;
    admissionNumber: string | null;
    sectionId: number;
    sectionName?: string | null;
    status: string | null;
    note: string | null;
    selectionStatus: "pending" | "selected" | "not_selected" | "not_required";
  }>;
}) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(saveExamAttendance, {});
  const [search, setSearch] = useState("");
  const [statuses, setStatuses] = useState<Record<number, string>>(() =>
    Object.fromEntries(students.map((student) => [student.enrollmentId, student.status ?? ""])),
  );
  const sectionOptions = [...new Map(students.map((student) => [
    student.sectionId,
    student.sectionName ?? "Section",
  ])).entries()].map(([id, name]) => ({ id, name }));
  const [selectedSectionId, setSelectedSectionId] = useState(sectionId ?? sectionOptions[0]?.id ?? -1);
  const sectionStudents = filterExamRosterBySection(students, selectedSectionId);
  const marksHref = continueToMarksHref
    ? `${continueToMarksHref}${continueToMarksHref.includes("?") ? "&" : "?"}sectionId=${selectedSectionId}`
    : undefined;
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const visibleCount = sectionStudents.filter((student) =>
    `${student.name} ${student.admissionNumber ?? ""}`.toLocaleLowerCase().includes(normalizedSearch),
  ).length;
  if (!editable) return <p className="text-sm text-slate-600">Attendance can be entered or corrected while the examination is open and the assessment is in draft or awaiting review. Approved results require a system superadmin.</p>;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="examSubjectId" value={examSubjectId} />
      <input type="hidden" name="sectionId" value={selectedSectionId} />
      {sectionLabel && <h3 className="text-lg font-bold text-slate-950">{sectionLabel} · attendance</h3>}
      {approvedAssessment && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Superadmin attendance correction: saving changes attendance only and does not reopen or edit the approved marks.</p>}
      {submittedAssessment && <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950">Attendance correction only: submitted marks stay locked and are not changed.</p>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        {!sectionLabel && sectionOptions.length > 1 && (
          <label className="block w-full max-w-sm space-y-1.5 text-sm font-medium text-slate-700">
            Class section
            <select
              value={selectedSectionId}
              onChange={(event) => setSelectedSectionId(Number(event.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5"
            >
              {sectionOptions.map((section) => (
                <option key={section.id} value={section.id}>Section {section.name}</option>
              ))}
            </select>
          </label>
        )}
        <label className="block w-full max-w-md space-y-1.5 text-sm font-medium text-slate-700">
          Quick search students
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name or admission number"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white"
          />
        </label>
        <button
          type="button"
          onClick={() => setStatuses(Object.fromEntries(
            sectionStudents.map((student) => [
              student.enrollmentId,
              student.selectionStatus === "not_selected"
                ? "not_applicable"
                : student.selectionStatus === "pending" ? "" : "present",
            ]),
          ))}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
        >
          <CheckCheck size={16} aria-hidden="true" />
          All present
        </button>
      </div>
      <p className="text-xs text-slate-500" aria-live="polite">
        Showing {visibleCount} of {sectionStudents.length} students in Section {sectionOptions.find((section) => section.id === selectedSectionId)?.name ?? ""}
      </p>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{!sectionLabel && <th className="p-3">Section</th>}<th className="p-3">Student</th><th className="p-3">Admission no.</th><th className="p-3">Elective choice</th><th className="p-3">Attendance</th><th className="p-3">Note</th></tr></thead>
          <tbody>{sectionStudents.map((student) => (
            <tr
              key={student.enrollmentId}
              className="border-t"
              hidden={!`${student.name} ${student.admissionNumber ?? ""} ${student.sectionName ?? ""}`.toLocaleLowerCase().includes(normalizedSearch)}
            >
              {!sectionLabel && <td className="p-3"><span className="inline-flex rounded-md bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-800">{student.sectionName ?? "Not assigned"}</span></td>}
              <td className="p-3 font-medium">{student.name}</td>
              <td className="p-3">{student.admissionNumber ?? "—"}</td>
              <td className="p-3">
                {student.selectionStatus === "pending" ? "Pending confirmation"
                  : student.selectionStatus === "selected" ? "Taking subject"
                    : student.selectionStatus === "not_selected" ? "Not taking subject"
                      : "—"}
              </td>
              <td className="p-3">
                <div className="space-y-1.5">
                {student.selectionStatus === "pending"
                  ? <span className="text-amber-800">Confirm choice first</span>
                  : student.selectionStatus === "not_selected"
                    ? <span className="font-medium text-slate-600">Not taking optional subject</span>
                    : (
                      <select
                        name={`attendance_${student.enrollmentId}`}
                        value={statuses[student.enrollmentId] ?? ""}
                        onChange={(event) => setStatuses((current) => ({
                          ...current,
                          [student.enrollmentId]: event.target.value,
                        }))}
                        className="rounded-lg border p-2"
                      >
                        <option value="" disabled>Select status</option>
                        <option value="present">Present</option>
                        <option value="absent">Absent</option>
                        <option value="late">Late</option>
                        <option value="excused">Excused</option>
                        <option value="x">X — Absent</option>
                        <option value="y">Y — Nullified (malpractice)</option>
                      </select>
                    )}
                <span className={`block text-xs font-medium ${student.status === null ? "text-amber-700" : "text-emerald-700"}`}>
                  {student.status === null ? "Not saved yet" : `Saved: ${student.status.replaceAll("_", " ")}`}
                </span>
                </div>
              </td>
              <td className="p-3">
                {student.selectionStatus === "selected" || student.selectionStatus === "not_required"
                  ? (
                    <input
                      name={`note_${student.enrollmentId}`}
                      maxLength={500}
                      required={statuses[student.enrollmentId] === "x" || statuses[student.enrollmentId] === "y"}
                      placeholder={statuses[student.enrollmentId] === "x" || statuses[student.enrollmentId] === "y" ? "Required: record the reason" : ""}
                      defaultValue={student.note ?? ""}
                      className="w-56 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                    />
                  )
                  : "—"}
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <SubmitButton pending={pending}>Save exam attendance</SubmitButton>
      <Feedback state={state} />
      {state.success && marksHref && (
        <Link
          href={marksHref}
          className="inline-flex min-h-10 items-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
        >
          Continue to marks
        </Link>
      )}
    </form>
  );
}

export function SubjectSettingsForm({
  examSubjectId,
  examDate,
  weight,
}: {
  examSubjectId: number;
  examDate: string;
  weight: string;
}) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(updateExamSubjectSettings, {});
  return (
    <form action={action} className="mt-3 grid max-w-2xl gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
      <input type="hidden" name="examSubjectId" value={examSubjectId} />
      <label className="text-xs font-medium">Date<DateInput required  name="examDate" defaultValue={examDate} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" /></label>
      <label className="text-xs font-medium">Weight<input required type="number" step="0.01" min="0.01" name="weight" defaultValue={weight} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm tabular-nums outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" /></label>
      <div className="flex items-end"><SubmitButton pending={pending}>Update assessment</SubmitButton></div>
      <div className="sm:col-span-4"><Feedback state={state} /></div>
    </form>
  );
}

export function SaveMarksForm({
  examSubjectId,
  sectionId,
  sectionLabel,
  students,
  maxMarks,
  gradeBands,
  editable,
  attendanceComplete,
  attendanceCompleteBySection,
  sectionOptions: suppliedSectionOptions,
  attendanceHref,
  teacherWorkflow,
  sectionScopedWorkflow,
  approvalDetails,
}: {
  examSubjectId: number;
  sectionId?: number;
  sectionLabel?: string;
  maxMarks: string;
  gradeBands: GradeBand[];
  editable: boolean;
  attendanceComplete: boolean;
  attendanceCompleteBySection?: Record<number, boolean>;
  sectionOptions?: Array<{ id: number; name: string }>;
  attendanceHref?: string;
  teacherWorkflow?: boolean;
  sectionScopedWorkflow?: boolean;
  approvalDetails?: { examName: string; className: string; subjectName: string };
  students: Array<{
    markId: number;
    enrollmentId: number;
    name: string;
    admissionNumber: string | null;
    sectionId: number;
    sectionName?: string | null;
    attendanceStatus: string | null;
    teacherRemark: string | null;
    components: Array<{ id: number; title: string; maxMarks: string; marks: string | null }>;
  }>;
}) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(saveExamMarks, {});
  const [rosterReady, setRosterReady] = useState(false);
  const [rosterSyncError, setRosterSyncError] = useState("");
  const [retryRosterSync, setRetryRosterSync] = useState(0);
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const sectionOptions = [...new Map([
    ...(suppliedSectionOptions ?? []).map((section) => [section.id, section.name] as const),
    ...students.map((student) => [student.sectionId, student.sectionName ?? "Section"] as const),
  ]).entries()].map(([id, name]) => ({ id, name }));
  const [selectedSectionId, setSelectedSectionId] = useState(sectionId ?? sectionOptions[0]?.id ?? -1);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(students.flatMap((student) => [
      ...student.components.map((component) => [
        `component_${student.markId}_${component.id}`,
        student.attendanceStatus === "x" || student.attendanceStatus === "y"
          ? student.attendanceStatus
          : component.marks ?? "",
      ]),
      [`remark_${student.enrollmentId}`, student.teacherRemark ?? ""],
    ])),
  );
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const sectionStudents = filterExamRosterBySection(students, selectedSectionId);
  const selectedSectionAttendanceComplete = attendanceCompleteBySection?.[selectedSectionId] ?? attendanceComplete;
  const selectedSectionName = sectionOptions.find((section) => section.id === selectedSectionId)?.name ?? "";
  const selectedSectionComponentMarkCount = sectionStudents.reduce(
    (count, student) => count + student.components.length,
    0,
  );
  const filteredStudents = sectionStudents.filter((student) =>
    `${student.name} ${student.admissionNumber ?? ""} ${student.sectionName ?? ""}`.toLocaleLowerCase().includes(normalizedSearch),
  );
  const pageCount = Math.ceil(filteredStudents.length / pageSize);
  const currentPage = Math.min(page, Math.max(pageCount - 1, 0));
  const visibleStudents = filteredStudents.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const firstVisible = filteredStudents.length === 0 ? 0 : currentPage * pageSize + 1;
  const lastVisible = Math.min((currentPage + 1) * pageSize, filteredStudents.length);
  useEffect(() => {
    if (!editable) return;
    let active = true;
    const syncSectionId = sectionId ?? (sectionOptions.length ? selectedSectionId : undefined);
    syncExamMarksRoster(examSubjectId, syncSectionId).then((result) => {
      if (!active) return;
      if (result.error) {
        setRosterSyncError(result.error);
        return;
      }
      if (
        (result.rosterCount ?? 0) > sectionStudents.length ||
        (result.componentMarkCount ?? 0) > selectedSectionComponentMarkCount
      ) {
        router.refresh();
        return;
      }
      setRosterReady(true);
    }).catch((error: unknown) => {
      console.error("Could not synchronize the exam marks roster.", error);
      if (active) setRosterSyncError("Could not refresh the enrolled-student roster. Please try again.");
    });
    return () => {
      active = false;
    };
  }, [editable, examSubjectId, retryRosterSync, router, sectionId, sectionOptions.length, selectedSectionComponentMarkCount, selectedSectionId, sectionStudents.length, students.length]);
  if (!editable) return null;
  if (!rosterReady) {
    return (
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        {rosterSyncError
          ? <p role="alert" className="text-sm text-rose-700">{rosterSyncError}</p>
          : <p role="status" className="text-sm text-slate-600">Refreshing marks roster from currently enrolled students…</p>}
        {rosterSyncError && (
          <button
            type="button"
            onClick={() => {
              setRosterSyncError("");
              setRetryRosterSync((current) => current + 1);
            }}
            className="rounded-lg bg-violet-700 px-3 py-2 text-sm font-semibold text-white"
          >
            Retry roster refresh
          </button>
        )}
      </div>
    );
  }
  if (!selectedSectionAttendanceComplete) {
    if (!attendanceHref) return null;
    return (
      <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        Attendance is incomplete for Section {selectedSectionName}.{" "}
        <Link
          href={`${attendanceHref}?sectionId=${selectedSectionId}`}
          className="font-semibold underline"
        >
          Enter this section&apos;s attendance
        </Link>
      </p>
    );
  }
  return (
    <div className="space-y-4">
    <form action={action} className="space-y-4">
      <input type="hidden" name="examSubjectId" value={examSubjectId} />
      <input type="hidden" name="sectionId" value={selectedSectionId} />
      {sectionLabel && <h3 className="text-lg font-bold text-slate-950">{sectionLabel} · marks</h3>}
      <p className="text-sm text-slate-600">Attendance is required before marks can be saved. Enter marks or X (absent) / Y (malpractice); codes clear scores. Use one code across components (max {maxMarks}).</p>
      {sectionStudents.length === 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Section {selectedSectionName} has no students currently eligible for marks. For an optional subject, confirm at least one student as taking the subject; compulsory-subject rosters follow current enrollment.
        </p>
      )}
      <label className="block max-w-lg text-sm font-medium text-slate-700">
        Search students
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(0);
          }}
          placeholder="Name or admission number"
          className="mt-1 w-full rounded-lg border border-slate-300 p-2.5"
        />
      </label>
      {!sectionLabel && sectionOptions.length > 1 && (
        <label className="block w-full max-w-sm space-y-1.5 text-sm font-medium text-slate-700">
          Class section
          <select
            value={selectedSectionId}
            onChange={(event) => {
              setSelectedSectionId(Number(event.target.value));
              setPage(0);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5"
          >
            {sectionOptions.map((section) => (
              <option key={section.id} value={section.id}>Section {section.name}</option>
            ))}
          </select>
        </label>
      )}
      <p className="text-xs text-slate-500" aria-live="polite">
        Section {sectionOptions.find((section) => section.id === selectedSectionId)?.name ?? ""}: Showing {firstVisible}–{lastVisible} of {filteredStudents.length} matching students (page {pageCount === 0 ? 0 : currentPage + 1} of {pageCount}). Saving updates only the students shown on this page.
      </p>
      <label className="inline-flex items-center gap-2 text-sm text-slate-600">
        Students per page
        <select value={pageSize} onChange={(event) => {
          setPageSize(Number(event.target.value));
          setPage(0);
        }} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5">
          {PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}</option>)}
        </select>
      </label>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-0 text-left text-sm md:min-w-[700px]">
          <thead className="hidden bg-slate-50 text-xs uppercase text-slate-500 md:table-header-group"><tr>{!sectionLabel && <th className="p-3">Section</th>}<th className="p-3">Student</th><th className="p-3">Admission no.</th><th className="p-3">Attendance</th>{students[0]?.components.map((component) => <th key={component.id} className="p-3">{component.title} / {component.maxMarks}</th>)}<th className="p-3">Teacher remark</th></tr></thead>
          <tbody className="block space-y-3 md:table-row-group md:space-y-0">
          {visibleStudents.length > 0 ? visibleStudents.map((student) => {
            const remarkKey = `remark_${student.enrollmentId}`;
            const remark = values[remarkKey] ?? "";
            const componentTotal = calculateComponentTotal(student.components.map((component) => {
              const componentKey = `component_${student.markId}_${component.id}`;
              const entry = parseExamMarkEntry(values[componentKey] ?? component.marks ?? "");
              return {
                marks: entry?.kind === "score" ? entry.marks : null,
                maxMarks: Number(component.maxMarks),
              };
            }));
            const percentage = componentTotal && Number(maxMarks) > 0
              ? componentTotal.marks / Number(maxMarks) * 100
              : null;
            const grade = percentage === null ? null : gradeForPercentage(percentage, gradeBands);
            const suggestedRemark = grade ? gradePerformanceLabel(grade) : null;
            return (
              <tr key={student.enrollmentId} className="block rounded-xl border border-slate-200 bg-white p-3 md:table-row md:rounded-none md:border-0 md:border-t md:p-0">
                {!sectionLabel && <td className="block p-1 md:table-cell md:p-3">
                  <span className="mr-2 text-xs text-slate-500 md:hidden">Section</span>
                  <span className="inline-flex rounded-md bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-800">{student.sectionName ?? "Not assigned"}</span>
                </td>}
                <td className="block p-1 font-medium md:table-cell md:p-3">
                  <span className="mr-2 text-xs font-normal text-slate-500 md:hidden">Student</span>{student.name}
                </td>
                <td className="block p-1 md:table-cell md:p-3">
                  <span className="mr-2 text-xs text-slate-500 md:hidden">Admission no.</span>{student.admissionNumber ?? "—"}
                </td>
                <td className="block p-1 md:table-cell md:p-3">
                  <span className="mr-2 text-xs text-slate-500 md:hidden">Attendance</span>
                  {student.attendanceStatus === "x" ? "X · Absent" : student.attendanceStatus === "y" ? "Y · Nullified (malpractice)" : student.attendanceStatus ?? "Not recorded"}
                </td>
                {student.components.map((component) => {
                  const name = `component_${student.markId}_${component.id}`;
                  return (
                    <td key={component.id} className="block p-1 md:table-cell md:p-3">
                      <label className="block">
                        <span className="mb-1 block text-xs text-slate-500 md:hidden">{component.title} / {component.maxMarks}</span>
                        <input aria-label={`${component.title} marks or X/Y status for ${student.name}`} type="text" pattern={examMarkEntryInputPattern} name={name} maxLength={10} placeholder="Mark / X / Y" value={values[name] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))} className="w-full rounded-lg border p-2 md:w-28" />
                      </label>
                    </td>
                  );
                })}
                <td className="block p-1 md:table-cell md:p-3">
                  <label className="block">
                    <span className="mb-1 block text-xs text-slate-500 md:hidden">Teacher remark</span>
                    <input aria-label={`Optional teacher remark for ${student.name}`} name={remarkKey} maxLength={1000} value={remark} onChange={(event) => setValues((current) => ({ ...current, [remarkKey]: event.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100 md:w-56" />
                  </label>
                  {!remark.trim() && suggestedRemark && <span className="mt-1 block max-w-56 text-xs leading-4 text-slate-500">{suggestedRemark}</span>}
                </td>
              </tr>
            );
          }) : <tr className="block md:table-row"><td colSpan={(students[0]?.components.length ?? 0) + 5} className="block p-4 text-center text-slate-500 md:table-cell">{sectionStudents.length ? "No students match this search." : `No eligible students in Section ${selectedSectionName}.`}</td></tr>}
          </tbody>
        </table>
      </div>
      {pageCount > 1 && (
        <nav aria-label="Marks roster pages" className="flex items-center justify-between gap-3">
          <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-50">Previous</button>
          <span className="text-sm text-slate-600">Page {currentPage + 1} of {pageCount}</span>
          <button type="button" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)} className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-50">Next</button>
        </nav>
      )}
      <SubmitButton pending={pending}>Save marks for shown students</SubmitButton>
      <Feedback state={state} />
    </form>
    {teacherWorkflow && state.success && (
      <section aria-live="polite" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5">
        <h3 className="font-semibold text-emerald-950">Marks saved as a draft</h3>
        <p className="mt-1 text-sm text-emerald-900">You can submit this subject for approval now, or leave it as a draft and enter marks for another subject. You can return to this subject and submit it later.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link href="/portal/teacher?section=assessments" className="inline-flex min-h-10 items-center justify-center rounded-xl border border-emerald-300 bg-white px-4 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-100">
            Enter marks for another subject <span className="ml-2" aria-hidden="true">-&gt;</span>
          </Link>
          {approvalDetails && <SubmitSubjectForm examSubjectId={examSubjectId} {...approvalDetails} />}
        </div>
      </section>
    )}
    {sectionScopedWorkflow && state.success && (
      <p role="status" className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
        Only this section&apos;s marks were saved; other sections remain unchanged. Submission for approval is handled for the whole subject.
      </p>
    )}
    </div>
  );
}

export function SearchableStudentItems({
  items,
  emptyMessage,
}: {
  items: Array<{ id: number; name: string; admissionNumber: string | null; content: ReactNode }>;
  emptyMessage: string;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const visibleItems = items.filter((item) =>
    `${item.name} ${item.admissionNumber ?? ""}`.toLocaleLowerCase().includes(normalizedSearch),
  );
  const pageCount = Math.ceil(visibleItems.length / pageSize);
  const currentPage = Math.min(page, Math.max(pageCount - 1, 0));
  const pageItems = visibleItems.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const firstVisible = visibleItems.length === 0 ? 0 : currentPage * pageSize + 1;
  const lastVisible = Math.min((currentPage + 1) * pageSize, visibleItems.length);
  return (
    <div className="space-y-4">
      <label className="block max-w-lg text-sm font-medium text-slate-700">
        Search students
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(0);
          }}
          placeholder="Name or admission number"
          className="mt-1 w-full rounded-lg border border-slate-300 p-2.5"
        />
      </label>
      <p className="text-xs text-slate-500" aria-live="polite">
        Showing {firstVisible}–{lastVisible} of {visibleItems.length} matching students (page {pageCount === 0 ? 0 : currentPage + 1} of {pageCount}).
      </p>
      <label className="inline-flex items-center gap-2 text-sm text-slate-600">
        Students per page
        <select value={pageSize} onChange={(event) => {
          setPageSize(Number(event.target.value));
          setPage(0);
        }} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5">
          {PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}</option>)}
        </select>
      </label>
      {pageItems.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {pageItems.map((item) => <div key={item.id}>{item.content}</div>)}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-sm text-slate-500">{emptyMessage}</p>
      )}
      {pageCount > 1 && (
        <nav aria-label="Student remarks pages" className="flex items-center justify-between gap-3">
          <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-50">Previous</button>
          <span className="text-sm text-slate-600">Page {currentPage + 1} of {pageCount}</span>
          <button type="button" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)} className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-50">Next</button>
        </nav>
      )}
    </div>
  );
}

export function SubmitSubjectForm({
  examSubjectId,
  examName,
  className,
  subjectName,
}: {
  examSubjectId: number;
  examName: string;
  className: string;
  subjectName: string;
}) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(submitExamSubject, {});
  return (
    <form action={action} className="mt-3">
      <input type="hidden" name="examSubjectId" value={examSubjectId} />
      <AdminConfirmSubmitButton
        label="Submit marks for approval"
        buttonText={pending ? "Submitting..." : "Submit for approval"}
        confirmationTitle="Submit marks for approval?"
        confirmationMessage={`This sends ${subjectName} for ${className} in ${examName} to the reviewer and prevents further edits until it is approved or returned. Confirm the roster, attendance, and marks before continuing.`}
        disabled={pending}
        variant="primary"
      />
      <Feedback state={state} />
    </form>
  );
}

export function ReviewSubjectForm({
  examSubjectId,
  examName,
  className,
  subjectName,
}: {
  examSubjectId: number;
  examName: string;
  className: string;
  subjectName: string;
}) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(reviewExamSubject, {});
  return (
    <form action={action} className="mt-3 space-y-2 rounded-xl bg-violet-50 p-3">
      <input type="hidden" name="examSubjectId" value={examSubjectId} />
      <label className="block text-xs font-medium">Review note
        <input name="reviewNote" maxLength={1000} placeholder="Required when returning marks for correction" className="mt-1 w-full rounded border p-2" />
      </label>
      <div className="flex flex-wrap gap-2">
        <AdminConfirmSubmitButton
          label="Approve submitted marks"
          buttonText="Approve"
          name="decision"
          value="approve"
          confirmationTitle="Approve these marks?"
          confirmationMessage={`This confirms ${subjectName} for ${className} in ${examName} has been reviewed. Results publishers can then publish the class; approval itself does not publish results.`}
          disabled={pending}
          variant="primary"
        />
        <AdminConfirmSubmitButton
          label="Return marks to the teacher"
          buttonText="Return to teacher"
          name="decision"
          value="return"
          confirmationTitle="Return these marks to the teacher?"
          confirmationMessage={`This moves ${subjectName} for ${className} in ${examName} back to draft so the teacher can edit and resubmit it. Enter a review note explaining what needs to change.`}
          disabled={pending}
          variant="danger"
        />
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function ReopenApprovedSubjectForm({
  examSubjectId,
  examName,
  className,
  subjectName,
}: {
  examSubjectId: number;
  examName: string;
  className: string;
  subjectName: string;
}) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(reopenApprovedExamSubject, {});
  return (
    <form action={action} className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <input type="hidden" name="examSubjectId" value={examSubjectId} />
      <div>
        <h2 className="font-bold text-amber-950">Reopen approved marks for correction</h2>
        <p className="mt-1 text-sm text-amber-900">Marks stay. Reopen to draft, sync missing students, and resubmit for approval. Published exams stay closed.</p>
      </div>
      <label className="block text-sm font-medium text-amber-950">
        Reason for reopening
        <textarea required name="reason" maxLength={1000} rows={2} className="mt-1 w-full rounded-lg border border-amber-300 bg-white p-2" />
      </label>
      <AdminConfirmSubmitButton
        label="Reopen approved marks for correction"
        buttonText={pending ? "Reopening..." : "Reopen for correction"}
        confirmationTitle={`Reopen ${subjectName} marks for ${className}?`}
        confirmationMessage={`This returns ${subjectName} for ${className} in ${examName} to draft and allows marks to be edited and resubmitted. Existing marks remain, but the prior submission and approval state is cleared. The reason is recorded in the audit history.`}
        disabled={pending}
        variant="danger"
      />
      <Feedback state={state} />
    </form>
  );
}

export function PublishExamClassForm({
  examClassId,
  examName,
  className,
  disabled,
}: {
  examClassId: number;
  examName: string;
  className: string;
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(publishExamination, {});
  return (
    <form action={action} className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <input type="hidden" name="examClassId" value={examClassId} />
      <p className="text-sm font-semibold text-emerald-950">Publish this class&apos;s results</p>
      <p className="mt-1 text-xs text-emerald-900">Publishers can publish after full attendance is recorded. Marks entry is separate; published results stay locked.</p>
      <div className="mt-3">
        <AdminConfirmSubmitButton
          label={`Publish ${className} results for ${examName}`}
          buttonText={pending ? "Publishing..." : "Publish class results"}
          confirmationTitle={`Publish ${className} results for ${examName}?`}
          confirmationMessage={`This publishes every approved subject result for ${className} in ${examName} and locks them against further changes. If this is the final class, the whole examination will also be published. Verify the class, marks, and attendance before proceeding.`}
          disabled={disabled || pending}
          variant="primary"
        />
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function PrincipalRemarkForm({
  examClassId,
  remark,
}: {
  examClassId: number;
  remark: string | null;
}) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(savePrincipalRemark, {});
  return (
    <form action={action} className="rounded-xl border bg-white p-4">
      <input type="hidden" name="examClassId" value={examClassId} />
      <label className="block text-sm font-semibold">Principal remark for report cards
        <textarea name="remark" maxLength={1000} rows={3} defaultValue={remark ?? ""} className="mt-2 w-full max-w-2xl rounded-lg border border-slate-200 p-3 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
      </label>
      <SubmitButton pending={pending}>Save principal remark</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function ReviewCorrectionForm({
  correctionId,
  studentName,
  subjectName,
  previousMarks,
  requestedMarks,
}: {
  correctionId: number;
  studentName: string;
  subjectName: string;
  previousMarks: string | null;
  requestedMarks: string;
}) {
  const [state, action, pending] = useActionState<ExaminationActionState, FormData>(reviewMarkCorrection, {});
  return (
    <form action={action} className="mt-2 flex flex-wrap items-end gap-2 rounded-lg bg-amber-50 p-3 print:hidden">
      <input type="hidden" name="correctionId" value={correctionId} />
      <label className="min-w-52 max-w-lg flex-1 text-xs font-medium">Review note
        <input name="reviewNote" maxLength={1000} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
      </label>
      <AdminConfirmSubmitButton
        label={`Approve ${studentName}'s ${subjectName} mark correction`}
        buttonText="Approve correction"
        name="decision"
        value="approve"
        confirmationTitle="Approve this published-mark correction?"
        confirmationMessage={`This changes ${studentName}'s published ${subjectName} mark from ${previousMarks ?? "—"} to ${requestedMarks}, immediately updating official results and reports. The change is audit logged.`}
        disabled={pending}
        variant="primary"
      />
      <AdminConfirmSubmitButton
        label={`Reject ${studentName}'s ${subjectName} mark correction`}
        buttonText="Reject"
        name="decision"
        value="reject"
        confirmationTitle="Reject this mark correction?"
        confirmationMessage={`This closes the correction request. ${studentName}'s published ${subjectName} mark remains ${previousMarks ?? "—"}.`}
        disabled={pending}
        variant="danger"
      />
      <Feedback state={state} />
    </form>
  );
}
