"use client";

import { useActionState } from "react";
import { AdminConfirmSubmitButton } from "@/components/admin-data-table";
import { clearSchoolAuditLogs, type ClearAuditLogsState } from "./actions";

const initialState: ClearAuditLogsState = {};

export function ClearLogsForm() {
  const [state, action, pending] = useActionState(clearSchoolAuditLogs, initialState);

  return (
    <div className="space-y-2">
      <form action={action}>
        <AdminConfirmSubmitButton
          label="Clear system logs"
          buttonText={pending ? "Clearing..." : "Clear logs"}
          confirmationTitle="Clear system logs?"
          confirmationMessage="This permanently removes the current school's activity history. One audit record will be kept to show who cleared the logs and when."
          disabled={pending}
          variant="danger"
          name="confirm"
          value="clear"
          showLabel
          className="h-auto min-h-10 text-sm"
        />
      </form>
      {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-700">{state.success}</p>}
    </div>
  );
}
