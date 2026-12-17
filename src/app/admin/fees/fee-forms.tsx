"use client";

import { useActionState, useState, type ReactNode } from "react";
import Link from "next/link";
import { SearchableSelect } from "@/components/searchable-select";
import { RequiredMark } from "@/components/required-mark";
import { DateInput } from "@/components/ui/date-input";
import { AdminConfirmSubmitButton, AdminDeleteButton } from "@/components/admin-data-table";
import {
  assignStudentFeeDiscount,
  applyFeeAdvanceCredit,
  deleteFeeDiscount,
  deleteFeeGroup,
  deleteFeeStructure,
  deleteFeeType,
  deleteStudentFeeDiscount,
  createFeeDiscount,
  createFeeGroup,
  createFeeStructure,
  createFeeType,
  generateStudentFeeInvoices,
  recordFeePayment,
  recordBulkFeePayments,
  recordFeeAdvanceCredit,
  reverseFeePayment,
  updateFeeInvoice,
  type FeeActionState,
} from "./actions";

export type FeeOption = { id: number; label: string };
export type PaymentInvoiceItemOption = { id: number; label: string; balance: string };
export type PaymentInvoiceOption = FeeOption & {
  currency: string;
  suggestedAmount: string;
  items: PaymentInvoiceItemOption[];
};
type InvoiceClassOption = FeeOption & { academicYearIds: number[] };
type FeeTypeOption = FeeOption & { feeGroupId: number };
type ValueOption = { value: string; label: string };
export type CurrencyOption = ValueOption;
type FeeDeleteAction = (
  state: FeeActionState,
  formData: FormData,
) => Promise<FeeActionState>;

function ActionForm({
  action,
  title,
  children,
  submitLabel,
  recordId,
}: {
  action: (state: FeeActionState, formData: FormData) => Promise<FeeActionState>;
  title: string;
  children: ReactNode;
  submitLabel: string;
  recordId?: number;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {recordId !== undefined && <input type="hidden" name="recordId" value={recordId} />}
      {children}
      {state.error && <p role="alert" className="text-sm text-rose-600">{state.error}</p>}
      {state.message && <p role="status" className="text-sm text-emerald-700">{state.message}</p>}
      {state.receiptUrl && (
        <Link href={state.receiptUrl} target="_blank" rel="noopener noreferrer" className="inline-flex rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">
          Print receipt
        </Link>
      )}
      {state.success && !state.message && <p role="status" className="text-sm text-emerald-700">Saved successfully.</p>}
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
      >
        {pending ? "Saving..." : submitLabel}
      </button>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  required = true,
  defaultValue,
  placeholder,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string | number | null;
  placeholder?: string;
}) {
  return (
    <label className="block space-y-1.5 text-sm font-medium text-slate-700">
      {label} {required && <RequiredMark />}
      {type === "date"
        ? <DateInput
          name={name}
          required={required}
          defaultValue={String(defaultValue ?? "")}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-400 focus:bg-white"
        />
        : <input
          name={name}
          type={type}
          required={required}
          defaultValue={defaultValue ?? ""}
          placeholder={placeholder}
          min={type === "number" ? "0" : undefined}
          step={type === "number" ? "0.01" : undefined}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-400 focus:bg-white"
        />}
    </label>
  );
}

function SuggestedAmountField({
  currency,
  suggestion,
}: {
  currency: string;
  suggestion: string | null;
}) {
  const [amount, setAmount] = useState("");
  return (
    <div className="space-y-1.5">
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Amount ({currency}) <RequiredMark />
        <input
          name="amount"
          type="number"
          required
          min="0"
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="Enter payment amount"
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-400 focus:bg-white"
        />
      </label>
      {suggestion && Number(suggestion) > 0 && (
        <button
          type="button"
          onClick={() => setAmount(suggestion)}
          className="text-left text-xs font-medium text-violet-700 hover:text-violet-900"
        >
          Use full outstanding balance: {currency} {suggestion}
        </button>
      )}
    </div>
  );
}

function SelectField({
  label,
  name,
  options,
  defaultValue,
}: {
  label: string;
  name: string;
  options: FeeOption[];
  defaultValue?: string | number;
}) {
  return (
    <SearchableSelect
      label={label}
      name={name}
      options={options.map((option) => ({ value: String(option.id), label: option.label }))}
      defaultValue={defaultValue === undefined ? "" : String(defaultValue)}
      placeholder={options.length ? "Search or choose..." : "Create one first"}
      required
    />
  );
}

