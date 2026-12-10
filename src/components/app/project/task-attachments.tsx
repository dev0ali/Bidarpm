"use client";

import { useEffect, useState } from "react";
import { Paperclip } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  listTaskFiles,
  uploadAttachment,
  deleteAttachment,
} from "@/lib/actions/files";
import { humanSize } from "@/lib/format";

type TaskFile = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
};

/** پیوست‌های یک کار — نمایش، بارگذاری و حذف نرم (v1.5). */
export function TaskAttachments({
  taskId,
  canUpload,
  canDelete = canUpload,
}: {
  taskId: string;
  canUpload: boolean;
  canDelete?: boolean;
}) {
  const [files, setFiles] = useState<TaskFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listTaskFiles(taskId)
      .then((f) => {
        if (active && f) setFiles(f);
      })
      .catch(() => {
        if (active) setError("خواندن فهرست فایل‌ها انجام نشد.");
      });
    return () => {
      active = false;
    };
  }, [taskId]);

  async function onPick(file: File | null) {
    if (!file || uploading) return;
    setUploading(true);
    setError("");
    const res = await uploadAttachment({ kind: "task", taskId }, file);
    setUploading(false);
    if (!res.ok) {
      setError(res.error ?? "بارگذاری انجام نشد.");
      return;
    }
    const updated = await listTaskFiles(taskId);
    if (updated) setFiles(updated);
  }

  async function onDelete(id: string) {
    setConfirmingId(null);
    const res = await deleteAttachment(id);
    if (res.ok) {
      const updated = await listTaskFiles(taskId);
      if (updated) setFiles(updated);
      toast.success("فایل حذف شد.");
    } else {
      setError(res.error || "حذف فایل انجام نشد.");
    }
  }

  return (
    <div className="space-y-2 rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Paperclip className="h-3.5 w-3.5" />
          فایل‌های پیوست ({files.length})
        </p>
        {canUpload && (
          <label className="cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-muted">
            {uploading ? "در حال بارگذاری…" : "افزودن فایل"}
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                onPick(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {files.length > 0 && (
        <ul className="space-y-1">
          {files.map((f) => (
            <li
              key={f.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs"
            >
              <a href={`/api/files/${f.id}`} className="min-w-0 flex-1 truncate hover:text-primary" download>
                {f.originalName}
              </a>
              <span className="shrink-0 text-muted-foreground">{humanSize(f.sizeBytes)}</span>
              {canDelete && confirmingId === f.id ? (
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    className="h-6 px-2 text-xs"
                    onClick={() => onDelete(f.id)}
                  >
                    حذف
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1.5 text-xs"
                    onClick={() => setConfirmingId(null)}
                  >
                    لغو
                  </Button>
                </div>
              ) : canDelete ? (
                <button
                  type="button"
                  className="shrink-0 rounded px-1 text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => setConfirmingId(f.id)}
                  aria-label={`حذف فایل ${f.originalName}`}
                >
                  ×
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {files.length === 0 && !error && (
        <p className="text-xs text-muted-foreground">پیوستی ندارد.</p>
      )}
    </div>
  );
}
