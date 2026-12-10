import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  ListTodo,
  MessagesSquare,
  NotebookPen,
  Tag,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type ActivityTone = "purple" | "green" | "amber" | "red" | "sky" | "pink";

const toneClasses: Record<ActivityTone, string> = {
  purple: "bg-brand-soft text-primary",
  green: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  red: "bg-rose-50 text-rose-600",
  sky: "bg-sky-50 text-sky-600",
  pink: "bg-pink-50 text-pink-600",
};

export type ActivityItem = {
  id: string;
  title: string;
  time: string;
};

/** انتخاب آیکن و رنگ بر اساس کلیدواژهٔ عنوان فعالیت */
export function pickActivityMeta(title: string): {
  icon: React.ReactNode;
  tone: ActivityTone;
} {
  if (title.includes("تأیید") || title.includes("انجام شد")) {
    return { icon: <CheckCircle2 className="h-3.5 w-3.5" />, tone: "green" };
  }
  if (title.includes("عقب") || title.includes("خطا") || title.includes("خراب")) {
    return { icon: <AlertTriangle className="h-3.5 w-3.5" />, tone: "red" };
  }
  if (title.includes("گزارش")) {
    return { icon: <NotebookPen className="h-3.5 w-3.5" />, tone: "purple" };
  }
  if (title.includes("پاسخ") || title.includes("گفت‌وگو") || title.includes("پیام")) {
    return { icon: <MessagesSquare className="h-3.5 w-3.5" />, tone: "sky" };
  }
  if (title.includes("پیشنهاد") || title.includes("درخواست")) {
    return { icon: <Lightbulb className="h-3.5 w-3.5" />, tone: "amber" };
  }
  if (title.includes("نسخه") || title.includes("انتشار")) {
    return { icon: <Tag className="h-3.5 w-3.5" />, tone: "pink" };
  }
  if (title.includes("کار") || title.includes("وظیفه")) {
    return { icon: <ListTodo className="h-3.5 w-3.5" />, tone: "purple" };
  }
  return { icon: <Activity className="h-3.5 w-3.5" />, tone: "purple" };
}

/**
 * تایم‌لاین عمودی آخرین فعالیت‌ها با خط اتصال
 */
export function ActivityTimeline({ items }: { items: ActivityItem[] }) {
  return (
    <ol className="relative space-y-4">
      <span
        aria-hidden="true"
        className="absolute bottom-3.5 right-[13px] top-3.5 w-px bg-border"
      />
      {items.map((item) => {
        const meta = pickActivityMeta(item.title);
        return (
          <li key={item.id} className="relative z-10 flex items-start gap-3">
            <span
              aria-hidden="true"
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                toneClasses[meta.tone]
              )}
            >
              {meta.icon}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-sm font-medium leading-5 text-foreground">{item.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">{item.time}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