function ValueSelectField({
  label,
  name,
  options,
  defaultValue,
  required = true,
  onValueChange,
}: {
  label: string;
  name: string;
  options: ValueOption[];
  defaultValue?: string;
  required?: boolean;
  onValueChange?: (value: string) => void;
}) {
  return <SearchableSelect label={label} name={name} options={options} defaultValue={defaultValue} placeholder="Search or choose..." required={required} onValueChange={onValueChange} />;
}

export function DeleteFeeRecordForm({
  recordId,
  recordType,
}: {
  recordId: number;
  recordType: "group" | "type" | "discount" | "student-discount" | "structure";
}) {
  const action: FeeDeleteAction = {
    group: deleteFeeGroup,
    type: deleteFeeType,
    discount: deleteFeeDiscount,
    "student-discount": deleteStudentFeeDiscount,
    structure: deleteFeeStructure,
  }[recordType];
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="recordId" value={recordId} />
      <AdminDeleteButton label="Delete fee record" />
      {pending && <span className="text-xs text-slate-500">Deleting...</span>}
      {state.error && <p role="alert" className="text-xs text-rose-600">{state.error}</p>}
      {state.message && <p role="status" className="text-xs text-emerald-700">{state.message}</p>}
    </form>
  );
}

export function FeeGroupForm({
  record,
}: {
  record?: { id: number; name: string; description: string | null };
}) {
  return (
    <ActionForm
      action={createFeeGroup}
      title={record ? "Edit fee group" : "Add fee group"}
      submitLabel={record ? "Save group" : "Add group"}
      recordId={record?.id}
    >
      <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        <Field label="Group name" name="name" placeholder="Tuition" defaultValue={record?.name} />
        <Field label="Description" name="description" required={false} placeholder="Optional notes" defaultValue={record?.description} />
      </div>
    </ActionForm>
  );
}

export function FeeTypeForm({
  groups,
  record,
}: {
  groups: FeeOption[];
  record?: { id: number; name: string; description: string | null; feeGroupId: number };
}) {
  return (
    <ActionForm
      action={createFeeType}
      title={record ? "Edit fee type" : "Add fee type"}
      submitLabel={record ? "Save type" : "Add type"}
      recordId={record?.id}
    >
      <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        <SelectField label="Fee group" name="feeGroupId" options={groups} defaultValue={record?.feeGroupId} />
        <Field label="Fee type" name="name" placeholder="Term 1" defaultValue={record?.name} />
        <div className="sm:col-span-2">
          <Field label="Description" name="description" required={false} placeholder="Optional notes" defaultValue={record?.description} />
        </div>
      </div>
    </ActionForm>
  );
}

export function FeeDiscountForm({
  currencies,
  defaultCurrency,
  record,
}: {
  currencies: CurrencyOption[];
  defaultCurrency: string;
  record?: {
    id: number;
    name: string;
    code: string;
    description: string | null;
    scholarshipCategory: string | null;
    discountType: string;
    value: string;
    currency: string;
    frequency: string;
  };
}) {
  const [scholarshipCategory, setScholarshipCategory] = useState(record?.scholarshipCategory ?? "");
  return (
    <ActionForm
      action={createFeeDiscount}
      title={record ? "Edit discount" : "Create discount"}
      submitLabel={record ? "Save discount" : "Add discount"}
      recordId={record?.id}
    >
      <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        <Field label="Discount name" name="name" placeholder="Sibling discount" defaultValue={record?.name} />
        <Field label="Discount code" name="code" placeholder="SIBLING" defaultValue={record?.code} />
        <div className="sm:col-span-2">
          <Field label="Description" name="description" required={false} defaultValue={record?.description} />
        </div>
        <ValueSelectField label="Scholarship category" name="scholarshipCategory" options={[
          { value: "", label: "Discount only (not a scholarship)" },
          { value: "full", label: "Full scholarship" },
          { value: "partial", label: "Partial scholarship" },
        ]} defaultValue={record?.scholarshipCategory ?? ""} required={false} onValueChange={setScholarshipCategory} />
        {scholarshipCategory === "full" ? (
          <div className="rounded-xl border border-violet-100 bg-violet-50 p-3 text-sm text-violet-900 sm:col-span-2">
            <input type="hidden" name="discountType" value="percentage" />
            <input type="hidden" name="value" value="100" />
            <input type="hidden" name="currency" value={record?.currency ?? defaultCurrency} />
            Full scholarship automatically covers 100% of each applicable fee. The discount method and amount are set for you.
          </div>
        ) : (
          <>
            <ValueSelectField label="Discount method" name="discountType" options={[
              { value: "fixed", label: "Fixed amount" },
              { value: "percentage", label: "Percentage" },
            ]} defaultValue={record?.discountType} />
            <Field label="Value (amount or percent)" name="value" type="number" defaultValue={record?.value} />
            <ValueSelectField label="Currency for fixed discounts" name="currency" options={currencies}
              defaultValue={record?.currency ?? defaultCurrency} />
          </>
        )}
        <ValueSelectField label="Frequency" name="frequency" options={[
          { value: "one_time", label: "One time" },
          { value: "yearly", label: "Yearly" },
        ]} defaultValue={record?.frequency} />
      </div>
    </ActionForm>
  );
}

