"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Link2 } from "lucide-react";
import { connectRepo, type ConnectResult } from "@/lib/actions/github";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function GithubConnectForm({
  projectId,
  currentRepoUrl,
  currentBranch,
}: {
  projectId: string;
  currentRepoUrl?: string | null;
  currentBranch?: string | null;
}) {
  const router = useRouter();
  const [state, setState] = useState<ConnectResult & ActionState>({ ok: false });
  const [pending, setPending] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [result, setResult] = useState<ConnectResult | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    const res = await connectRepo(projectId, { ok: false }, new FormData(e.currentTarget));
    setPending(false);
    setState(res);
    if (res.ok) {
      setResult(res);
      setResultOpen(true);
      router.refresh();
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Link2 className="h-4 w-4" />
            اتصال Repository
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            آدرس Repository را وارد کنید. برای دریافت خودکار Commitها، Webhook را با مقادیر
            زیر در GitHub تنظیم کنید.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {state.error && (
              <Alert variant="destructive">
                <AlertDescription>{state.error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="repo-url">آدرس Repository *</Label>
              <Input
                id="repo-url"
                name="repoUrl"
                dir="ltr"
                placeholder="https://github.com/username/repo"
                defaultValue={currentRepoUrl ?? ""}
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="repo-branch">شاخهٔ پیش‌فرض</Label>
                <Input id="repo-branch" name="branch" dir="ltr" defaultValue={currentBranch ?? "main"} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="webhook-secret">Webhook Secret (اختیاری)</Label>
                <Input
                  id="webhook-secret"
                  name="webhookSecret"
                  dir="ltr"
                  placeholder="خالی بگذارید تا خودکار ساخته شود"
                />
              </div>
            </div>
            <Button type="submit" disabled={pending}>
              {pending ? "در حال اتصال..." : "ذخیرهٔ اتصال"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Secret به‌صورت رمزنگاری‌شده در دیتابیس ذخیره می‌شود و فقط یک‌بار نمایش داده
              می‌شود.
            </p>
          </form>
        </CardContent>
      </Card>

      <Dialog open={resultOpen} onOpenChange={setResultOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>اطلاعات Webhook</DialogTitle>
            <DialogDescription>
              این مقادیر را در تنظیمات Repository ← Webhooks ← Add webhook وارد کنید. نوع
              محتوا را <code dir="ltr">application/json</code> انتخاب کنید.
            </DialogDescription>
          </DialogHeader>
          {result && (
            <div className="space-y-3 text-sm">
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Payload URL</p>
                <code dir="ltr" className="block overflow-x-auto rounded bg-muted p-2 text-xs">
                  {`${process.env.NEXT_PUBLIC_APP_URL ?? "https://your-domain.com"}${result.webhookUrl}`}
                </code>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Secret</p>
                <code dir="ltr" className="block overflow-x-auto rounded bg-muted p-2 text-xs">
                  {result.webhookSecret}
                </code>
                <p className="mt-1 text-xs text-amber-700">
                  این Secret را همین حالا کپی کنید؛ دوباره نمایش داده نمی‌شود.
                </p>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{result.repoFullName}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await navigator.clipboard.writeText(result.webhookSecret || "");
                  }}
                >
                  <Copy className="ml-1 h-4 w-4" />
                  کپی Secret
                </Button>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setResultOpen(false)}>متوجه شدم</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
