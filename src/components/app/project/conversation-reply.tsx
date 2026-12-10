"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AtSign, CheckCircle2, HelpCircle, Lock, AlertCircle, Unlock } from "lucide-react";
import { toast } from "sonner";
import {
  replyMessage,
  closeConversation,
  reopenConversation,
  submitApprovalDecision,
} from "@/lib/actions/conversations";
import type { ActionState } from "@/lib/actions/auth";
import { FORM_SAVE_STATUS } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ApprovalChoice = "APPROVED" | "NEEDS_CHANGES" | "HAS_QUESTION";

const DECISION_LABELS: Record<ApprovalChoice, string> = {
  APPROVED: "تأیید می‌کنم",
  NEEDS_CHANGES: "نیاز به اصلاح دارد",
  HAS_QUESTION: "سؤال دارم",
};

export function ConversationReply({
  projectId,
  conversationId,
  status,
  type,
  canManage,
  participants = [],
}: {
  projectId: string;
  conversationId: string;
  status: string;
  type?: string;
  canManage?: boolean;
  participants?: { name: string; role: string }[];
}) {
  const router = useRouter();
  const [state, setState] = useState<ActionState>({ ok: false });
  const [pending, setPending] = useState(false);
  const [replyBody, setReplyBody] = useState("");
  const [replySaved, setReplySaved] = useState(false);
  const [decisionNote, setDecisionNote] = useState("");
  const [deciding, setDeciding] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<ApprovalChoice | null>(null);

  const replyDirty = replyBody.trim().length > 0;

  // BDR-16: هشدار هنگام خروج با متن ذخیره‌نشده — نوشتهٔ بلند بی‌هشدار از بین نمی‌رود.
  useEffect(() => {
    if (!replyDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [replyDirty]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setReplySaved(false);
    let res: Awaited<ReturnType<typeof replyMessage>>;
    try {
      res = await replyMessage(
        projectId,
        conversationId,
        { ok: false },
        new FormData(e.currentTarget)
      );
    } catch {
      // خطای سرور/ذخیره‌سازی: متن پاسخ در فرم حفظ می‌شود و پیام روشن نمایش داده می‌شود.
      setPending(false);
      setState({
        ok: false,
        error: "ارسال پاسخ ذخیره نشد؛ ذخیره‌سازی در دسترس نیست. لطفاً دوباره تلاش کنید.",
      });
      return;
    }
    setPending(false);
    setState(res);
    if (res.ok) {
      toast.success(res.success || "پاسخ ارسال شد.");
      setReplyBody("");
      setReplySaved(true);
      router.refresh();
    }
  }

  async function handleDecision(choice: ApprovalChoice) {
    if (deciding) return;
    setDeciding(true);
    let res: Awaited<ReturnType<typeof submitApprovalDecision>>;
    try {
      res = await submitApprovalDecision(projectId, conversationId, choice, decisionNote);
    } catch {
      // خطای سرور/ذخیره‌سازی: متن توضیح تصمیم حفظ می‌شود و پیام روشن نمایش داده می‌شود.
      setDeciding(false);
      setPendingDecision(null);
      toast.error("ثبت تصمیم ذخیره نشد؛ ذخیره‌سازی در دسترس نیست. لطفاً دوباره تلاش کنید.", { duration: Infinity });
      return;
    }
    setDeciding(false);
    setPendingDecision(null);
    if (res.ok) {
      toast.success(res.success || "تصمیم ثبت شد.");
      setDecisionNote("");
      router.refresh();
    } else {
      toast.error(res.error || "ثبت تصمیم ناموفق بود.", { duration: Infinity });
    }
  }

  const closed = status === "CLOSED";
  const showClientApprovalButtons = !canManage && !closed && type === "NEED_APPROVAL";
  const replySaveLabel = pending
    ? FORM_SAVE_STATUS.SAVING
    : state.error
      ? FORM_SAVE_STATUS.ERROR
      : replyDirty
        ? FORM_SAVE_STATUS.DIRTY
        : replySaved
          ? FORM_SAVE_STATUS.SAVED
          : FORM_SAVE_STATUS.IDLE;

  return (
    <div className="space-y-4">
      {showClientApprovalButtons && (
        <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
          <p className="text-xs font-semibold text-amber-900">
            ثبت نتیجهٔ بررسی و تصمیم شما:
          </p>
          <Textarea
            value={decisionNote}
            onChange={(e) => setDecisionNote(e.target.value)}
            rows={2}
            placeholder="توضیح کوتاه یا دلیل تصمیم (اختیاری)..."
            className="bg-white text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={deciding}
              onClick={() => setPendingDecision("APPROVED")}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              <CheckCircle2 className="ml-1 h-4 w-4" />
              تأیید می‌کنم
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={deciding}
              onClick={() => setPendingDecision("NEEDS_CHANGES")}
              className="border-amber-300 text-amber-800 hover:bg-amber-100"
            >
              <AlertCircle className="ml-1 h-4 w-4" />
              نیاز به اصلاح دارد
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={deciding}
              onClick={() => setPendingDecision("HAS_QUESTION")}
            >
              <HelpCircle className="ml-1 h-4 w-4" />
              سؤال دارم
            </Button>
          </div>
        </div>
      )}

      <AlertDialog
        open={!!pendingDecision}
        onOpenChange={(o) => !o && !deciding && setPendingDecision(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingDecision ? `ثبت تصمیم: ${DECISION_LABELS[pendingDecision]}` : "تأیید تصمیم"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              با تأیید، تصمیم رسمی شما در تاریخچهٔ این موضوع ثبت می‌شود و اعلان به توسعه‌دهنده
              ارسال خواهد شد.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {decisionNote.trim() && (
            <div className="rounded-lg border bg-muted/20 p-3 text-sm">
              <p className="text-xs font-medium text-muted-foreground">توضیح همراه تصمیم:</p>
              <p className="mt-1 whitespace-pre-wrap">{decisionNote.trim()}</p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deciding}>بازگشت</AlertDialogCancel>
            <AlertDialogAction
              disabled={deciding}
              onClick={(e) => {
                e.preventDefault();
                if (pendingDecision) void handleDecision(pendingDecision);
              }}
            >
              {deciding ? "در حال ثبت..." : "تأیید و ثبت تصمیم"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {state.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <form onSubmit={handleSubmit} className="space-y-2">
        {!closed && participants.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <AtSign className="h-3.5 w-3.5" />
              اشاره به:
            </span>
            {participants.map((p, idx) => (
              <button
                key={`${p.name}-${idx}`}
                type="button"
                onClick={() => {
                  const token = `@${p.name} `;
                  setReplyBody((prev) =>
                    prev.trim().length === 0
                      ? token
                      : prev.endsWith(" ")
                        ? `${prev}${token}`
                        : `${prev} ${token}`
                  );
                  setReplySaved(false);
                }}
                className="rounded-md border bg-muted/40 px-2 py-0.5 text-xs text-foreground transition-colors hover:border-primary hover:bg-brand-soft/60"
              >
                @{p.name}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Textarea
            name="body"
            rows={2}
            value={replyBody}
            placeholder={closed ? "این موضوع بسته شده است." : "پاسخ خود را بنویسید..."}
            disabled={closed}
            required
            minLength={2}
            onChange={(e) => {
              setReplyBody(e.target.value);
              setReplySaved(false);
            }}
            className="flex-1"
          />
          <Button type="submit" disabled={pending || closed} className="shrink-0">
            {pending ? "در حال ارسال..." : "ارسال پاسخ"}
          </Button>
        </div>
        {!closed && (
          <p className="text-xs text-muted-foreground">{replySaveLabel}</p>
        )}
      </form>
      {canManage && (
        <div className="flex gap-2">
          {closed ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                await reopenConversation(projectId, conversationId);
                toast.success("موضوع بازگشایی شد.");
                router.refresh();
              }}
            >
              <Unlock className="ml-1 h-4 w-4" />
              بازگشایی موضوع
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                await closeConversation(projectId, conversationId);
                toast.success("موضوع به‌عنوان حل‌شده بسته شد.");
                router.refresh();
              }}
            >
              <Lock className="ml-1 h-4 w-4" />
              حل شد / بستن موضوع
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