export function StudentFeeDiscountForm({
  students,
  discounts,
  feeTypes,
  record,
}: {
  students: FeeOption[];
  discounts: FeeOption[];
  feeTypes: FeeOption[];
  record?: {
    studentId: number;
    feeTypeId: number;
    discountId: number;
    note: string | null;
  };
}) {
  return (
  <ActionForm
    action={assignStudentFeeDiscount}
    title={record ? "Edit student discount or scholarship" : "Assign a student discount or scholarship"}
    submitLabel={record ? "Save assignment" : "Assign discount"}
  >
      <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        <SelectField label="Student" name="studentId" options={students} defaultValue={record?.studentId} />
        <SelectField label="Fee type" name="feeTypeId" options={feeTypes} defaultValue={record?.feeTypeId} />
        <SelectField label="Discount" name="discountId" options={discounts} defaultValue={record?.discountId} />
        <Field label="Note" name="note" required={false} placeholder="Optional reason or approval reference" defaultValue={record?.note} />
      </div>
    </ActionForm>
  );
}

export function FeeStructureForm({
  branches,
  years,
  terms,
  students,
  classes,
  groups,
  types,
  currencies,
  defaultCurrency,
  record,
}: {
  branches: FeeOption[];
  years: FeeOption[];
  terms: FeeOption[];
  students: FeeOption[];
  classes: FeeOption[];
  groups: FeeOption[];
  types: FeeTypeOption[];
  currencies: CurrencyOption[];
  defaultCurrency: string;
  record?: {
    id: number;
    branchId: number;
    academicYearId: number;
    academicTermId: number | null;
    studentId: number | null;
    billingCategory: "all" | "day_scholar" | "boarder";
    classLevelId: number;
    feeGroupId: number;
    feeTypeId: number;
    amount: string;
    currency: string;
    dueDate: string;
    fineType: string;
    fineValue: string;
  };
}) {
  const [selectedGroupId, setSelectedGroupId] = useState(
    record ? String(record.feeGroupId) : "",
  );
  const typesForSelectedGroup = types.filter((type) => String(type.feeGroupId) === selectedGroupId);

  return (
    <ActionForm
      action={createFeeStructure}
      title={record ? "Edit fee structure" : "Set up fee structure"}
      submitLabel={record ? "Save structure" : "Save structure"}
      recordId={record?.id}
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        <SelectField label="Branch" name="branchId" options={branches} defaultValue={record?.branchId} />
        <SelectField label="Academic year" name="academicYearId" options={years} defaultValue={record?.academicYearId} />
        <SearchableSelect
          label="Academic term (optional)"
          name="academicTermId"
          options={[
            { value: "", label: "Entire academic year" },
            ...terms.map((term) => ({ value: String(term.id), label: term.label })),
          ]}
          defaultValue={record?.academicTermId ? String(record.academicTermId) : ""}
          placeholder="Search a term or use the full academic year..."
          required={false}
        />
        <SearchableSelect
          label="Student-specific charge (optional)"
          name="studentId"
          options={[
            { value: "", label: "Apply to the whole class" },
            ...students.map((student) => ({ value: String(student.id), label: student.label })),
          ]}
          placeholder="Search a student or leave blank for the whole class..."
          defaultValue={record?.studentId ? String(record.studentId) : ""}
          required={false}
        />
        <ValueSelectField label="Applies to" name="billingCategory" options={[
          { value: "all", label: "All students" },
          { value: "day_scholar", label: "Day scholars" },
          { value: "boarder", label: "Boarders" },
        ]} defaultValue={record?.billingCategory ?? "all"} />
        <p className="text-xs text-slate-500 sm:col-span-2 xl:col-span-3">
          A category-specific charge replaces an all-student charge for the same fee type and term. Different fee types still add together.
        </p>
        <SelectField label="Class" name="classLevelId" options={classes} defaultValue={record?.classLevelId} />
        <SearchableSelect
          label="Fee group"
          name="feeGroupId"
          options={groups.map((group) => ({ value: String(group.id), label: group.label }))}
          defaultValue={record ? String(record.feeGroupId) : ""}
          placeholder="Search or choose a fee group..."
          required
          onValueChange={setSelectedGroupId}
        />
        <SearchableSelect
          key={selectedGroupId}
          label="Fee type"
          name="feeTypeId"
          options={typesForSelectedGroup.map((type) => ({ value: String(type.id), label: type.label }))}
          defaultValue={
            record && String(record.feeGroupId) === selectedGroupId
              ? String(record.feeTypeId)
              : ""
          }
          placeholder={
            !selectedGroupId
              ? "Select a fee group first"
              : typesForSelectedGroup.length
                ? "Search fee types in this group..."
                : "No fee types assigned to this group"
          }
          emptyLabel="No fee types are assigned to this group."
          required
          disabled={!selectedGroupId || !typesForSelectedGroup.length}
        />
        <ValueSelectField label="Currency" name="currency" options={currencies}
          defaultValue={record?.currency ?? defaultCurrency} />
        <Field label="Amount" name="amount" type="number" defaultValue={record?.amount} />
        <Field label="Due date" name="dueDate" type="date" defaultValue={record?.dueDate} />
        <ValueSelectField label="Late fine" name="fineType" options={[
          { value: "none", label: "No fine" },
          { value: "fixed", label: "Fixed amount" },
          { value: "percentage", label: "Percentage of fee" },
        ]} defaultValue={record?.fineType} />
        <Field label="Fine value (0 for none)" name="fineValue" type="number" defaultValue={record?.fineValue ?? "0"} />
      </div>
    </ActionForm>
  );
}

