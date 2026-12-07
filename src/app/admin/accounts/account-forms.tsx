"use client";

import { DateInput } from "@/components/ui/date-input";
import { useActionState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AdminConfirmSubmitButton, AdminRecordDialog } from "@/components/admin-data-table";
import { SearchableSelect } from "@/components/searchable-select";
import { SmartFilterForm } from "@/components/smart-filter-form";
import {
  createAccountTransaction,
  createChartAccount,
  createFundTransfer,
  createSchoolBankAccount,
  deleteChartAccount,
  payStaffPayrollRecord,
  reviewAccountTransaction,
  updateChartAccount,
  type AccountActionState,
} from "./actions";

export type AccountOption = { id: number; label: string };
export type AccountCurrencyOption = { code: string; label: string };
export type ChartAccountRecord = {
  id: number;
  code: string;
  name: string;
  accountType: string;
  description: string | null;
  status: string;
};

export function AccountSectionSelect({
  section,
  from,
  to,
  options,
}: {
  section: string;
  from: string;
  to: string;
  options: Array<{ id: string; label: string }>;
}) {
  const router = useRouter();
  return (
    <label className="block space-y-1.5 text-sm font-medium text-slate-700 lg:hidden">
      Accounts section
      <select
        aria-label="Accounts section"
        value={section}
        onChange={(event) => {
          const selectedSection = event.currentTarget.value;
          const params = new URLSearchParams({ section: selectedSection });
          if (selectedSection === "profit") {
            params.set("from", from);
            params.set("to", to);
          }
          router.push(`/admin/accounts?${params.toString()}`);
        }}
        className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-base font-semibold text-slate-800 shadow-sm"
      >
        {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
    </label>
  );
}

function ActionForm({
  action,
  title,
  titleClassName = "text-slate-900",
  children,
}: {
  action: (state: AccountActionState, formData: FormData) => Promise<AccountActionState>;
  title: string;
  titleClassName?: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <h3 className={`font-semibold ${titleClassName}`}>{title}</h3>
      {children}
      {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-700">{state.message ?? "Saved successfully."}</p>}
      <button disabled={pending} className="rounded-lg bg-violet-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {pending ? "Saving..." : "Save"}
      </button>
    </form>
  );
}

function TextField({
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
  defaultValue?: string;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm text-slate-700">
      <span className="mb-1 block font-medium">{label}</span>
      {type === "date"
        ? <DateInput name={name} required={required} defaultValue={defaultValue ?? ""} placeholder={placeholder} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        : <input name={name} type={type} required={required} defaultValue={defaultValue} placeholder={placeholder}
          step={type === "number" ? "any" : undefined}
          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />}
    </label>
  );
}

function SelectField({
  label,
  name,
  options,
  required = true,
}: {
  label: string;
  name: string;
  options: AccountOption[];
  required?: boolean;
}) {
  return (
    <SearchableSelect label={label} name={name} required={required}
      options={[{ value: "", label: required ? "Choose..." : "None" }, ...options.map((option) => ({ value: String(option.id), label: option.label }))]}
      placeholder={`Search ${label.toLocaleLowerCase()}...`} />
  );
}

function CurrencyField({
  currencies,
  defaultValue,
}: {
  currencies: AccountCurrencyOption[];
  defaultValue: string;
}) {
  return (
    <label className="block text-sm text-slate-700">
      <span className="mb-1 block font-medium">Currency</span>
      <select name="currency" defaultValue={defaultValue} required
        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
        {currencies.map((currency) => <option key={currency.code} value={currency.code}>{currency.label}</option>)}
      </select>
    </label>
  );
}

export function AccountForms({
  section,
  assetAccounts,
  incomeAccounts,
  expenseAccounts,
  banks,
  currencies,
  defaultCurrency,
  currentDate,
}: {
  section: string;
  assetAccounts: AccountOption[];
  incomeAccounts: AccountOption[];
  expenseAccounts: AccountOption[];
  banks: AccountOption[];
  currencies: AccountCurrencyOption[];
  defaultCurrency: string;
  currentDate: string;
}) {
  return (
    <div className="grid gap-3">
      {section === "chart" && <ActionForm action={createChartAccount} title="Add chart of account">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <TextField label="Account code" name="code" placeholder="4000" />
          <TextField label="Account name" name="name" placeholder="Donations income" />
          <label className="block text-sm text-slate-700">
            <span className="mb-1 block font-medium">Account type</span>
            <select name="accountType" className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
              <option value="asset">Asset</option><option value="liability">Liability</option><option value="equity">Equity</option>
              <option value="income">Income</option><option value="expense">Expense</option>
            </select>
          </label>
          <TextField label="Description" name="description" required={false} />
        </div>
      </ActionForm>}

      {section === "bank" && <ActionForm action={createSchoolBankAccount} title="Add bank / cash account">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <TextField label="Bank or provider" name="bankName" />
          <TextField label="Account display name" name="accountName" placeholder="School operating account" />
          <TextField label="Account number (only last 4 are stored)" name="accountNumber" required={false} />
          <CategoryField type="asset" options={assetAccounts} />
          <CurrencyField currencies={currencies} defaultValue={defaultCurrency} />
          <TextField label="Opening balance" name="openingBalance" type="number" defaultValue="0" />
        </div>
      </ActionForm>}

      {section === "income" && <ActionForm action={createAccountTransaction} title="Add income" titleClassName="text-blue-700">
        <input type="hidden" name="transactionType" value="income" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <CategoryField type="income" options={incomeAccounts} />
          <SelectField label="Deposit to bank / cash" name="bankAccountId" options={banks} required={false} />
          <CurrencyField currencies={currencies} defaultValue={defaultCurrency} />
          <TextField label="Date" name="transactionDate" type="date" defaultValue={currentDate} />
          <TextField label="Amount" name="amount" type="number" />
          <TextField label="Description" name="description" />
          <TextField label="Received from" name="payee" required={false} />
          <TextField label="Reference" name="reference" required={false} />
        </div>
      </ActionForm>}

      {section === "expenses" && <ActionForm action={createAccountTransaction} title="Add expense" titleClassName="text-blue-700">
        <input type="hidden" name="transactionType" value="expense" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <CategoryField type="expense" options={expenseAccounts} />
          <SelectField label="Paid from bank / cash" name="bankAccountId" options={banks} required={false} />
          <CurrencyField currencies={currencies} defaultValue={defaultCurrency} />
          <TextField label="Date" name="transactionDate" type="date" defaultValue={currentDate} />
          <TextField label="Amount" name="amount" type="number" />
          <TextField label="Description" name="description" placeholder="Staff expense, supplies, utilities..." />
          <TextField label="Paid to" name="payee" required={false} />
          <TextField label="Reference" name="reference" required={false} />
        </div>
      </ActionForm>}

      {section === "transfers" && <ActionForm action={createFundTransfer} title="Transfer funds">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <SelectField label="From account" name="sourceBankAccountId" options={banks} />
          <SelectField label="To account" name="destinationBankAccountId" options={banks} />
          <TextField label="Date" name="transferDate" type="date" defaultValue={currentDate} />
          <TextField label="Amount" name="amount" type="number" />
          <TextField label="Reference" name="reference" required={false} />
          <TextField label="Note" name="note" required={false} />
        </div>
      </ActionForm>}
    </div>
  );
}

export function ChartAccountRowActions({
  account,
  isReferenced,
  isSystemAccount,
}: {
  account: ChartAccountRecord;
  isReferenced: boolean;
  isSystemAccount: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <AdminRecordDialog title={`Chart account · ${account.code}`} mode="view" showLabel>
        <dl className="grid gap-3 text-sm sm:grid-cols-[9rem_1fr]">
          <dt className="font-semibold text-slate-600">Account code</dt><dd>{account.code}</dd>
          <dt className="font-semibold text-slate-600">Account name</dt><dd>{account.name}</dd>
          <dt className="font-semibold text-slate-600">Type</dt><dd className="capitalize">{account.accountType}</dd>
          <dt className="font-semibold text-slate-600">Description</dt><dd className="whitespace-pre-wrap">{account.description || "—"}</dd>
          <dt className="font-semibold text-slate-600">Status</dt><dd className="capitalize">{account.status}</dd>
          <dt className="font-semibold text-slate-600">Usage</dt>
          <dd>{isSystemAccount ? "Standard school account" : isReferenced ? "Used by school records" : "Not currently used"}</dd>
        </dl>
      </AdminRecordDialog>
      <AdminRecordDialog title={`Edit chart account · ${account.code}`} mode="edit" showLabel>
        <UpdateChartAccountForm account={account} canEditCodeAndType={!isReferenced && !isSystemAccount} canChangeStatus={!isSystemAccount} />
      </AdminRecordDialog>
      {!isReferenced && !isSystemAccount
        ? <DeleteChartAccountForm account={account} />
        : <span className="text-xs text-slate-500">{isSystemAccount ? "Standard" : "In use"}</span>}
    </div>
  );
}

function UpdateChartAccountForm({
  account,
  canEditCodeAndType,
  canChangeStatus,
}: {
  account: ChartAccountRecord;
  canEditCodeAndType: boolean;
  canChangeStatus: boolean;
}) {
  const [state, formAction, pending] = useActionState(updateChartAccount, {});
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={account.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">
          Account code
          <input name="code" required maxLength={30} defaultValue={account.code} readOnly={!canEditCodeAndType}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 read-only:bg-slate-50" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Account name
          <input name="name" required maxLength={160} defaultValue={account.name}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Account type
          {canEditCodeAndType ? (
            <select name="accountType" defaultValue={account.accountType}
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
              <option value="asset">Asset</option><option value="liability">Liability</option><option value="equity">Equity</option>
              <option value="income">Income</option><option value="expense">Expense</option>
            </select>
          ) : (
            <>
              <input type="hidden" name="accountType" value={account.accountType} />
              <span className="mt-1 flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 capitalize">{account.accountType}</span>
            </>
          )}
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Status
          {canChangeStatus ? (
            <select name="status" defaultValue={account.status}
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
              <option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
          ) : (
            <>
              <input type="hidden" name="status" value={account.status} />
              <span className="mt-1 flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 capitalize">{account.status} · standard account</span>
            </>
          )}
        </label>
        <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
          Description
          <textarea name="description" maxLength={500} defaultValue={account.description ?? ""}
            className="mt-1 min-h-24 w-full rounded-lg border border-slate-200 bg-white px-3 py-2" />
        </label>
      </div>
      {!canEditCodeAndType && (
        <p className="text-xs leading-5 text-slate-500">
          Account code and type are locked for standard accounts and accounts already used in school records.
        </p>
      )}
      {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-700">{state.message}</p>}
      <button type="submit" disabled={pending}
        className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
        {pending ? "Saving..." : "Save account"}
      </button>
    </form>
  );
}

function DeleteChartAccountForm({ account }: { account: ChartAccountRecord }) {
  const [state, formAction, pending] = useActionState(deleteChartAccount, {});
  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="id" value={account.id} />
      <AdminConfirmSubmitButton
        label={`Delete chart account ${account.code} · ${account.name}`}
        buttonText={pending ? "Deleting..." : "Delete"}
        confirmationTitle="Delete this chart account?"
        confirmationMessage="Only unused accounts can be deleted. Accounts used by transactions, ledger entries, budgets, or bank accounts must be deactivated instead."
        variant="danger"
      />
      {state.error && <span role="alert" className="max-w-48 text-xs text-rose-700">{state.error}</span>}
      {state.success && <span role="status" className="text-xs text-emerald-700">{state.message}</span>}
    </form>
  );
}

export function PayrollPaymentForm({
  payrollPublicId,
  banks,
  expenseAccounts,
  defaultExpenseAccountId,
  currentDate,
}: {
  payrollPublicId: string;
  banks: AccountOption[];
  expenseAccounts: AccountOption[];
  defaultExpenseAccountId: string;
  currentDate: string;
}) {
  const [state, formAction, pending] = useActionState(payStaffPayrollRecord, {});
  return (
    <form action={formAction} className="min-w-[34rem] space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <input type="hidden" name="payrollPublicId" value={payrollPublicId} />
      <div className="grid gap-2 sm:grid-cols-2">
        <SearchableSelect
          label="Pay from"
          name="bankAccountId"
          options={banks.map((bank) => ({ value: String(bank.id), label: bank.label }))}
          placeholder="Search bank or cash account..."
          required
        />
        <SearchableSelect
          label="Expense category"
          name="categoryAccountId"
          options={expenseAccounts.map((account) => ({ value: String(account.id), label: account.label }))}
          defaultValue={defaultExpenseAccountId}
          placeholder="Search expense categories..."
          required
        />
        <label className="block text-xs font-medium text-slate-700">
          Payment date
          <DateInput name="paidDate" required defaultValue={currentDate}
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm" />
        </label>
        <label className="block text-xs font-medium text-slate-700">
          Reference (optional)
          <input name="reference" maxLength={120} placeholder="Transfer or cheque reference"
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm" />
        </label>
      </div>
      {state.error && <p role="alert" className="text-xs text-rose-700">{state.error}</p>}
      {state.success && <p role="status" className="text-xs text-emerald-700">{state.message}</p>}
      <button type="submit" disabled={pending}
        className="rounded-lg bg-violet-700 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50">
        {pending ? "Recording payment..." : "Confirm payment"}
      </button>
    </form>
  );
}

function CategoryField({
  type,
  options,
}: {
  type: "asset" | "income" | "expense";
  options: AccountOption[];
}) {
  const label = type === "asset" ? "asset" : type;
  const existingFieldName = type === "asset" ? "chartAccountId" : "categoryAccountId";
  const newFieldName = type === "asset" ? "newAssetAccountName" : "newCategoryName";
  return (
    <div className="space-y-2">
      <SelectField
        label={type === "asset" ? "Linked asset account" : `Existing ${label} category`}
        name={existingFieldName}
        options={options}
        required={false}
      />
      <TextField
        label={`Or create ${label} ${type === "asset" ? "account" : "category"}`}
        name={newFieldName}
        required={false}
        placeholder={type === "income" ? "Donations, grants..." : type === "expense" ? "Utilities, supplies..." : "Cash, operating account..."}
      />
      <p className="text-xs leading-5 text-slate-500">
        A new {type === "asset" ? "account" : "category"} is added to the chart automatically. Choose an existing one or enter a new one.
      </p>
    </div>
  );
}

export function ReviewTransactionForm({ transactionId }: { transactionId: number }) {
  const [state, formAction, pending] = useActionState(reviewAccountTransaction, {});
  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="transactionId" value={transactionId} />
      <button name="decision" value="approved" disabled={pending} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Approve</button>
      <button name="decision" value="rejected" disabled={pending} className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-50">Reject</button>
      {state.error && <span role="alert" className="text-xs text-rose-700">{state.error}</span>}
      {state.success && <span role="status" className="text-xs text-emerald-700">Reviewed.</span>}
    </form>
  );
}

export function ProfitLossFilters({ from, to }: { from: string; to: string }) {
  return (
    <SmartFilterForm method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <label className="text-sm text-slate-700">From<DateInput name="from"  defaultValue={from} className="mt-1 block h-10 rounded-lg border border-slate-200 px-3" /></label>
      <label className="text-sm text-slate-700">To<DateInput name="to"  defaultValue={to} className="mt-1 block h-10 rounded-lg border border-slate-200 px-3" /></label>
      <button className="h-10 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white">Update report</button>
    </SmartFilterForm>
  );
}
