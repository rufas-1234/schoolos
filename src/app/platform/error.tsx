"use client";

import { SystemErrorScreen } from "@/components/system-error-screen";

export default function PlatformErrorPage({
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
      returnHref="/platform/schools"
      returnLabel="Platform workspaces"
      message="An unexpected problem stopped this platform page from loading. You can retry or return to platform workspaces."
    />
  );
}