export function GenerateInvoicesForm({
  classes,
  academicYears,
  defaultAcademicYearId,
  students,
}: {
  classes: InvoiceClassOption[];
  academicYears: FeeOption[];
  defaultAcademicYearId: number;
  students: FeeOption[];
}) {
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState(defaultAcademicYearId);
  const [selectedClassIds, setSelectedClassIds] = useState<number[]>([]);
  const availableClasses = classes.filter((classOption) =>
    classOption.academicYearIds.includes(selectedAcademicYearId),
  );

  return (
    <ActionForm action={generateStudentFeeInvoices} title="Generate student invoices" submitLabel="Generate invoices">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">Invoice format</legend>
        <label className="flex items-start gap-2 rounded-xl border border-violet-200 bg-violet-50 p-3 text-sm text-slate-700">
          <input
            type="radio"
            name="invoiceMode"
            value="consolidated"
            defaultChecked
            className="mt-0.5 size-4 text-violet-700"
          />
          <span>
            <strong className="block text-slate-900">Consolidated by student and term</strong>
            Combine all fee items for a term and currency into one invoice. It uses the latest item due date, and item late fees apply after that date.
          </span>
        </label>
        <label className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700">
          <input
            type="radio"
            name="invoiceMode"
            value="individual"
            className="mt-0.5 size-4 text-violet-700"
          />
          <span>
            <strong className="block text-slate-900">One invoice per fee item</strong>
            Keep the current invoice format.
          </span>
        </label>
      </fieldset>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Academic year
        <select
          name="academicYearId"
          value={selectedAcademicYearId}
          onChange={(event) => {
            const academicYearId = Number(event.currentTarget.value);
            setSelectedAcademicYearId(academicYearId);
            setSelectedClassIds((current) => current.filter((id) =>
              classes.some((classOption) =>
                classOption.id === id && classOption.academicYearIds.includes(academicYearId),
              ),
            ));
          }}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900"
          required
        >
          {academicYears.map((year) => <option key={year.id} value={year.id}>{year.label}</option>)}
        </select>
      </label>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">Select classes (listed by class)</legend>
        <div className="grid max-h-64 gap-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
          {availableClasses.map((classOption) => (
            <label key={classOption.id} className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm text-slate-700">
              <input
                type="checkbox"
                name="classLevelIds"
                value={classOption.id}
                checked={selectedClassIds.includes(classOption.id)}
                onChange={(event) => setSelectedClassIds((current) => event.target.checked
                  ? [...current, classOption.id]
                  : current.filter((id) => id !== classOption.id))}
                className="size-4 rounded border-slate-300 text-violet-700"
              />
              {classOption.label}
            </label>
          ))}
          {!availableClasses.length && <p className="text-sm text-slate-500">No active classes have fee structures for this academic year.</p>}
        </div>
        <p className="text-xs leading-5 text-slate-500">
          Billing uses each enrollment&apos;s Day scholar or Boarder category. A category-specific structure replaces the general structure for that same fee type and term. Existing invoices stay unchanged; the generated result reports invoice counts by category.
        </p>
      </fieldset>
      <div>
        <SearchableSelect
          label="Student (optional)"
          name="studentId"
          options={students.map((student) => ({ value: String(student.id), label: student.label }))}
          placeholder="Search a student or leave blank for all eligible students..."
        />
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Leave blank to generate invoices for all eligible students in the selected classes.
        </p>
      </div>
    </ActionForm>
  );
}

