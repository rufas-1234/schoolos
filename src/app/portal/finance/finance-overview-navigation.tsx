"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

type Mode = "finance" | "fees";

export function FinanceOverviewNavigation({
  mode,
  canManageFees,
  canManageFeeSetup,
  canManageAccounts,
  canManageInventory,
}: {
  mode: Mode;
  canManageFees: boolean;
  canManageFeeSetup: boolean;
  canManageAccounts: boolean;
  canManageInventory: boolean;
}) {
  const router = useRouter();
  const options = mode === "fees"
    ? [
      { href: "/admin/fees/overview", label: "Fees overview" },
      ...(canManageFees ? [
        { href: "/admin/fees/collection", label: "Fee collection" },
        { href: "/admin/fees/reports", label: "Fee reports" },
      ] : []),
      ...(canManageFeeSetup ? [
        { href: "/admin/fees", label: "Fee setup" },
        { href: "/admin/fees?section=discounts", label: "Scholarships & discounts" },
        { href: "/admin/fees?section=invoices", label: "Student invoices" },
      ] : []),
    ]
    : [
      { href: "/admin/finance", label: "Finance overview" },
      ...(canManageFees ? [
        { href: "/admin/fees/overview", label: "Fees overview" },
        { href: "/admin/fees/collection", label: "Fee collection" },
        { href: "/admin/fees/reports", label: "Fee reports" },
      ] : []),
      ...(canManageAccounts ? [
        { href: "/admin/accounts?section=profit", label: "Accounts" },
        { href: "/admin/accounts?section=income", label: "Income" },
        { href: "/admin/accounts?section=expenses", label: "Expenses" },
        { href: "/admin/accounts/budgets", label: "Budgets" },
        { href: "/admin/accounts?section=bank", label: "Bank accounts" },
      ] : []),
      ...(canManageInventory ? [{ href: "/admin/inventory", label: "Inventory" }] : []),
    ];

  return (
    <>
      <label className="block space-y-1.5 text-sm font-medium text-slate-700 xl:hidden">
        {mode === "fees" ? "Fees section" : "Finance section"}
        <select
          aria-label={mode === "fees" ? "Fees section" : "Finance section"}
          value={mode === "fees" ? "/admin/fees/overview" : "/admin/finance"}
          onChange={(event) => router.push(event.currentTarget.value)}
          className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-base font-semibold text-slate-800 shadow-sm"
        >
          {options.map((option) => <option key={option.href} value={option.href}>{option.label}</option>)}
        </select>
      </label>
      <nav aria-label={mode === "fees" ? "Fee sections" : "Finance sections"} className="hidden max-w-full flex-nowrap gap-2 overflow-x-auto pb-1 xl:flex">
        {options.map((option, index) => (
          <Link
            key={option.href}
            href={option.href}
            aria-current={index === 0 ? "page" : undefined}
            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 sm:px-4 sm:py-2.5 sm:text-sm ${index === 0 ? "bg-violet-700 text-white" : mode === "finance" ? "bg-white text-slate-600 hover:bg-violet-50 hover:text-violet-800" : "border border-slate-100 bg-white text-slate-600 hover:bg-violet-50 hover:text-violet-800"}`}
          >
            {option.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
