"use client";

import Link from "next/link";
import { useMemo, useState, useActionState } from "react";
import { AdminConfirmSubmitButton } from "@/components/admin-data-table";
import { DateInput } from "@/components/ui/date-input";
import { RequiredMark } from "@/components/required-mark";
import {
  deleteStudentCertificate,
  issueStudentCertificatesInBulk,
  updateStudentCertificate,
  type CertificateActionState,
} from "./actions";

type StudentOption = { id: number; label: string };

export function CertificateEditForm({
  certificate,
}: {
  certificate: {
    publicId: string;
    category: string;
    title: string;
    achievement: string;
    issuedAt: string;
  };
}) {
  const [state, formAction, pending] = useActionState<CertificateActionState, FormData>(
    updateStudentCertificate,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="publicId" value={certificate.publicId} />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Certificate category <RequiredMark />
        <input
          name="category"
          required
          minLength={2}
          maxLength={120}
          defaultValue={certificate.category}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900"
        />
      </label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Certificate title <RequiredMark />
        <input
          name="title"
          required
          minLength={3}
          maxLength={160}
          defaultValue={certificate.title}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900"
        />
      </label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Achievement or citation <RequiredMark />
        <textarea
          name="achievement"
          required
          minLength={6}
          maxLength={2000}
          rows={4}
          defaultValue={certificate.achievement}
          className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900"
        />
      </label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Issue date <RequiredMark />
        <DateInput
          name="issuedAt"
          required
          defaultValue={certificate.issuedAt}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900"
        />
      </label>
      {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-700">{state.message}</p>}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="min-h-10 rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? "Saving..." : "Save changes"}
        </button>
      </div>
    </form>
  );
}

export function CertificateDeleteForm({
  publicId,
  certificateNumber,
}: {
  publicId: string;
  certificateNumber: string;
}) {
  const [state, formAction, pending] = useActionState<CertificateActionState, FormData>(
    deleteStudentCertificate,
    {},
  );

  return (
    <form action={formAction} className="inline-flex items-center gap-1">
      <input type="hidden" name="publicId" value={publicId} />
      <AdminConfirmSubmitButton
        label={`Delete certificate ${certificateNumber}`}
        buttonText={pending ? "Deleting..." : "Delete"}
        confirmationTitle="Delete certificate?"
        confirmationMessage={`Certificate ${certificateNumber} will be permanently deleted.`}
        disabled={pending}
        variant="danger"
        showIcon
        showLabel={false}
      />
      {state.error && <span role="alert" className="max-w-40 text-xs text-rose-700">{state.error}</span>}
    </form>
  );
}

export function CertificateBulkIssueForm({
  academicYearId,
  academicYearName,
  issueDate,
  students,
  categories,
}: {
  academicYearId: number;
  academicYearName: string;
  issueDate: string;
  students: StudentOption[];
  categories: { value: string; description: string }[];
}) {
  const [state, formAction, pending] = useActionState<CertificateActionState, FormData>(
    issueStudentCertificatesInBulk,
    {},
  );
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [category, setCategory] = useState(categories[0]?.value ?? "");
  const [customCategory, setCustomCategory] = useState("");
  const visibleStudents = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return normalizedQuery
      ? students.filter((student) => student.label.toLocaleLowerCase().includes(normalizedQuery))
      : students;
  }, [query, students]);
  const isCustomCategory = category === "__custom__";
  const bulkPrintHref = state.certificatePublicIds?.length
    ? `/admin/academics/certificates/bulk-print?ids=${encodeURIComponent(state.certificatePublicIds.join(","))}`
    : null;

  function toggleStudent(id: number, checked: boolean) {
    setSelectedIds((current) => checked
      ? current.includes(id) ? current : [...current, id]
      : current.filter((selectedId) => selectedId !== id));
  }

  function toggleVisibleStudents(checked: boolean) {
    const visibleIds = new Set(visibleStudents.map((student) => student.id));
    setSelectedIds((current) => {
      const retained = current.filter((id) => !visibleIds.has(id));
      if (!checked) return retained;
      const availableSlots = Math.max(0, 100 - retained.length);
      return [...retained, ...Array.from(visibleIds).slice(0, availableSlots)];
    });
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="academicYearId" value={academicYearId} />
      <div>
        <h3 className="text-base font-semibold text-slate-900">Generate certificates in bulk</h3>
        <p className="mt-1 text-sm text-slate-500">
          Create matching certificates for selected students enrolled in {academicYearName}. Select up to 100.
        </p>
      </div>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-slate-700">Students <RequiredMark /></legend>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search students..."
          aria-label="Search enrolled students"
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
        />
        <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
          <span>{selectedIds.length} selected</span>
          <div className="flex gap-3">
            <button type="button" onClick={() => toggleVisibleStudents(true)} className="font-semibold text-violet-700">
              Select visible
            </button>
            <button type="button" onClick={() => setSelectedIds([])} className="font-semibold text-violet-700">
              Clear
            </button>
          </div>
        </div>
        <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
          {visibleStudents.map((student) => {
            const checked = selectedIds.includes(student.id);
            return (
              <label key={student.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-700 hover:bg-violet-50">
                <input
                  type="checkbox"
                  name="studentIds"
                  value={student.id}
                  checked={checked}
                  disabled={!checked && selectedIds.length >= 100}
                  onChange={(event) => toggleStudent(student.id, event.currentTarget.checked)}
                  className="size-4 accent-violet-700"
                />
                <span>{student.label}</span>
              </label>
            );
          })}
          {visibleStudents.length === 0 && <p className="p-3 text-sm text-slate-500">No enrolled students match.</p>}
        </div>
      </fieldset>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Certificate category <RequiredMark />
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          required
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900"
        >
          {categories.map((item) => <option key={item.value} value={item.value}>{item.value}</option>)}
          <option value="__custom__">Custom recognition…</option>
        </select>
        {isCustomCategory ? (
          <input
            name="category"
            value={customCategory}
            onChange={(event) => setCustomCategory(event.target.value)}
            required
            minLength={2}
            maxLength={120}
            placeholder="Enter a custom award category"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900"
          />
        ) : (
          <input type="hidden" name="category" value={category} />
        )}
      </label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Certificate title <RequiredMark />
        <input name="title" required minLength={3} maxLength={160} placeholder="Certificate of Achievement" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900" />
      </label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Achievement or citation <RequiredMark />
        <textarea name="achievement" required minLength={6} maxLength={2000} rows={3} placeholder="Describe the achievement being recognized." className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900" />
      </label>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Issue date <RequiredMark />
        <DateInput name="issuedAt" required defaultValue={issueDate} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900" />
      </label>
      {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      {state.success && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <p>{state.message}</p>
          {bulkPrintHref && <Link href={bulkPrintHref} className="mt-1 inline-flex font-semibold underline">Print all generated certificates</Link>}
        </div>
      )}
      <button
        type="submit"
        disabled={pending || selectedIds.length === 0 || selectedIds.length > 100}
        className="min-h-11 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Generating..." : `Generate ${selectedIds.length || ""} certificates`}
      </button>
    </form>
  );
}