export function RecordFeePaymentForm({
  invoiceId,
  maxAmount,
  currency,
  idempotencyKey,
  invoices,
  invoiceItems = [],
}: {
  invoiceId?: number;
  maxAmount?: string;
  currency: string;
  idempotencyKey: string;
  invoices?: PaymentInvoiceOption[];
  invoiceItems?: PaymentInvoiceItemOption[];
}) {
  const [selectedInvoiceCurrency, setSelectedInvoiceCurrency] = useState(currency);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(null);
  const [selectedInvoiceSuggestion, setSelectedInvoiceSuggestion] = useState<string | null>(null);
  const [selectedInvoiceItems, setSelectedInvoiceItems] = useState(invoiceItems);
  const [selectedInvoiceItemSuggestion, setSelectedInvoiceItemSuggestion] = useState<string | null>(null);
  return (
    <ActionForm
      action={recordFeePayment}
      title={invoices ? "Quick add payment" : "Record payment"}
      submitLabel={invoices ? "Add payment" : "Record payment"}
    >
      {invoices ? (
        <SearchableSelect
          label="Invoice"
          name="invoiceId"
          options={invoices.map((invoice) => ({
            value: String(invoice.id),
            label: invoice.label,
          }))}
          placeholder={invoices.length ? "Search or choose..." : "No invoices available"}
          required
          onValueChange={(invoiceId) => {
            const invoice = invoices.find((option) => String(option.id) === invoiceId);
            setSelectedInvoiceId(invoice?.id ?? null);
            setSelectedInvoiceCurrency(invoice?.currency ?? currency);
            setSelectedInvoiceSuggestion(invoice?.suggestedAmount ?? null);
            setSelectedInvoiceItems(invoice?.items ?? []);
            setSelectedInvoiceItemSuggestion(null);
          }}
        />
      ) : (
        <input type="hidden" name="invoiceId" value={invoiceId} />
      )}
      {invoices && (
        <div
          aria-live="polite"
          className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-800">
            Outstanding balance due
          </p>
          {selectedInvoiceSuggestion ? (
            <p className="mt-1 text-lg font-bold text-violet-950">
              {selectedInvoiceCurrency} {selectedInvoiceSuggestion}
            </p>
          ) : (
            <p className="mt-1 text-sm text-violet-800">Select an invoice to see its amount due.</p>
          )}
        </div>
      )}
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {selectedInvoiceItems.length > 1 ? (
        <SearchableSelect
          label="Fee item"
          name="invoiceItemId"
          options={[
            { value: "", label: "Automatically allocate across invoice items" },
            ...selectedInvoiceItems.map((item) => ({
              value: String(item.id),
              label: `${item.label} · ${selectedInvoiceCurrency} ${item.balance} due`,
            })),
          ]}
          placeholder="Choose an item or allocate automatically..."
          onValueChange={(itemId) => {
            const item = selectedInvoiceItems.find((option) => String(option.id) === itemId);
            setSelectedInvoiceItemSuggestion(item?.balance ?? null);
          }}
        />
      ) : (
        <input type="hidden" name="invoiceItemId" value="" />
      )}
      <SuggestedAmountField
        key={`${selectedInvoiceId ?? "unselected"}-${selectedInvoiceItemSuggestion ?? "invoice"}`}
        currency={selectedInvoiceCurrency}
        suggestion={selectedInvoiceItemSuggestion ?? selectedInvoiceSuggestion ?? maxAmount ?? null}
      />
      {invoices && <p className="text-xs text-slate-500">The payment is recorded in the selected invoice&apos;s currency.</p>}
      <ValueSelectField label="Payment method" name="paymentMethod" options={[
        { value: "cash", label: "Cash" },
        { value: "bank_transfer", label: "Bank transfer" },
        { value: "card", label: "Card" },
        { value: "mobile_money", label: "Mobile money" },
        { value: "cheque", label: "Cheque" },
        { value: "other", label: "Other" },
      ]} />
      <Field label="Reference" name="reference" required={false} placeholder="Receipt or transaction reference" />
      <Field label="Notes" name="notes" required={false} />
    </ActionForm>
  );
}

