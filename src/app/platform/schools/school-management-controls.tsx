"use client";

import { DateInput } from "@/components/ui/date-input";
import { useActionState, useState } from "react";
import { ChevronDown } from "lucide-react";
import { AdminActionDialog } from "@/components/admin-data-table";
import { AccountSetupLink } from "@/components/account-setup-link";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ExtendSchoolTrialForm } from "../subscriptions/subscription-forms";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  archiveSchool,
  permanentlyDeleteSchool,
  reinstateSchool,
  reviewSchool,
  suspendSchool,
  updateSchool,
  type SchoolManagementState,
} from "./management-actions";
import {
  provisionSchoolAdministrator,
  type SchoolAdministratorSetupState,
} from "./actions";
import { canReopenSchoolReview } from "@/lib/school-lifecycle-policy";
import { PhoneNumberInput } from "@/components/phone-number-input";

const fieldClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100";

type SchoolManagementControlsProps = {
  schoolPublicId: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  status: string;
  archived: boolean;
  deleted: boolean;
  suspended: boolean;
  hasSuspensionRecord: boolean;
  isPracticeWorkspace: boolean;
  trialSubscription: { id: number; trialEndsAt: Date } | null;
};

function ActionMessage({ state }: { state: SchoolManagementState }) {
  return <>
    {state.error && <p role="alert" className="text-xs text-rose-700">{state.error}</p>}
    {state.success && <p role="status" className="text-xs text-emerald-700">{state.success}</p>}
    {state.warning && <p role="alert" className="text-xs text-amber-800">{state.warning}</p>}
  </>;
}

function SchoolAdministratorSetupForm({
  schoolPublicId,
  schoolName,
  schoolEmail,
}: {
  schoolPublicId: string;
  schoolName: string;
  schoolEmail: string | null;
}) {
  const [state, action, pending] = useActionState<SchoolAdministratorSetupState, FormData>(
    provisionSchoolAdministrator,
    {},
  );

  return (
    <AdminActionDialog
      label="Set up administrator"
      title={`Set up an administrator for ${schoolName}`}
      className="w-[min(94vw,38rem)]"
    >
      <form action={action} className="space-y-4">
        <input type="hidden" name="schoolPublicId" value={schoolPublicId} />
        <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs leading-5 text-sky-950">
          The school contact email is separate from the login email. A new or inactive account gets a one-time password setup link. An existing active account keeps its current password.
        </p>
        <label className="block space-y-1.5 text-xs font-medium text-slate-700">
          Administrator name
          <input name="adminName" required minLength={2} maxLength={255} className={fieldClass} />
          <span className="block font-normal text-slate-500">Used when creating a new login account.</span>
        </label>
        <label className="block space-y-1.5 text-xs font-medium text-slate-700">
          Login email
          <input
            name="adminEmail"
            type="email"
            required
            maxLength={320}
            defaultValue={schoolEmail ?? ""}
            className={fieldClass}
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60"
        >
          {pending ? "Setting up…" : "Create or link administrator"}
        </button>
        <ActionMessage state={state} />
        {state.setupUrl && <AccountSetupLink url={state.setupUrl} />}
      </form>
    </AdminActionDialog>
  );
}

