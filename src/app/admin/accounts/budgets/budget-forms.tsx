"use client";

import { DateInput } from "@/components/ui/date-input";
import { useActionState, useState } from "react";
import Link from "next/link";
import { AdminConfirmSubmitButton } from "@/components/admin-data-table";
import { SearchableSelect, type SearchableSelectOption } from "@/components/searchable-select";
import { budgetAccountsForType, type BudgetAccountType } from "@/lib/budget-policy";
import {
  addBudgetLine,
  approveBudget,
  archiveBudget,
  createBudget,
  deleteBudgetLine,
  deleteDraftBudget,
  updateBudgetLine,
  type BudgetActionState,
} from "./actions";

function ActionMessage({ state }: { state: BudgetActionState }) {
  if (state.error) return <p role="alert" className="text-sm text-rose-700">{state.error}</p>;
  if (state.success) return <p role="status" className="text-sm text-emerald-700">{state.message}</p>;
  return null;
}

export function CreateBudgetForm({
  currencies,
  defaultCurrency,
  year,
}: {
  currencies: Array<{ code: string; label: string }>;
  defaultCurrency: string;
  year: string;
}) {
  const [state, formAction, pending] = useActionState(createBudget, {});
  return (
    <form action={formAction} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Create a budget</h2>
        <p className="mt-1 text-sm text-slate-600">Set the financial period and currency, then add income or expense account allocations.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-sm font-medium text-slate-700">
          Budget name
          <input name="name" type="text" maxLength={160} required defaultValue={`Operating budget ${year}`}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Start date
          <DateInput name="startDate"  required defaultValue={`${year}-01-01`}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          End date
          <DateInput name="endDate"  required defaultValue={`${year}-12-31`}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Currency
          <select name="currency" defaultValue={defaultCurrency} required
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
            {currencies.map((currency) => <option key={currency.code} value={currency.code}>{currency.label}</option>)}
          </select>
        </label>
      </div>
      <ActionMessage state={state} />
      {state.budgetPublicId && (
        <Link href={`/admin/accounts/budgets/${state.budgetPublicId}`} className="inline-flex text-sm font-semibold text-violet-700 underline">
          Open budget
        </Link>
      )}
      <div>
        <button disabled={pending}
          className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          {pending ? "Creating..." : "Create budget"}
        </button>
      </div>
    </form>
  );
}

export function AddBudgetLineForm({
  budgetPublicId,
  accounts,
}: {
  budgetPublicId: string;
  accounts: Array<SearchableSelectOption & { accountType: BudgetAccountType }>;
}) {
  const [state, formAction, pending] = useActionState(addBudgetLine, {});
  const [accountType, setAccountType] = useState<BudgetAccountType>("expense");
  const accountOptions = budgetAccountsForType(accounts, accountType);
  return (
    <form action={formAction} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
      <input type="hidden" name="budgetPublicId" value={budgetPublicId} />
      <label className="block text-sm font-medium text-slate-700">
        Allocation type
        <select
          name="accountType"
          value={accountType}
          onChange={(event) => {
            if (event.target.value === "income" || event.target.value === "expense") {
              setAccountType(event.target.value);
            }
          }}
          className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3"
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
      </label>
      <SearchableSelect
        key={accountType}
        label={`${accountType === "income" ? "Income" : "Expense"} account`}
        name="accountId"
        required
        options={accountOptions}
        placeholder={`Search ${accountType} accounts...`}
        emptyLabel={`No active ${accountType} accounts are available.`}
      />
      <label className="block text-sm font-medium text-slate-700">
        Budget amount
        <input name="amount" type="number" min="0.01" step="0.01" required
          className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Note
        <input name="note" type="text" maxLength={500} placeholder="Optional allocation detail"
          className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
      </label>
      <div className="space-y-2">
        <button disabled={pending}
          className="mt-6 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          {pending ? "Adding..." : "Add allocation"}
        </button>
        <ActionMessage state={state} />
      </div>
    </form>
  );
}

export function UpdateBudgetLineForm({
  budgetPublicId,
  lineId,
  amount,
  note,
}: {
  budgetPublicId: string;
  lineId: number;
  amount: string;
  note: string | null;
}) {
  const [state, formAction, pending] = useActionState(updateBudgetLine, {});
  return (
    <form action={formAction} className="min-w-[220px] space-y-2">
      <input type="hidden" name="budgetPublicId" value={budgetPublicId} />
      <input type="hidden" name="lineId" value={lineId} />
      <label className="block text-xs font-medium text-slate-600">
        Budget amount
        <input name="amount" type="number" min="0.01" step="0.01" required defaultValue={amount}
          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm" />
      </label>
      <label className="block text-xs font-medium text-slate-600">
        Note
        <input name="note" type="text" maxLength={500} defaultValue={note ?? ""}
          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm" />
      </label>
      <button disabled={pending}
        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
        {pending ? "Saving..." : "Save allocation"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}

export function DeleteBudgetLineForm({
  budgetPublicId,
  lineId,
}: {
  budgetPublicId: string;
  lineId: number;
}) {
  const [state, formAction, pending] = useActionState(deleteBudgetLine, {});
  return (
    <form action={formAction} className="mt-2 space-y-2">
      <input type="hidden" name="budgetPublicId" value={budgetPublicId} />
      <input type="hidden" name="lineId" value={lineId} />
      <AdminConfirmSubmitButton
        label="Remove budget allocation"
        buttonText={pending ? "Removing..." : "Remove"}
        confirmationTitle="Remove this allocation?"
        confirmationMessage="This removes the draft allocation from the budget. The change is recorded in the audit log."
        variant="danger"
        disabled={pending}
      />
      <ActionMessage state={state} />
    </form>
  );
}

export function ApproveBudgetForm({ budgetPublicId }: { budgetPublicId: string }) {
  const [state, formAction, pending] = useActionState(approveBudget, {});
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="budgetPublicId" value={budgetPublicId} />
      <AdminConfirmSubmitButton
        label="Approve budget"
        buttonText={pending ? "Approving..." : "Approve and lock budget"}
        confirmationTitle="Approve this budget?"
        confirmationMessage="Approval locks the budget allocations. Another approved budget in the same currency cannot overlap its period."
        variant="primary"
        disabled={pending}
      />
      <ActionMessage state={state} />
    </form>
  );
}

export function ArchiveBudgetForm({ budgetPublicId }: { budgetPublicId: string }) {
  const [state, formAction, pending] = useActionState(archiveBudget, {});
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="budgetPublicId" value={budgetPublicId} />
      <AdminConfirmSubmitButton
        label="Archive budget"
        buttonText={pending ? "Archiving..." : "Archive budget"}
        confirmationTitle="Archive this budget?"
        confirmationMessage="The approved budget will remain available for reports but will no longer block a new approved budget for this period."
        variant="neutral"
        disabled={pending}
      />
      <ActionMessage state={state} />
    </form>
  );
}

export function DeleteDraftBudgetForm({ budgetPublicId }: { budgetPublicId: string }) {
  const [state, formAction, pending] = useActionState(deleteDraftBudget, {});
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="budgetPublicId" value={budgetPublicId} />
      <AdminConfirmSubmitButton
        label="Delete draft budget"
        buttonText={pending ? "Deleting..." : "Delete draft"}
        confirmationTitle="Delete this draft budget?"
        confirmationMessage="This permanently removes its draft allocations. The deletion is recorded in the audit log."
        variant="danger"
        disabled={pending}
      />
      <ActionMessage state={state} />
    </form>
  );
}