export function RecordFeeAdvanceCreditForm({
  students,
  currencies,
  defaultCurrency,
  idempotencyKey,
}: {
  students: FeeOption[];
  currencies: CurrencyOption[];
  defaultCurrency: string;
  idempotencyKey: string;
}) {
  return (
    <ActionForm action={recordFeeAdvanceCredit} title="Record advance fee payment" submitLabel="Record advance payment">
      <p className="text-sm text-slate-600">
        Record an advance payment for future fees; the credit stays on the account until applied.
      </p>
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <SelectField label="Student" name="studentId" options={students} />
      <ValueSelectField label="Currency" name="currency" options={currencies} defaultValue={defaultCurrency} />
      <Field label="Amount" name="amount" type="number" placeholder="Enter amount received" />
      <ValueSelectField label="Payment method" name="paymentMethod" options={[
        { value: "cash", label: "Cash" },
        { value: "bank_transfer", label: "Bank transfer" },
        { value: "card", label: "Card" },
        { value: "mobile_money", label: "Mobile money" },
        { value: "cheque", label: "Cheque" },
        { value: "other", label: "Other" },
      ]} />
      <Field label="Reference" name="reference" required={false} placeholder="Receipt or transaction reference" />
      <Field label="Notes" name="notes" required={false} />
    </ActionForm>
  );
}

export function ApplyFeeAdvanceCreditForm({
  studentId,
  invoices,
  idempotencyKey,
}: {
  studentId: number;
  invoices: FeeOption[];
  idempotencyKey: string;
}) {
  return (
    <ActionForm action={applyFeeAdvanceCredit} title="Apply carry-forward credit" submitLabel="Apply credit to invoice">
      <p className="text-sm text-slate-600">
        The system applies up to the invoice&apos;s remaining balance. Any unused credit stays available for later fees.
      </p>
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <SelectField label="Outstanding invoice" name="invoiceId" options={invoices} />
      <p className="text-xs text-slate-500">The advance is applied as an internal credit; no new payment is collected.</p>
    </ActionForm>
  );
}

