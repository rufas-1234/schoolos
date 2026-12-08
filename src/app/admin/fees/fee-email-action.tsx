"use client";

import { useActionState } from "react";
import { sendFeeDocumentEmail, type FeeActionState } from "./actions";

export function FeeEmailAction({
  documentType,
  publicId,
}: {
  documentType: "invoice" | "receipt" | "advance-receipt";
  publicId: string;
}) {
  const [state, formAction, pending] = useActionState<FeeActionState, FormData>(
    sendFeeDocumentEmail,
    {},
  );
  const label = documentType === "invoice"
    ? "invoice"
    : documentType === "receipt" ? "receipt" : "advance receipt";

  return (
    <div className="space-y-1">
      <form action={formAction} className="inline">
        <input type="hidden" name="documentType" value={documentType} />
        <input type="hidden" name="publicId" value={publicId} />
        <button
          type="submit"
          disabled={pending}
          className="font-semibold text-violet-700 hover:text-violet-900 disabled:opacity-50"
        >
          {pending ? "Sending…" : `Email ${label} PDF`}
        </button>
      </form>
      {state.error && <p role="alert" className="max-w-xs text-xs text-rose-700">{state.error}</p>}
      {state.message && <p role="status" className="max-w-xs text-xs text-emerald-700">{state.message}</p>}
    </div>
  );
}
