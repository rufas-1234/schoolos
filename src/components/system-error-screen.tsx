"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, RotateCcw } from "lucide-react";

export function SystemErrorScreen({
  error,
  retry,
  returnHref,
  returnLabel,
  message,
}: {
  error: unknown;
  retry: () => void;
  returnHref: string;
  returnLabel: string;
  message: string;
}) {
  useEffect(() => {
    console.error("Kamlytics SchoolOS page failed to load.", error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-12 text-slate-900">
      <section
        role="alert"
        className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10"
      >
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <AlertTriangle size={26} aria-hidden="true" />
        </span>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-violet-700">
          Kamlytics SchoolOS system message
        </p>
        <h1 className="mt-2 text-2xl font-bold">This page couldn&apos;t load</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
          >
            <RotateCcw size={16} aria-hidden="true" />
            Try again
          </button>
          <Link
            href={returnHref}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            {returnLabel}
          </Link>
        </div>
      </section>
    </main>
  );
}
