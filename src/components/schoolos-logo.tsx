"use client";

import Image from "next/image";
import { GraduationCap } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

export function SchoolOSLogo({
  className,
  alt = "",
  src = "/api/platform/branding/logo",
}: {
  className?: string;
  alt?: string;
  src?: string;
}) {
  const [imageUnavailable, setImageUnavailable] = useState(false);

  return (
    <span
      className={cn(
        "schoolos-brand-logo flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#f38020] text-white",
        className,
      )}
      aria-hidden={alt ? undefined : true}
    >
      {imageUnavailable ? (
        <GraduationCap size={23} aria-hidden="true" />
      ) : (
        <Image
          src={src}
          unoptimized
          width={40}
          height={40}
          alt={alt}
          className="h-full w-full object-contain"
          onError={() => setImageUnavailable(true)}
        />
      )}
    </span>
  );
}

export function SchoolOSAttribution({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2 text-[11px] text-slate-500", className)}>
      <span title={compact ? "Powered by Kamlytics SchoolOS" : undefined}>
        <SchoolOSLogo className="h-6 w-6 rounded-md" />
      </span>
      {compact ? (
        <span className="sr-only">Powered by Kamlytics SchoolOS</span>
      ) : (
        <span className="truncate">
          Powered by <strong className="font-semibold text-slate-700">Kamlytics SchoolOS</strong>
        </span>
      )}
    </div>
  );
}