export function SchoolManagementControls({
  schoolPublicId,
  name,
  email,
  phone,
  address,
  status,
  archived,
  deleted,
  suspended,
  hasSuspensionRecord,
  isPracticeWorkspace,
  trialSubscription,
}: SchoolManagementControlsProps) {
  const [reviewState, reviewAction, reviewPending] = useActionState<SchoolManagementState, FormData>(reviewSchool, {});
  const [editState, editAction, editPending] = useActionState<SchoolManagementState, FormData>(updateSchool, {});
  const [archiveState, archiveAction, archivePending] = useActionState<SchoolManagementState, FormData>(archiveSchool, {});
  const [permanentDeleteState, permanentDeleteAction, permanentDeletePending] = useActionState<SchoolManagementState, FormData>(permanentlyDeleteSchool, {});
  const [suspensionState, suspensionAction, suspensionPending] = useActionState<SchoolManagementState, FormData>(suspendSchool, {});
  const [reinstatementState, reinstatementAction, reinstatementPending] = useActionState<SchoolManagementState, FormData>(reinstateSchool, {});
  const [approvalConfirmationOpen, setApprovalConfirmationOpen] = useState(false);
  const canReview = !archived && !deleted && (status === "pending" || status === "rejected" || canReopenSchoolReview(status));
  const canManageSuspension = !archived && !deleted && status === "active";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${name}`}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-violet-200 hover:bg-violet-50 hover:text-violet-800"
        >
          Actions
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="bottom"
        className="max-h-[min(80dvh,38rem)] w-[min(92vw,24rem)] overflow-y-auto border border-slate-200 bg-white p-3 shadow-xl"
      >
        <div className="w-full space-y-3">
      {trialSubscription && status === "active" && !archived && !deleted && (
        <ExtendSchoolTrialForm
          subscriptionId={trialSubscription.id}
          school={name}
          trialEndsAt={trialSubscription.trialEndsAt}
        />
      )}
      {canManageSuspension && suspended && (
        <form
          action={reinstatementAction}
          onSubmit={(event) => {
            if (!window.confirm(`Reinstate access for ${name}? Members will be able to sign in again.`)) {
              event.preventDefault();
            }
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input type="hidden" name="schoolPublicId" value={schoolPublicId} />
          <button
            type="submit"
            disabled={reinstatementPending}
            className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {reinstatementPending ? "Reinstating…" : "Reinstate access"}
          </button>
          <ActionMessage state={reinstatementState} />
        </form>
      )}
      {canManageSuspension && hasSuspensionRecord && !suspended && (
        <form action={reinstatementAction} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="schoolPublicId" value={schoolPublicId} />
          <button
            type="submit"
            disabled={reinstatementPending}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {reinstatementPending ? "Clearing…" : "Clear expired suspension record"}
          </button>
          <ActionMessage state={reinstatementState} />
        </form>
      )}
      {canManageSuspension && !suspended && (
        <AdminActionDialog
          label={hasSuspensionRecord ? "Suspend access again" : "Suspend access"}
          title={`Suspend access for ${name}?`}
          className="w-[min(94vw,38rem)]"
        >
          <form action={suspensionAction} className="space-y-4">
            <input type="hidden" name="schoolPublicId" value={schoolPublicId} />
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
              Access for all members will be paused. School data and subscription billing will remain unchanged.
            </div>
            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              Reason for suspension
              <textarea
                name="reason"
                required
                minLength={10}
                maxLength={1000}
                rows={4}
                className={fieldClass}
              />
              <span className="block font-normal text-slate-500">This reason is shown to affected school users and saved in the platform audit log.</span>
            </label>
            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              Suspend through (optional)
              <DateInput name="suspensionEndsOn"  className={fieldClass} />
              <span className="block font-normal text-slate-500">Access resumes the day after the selected date. Leave blank for an indefinite suspension.</span>
            </label>
            <button
              type="submit"
              disabled={suspensionPending}
              className="rounded-lg bg-amber-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-900 disabled:opacity-60"
            >
              {suspensionPending ? "Suspending…" : "Confirm suspension"}
            </button>
            <ActionMessage state={suspensionState} />
          </form>
        </AdminActionDialog>
      )}
      {canReview && (status === "pending" || status === "rejected") && (
        <AlertDialog open={approvalConfirmationOpen && !reviewState.success} onOpenChange={setApprovalConfirmationOpen}>
          <AlertDialogTrigger asChild>
            <button
              type="button"
              disabled={reviewPending}
              className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              Approve
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent className="max-w-lg gap-5 p-6">
            <AlertDialogHeader>
              <AlertDialogTitle>Do you want to approve {name}?</AlertDialogTitle>
              <AlertDialogDescription>
                Approval activates this school workspace. If the administrator email is unverified, it will also be confirmed in Supabase so the administrator can sign in. Continue only after verifying the school request through an independent channel.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <form action={reviewAction} className="space-y-4">
              <input type="hidden" name="schoolPublicId" value={schoolPublicId} />
              <input type="hidden" name="decision" value="approve" />
              <ActionMessage state={reviewState} />
              <AlertDialogFooter>
                <AlertDialogCancel disabled={reviewPending}>Cancel</AlertDialogCancel>
                <AlertDialogAction asChild>
                  <button
                    type="submit"
                    disabled={reviewPending}
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {reviewPending ? "Approving…" : "Approve school"}
                  </button>
                </AlertDialogAction>
              </AlertDialogFooter>
            </form>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {!deleted && !archived && !isPracticeWorkspace && (
        <SchoolAdministratorSetupForm
          schoolPublicId={schoolPublicId}
          schoolName={name}
          schoolEmail={email}
        />
      )}
      {canReview && (
        <form action={reviewAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="schoolPublicId" value={schoolPublicId} />
          {status === "pending" && (
            <button
              type="submit"
              name="decision"
              value="reject"
              disabled={reviewPending}
              className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
            >
              Reject
            </button>
          )}
          {canReopenSchoolReview(status) && (
            <button
              type="submit"
              name="decision"
              value="pending"
              disabled={reviewPending}
              onClick={(event) => {
                if (!window.confirm(`Return ${name} to pending review? Members will lose access until it is approved again.`)) {
                  event.preventDefault();
                }
              }}
              className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-60"
            >
              Require review
            </button>
          )}
        </form>
      )}
      <ActionMessage state={reviewState} />

      {!deleted && <details className="rounded-lg border border-slate-200 bg-white p-3">
        <summary className="cursor-pointer text-xs font-semibold text-slate-700">Edit school</summary>
        <form action={editAction} className="mt-3 space-y-3">
          <input type="hidden" name="schoolPublicId" value={schoolPublicId} />
          <label className="block space-y-1 text-xs font-medium text-slate-600">
            School name
            <input name="schoolName" required minLength={2} maxLength={255} defaultValue={name} className={fieldClass} />
          </label>
          <label className="block space-y-1 text-xs font-medium text-slate-600">
            School email
            <input name="schoolEmail" type="email" maxLength={320} defaultValue={email ?? ""} className={fieldClass} />
          </label>
          <label className="block space-y-1 text-xs font-medium text-slate-600">
            Phone
            <PhoneNumberInput name="schoolPhone" defaultValue={phone} className={fieldClass} />
          </label>
          <label className="block space-y-1 text-xs font-medium text-slate-600">
            Address
            <textarea name="schoolAddress" rows={2} maxLength={1000} defaultValue={address ?? ""} className={fieldClass} />
          </label>
          <button
            type="submit"
            disabled={editPending}
            className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-60"
          >
            {editPending ? "Saving…" : "Save details"}
          </button>
          <ActionMessage state={editState} />
        </form>
      </details>}

      <form
        action={archiveAction}
        onSubmit={(event) => {
          if (deleted) return;
          if (!archived && !window.confirm(`Archive ${name}? Members will lose access, but school data will be preserved and can be restored.`)) {
            event.preventDefault();
          }
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <input type="hidden" name="schoolPublicId" value={schoolPublicId} />
        {archived ? (
          <input type="hidden" name="decision" value="restore" />
        ) : (
          <input type="hidden" name="decision" value="archive" />
        )}
        <button
          type="submit"
          disabled={archivePending}
          className={archived
            ? "rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            : "rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-60"}
        >
          {archivePending ? "Saving…" : deleted ? "Restore deleted workspace" : archived ? "Restore school" : "Archive school"}
        </button>
        {!archived && <span className="text-xs text-slate-500">Preserves data; access is disabled.</span>}
        <ActionMessage state={archiveState} />
      </form>
      {!deleted && <AdminActionDialog label="Delete workspace" title={`Delete ${name}?`} className="w-[min(94vw,34rem)]">
        <div className="space-y-5">
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-950">
            <p className="font-semibold">This disables access and moves the workspace to Deleted.</p>
            <p className="mt-1">School records are preserved. You can restore this workspace later from the Deleted filter.</p>
          </div>
          <form action={archiveAction} className="flex flex-wrap items-center justify-end gap-3">
            <input type="hidden" name="schoolPublicId" value={schoolPublicId} />
            <input type="hidden" name="decision" value="delete" />
            <button type="submit" disabled={archivePending} className="rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60">{archivePending ? "Moving to Deleted…" : "Confirm delete"}</button>
          </form>
          <ActionMessage state={archiveState} />
        </div>
      </AdminActionDialog>}
      {deleted && <AdminActionDialog label="Permanently delete" title={`Permanently delete ${name}?`} className="w-[min(94vw,34rem)]">
        <div className="space-y-5">
          <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm leading-6 text-rose-950">
            <p className="font-semibold">This cannot be undone.</p>
            <p className="mt-1">This permanently removes the workspace, its school records, audit history, and stored files. Login accounts are retained. Any linked practice workspaces must be deleted first.</p>
          </div>
          <form action={permanentDeleteAction} className="space-y-4">
            <input type="hidden" name="schoolPublicId" value={schoolPublicId} />
            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              Type <span className="font-bold">{name}</span> to confirm
              <input
                name="confirmation"
                required
                maxLength={255}
                autoComplete="off"
                className={fieldClass}
              />
            </label>
            <div className="flex flex-wrap items-center justify-end gap-3">
              <button type="submit" disabled={permanentDeletePending} className="rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60">
                {permanentDeletePending ? "Permanently deleting…" : "Permanently delete workspace"}
              </button>
            </div>
            <ActionMessage state={permanentDeleteState} />
          </form>
        </div>
      </AdminActionDialog>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
