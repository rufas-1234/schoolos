"use client";

import { useActionState } from "react";
import {
  savePrintFormat,
  savePrintHeading,
  savePrintSettings,
  type ToolsActionState,
} from "./actions";
import {
  reportCardTemplateOptions,
  type PrintOrientation,
  type PrintPageSize,
  type PrintDocumentType,
  type ReportCardTemplate,
} from "@/lib/tools-policy";

const pageSizes: PrintPageSize[] = ["A4", "A3", "Letter", "Legal"];
const orientations: PrintOrientation[] = ["portrait", "landscape"];
const documentTypes: Array<{ value: PrintDocumentType; label: string }> = [
  { value: "generic", label: "General printouts" },
  { value: "fee-receipt", label: "Fee receipts" },
  { value: "fee-structure", label: "Fee structures" },
  { value: "fee-invoice", label: "Fee invoices" },
  { value: "student-id", label: "Student ID cards" },
  { value: "class-roster", label: "Class rosters" },
];

const initialState: ToolsActionState = {};

const reportCardPreviewStyles: Record<ReportCardTemplate, {
  paper: string;
  header: string;
  seal: string;
  accent: string;
  score: string;
  rule: string;
}> = {
  "minimal-editorial": {
    paper: "bg-white",
    header: "border-b border-slate-200 bg-white",
    seal: "bg-slate-800",
    accent: "bg-violet-600",
    score: "bg-slate-100",
    rule: "bg-slate-200",
  },
  "heritage-signature": {
    paper: "bg-amber-50",
    header: "bg-emerald-950",
    seal: "bg-amber-300",
    accent: "bg-amber-500",
    score: "bg-emerald-100",
    rule: "bg-amber-200",
  },
  "modern-progress": {
    paper: "bg-slate-50",
    header: "bg-blue-950",
    seal: "bg-teal-300",
    accent: "bg-teal-500",
    score: "bg-blue-100",
    rule: "bg-blue-200",
  },
};

function ReportCardTemplatePreview({ template }: { template: ReportCardTemplate }) {
  const styles = reportCardPreviewStyles[template];
  return (
    <div aria-hidden="true" className={`h-28 overflow-hidden rounded-lg border border-slate-200 p-2 ${styles.paper}`}>
      <div className={`flex h-8 items-center gap-2 rounded-sm px-2 ${styles.header}`}>
        <span className={`size-4 shrink-0 rounded-full ${styles.seal}`} />
        <span className={`h-1.5 w-24 rounded-full ${template === "minimal-editorial" ? "bg-slate-700" : "bg-white/90"}`} />
        <span className={`ml-auto h-4 w-4 rounded-sm ${styles.accent}`} />
      </div>
      <div className="mt-2 grid grid-cols-[1fr_2fr] gap-1.5">
        <div className={`rounded-sm p-1.5 ${styles.score}`}>
          <span className={`block h-1 w-8 rounded-full ${styles.accent}`} />
          <span className="mt-1 block h-3 w-7 rounded-sm bg-slate-700/80" />
          <span className={`mt-1 block h-1 w-full rounded-full ${styles.rule}`} />
        </div>
        <div className="space-y-1">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center gap-1">
              <span className={`h-1 flex-1 rounded-full ${styles.rule}`} />
              <span className={`h-1 w-5 rounded-full ${styles.accent}`} />
              <span className="h-1 w-3 rounded-full bg-slate-300" />
            </div>
          ))}
          <div className="flex gap-1 pt-0.5">
            {[0, 1, 2, 3].map((cell) => <span key={cell} className={`h-1 flex-1 rounded-full ${styles.rule}`} />)}
          </div>
        </div>
      </div>
      <div className={`mt-2 h-px ${styles.rule}`} />
      <div className="mt-1.5 flex justify-between">
        <span className={`h-1 w-12 rounded-full ${styles.rule}`} />
        <span className={`h-1 w-12 rounded-full ${styles.rule}`} />
      </div>
    </div>
  );
}

function ActionFeedback({ state }: { state: ToolsActionState }) {
  if (state.error) {
    return <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{state.error}</p>;
  }
  if (state.success) {
    return <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.success}</p>;
  }
  return null;
}

function inputClass() {
  return "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800";
}

