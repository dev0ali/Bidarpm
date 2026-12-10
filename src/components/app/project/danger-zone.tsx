"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, PauseCircle, PlayCircle, Trash2, AlertTriangle } from "lucide-react";
import {
  archiveProject,
  restoreProject,
  deleteProject,
} from "@/lib/actions/projects";
import { suspendProject, resumeProject } from "@/lib/actions/reviews";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * عملیات مخرب پروژه — BDR-169-17.
 * هر عمل در کارت جدا با یک جملهٔ پیامد؛ حذف دائمی با تایپ کد پروژه و اعداد واقعی
 * متأثران و قاب قرمز جدا در پایین.
 */
export function DangerZone({
  projectId,
  status,
  projectCode,
  impact,
}: {
  projectId: string;
  status: string;
  projectCode?: string;
  impact?: { tasks: number; documents: number; conversations: number };
}) {
  const router = useRouter();
  const [confirmText, setConfirmText] = useState("");
  const [suspendReason, setSuspendReason] = useState("");
  const [suspendPending, setSuspendPending] = useState(false);
  const paused = status === "PAUSED";
  const archived = status === "ARCHIVED";
  const expectedCode = (projectCode ?? "").trim();

  return (
    <Card className="border-rose-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-rose-700">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          عملیات حساس پروژه
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* ۱) توقف / ازسرگیری */}
        <div className="flex flex-col gap-3 rounded-xl border border-border/80 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">
              {paused ? "ازسرگیری پروژهٔ متوقف" : "توقف موقت پروژه"}
            </p>
            <p className="text-xs leading-6 text-muted-foreground">
              {paused
                ? "قفل ثبت تغییر برداشته می‌شود و کارها از همان‌جا ادامه می‌یابد."
                : "ثبت تغییر جدید بسته می‌شود؛ محتوا قابل مشاهده می‌ماند. قابل بازگشت است."}
            </p>
          </div>
          {paused ? (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={async () => {
                setSuspendPending(true);
                await resumeProject(projectId, "");
                setSuspendPending(false);
                router.refresh();
              }}
              disabled={suspendPending}
            >
              <PlayCircle className="ml-1 h-4 w-4" />
              ازسرگیری پروژه
            </Button>
          ) : (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="shrink-0">
                  <PauseCircle className="ml-1 h-4 w-4" />
                  توقف پروژه
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent dir="rtl">
                <AlertDialogHeader>
                  <AlertDialogTitle>توقف موقت پروژه</AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="space-y-2 text-xs leading-6">
                      <p>
                        ثبت وظیفه، تصمیم بازبینی، انتشار سند و ویرایش‌های اجرایی قفل
                        می‌شود؛ مشاهدهٔ محتوا و گفت‌وگوها ادامه دارد.
                      </p>
                      <div className="space-y-2 pt-1">
                        <Label htmlFor="suspend-reason">دلیل توقف (اختیاری)</Label>
                        <Input
                          id="suspend-reason"
                          value={suspendReason}
                          onChange={(e) => setSuspendReason(e.target.value)}
                          placeholder="برای مثال: منتظر تأیید بودجهٔ فاز بعد"
                        />
                      </div>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>انصراف</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={async () => {
                      setSuspendPending(true);
                      await suspendProject(projectId, suspendReason);
                      setSuspendPending(false);
                      setSuspendReason("");
                      router.refresh();
                    }}
                  >
                    توقف پروژه
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        {/* ۲) بایگانی / خروج از بایگانی */}
        <div className="flex flex-col gap-3 rounded-xl border border-border/80 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">
              {archived ? "خروج از بایگانی" : "بایگانی پروژه (مسیر کم‌خطر)"}
            </p>
            <p className="text-xs leading-6 text-muted-foreground">
              {archived
                ? "پروژه به فهرست‌های فعال برمی‌گردد؛ هیچ داده‌ای تغییر نکرده است."
                : "پروژه از فهرست‌های فعال حذف می‌شود. قابل بازگشت است."}
            </p>
          </div>
          {archived ? (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={async () => {
                await restoreProject(projectId);
                router.refresh();
              }}
            >
              <PlayCircle className="ml-1 h-4 w-4" />
              خروج از بایگانی
            </Button>
          ) : (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="shrink-0">
                  <Archive className="ml-1 h-4 w-4" />
                  بایگانی
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent dir="rtl">
                <AlertDialogHeader>
                  <AlertDialogTitle>بایگانی پروژه</AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="space-y-2 text-xs leading-6">
                      <p>اثر این اقدام:</p>
                      <ul className="list-inside list-disc space-y-0.5 text-muted-foreground">
                        <li>پروژه از داشبورد و فهرست پروژه‌های فعال پنهان می‌شود.</li>
                        <li>مشاهدهٔ پروژه از پیوندهای مستقیم برای اعضای فعال ممکن می‌ماند.</li>
                        <li>هیچ داده‌ای حذف نمی‌شود؛ وظایف، اسناد و تاریخچه باقی می‌مانند.</li>
                        <li>در هر زمان با «خروج از بایگانی» برمی‌گردد.</li>
                      </ul>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>انصراف</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={async () => {
                      await archiveProject(projectId);
                      router.refresh();
                    }}
                  >
                    بایگانی پروژه
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        {/* ۳) تکمیل — از فرم ویرایش با تأیید واقعی وضعیت انجام می‌شود */}
        <div className="flex flex-col gap-3 rounded-xl border border-border/80 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">تکمیل پروژه</p>
            <p className="text-xs leading-6 text-muted-foreground">
              وضعیت به تکمیل‌شده تغییر می‌کند و در گزارش‌ها ثبت می‌شود. از «ویرایش مشخصات
              پروژه» در همین صفحه انجام می‌شود.
            </p>
          </div>
          <p className="shrink-0 text-xs text-muted-foreground">
            تکمیل از فرم مشخصات
          </p>
        </div>

        {/* ۴) حذف دائمی — جدا و قرمز */}
        <div className="mt-5 rounded-xl border-2 border-rose-300 bg-rose-50/60 p-3">
          <p className="text-sm font-medium text-rose-800">حذف دائمی پروژه</p>
          <p className="mb-3 mt-1 text-xs leading-6 text-rose-800/80">
            همهٔ وظایف، اسناد، گفت‌وگوها و فایل‌ها برای همیشه حذف می‌شوند. غیرقابل بازگشت
            است.
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm">
                <Trash2 className="ml-1 h-4 w-4" />
                حذف دائمی پروژه
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent dir="rtl">
              <AlertDialogHeader>
                <AlertDialogTitle>حذف دائمی پروژه</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-2 text-xs leading-6">
                    <p>مواردی که برای همیشه حذف می‌شوند:</p>
                    <ul className="list-inside list-disc space-y-0.5 text-muted-foreground">
                      <li>
                        {(impact?.tasks ?? 0) > 0
                          ? `${new Intl.NumberFormat("fa-IR").format(impact!.tasks)} وظیفه`
                          : "وظایف پروژه"}
                      </li>
                      <li>
                        {(impact?.documents ?? 0) > 0
                          ? `${new Intl.NumberFormat("fa-IR").format(impact!.documents)} سند`
                          : "اسناد پروژه"}
                      </li>
                      <li>
                        {(impact?.conversations ?? 0) > 0
                          ? `${new Intl.NumberFormat("fa-IR").format(impact!.conversations)} گفت‌وگو`
                          : "گفت‌وگوهای پروژه"}
                      </li>
                      <li>همهٔ پیوست‌ها، گزارش‌ها و تاریخچه</li>
                    </ul>
                    {expectedCode ? (
                      <p className="pt-1">
                        برای تأیید، کد پروژه{" "}
                        <span className="font-mono font-semibold" dir="ltr">
                          {expectedCode}
                        </span>{" "}
                        را در کادر زیر بنویسید.
                      </p>
                    ) : (
                      <p className="pt-1">برای تأیید، کلمهٔ «حذف» را در کادر زیر بنویسید.</p>
                    )}
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <div className="space-y-2">
                <Label htmlFor="confirm-delete">تأیید حذف</Label>
                <Input
                  id="confirm-delete"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={expectedCode || "حذف"}
                  dir={expectedCode ? "ltr" : undefined}
                  className={expectedCode ? "font-mono" : undefined}
                />
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setConfirmText("")}>
                  انصراف
                </AlertDialogCancel>
                <AlertDialogAction
                  disabled={confirmText.trim() !== (expectedCode || "حذف")}
                  onClick={async () => {
                    await deleteProject(projectId);
                  }}
                  className="bg-rose-600 hover:bg-rose-700"
                >
                  حذف دائمی پروژه
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}
