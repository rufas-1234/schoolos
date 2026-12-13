"use client";

import { SystemErrorScreen } from "@/components/system-error-screen";

export default function ErrorPage({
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
      returnHref="/"
      returnLabel="SchoolOS home"
      message="An unexpected problem stopped this page from loading. You can retry or return to the SchoolOS home page."
    />
  );
}
