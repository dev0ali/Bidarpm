"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, X, ArrowLeft } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { faNum } from "@/lib/format";

export function DeveloperOnboarding({
  userId,
  hasProjects,
  hasTasks,
  hasClientOrInvite,
  firstProjectId,
}: {
  userId: string;
  hasProjects: boolean;
  hasTasks: boolean;
  hasClientOrInvite: boolean;
  firstProjectId?: string | null;
}) {
  const storageKey = `beidar:dev-onboarding-dismissed:${userId}`;
  const [dismissed, setDismissed] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(storageKey) === "1";
    setDismissed(saved);
    setHydrated(true);
  }, [storageKey]);

  const allCompleted = hasProjects && hasTasks && hasClientOrInvite;

  // اگر کاربر راهنما را بسته و حداقل یک پروژه ساخته، دیگر مزاحم نشویم
  if (!hydrated) return null;
  if (dismissed && hasProjects) return null;
  if (allCompleted && dismissed) return null;

  const steps = [
    {
      id: "project",
      title: "ساخت اولین پروژه",
      description: "نام، توضیح کوتاه و موعد تحویل پروژه را ثبت کنید.",
      done: hasProjects,
      href: "/projects/new",
      cta: "ایجاد پروژه",
    },
    {
      id: "tasks",
      title: "ثبت چند وظیفهٔ اصلی",
      description: "وظایف اولیهٔ پروژه را وارد کنید تا درصد پیشرفت محاسبه شود.",
      done: hasTasks,
      href: firstProjectId ? `/projects/${firstProjectId}?tab=tasks` : "/projects/new",
      cta: firstProjectId ? "ثبت وظیفه" : "ساخت پروژه",
    },
    {
      id: "invite",
      title: "دعوت اعضای تیم و ناظران",
      description: "لینک دعوت امن را برای همکاران، مدیر محصول یا ناظر بفرستید.",
      done: hasClientOrInvite,
      href: firstProjectId ? `/projects/${firstProjectId}?tab=settings` : "/projects/new",
      cta: firstProjectId ? "دعوت همکار" : "ساخت پروژه",
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  function handleDismiss() {
    window.localStorage.setItem(storageKey, "1");
    setDismissed(true);
  }

  if (dismissed && !hasProjects) {
    return null;
  }

  if (allCompleted && !expanded) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/55 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span className="font-semibold text-emerald-950">
            شروع سریع تکمیل شد ({faNum(completedCount)} از {faNum(steps.length)} مرحله)
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(true)}
            className="h-7 px-2.5 text-xs text-emerald-900 hover:bg-emerald-100/70"
          >
            مشاهده جزئیات
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleDismiss}
            className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            aria-label="بستن راهنمای شروع"
          >
            <X className="h-3.5 w-3.5" />
            بستن
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Card className="mb-8 border-primary/20 bg-card">
      <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
        <div className="space-y-1">
          <CardTitle className="text-base font-semibold">
            شروع سریع در سامانه مدیریت پروژه بیدار
          </CardTitle>
          <p className="text-xs text-muted-foreground tabular-nums">
            {faNum(completedCount)} از {faNum(steps.length)} مرحله انجام شده است
          </p>
        </div>
        <div className="flex items-center gap-1">
          {allCompleted && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setExpanded(false)}
              className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground whitespace-nowrap shrink-0"
            >
              جمع‌کردن
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleDismiss}
            className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground whitespace-nowrap shrink-0"
            aria-label="بستن راهنمای شروع"
          >
            <X className="h-3.5 w-3.5" />
            <span>بستن راهنما</span>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-3">
        {steps.map((step, index) => (
          <div
            key={step.id}
            className={cn(
              "flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors",
              step.done ? "border-emerald-200 bg-emerald-50/40" : "bg-background"
            )}
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                {step.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-primary" />
                )}
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  مرحلهٔ {faNum(index + 1)}
                </span>
              </div>
              <p
                className={cn(
                  "text-sm font-semibold",
                  step.done ? "text-emerald-900 line-through decoration-emerald-600/50" : "text-foreground"
                )}
              >
                {step.title}
              </p>
              <p className="text-xs leading-5 text-muted-foreground">{step.description}</p>
            </div>
            {!step.done && (
              <Button
                asChild
                size="sm"
                variant={index === 0 || (index === 1 && hasProjects) || (index === 2 && hasTasks) ? "default" : "outline"}
                className="self-start whitespace-nowrap shrink-0"
              >
                <Link href={step.href}>
                  {step.cta}
                  <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
