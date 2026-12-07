"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { AccountSetupLink } from "@/components/account-setup-link";
import { AdminRecordDialog } from "@/components/admin-data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { issueTeacherPasswordSetupLink } from "@/app/admin/staff/actions";

type Props = {
  teacherPublicId: string;
  teacherName: string;
  branchName: string;
  classNames: string[];
  employeeCode: string | null;
  email: string | null;
  phone: string | null;
  status: string;
  hasLinkedAccount: boolean;
  canManageStaffCredentials: boolean;
};

export function TeacherRowActions({
  teacherPublicId,
  teacherName,
  branchName,
  classNames,
  employeeCode,
  email,
  phone,
  status,
  hasLinkedAccount,
  canManageStaffCredentials,
}: Props) {
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [state, action, pending] = useActionState(issueTeacherPasswordSetupLink, {});

  return (
    <div className="flex items-center gap-2">
      <AdminRecordDialog mode="view" showLabel title={teacherName}>
        <dl className="grid gap-4 sm:grid-cols-2">
          {[
            ["Branch", branchName],
            ["Employee code", employeeCode],
            ["Class", classNames.join(", ") || "No class assignment"],
            ["Email", email],
            ["Phone", phone],
            ["Status", status],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 border-b border-slate-100 pb-3 last:border-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
              <dd className="mt-1 break-words text-sm text-slate-900">{value || "Not provided"}</dd>
            </div>
          ))}
        </dl>
      </AdminRecordDialog>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`More actions for ${teacherName}`}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            More <ChevronDown size={14} aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link href={`/admin/academics/teachers/${teacherPublicId}`}>Profile</Link>
          </DropdownMenuItem>
          {canManageStaffCredentials && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={!hasLinkedAccount}
                onSelect={() => setPasswordDialogOpen(true)}
              >
                Change password
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {canManageStaffCredentials && (
        <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Change password for {teacherName}</DialogTitle>
              <DialogDescription>
                Issue a one-time setup link so the teacher can choose a new password. Existing sessions are revoked,
                and sign-in is disabled until the new password is set.
              </DialogDescription>
            </DialogHeader>
            {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
            {state.success && (
              <div className="space-y-3">
                <p role="status" className="text-sm font-medium text-emerald-700">{state.message}</p>
                {state.setupUrl && <AccountSetupLink url={state.setupUrl} />}
              </div>
            )}
            <form action={action}>
              <input type="hidden" name="teacherPublicId" value={teacherPublicId} />
              <DialogFooter>
                <button
                  type="submit"
                  disabled={pending}
                  className="inline-flex min-h-10 items-center justify-center rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {pending ? "Creating link..." : state.success ? "Issue another link" : "Issue setup link"}
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
