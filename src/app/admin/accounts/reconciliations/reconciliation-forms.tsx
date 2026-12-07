"use client";

import { DateInput } from "@/components/ui/date-input";
import { useActionState } from "react";
import Link from "next/link";
import { AdminConfirmSubmitButton } from "@/components/admin-data-table";
import { SearchableSelect, type SearchableSelectOption } from "@/components/searchable-select";
import {
  completeBankReconciliation,
  createBankReconciliation,
  deleteDraftBankReconciliation,
  matchBankStatementItem,
  unmatchBankStatementItem,
  type BankReconciliationActionState,
} from "./actions";

function ActionMessage({ state }: { state: BankReconciliationActionState }) {
  if (state.error) return <p role="alert" className="text-sm text-rose-700">{state.error}</p>;
  if (state.success) return <p role="status" className="text-sm text-emerald-700">{state.message}</p>;
  return null;
}

export function CreateBankReconciliationForm({
  bankAccounts,
  defaultStartDate,
  defaultEndDate,
}: {
  bankAccounts: SearchableSelectOption[];
  defaultStartDate: string;
  defaultEndDate: string;
}) {
  const [state, formAction, pending] = useActionState(createBankReconciliation, {});
  return (
    <form action={formAction} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Import bank statement</h2>
        <p className="mt-1 text-sm text-slate-600">Import a CSV statement to match transactions against the general ledger.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SearchableSelect
          label="Bank or cash account"
          name="bankAccountId"
          required
          options={[{ value: "", label: "Choose an account..." }, ...bankAccounts]}
          placeholder="Search bank accounts..."
        />
        <label className="block text-sm font-medium text-slate-700">
          Statement start date
          <DateInput name="startDate"  defaultValue={defaultStartDate} required
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Statement end date
          <DateInput name="endDate"  defaultValue={defaultEndDate} required
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Opening balance
          <input name="openingBalance" type="number" step="0.01" required
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Closing balance
          <input name="closingBalance" type="number" step="0.01" required
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Statement CSV
          <input name="statementCsv" type="file" accept=".csv,text/csv" required
            className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" />
          <span className="mt-1 block text-xs font-normal text-slate-500">Up to 700 KB and 1,000 transactions. The uploaded file is not retained.</span>
        </label>
      </div>
      <ActionMessage state={state} />
      {state.reconciliationPublicId && (
        <Link className="inline-flex text-sm font-semibold text-violet-700 underline"
          href={`/admin/accounts/reconciliations/${state.reconciliationPublicId}`}>
          Open imported reconciliation
        </Link>
      )}
      <div>
        <button disabled={pending}
          className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          {pending ? "Importing..." : "Import statement"}
        </button>
      </div>
    </form>
  );
}

export function MatchStatementItemForm({
  reconciliationPublicId,
  itemId,
  candidates,
}: {
  reconciliationPublicId: string;
  itemId: number;
  candidates: SearchableSelectOption[];
}) {
  const [state, formAction, pending] = useActionState(matchBankStatementItem, {});
  return (
    <form action={formAction} className="min-w-[260px] space-y-2">
      <input type="hidden" name="reconciliationPublicId" value={reconciliationPublicId} />
      <input type="hidden" name="itemId" value={itemId} />
      {candidates.length ? (
        <>
          <SearchableSelect
            label="Ledger transaction"
            name="ledgerLineId"
            required
            options={[{ value: "", label: "Choose a matching entry..." }, ...candidates]}
            placeholder="Search by date, entry, or description..."
          />
          <button disabled={pending}
            className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
            {pending ? "Matching..." : "Match"}
          </button>
        </>
      ) : (
        <p className="text-xs text-slate-500">No exact-amount ledger entry is currently available to match.</p>
      )}
      <ActionMessage state={state} />
    </form>
  );
}

export function UnmatchStatementItemForm({
  reconciliationPublicId,
  itemId,
}: {
  reconciliationPublicId: string;
  itemId: number;
}) {
  const [state, formAction, pending] = useActionState(unmatchBankStatementItem, {});
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="reconciliationPublicId" value={reconciliationPublicId} />
      <input type="hidden" name="itemId" value={itemId} />
      <button disabled={pending}
        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
        {pending ? "Unmatching..." : "Unmatch"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}

export function CompleteBankReconciliationForm({
  reconciliationPublicId,
  disabled = false,
}: {
  reconciliationPublicId: string;
  disabled?: boolean;
}) {
  const [state, formAction, pending] = useActionState(completeBankReconciliation, {});
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="reconciliationPublicId" value={reconciliationPublicId} />
      <ActionMessage state={state} />
      <button disabled={pending || disabled}
        className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
        {pending ? "Completing..." : "Complete reconciliation"}
      </button>
    </form>
  );
}

export function DeleteDraftBankReconciliationForm({
  reconciliationPublicId,
}: {
  reconciliationPublicId: string;
}) {
  const [state, formAction, pending] = useActionState(deleteDraftBankReconciliation, {});
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="reconciliationPublicId" value={reconciliationPublicId} />
      <ActionMessage state={state} />
      {state.success ? (
        <Link href="/admin/accounts/reconciliations" className="text-sm font-semibold text-violet-700 underline">
          Return to reconciliations
        </Link>
      ) : (
        <AdminConfirmSubmitButton
          label="Delete draft reconciliation"
          buttonText={pending ? "Deleting..." : "Delete draft"}
          confirmationTitle="Delete draft reconciliation?"
          confirmationMessage="This removes the imported statement rows and any draft matches. Posted ledger entries are not changed. The deletion is recorded in the audit log."
          variant="danger"
          disabled={pending}
        />
      )}
    </form>
  );
}
