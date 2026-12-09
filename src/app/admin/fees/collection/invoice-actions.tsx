"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useActionState } from "react";
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { sendFeeDocumentEmail, type FeeActionState } from "../actions";

type ReceiptAction = {
  publicId: string;
  receiptNumber: string;
};

export function FeeInvoiceActions({
  invoicePublicId,
  invoiceNumber,
  studentId,
  receipts,
  children,
}: {
  invoicePublicId: string;
  invoiceNumber: string;
  studentId: number;
  receipts: ReceiptAction[];
  children: ReactNode;
}) {
  const [state, emailAction, pending] = useActionState<FeeActionState, FormData>(
    sendFeeDocumentEmail,
    {},
  );
  const invoiceHref = `/admin/fees/invoices/print?invoiceId=${encodeURIComponent(invoicePublicId)}`;
  const studentInvoicesHref = `/admin/fees/invoices/print?studentId=${studentId}`;
  const statementHref = `/admin/fees/invoices/statement?studentId=${studentId}`;
  const [latestReceipt, ...olderReceipts] = receipts;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Actions for invoice ${invoiceNumber}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            Actions <ChevronDown size={14} aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>Invoice actions</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <form action={emailAction}>
            <input type="hidden" name="documentType" value="invoice" />
            <input type="hidden" name="publicId" value={invoicePublicId} />
            <DropdownMenuItem asChild>
              <button type="submit" disabled={pending}>
                {pending ? "Emailing invoice..." : "Email invoice PDF"}
              </button>
            </DropdownMenuItem>
          </form>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={invoiceHref} target="_blank" rel="noopener noreferrer">
              {receipts.length ? "View invoice" : "Print invoice"}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={studentInvoicesHref} target="_blank" rel="noopener noreferrer">
              Print student invoices
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={statementHref} target="_blank" rel="noopener noreferrer">
              Print consolidated statement
            </Link>
          </DropdownMenuItem>
          {olderReceipts.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Earlier receipts</DropdownMenuLabel>
              {olderReceipts.map((receipt) => (
                <DropdownMenuItem key={receipt.publicId} asChild>
                  <Link
                    href={`/admin/fees/receipt/${encodeURIComponent(receipt.publicId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Print receipt {receipt.receiptNumber}
                  </Link>
                </DropdownMenuItem>
              ))}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {latestReceipt && (
        <Link
          href={`/admin/fees/receipt/${encodeURIComponent(latestReceipt.publicId)}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Print latest receipt ${latestReceipt.receiptNumber}`}
          className="inline-flex h-9 items-center rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          Print receipt
        </Link>
      )}
      {children}
      {(state.error || state.message) && (
        <p
          role={state.error ? "alert" : "status"}
          className={`basis-full text-xs ${state.error ? "text-rose-700" : "text-emerald-700"}`}
        >
          {state.error ?? state.message}
        </p>
      )}
    </div>
  );
}
