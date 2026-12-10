import Link from "next/link";
import {
  FolderKanban,
  ListTodo,
  FileText,
  NotebookPen,
  MessagesSquare,
  GanttChartSquare,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { faNum } from "@/lib/format";

export type TabKey =
  | "overview"
  | "tasks"
  | "roadmap"
  | "documents"
  | "logs"
  | "github"
  | "conversations"
  | "ideas"
  | "calendar"
  | "members"
  | "files"
  | "settings";

export type MainTabKey =
  | "overview"
  | "tasks"
  | "roadmap"
  | "conversations"
  | "documents"
  | "logs";

const MAIN_TABS: { key: MainTabKey; label: string; icon: typeof ListTodo }[] = [
  { key: "overview", label: "خلاصه", icon: FolderKanban },
  { key: "tasks", label: "کارها", icon: ListTodo },
  { key: "roadmap", label: "زمان‌بندی", icon: GanttChartSquare },
  { key: "conversations", label: "گفت‌وگوها", icon: MessagesSquare },
  { key: "documents", label: "اسناد", icon: FileText },
  { key: "logs", label: "گزارش‌های روزانه", icon: NotebookPen },
];

function isMainTabActive(active: TabKey, key: MainTabKey): boolean {
  if (key === "conversations") {
    return active === "conversations" || active === "ideas";
  }
  if (key === "documents") {
    return active === "documents" || active === "files";
  }
  if (key === "roadmap") {
    return active === "roadmap" || active === "calendar";
  }
  return active === key;
}

export function ProjectTabs({
  projectId,
  basePath,
  active,
  counts,
  showDeveloperTools = true,
}: {
  projectId: string;
  basePath?: string;
  active: TabKey;
  counts?: Partial<Record<TabKey, number>>;
  showDeveloperTools?: boolean;
}) {
  const rootPath = basePath ?? `/projects/${projectId}`;
  const devToolsActive = active === "settings" || active === "github" || active === "members";
  const conversationsCount = (counts?.conversations ?? 0) + (counts?.ideas ?? 0);

  return (
    <nav className="mb-6" aria-label="بخش‌های پروژه">
      {/* BDR-169-10: در موبایل نوار افقی قابل پیمایش با سایهٔ لبه؛ تب فعال همیشه در دید است. */}
      <div className="relative -mx-4 px-4 md:hidden">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-l from-transparent to-card" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-r from-transparent to-card" aria-hidden="true" />
        <div
          aria-label="بخش‌های پروژه"
          className="flex snap-x snap-mandatory gap-1 overflow-x-auto rounded-2xl border border-border/90 bg-card p-2 shadow-[0_1px_2px_rgba(48,20,56,0.04)] scrollbar-none"
        >
          {MAIN_TABS.map((t) => {
            const Icon = t.icon;
            const isActive = isMainTabActive(active, t.key);
            const count =
              t.key === "conversations" ? conversationsCount : counts?.[t.key];
            return (
              <Link
                key={t.key}
                href={`${rootPath}?tab=${t.key}`}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] shrink-0 snap-start items-center justify-between gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors",
                  isActive
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "text-foreground/80 hover:bg-muted/70"
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.label}</span>
                </span>
                {typeof count === "number" && count > 0 && (
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                      isActive
                        ? "bg-white/25 text-white"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {faNum(count)}
                  </span>
                )}
              </Link>
            );
          })}

          {showDeveloperTools && (
            <Link
              href={`${rootPath}?tab=settings`}
              className={cn(
                "flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors",
                devToolsActive
                  ? "border-primary/40 bg-brand-soft text-primary font-semibold"
                  : "border-dashed border-border text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              )}
            >
              <Wrench className="h-3.5 w-3.5 shrink-0" />
              <span>تنظیمات</span>
            </Link>
          )}
        </div>
      </div>

      <div className="hidden flex-wrap items-center gap-1 rounded-2xl border border-border/90 bg-card p-1.5 shadow-[0_1px_2px_rgba(48,20,56,0.04)] md:flex">
        {MAIN_TABS.map((t) => {
          const Icon = t.icon;
          const isActive = isMainTabActive(active, t.key);
          const count =
            t.key === "conversations" ? conversationsCount : counts?.[t.key];
          return (
            <Link
              key={t.key}
              href={`${rootPath}?tab=${t.key}`}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t.label}</span>
              {typeof count === "number" && count > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                    isActive ? "bg-white/25 text-white" : "bg-muted text-muted-foreground"
                  )}
                >
                  {faNum(count)}
                </span>
              )}
            </Link>
          );
        })}

        {showDeveloperTools && (
          <Link
            href={`${rootPath}?tab=settings`}
            aria-label="تنظیمات پروژه و اتوماسیون"
            className={cn(
              "mr-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
              devToolsActive
                ? "border-primary/40 bg-brand-soft text-primary font-semibold"
                : "border-border/90 text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            )}
          >
            <Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>تنظیمات</span>
          </Link>
        )}
      </div>
    </nav>
  );
}
