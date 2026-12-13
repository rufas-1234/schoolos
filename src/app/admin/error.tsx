"use client";

import { SystemErrorScreen } from "@/components/system-error-screen";

export default function AdminErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <SystemErrorScreen
      error={error}
      retry={retry}
      returnHref="/admin/dashboard"
      returnLabel="Back to workspace"
      message="An unexpected problem stopped this school workspace page from loading. You can retry or return to the overview."
    />
  );
}
