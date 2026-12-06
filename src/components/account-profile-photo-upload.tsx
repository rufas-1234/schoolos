"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { UserRound } from "lucide-react";
import { withImageCacheKey } from "@/lib/image-cache";

export function AccountProfilePhotoUpload({
  hasProfilePhoto,
  profilePhotoVersion,
}: {
  hasProfilePhoto: boolean;
  profilePhotoVersion: string | null;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(profilePhotoVersion);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function upload(file: File | undefined) {
    if (!file) return;
    setError("");
    setSuccess("");
    setUploading(true);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch("/api/account/profile-photo", { method: "POST", body });
      const result = await response.json() as { error?: string; version?: string };
      if (!response.ok) {
        setError(result.error ?? "Your profile photo could not be uploaded.");
        return;
      }
      if (!result.version) {
        setError("Your photo was uploaded, but its cache version was not returned. Refresh to see the update.");
        router.refresh();
        return;
      }
      setPhotoVersion(result.version);
      setSuccess("Profile photo updated.");
      router.refresh();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Your profile photo could not be uploaded.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50 text-slate-500">
        {hasProfilePhoto
          ? <Image key={photoVersion} src={photoVersion ? withImageCacheKey("/api/account/profile-photo", photoVersion) : "/api/account/profile-photo"} unoptimized width={56} height={56} alt="Your profile photo" className="h-full w-full object-cover" />
          : <UserRound size={24} aria-hidden="true" />}
      </div>
      <div className="min-w-0 space-y-1">
        <label className="block text-xs font-medium text-slate-700">
          Profile photo
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={uploading}
            onChange={(event) => void upload(event.currentTarget.files?.[0])}
            className="mt-1 block max-w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-violet-50 file:px-2.5 file:py-1.5 file:font-semibold file:text-violet-700"
          />
        </label>
        <p className="text-xs text-slate-500">PNG, JPEG, or WebP up to 4 MB.</p>
        {uploading && <p role="status" className="text-xs text-violet-700">Uploading photo…</p>}
        {success && <p role="status" className="text-xs text-emerald-700">{success}</p>}
        {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      </div>
    </div>
  );
}
