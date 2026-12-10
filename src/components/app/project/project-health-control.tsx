"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, ChevronDown, Info } from "lucide-react";
import { toast } from "sonner";
import { updateProjectHealth } from "@/lib/actions/projects";
import { PROJECT_HEALTH, type ProjectHealthKey } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export function ProjectHealthControl({
  projectId,
  healthStatus,
  healthNote,
  suggestedHealth,
  tone = "on-light",
}: {
  projectId: string;
  healthStatus: string;
  healthNote: string;
  suggestedHealth?: { label: string; reason: string; tone: "ok" | "warn" | "danger" };
  tone?: "on-light" | "on-dark";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<string>(healthStatus || "ON_TRACK");
  const [note, setNote] = useState(healthNote || "");
  const [pending, setPending] = useState(false);

  const meta =
    PROJECT_HEALTH[(healthStatus as ProjectHealthKey) || "ON_TRACK"] ??
    PROJECT_HEALTH.ON_TRACK;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const res = await updateProjectHealth(projectId, status, note);
    setPending(false);
    if (!res.ok) {
      toast.error(res.error || "ثبت وضعیت سلامت انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("وضعیت سلامت پروژه به‌روزرسانی شد.");
    setOpen(false);
    router.refresh();
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors whitespace-nowrap",
            tone === "on-dark"
              ? "border-white/25 bg-white/15 text-white backdrop-blur-sm hover:bg-white/25"
              : cn(meta.color, "hover:opacity-90")
          )}
          title={healthNote || "تغییر وضعیت سلامت پروژه"}
        >
          <span className={cn("h-2 w-2 rounded-full", meta.dot)} />
          <span>سلامت: {meta.label}</span>
          <ChevronDown className="h-3 w-3 opacity-80" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-3.5" dir="rtl">
        <form onSubmit={handleSave} className="space-y-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold">
            <Activity className="h-4 w-4 text-primary" />
            تنظیم وضعیت سلامت پروژه
          </div>

          {suggestedHealth && (
            <div className="flex items-start gap-2 rounded-lg border bg-muted/30 p-2 text-xs leading-5 text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <div>
                پیشنهاد سیستم بر اساس وظایف و موعدها:{" "}
                <strong className="text-foreground">{suggestedHealth.label}</strong> (
                {suggestedHealth.reason})
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            {Object.entries(PROJECT_HEALTH).map(([key, item]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatus(key)}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-right text-xs font-medium transition-colors",
                  status === key
                    ? "border-primary bg-brand-soft/60 text-primary"
                    : "bg-white text-foreground hover:bg-muted/40"
                )}
              >
                <span className={cn("h-2 w-2 shrink-0 rounded-full", item.dot)} />
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ph-note" className="text-xs">
              توضیح کوتاه برای تیم و ناظران (اختیاری)
            </Label>
            <Textarea
              id="ph-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً: در حال تست نهایی درگاه پرداخت هستیم"
              className="text-xs"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "در حال ذخیره..." : "ثبت وضعیت"}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
