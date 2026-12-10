import Link from "next/link";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ProjectChatDisabledNotice({
  projectId,
  client = false,
}: {
  projectId: string;
  client?: boolean;
}) {
  const projectPath = client ? `/client/projects/${projectId}` : `/projects/${projectId}`;

  return (
    <div
      role="status"
      className="mb-5 flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-sky-950">
            چت گروهی و غیررسمی برای پروژه فعال نیست
          </p>
          <p className="mt-1 text-xs leading-5 text-sky-900">
            برای سؤال، هماهنگی یا تأیید از گفت‌وگوی رسمی پروژه استفاده کنید؛ پیام خصوصی
            دونفره در بخش پیام‌ها در دسترس است. پیام‌های گروهی قدیمی حذف نشده‌اند.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button asChild size="sm" variant="outline">
          <Link href={`${projectPath}?tab=conversations`}>گفت‌وگوی رسمی</Link>
        </Button>
        <Button asChild size="sm">
          <Link href="/messages">پیام خصوصی</Link>
        </Button>
      </div>
    </div>
  );
}