export function PrintSettingsForm({
  settings,
}: {
  settings: {
    pageSize: PrintPageSize;
    orientation: PrintOrientation;
    reportCardTemplate: ReportCardTemplate;
    marginMm: number;
    showSchoolLogo: boolean;
    footerText: string;
    showFooterLogo: boolean;
  };
}) {
  const [state, formAction, pending] = useActionState(savePrintSettings, initialState);

  return (
    <form action={formAction} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-slate-900">Report card design</legend>
        <p className="text-sm text-slate-600">Choose the design used for this school&apos;s exam and annual progress cards.</p>
        <div className="grid gap-3 md:grid-cols-3">
          {reportCardTemplateOptions.map((template) => (
            <label key={template.value} className="cursor-pointer">
              <input
                type="radio"
                name="reportCardTemplate"
                value={template.value}
                defaultChecked={settings.reportCardTemplate === template.value}
                className="peer sr-only"
              />
              <div className="h-full rounded-xl border border-slate-200 p-3 transition peer-checked:border-violet-600 peer-checked:ring-2 peer-checked:ring-violet-200 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-violet-700">
                <ReportCardTemplatePreview template={template.value} />
                <p className="mt-3 text-sm font-semibold text-slate-900">{template.label}</p>
                <p className="mt-1 text-xs leading-5 text-slate-600">{template.description}</p>
              </div>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Default paper size
          <select name="pageSize" defaultValue={settings.pageSize} className={inputClass()}>
            {pageSizes.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Default orientation
          <select name="orientation" defaultValue={settings.orientation} className={inputClass()}>
            {orientations.map((orientation) => (
              <option key={orientation} value={orientation}>{orientation === "portrait" ? "Portrait" : "Landscape"}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Page margin (mm)
          <input name="marginMm" type="number" min="0" max="30" step="1" defaultValue={settings.marginMm} required className={inputClass()} />
        </label>
        <label className="flex items-center gap-3 self-end rounded-xl border border-slate-200 px-3 py-3 text-sm font-medium text-slate-700">
          <input name="showSchoolLogo" type="checkbox" defaultChecked={settings.showSchoolLogo} className="h-4 w-4 accent-violet-700" />
          Include school logo on printouts
        </label>
      </div>
      <label className="block text-sm font-medium text-slate-700">
        Footer content
        <textarea
          name="footerText"
          rows={3}
          maxLength={500}
          defaultValue={settings.footerText}
          placeholder="Leave blank to use the standard school footer."
          className="mt-1 min-h-24 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          Plain text added at the end of admin printouts. Maximum 500 characters; blank uses the standard school name and date.
        </span>
      </label>
      <label className="flex items-center gap-3 text-sm font-medium text-slate-700">
        <input name="showFooterLogo" type="checkbox" defaultChecked={settings.showFooterLogo} className="h-4 w-4 accent-violet-700" />
        Include school logo in the footer
      </label>
      <ActionFeedback state={state} />
      <button type="submit" disabled={pending}
        className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">
        {pending ? "Saving..." : "Save print settings"}
      </button>
    </form>
  );
}

export function PrintHeadingForm({
  heading,
}: {
  heading?: {
    publicId: string;
    title: string;
    subtitle: string;
    isDefault: boolean;
  };
}) {
  const [state, formAction, pending] = useActionState(savePrintHeading, initialState);

  return (
    <form action={formAction} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {heading && <input type="hidden" name="publicId" value={heading.publicId} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Heading
          <input name="title" required maxLength={120} defaultValue={heading?.title ?? ""}
            placeholder="Official school report" className={inputClass()} />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Subtitle
          <input name="subtitle" maxLength={250} defaultValue={heading?.subtitle ?? ""}
            placeholder="Academic year or department" className={inputClass()} />
        </label>
      </div>
      <label className="flex items-center gap-3 text-sm font-medium text-slate-700">
        <input name="isDefault" type="checkbox" defaultChecked={heading?.isDefault ?? false} className="h-4 w-4 accent-violet-700" />
        Use as the default heading for printouts
      </label>
      <ActionFeedback state={state} />
      <button type="submit" disabled={pending}
        className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">
        {pending ? "Saving..." : heading ? "Save heading" : "Create heading"}
      </button>
    </form>
  );
}

export function PrintFormatForm({
  format,
  headings,
}: {
  format?: {
    publicId: string;
    name: string;
    documentType: PrintDocumentType;
    pageSize: PrintPageSize;
    orientation: PrintOrientation;
    marginMm: number;
    headingId: number | null;
    showSchoolLogo: boolean;
    footerText: string | null;
    showFooterLogo: boolean | null;
  };
  headings: Array<{ id: number; title: string }>;
}) {
  const [state, formAction, pending] = useActionState(savePrintFormat, initialState);

  return (
    <form action={formAction} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {format && <input type="hidden" name="publicId" value={format.publicId} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Format name
          <input name="name" required maxLength={120} defaultValue={format?.name ?? ""}
            placeholder="Landscape fee register" className={inputClass()} />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Applies to
          <select name="documentType" defaultValue={format?.documentType ?? "generic"} className={inputClass()}>
            {documentTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Paper size
          <select name="pageSize" defaultValue={format?.pageSize ?? "A4"} className={inputClass()}>
            {pageSizes.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Orientation
          <select name="orientation" defaultValue={format?.orientation ?? "portrait"} className={inputClass()}>
            {orientations.map((orientation) => (
              <option key={orientation} value={orientation}>{orientation === "portrait" ? "Portrait" : "Landscape"}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Page margin (mm)
          <input name="marginMm" type="number" min="0" max="30" step="1" required
            defaultValue={format?.marginMm ?? 12} className={inputClass()} />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Print heading
          <select name="headingId" defaultValue={format?.headingId ? String(format.headingId) : ""} className={inputClass()}>
            <option value="">Use the school default</option>
            {headings.map((heading) => <option key={heading.id} value={heading.id}>{heading.title}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-sm font-medium text-slate-700">
        Footer content override (optional)
        <textarea
          name="footerText"
          rows={3}
          maxLength={500}
          defaultValue={format?.footerText ?? ""}
          placeholder="Use the school default footer."
          className="mt-1 min-h-24 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          Leave blank to use the school-wide footer content.
        </span>
      </label>
      <label className="block text-sm font-medium text-slate-700">
        School logo in footer
        <select
          name="showFooterLogo"
          defaultValue={format?.showFooterLogo == null ? "default" : format.showFooterLogo ? "include" : "exclude"}
          className={inputClass()}
        >
          <option value="default">Use school default</option>
          <option value="include">Include logo</option>
          <option value="exclude">Do not include logo</option>
        </select>
        <span className="mt-1 block text-xs font-normal text-slate-500">
          This format can override the school-wide footer logo setting.
        </span>
      </label>
      <label className="flex items-center gap-3 text-sm font-medium text-slate-700">
        <input name="showSchoolLogo" type="checkbox" defaultChecked={format?.showSchoolLogo ?? true} className="h-4 w-4 accent-violet-700" />
        Include school logo
      </label>
      <ActionFeedback state={state} />
      <button type="submit" disabled={pending}
        className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">
        {pending ? "Saving..." : format ? "Save format" : "Create print format"}
      </button>
    </form>
  );
}
