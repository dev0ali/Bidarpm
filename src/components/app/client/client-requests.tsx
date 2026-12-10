// BDR-169-37 (v1.6.9): فهرست «درخواست‌ها و پاسخ‌ها» در نمای کارفرما
// وضعیت‌های داخلی درخواست از نگاشت CLIENT_REQUEST_STATUS_VIEW به زبان ساده
// نمایش داده می‌شوند؛ شناسهٔ داخلی و نام اعضا هرگز نشان داده نمی‌شود.

import { CheckCircle2, MessageSquareReply } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/app/empty-state";
import { ClientRequestReply } from "@/components/app/client/client-request-reply";
import { clientRequestStatusLabel } from "@/components/app/client/client-view-helpers";
import { REQUEST_TYPE } from "@/lib/constants";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ClientRequestItem = {
  id: string;
  title: string;
  body: string;
  requestType: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  /** پاسخ مدیر پروژه (توضیح وضعیت یا دلیل رد) */
  response: string;
  /** توضیح تکمیلی ارسال‌شدهٔ خود کارفرما */
  clientReply: string;
};

export function ClientRequests({
  projectId,
  requests,
}: {
  projectId: string;
  requests: ClientRequestItem[];
}) {
  if (requests.length === 0) {
    return (
      <EmptyState
        title="هنوز درخواستی ثبت نکرده‌اید"
        description="با فرم همین بخش، مشکل یا تغییر مورد نظر خود را برای مدیر پروژه بنویسید."
      />
    );
  }

  return (
    <ul className="max-h-96 space-y-3 overflow-y-auto">
      {requests.map((req) => {
        const statusLabel = clientRequestStatusLabel(req.status);
        const rejected = req.status === "REJECTED";
        const typeLabel =
          REQUEST_TYPE[req.requestType as keyof typeof REQUEST_TYPE]?.short ?? "درخواست";
        return (
          <li key={req.id} className="rounded-[10px] border border-border/80 bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-6">{req.title}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span>{typeLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatRelative(req.createdAt)}</span>
                </p>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  "shrink-0",
                  rejected && "border-rose-200 bg-rose-50 text-rose-700"
                )}
              >
                {statusLabel}
              </Badge>
            </div>

            {req.body.trim() && (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                {req.body.trim()}
              </p>
            )}

            {(rejected || req.status === "ACCEPTED" || req.status === "CONVERTED") &&
              req.response.trim() && (
                <div
                  className={cn(
                    "mt-3 rounded-md border p-3 text-sm leading-6",
                    rejected
                      ? "border-rose-200 bg-rose-50/60 text-rose-900"
                      : "border-emerald-200/70 bg-emerald-50/55 text-emerald-900"
                  )}
                >
                  <p className="flex items-center gap-1.5 text-xs font-semibold">
                    {rejected ? (
                      <MessageSquareReply className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {rejected ? "دلیل انجام‌نشدن" : "پاسخ مدیر پروژه"}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">{req.response.trim()}</p>
                </div>
              )}

            {req.clientReply.trim() && (
              <p className="mt-2 rounded-md bg-muted/45 px-3 py-2 text-xs leading-6 text-muted-foreground">
                توضیح تکمیلی شما: {req.clientReply.trim()}
              </p>
            )}

            {/* نیازمند اطلاعات بیشتر: امکان ارسال توضیح تکمیلی */}
            {req.status === "NEEDS_INFO" && (
              <ClientRequestReply projectId={projectId} requestId={req.id} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