export function BulkFeePaymentForm({
  search,
  status,
  overdue,
  branchId,
  classLevelId,
  sectionId,
  feeTypeId,
  invoiceCount,
  outstandingMinor,
  currency,
}: {
  search: string;
  status: string;
  overdue: string;
  branchId: string;
  classLevelId: string;
  sectionId: string;
  feeTypeId: string;
  invoiceCount: number;
  outstandingMinor: number;
  currency: string;
}) {
  const [state, formAction, pending] = useActionState(recordBulkFeePayments, {});
  return (
    <form action={formAction} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div>
        <h2 className="font-semibold text-slate-900">Bulk payment</h2>
        <p className="mt-1 text-sm text-slate-600">
          Collect each unpaid or partial invoice&apos;s full remaining balance from the current filters.
          {` ${invoiceCount} invoice${invoiceCount === 1 ? "" : "s"} · ${currency} ${(outstandingMinor / 100).toFixed(2)} outstanding.`}
        </p>
      </div>
      {invoiceCount > 500 && (
        <p role="status" className="text-sm font-medium text-amber-800">
          Narrow the search filters to 500 or fewer outstanding invoices before recording bulk payments.
        </p>
      )}
      <input type="hidden" name="search" value={search} />
      <input type="hidden" name="status" value={status} />
      <input type="hidden" name="overdue" value={overdue} />
      <input type="hidden" name="branchId" value={branchId} />
      <input type="hidden" name="classLevelId" value={classLevelId} />
      <input type="hidden" name="sectionId" value={sectionId} />
      <input type="hidden" name="feeTypeId" value={feeTypeId} />
      <input type="hidden" name="currency" value={currency} />
      <div className="grid gap-3 sm:grid-cols-2">
        <ValueSelectField label="Payment method" name="paymentMethod" options={[
          { value: "cash", label: "Cash" },
          { value: "bank_transfer", label: "Bank transfer" },
          { value: "card", label: "Card" },
          { value: "mobile_money", label: "Mobile money" },
          { value: "cheque", label: "Cheque" },
          { value: "other", label: "Other" },
        ]} />
        <Field label="Reference" name="reference" required={false} placeholder="Optional batch or transaction reference" />
      </div>
      <Field label="Notes" name="notes" required={false} />
      {state.error && <p role="alert" className="text-sm text-rose-600">{state.error}</p>}
      {state.message && <p role="status" className="text-sm text-emerald-700">{state.message}</p>}
      <AdminConfirmSubmitButton
        label="Record bulk payment"
        buttonText={pending ? "Recording..." : "Record payments"}
        confirmationTitle="Confirm bulk invoice payment"
        confirmationMessage={`This will record payments for up to 500 unpaid or partial invoices matching these filters, up to ${currency} ${(outstandingMinor / 100).toFixed(2)} in total. Each invoice will receive its own receipt. Continue only if this amount has been received.`}
        disabled={pending || outstandingMinor <= 0 || invoiceCount > 500}
        variant="primary"
      />
    </form>
  );
}

export function FeePaymentReversalForm({
  paymentId,
  amount,
  currency,
  idempotencyKey,
}: {
  paymentId: number;
  amount: string;
  currency: string;
  idempotencyKey: string;
}) {
  return (
    <ActionForm action={reverseFeePayment} title="Reverse or refund payment" submitLabel="Record reversal">
      <input type="hidden" name="paymentId" value={paymentId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <Field label={`Amount (${currency})`} name="amount" type="number" placeholder={amount} />
      <ValueSelectField label="Action" name="reversalType" options={[
        { value: "reversal", label: "Reverse payment" },
        { value: "refund", label: "Refund" },
      ]} />
      <Field label="Reason" name="reason" placeholder="Required audit reason" />
      <Field label="Reference" name="reference" required={false} placeholder="Optional bank or refund reference" />
      <p className="text-xs text-slate-500">Unreversed amount: {currency} {amount}. This creates a financial history record; it does not delete the payment.</p>
    </ActionForm>
  );
}

export function EditFeeInvoiceForm({
  invoice,
}: {
  invoice: {
    id: number;
    amount: string;
    discountAmount: string;
    dueDate: string;
    fineType: string;
    fineValue: string;
  };
}) {
  return (
    <ActionForm action={updateFeeInvoice} title="Edit invoice" submitLabel="Save invoice">
      <input type="hidden" name="invoiceId" value={invoice.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Invoice amount" name="amount" type="number" defaultValue={invoice.amount} />
        <Field label="Discount amount" name="discountAmount" type="number" defaultValue={invoice.discountAmount} />
        <Field label="Due date" name="dueDate" type="date" defaultValue={invoice.dueDate} />
        <ValueSelectField label="Late fine" name="fineType" options={[
          { value: "none", label: "No fine" },
          { value: "fixed", label: "Fixed amount" },
          { value: "percentage", label: "Percentage of fee" },
        ]} defaultValue={invoice.fineType} />
      </div>
      <Field label="Fine value" name="fineValue" type="number" defaultValue={invoice.fineValue} />
      <p className="text-xs text-slate-500">Item and invoice number stay fixed. If paid, change only the due date unless you record a reversal or refund.</p>
    </ActionForm>
  );
}
