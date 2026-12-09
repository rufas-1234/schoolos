"use client";

import { SearchableSelect, type SearchableSelectOption } from "@/components/searchable-select";
import { SmartFilterForm } from "@/components/smart-filter-form";

export function FeeInvoiceFilters({
  search,
  branches,
  classes,
  sections,
  feeTypes,
  currencies,
  selectedBranch,
  selectedClass,
  selectedSection,
  selectedFeeType,
  selectedStatus,
  overdueOnly,
  selectedCurrency,
  selectedSort,
  view,
}: {
  search: string;
  branches: SearchableSelectOption[];
  classes: SearchableSelectOption[];
  sections: SearchableSelectOption[];
  feeTypes: SearchableSelectOption[];
  currencies: SearchableSelectOption[];
  selectedBranch: string;
  selectedClass: string;
  selectedSection: string;
  selectedFeeType: string;
  selectedStatus: string;
  overdueOnly: boolean;
  selectedCurrency: string;
  selectedSort: string;
  view: "students" | "invoices";
}) {
  return (
    <SmartFilterForm method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-5 [&>*]:min-w-0">
      <input type="hidden" name="view" value={view} />
      <label className="min-w-0 text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-2">
        Search student or invoice
        <input
          name="search"
          type="search"
          defaultValue={search}
          autoComplete="off"
          placeholder="Name, admission, roll, or invoice number..."
          className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">Results update as you type.</span>
      </label>
      <SearchableSelect
        label="Branch"
        name="branchId"
        options={branches}
        defaultValue={selectedBranch}
        placeholder="Search branches..."
        emptyLabel="No branches found."
        autoSubmit
      />
      <SearchableSelect
        label="Class"
        name="classLevelId"
        options={classes}
        defaultValue={selectedClass}
        placeholder="Search classes..."
        dependsOn={["branchId"]}
        emptyLabel="No classes found."
        autoSubmit
      />
      <SearchableSelect
        label="Section"
        name="sectionId"
        options={sections}
        defaultValue={selectedSection}
        placeholder="Search sections..."
        dependsOn={["branchId", "classLevelId"]}
        emptyLabel="No sections found."
        autoSubmit
      />
      <SearchableSelect
        label="Fee type"
        name="feeTypeId"
        options={feeTypes}
        defaultValue={selectedFeeType}
        placeholder="Search fee types..."
        emptyLabel="No fee types found."
        autoSubmit
      />
      <SearchableSelect
        label="Payment status"
        name="status"
        options={[
          { value: "", label: "All statuses" },
          { value: "unpaid", label: "Unpaid" },
          { value: "partial", label: "Partial" },
          { value: "outstanding", label: "Outstanding (unpaid or partial)" },
          { value: "paid", label: "Paid" },
        ]}
        defaultValue={selectedStatus}
        placeholder="Search statuses..."
        autoSubmit
      />
      <SearchableSelect
        label="Due date"
        name="overdue"
        options={[
          { value: "", label: "All due dates" },
          { value: "true", label: "Overdue only" },
        ]}
        defaultValue={overdueOnly ? "true" : ""}
        placeholder="Search due dates..."
        autoSubmit
      />
      <SearchableSelect
        label="Currency"
        name="currency"
        options={currencies}
        defaultValue={selectedCurrency}
        placeholder="Search currencies..."
        autoSubmit
      />
      <SearchableSelect
        label="Sort invoices"
        name="sort"
        options={[
          { value: "recent", label: "Most recent" },
          { value: "fee-type-asc", label: "Fee type A–Z" },
          { value: "fee-type-desc", label: "Fee type Z–A" },
        ]}
        defaultValue={selectedSort}
        placeholder="Choose sorting..."
        autoSubmit
      />
      <div className="flex items-end sm:col-span-2 xl:col-span-1">
        <button className="w-full rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800">
          Search invoices
        </button>
      </div>
    </SmartFilterForm>
  );
}
