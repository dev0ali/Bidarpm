"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { decideTaskReview, submitTaskForReview } from "@/lib/actions/reviews";
import { normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { normalizeProjectRole } from "@/lib/project-roles";
import { faNum } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { TaskItem } from "./task-types";

export function TaskReviewPanel({
  projectId,
  task,
  viewerRole,
}: {
  projectId: string;
  task: TaskItem;
  viewerRole: string;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);

  const normStatus = normalizeTaskStatus(task.status);
  const normRole = normalizeProjectRole(viewerRole);
  const openReview = task.reviews?.find((review) => review.status === "OPEN");
  const lastReview = task.reviews?.[0];
  const isRevision = normStatus === "CHANGES_REQUESTED";
  // BDR-11: نسخه‌ای که تصمیم روی آن ثبت می‌شود — دور باز بررسی یا آخرین اصلاح ثبت‌شده.
  const latestRevision = task.revisions?.[0];
  const currentVersionRound = openReview?.round ?? latestRevision?.round ?? 1;

  const canSubmitRole = normRole === "EXECUTOR" || normRole === "PROJECT_MANAGER";
  const canDecide = normRole === "OBSERVER" || normRole === "PROJECT_MANAGER";
  const canSubmitStatus = [
    "NOT_STARTED",
    "IN_PROGRESS",
    "WAITING_FOR_DATA",
    "CHANGES_REQUESTED",
    "BACKLOG",
  ].includes(normStatus);

  async function handleSubmit() {
    setPending(true);
    const result = await submitTaskForReview(projectId, task.id);
    setPending(false);
    if (!result.ok) {
      toast.error(result.error ?? "ارسال برای بررسی ناموفق بود.", { duration: Infinity });
      return;
    }
    toast.success("وظیفه برای بررسی ناظر ارسال شد.");
    router.refresh();
  }

  async function decide(decision: "APPROVED" | "REJECTED" | "QUESTION") {
    if (!openReview) return;
    setPending(true);
    const result = await decideTaskReview(
      projectId,
      task.id,
      openReview.id,
      decision,
      reason,
      reason
    );
    setPending(false);
    if (!result.ok) {
      toast.error(result.error ?? "ثبت تصمیم ناموفق بود.", { duration: Infinity });
      return;
    }
    toast.success(
      decision === "APPROVED"
        ? "وظیفه تأیید و تکمیل شد."
        : decision === "REJECTED"
          ? "وظیفه برای اصلاح برگردانده شد."
          : "درخواست اطلاعات ثبت شد."
    );
    setReason("");
    router.refresh();
  }

  return (
    <section className="rounded-2xl border border-border/70 bg-card p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">بازبینی و تأیید ناظر</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {openReview
              ? `دور ${faNum(openReview.round)} باز است؛ تصمیم اولین ناظر یا مدیر پروژه دور را می‌بندد.`
              : isRevision
                ? "وظیفه برای اصلاح برگردانده شده است؛ نوبت اقدام با مسئول وظیفه است."
                : normStatus === "IN_REVIEW" || normStatus === "AWAITING_SUPERVISOR_APPROVAL"
                  ? "وظیفه در صف بررسی و تأیید است."
                  : normStatus === "WAITING_FOR_DATA"
                    ? "منتظر دریافت اطلاعات تکمیلی است."
                    : "خروجی این وظیفه هنوز برای بررسی ارسال نشده است."}
          </p>
        </div>
        {!openReview && canSubmitStatus && canSubmitRole ? (
          <Button
            size="sm"
            variant={isRevision ? "default" : "outline"}
            onClick={handleSubmit}
            disabled={pending}
          >
            {pending
              ? "در حال ارسال..."
              : isRevision
                ? "ارسال نسخهٔ اصلاح‌شده"
                : "ارسال برای بررسی"}
          </Button>
        ) : null}
      </div>

      {isRevision && canSubmitRole && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-2 text-xs leading-5 text-amber-800">
          نسخهٔ فعلی: دور {faNum(currentVersionRound)}. اصلاح فیلدهای محتوایی (عنوان، توضیحات، اولویت،
          موعد، برچسب و پیوست) برای مسئول وظیفه باز است؛ تغییر مسئول یا تیم مالک همچنان مجوز
          جدا می‌خواهد. با «ارسال نسخهٔ اصلاح‌شده»، دور جدیدی برای بازبینی ناظر باز می‌شود و
          تصمیم‌های دورهای قبلی در تاریخچه باقی می‌مانند.
        </p>
      )}

      {lastReview && lastReview.status !== "OPEN" ? (
        <div className="mt-2.5 rounded-xl bg-muted/60 p-2.5 text-xs">
          <p>
            آخرین تصمیم (دور {faNum(lastReview.round)}):{" "}
            <span className="font-medium">
              {lastReview.status === "APPROVED"
                ? "تأیید و انجام‌شده"
                : lastReview.status === "REJECTED"
                  ? "برای اصلاح برگردانده شد"
                  : lastReview.status === "QUESTION"
                    ? "درخواست توضیح / اطلاعات"
                    : "دور بررسی جایگزین شد"}
            </span>
            {lastReview.reviewerName ? ` — ${lastReview.reviewerName}` : ""}
          </p>
          {lastReview.reason ? (
            <p className="mt-1 text-muted-foreground">دلیل: {lastReview.reason}</p>
          ) : null}
          {lastReview.note && lastReview.note !== lastReview.reason ? (
            <p className="mt-1 text-muted-foreground">توضیح: {lastReview.note}</p>
          ) : null}
          {latestRevision && latestRevision.round > lastReview.round ? (
            <p className="mt-1 font-medium text-amber-800">
              نسخهٔ جدیدتری (دور {faNum(latestRevision.round)}) پس از این تصمیم ارسال شده است؛ تصمیم
              بعدی روی نسخهٔ تازه ثبت می‌شود.
            </p>
          ) : null}
        </div>
      ) : null}

      {openReview && canDecide ? (
        <div className="mt-3 space-y-2">
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="دلیل رد یا متن درخواست اطلاعات (برای رد و پرسش اجباری)..."
            rows={2}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => decide("APPROVED")}
              disabled={pending}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              تأیید و انجام‌شده
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => decide("REJECTED")}
              disabled={pending || reason.trim().length < 5}
              className="border-rose-300 text-rose-700 hover:bg-rose-50"
            >
              رد و نیاز به اصلاح
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => decide("QUESTION")}
              disabled={pending || reason.trim().length < 3}
            >
              منتظر اطلاعات بیشتر
            </Button>
          </div>
          {reason.trim().length > 0 && reason.trim().length < 5 ? (
            <p className="text-xs text-rose-600">برای رد وظیفه، حداقل ۵ نویسه دلیل لازم است.</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
