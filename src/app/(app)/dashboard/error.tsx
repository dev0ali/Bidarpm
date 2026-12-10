"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg py-12">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <div className="rounded-full bg-destructive/10 p-3 text-destructive">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold">در بارگذاری صفحه خطایی رخ داد</h1>
            <p className="text-sm text-muted-foreground">
              اطلاعات شما محفوظ است. می‌توانید دوباره تلاش کنید یا به داشبورد برگردید.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button type="button" onClick={reset}>
              <RotateCcw className="ml-1.5 h-4 w-4" />
              تلاش مجدد
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard">بازگشت به داشبورد</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
