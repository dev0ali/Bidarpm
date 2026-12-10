"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { uploadAttachment } from "@/lib/actions/files";

/** بارگذاری/حذف عکس پروفایل — v1.5 (بخش ۱۰ سند). */
export function AvatarUpload() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onPick(file: File | null) {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    const res = await uploadAttachment({ kind: "avatar" }, file);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "بارگذاری انجام نشد.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          onPick(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 text-xs"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        <Camera className="ml-1 h-3.5 w-3.5" />
        {busy ? "در حال بارگذاری…" : "تغییر عکس پروفایل"}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
