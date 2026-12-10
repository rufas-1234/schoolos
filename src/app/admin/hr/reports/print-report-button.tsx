"use client";

import { Printer } from "lucide-react";
import { printCurrentPage, usePrintDocumentMarker } from "@/components/print-button";

export function PrintReportButton({
  title = "Staff attendance report",
  pageOrientation,
  pageMargin,
  targetId,
}: {
  title?: string;
  pageOrientation?: "portrait" | "landscape";
  pageMargin?: string;
  targetId?: string;
}) {
  usePrintDocumentMarker(targetId);

  return (
    <button
      type="button"
      onClick={() => printCurrentPage({ title, targetId, pageOrientation, pageMargin })}
      className="print:hidden inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
    >
      <Printer size={16} />
      Print report
    </button>
  );
}
