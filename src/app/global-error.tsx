"use client";

import { SystemErrorScreen } from "@/components/system-error-screen";
import "./globals.css";

export default function GlobalErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <html lang="en-GB">
      <head>
        <title>SchoolOS | Page failed to load</title>
      </head>
      <body className="min-h-screen">
        <SystemErrorScreen
          error={error}
          retry={retry}
          returnHref="/"
          returnLabel="SchoolOS home"
          message="An unexpected problem stopped SchoolOS from loading. You can retry or return to the SchoolOS home page."
        />
      </body>
    </html>
  );
}
