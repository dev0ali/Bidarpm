"use client";

// BDR-169-37 (v1.6.9): ارسال توضیح تکمیلی برای درخواستی که به اطلاعات بیشتری نیاز دارد.
// از اکشن موجود submitIdeaClientReply استفاده می‌کند (بدون تغییر مجوزها).

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { submitIdeaClientReply } from "@/lib/actions/ideas";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function ClientRequestReply({
  projectId,
  requestId,
}: {
  projectId: string;
  requestId: string;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    if (body.trim().length < 2) {
      toast.error("توضیح تکمیلی را بنویسید.", { duration: Infinity });
      return;
    }
    setPending(true);
    const res = await submitIdeaClientReply(projectId, requestId, body.trim());
    setPending(false);
    if (!res.ok) {
      toast.error(res.error ?? "ارسال توضیح انجام نشد؛ دوباره تلاش کنید.", { duration: Infinity });
      return;
    }
    toast.success("توضیح شما برای مدیر پروژه ارسال شد.");
    setBody("");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-2 rounded-md border border-amber-200 bg-amber-50/50 p-3">
      <p className="text-xs font-semibold text-amber-900">
        برای ادامهٔ بررسی، توضیح یا اطلاعات بیشتری لازم است؛ پاسخ خود را بنویسید.
      </p>
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={2}
        placeholder="توضیح تکمیلی..."
        className="bg-white text-sm"
        aria-label="توضیح تکمیلی درخواست"
      />
      <Button type="submit" size="sm" disabled={pending || body.trim().length < 2}>
        {/* BDR-169-33: محافظت ارسال دوباره */}
        {pending ? "در حال ارسال…" : "ارسال توضیح"}
      </Button>
    </form>
  );
}
