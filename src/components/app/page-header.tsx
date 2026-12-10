import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type BreadcrumbItem = { label: string; href?: string };

/** BDR-169-51 §5: گروه صفحه — رنگ نوار بالای باکس سربرگ؛ عنوان همیشه حامل معنی است. */
export type PageGroup = "dashboard" | "work" | "project" | "admin" | "client";

/**
 * باکس سربرگ یکدست صفحه‌ها — BDR-169-51 (ارتقای PageHeader).
 * یک کارت در بالای هر صفحه: مسیر (Breadcrumb)، عنوان H1، زیرعنوان یک‌جمله‌ای و اقدام‌های اصلی.
 * نوار رنگی بالای کارت فقط کمک بصری است؛ عنوان و مسیر همیشه مستقل از رنگ معنا می‌دهند.
 * در موبایل فشرده می‌شود: عنوان + زیرعنوان یک‌خطی و اقدام‌ها زیر آن.
 */
export function PageHeaderBox({
  title,
  description,
  scope,
  breadcrumb,
  actions,
  group = "work",
  className,
}: {
  title: string;
  description?: string;
  /** خط کوچک بالای عنوان (مثلاً تاریخ شمسی یا دامنهٔ صفحه) */
  scope?: string;
  breadcrumb?: BreadcrumbItem[];
  actions?: React.ReactNode;
  group?: PageGroup;
  className?: string;
}) {
  const crumbCount = breadcrumb?.length ?? 0;
  const parent = crumbCount > 1 ? breadcrumb![crumbCount - 2] : null;

  return (
    <section
      data-page-group={group}
      className={cn(
        "page-header-box relative overflow-hidden rounded-[14px] border border-border/80 bg-card",
        className
      )}
      aria-labelledby="page-header-title"
    >
      <span aria-hidden="true" className="page-header-accent" />
      <div className="relative px-5 py-4 md:px-6 md:py-5">
        {crumbCount > 1 ? (
          <>
            <nav aria-label="مسیر صفحه" className="mb-2 hidden sm:block">
              <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                {breadcrumb!.map((item, index) => {
                  const isLast = index === crumbCount - 1;
                  return (
                    <li key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-1">
                      {index > 0 && (
                        <ChevronLeft className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                      )}
                      {item.href && !isLast ? (
                        <Link
                          href={item.href}
                          className="max-w-[10rem] truncate rounded hover:text-foreground hover:underline"
                        >
                          {item.label}
                        </Link>
                      ) : (
                        <span
                          className={cn(
                            "max-w-[10rem] truncate",
                            isLast && "font-medium text-foreground"
                          )}
                          aria-current={isLast ? "page" : undefined}
                        >
                          {item.label}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>
            {parent && (
              <nav aria-label="بازگشت" className="mb-1.5 sm:hidden">
                <Link
                  href={parent.href ?? "#"}
                  className="inline-flex items-center gap-1 rounded text-xs font-medium text-primary hover:underline"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  {parent.label}
                </Link>
              </nav>
            )}
          </>
        ) : null}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            {scope && (
              <p className="mb-1 text-xs font-medium text-muted-foreground tabular-nums">{scope}</p>
            )}
            <h1
              id="page-header-title"
              className="text-h1 font-bold tracking-tight text-foreground"
            >
              {title}
            </h1>
            {description && (
              <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground sm:line-clamp-1">
                {description}
              </p>
            )}
          </div>
          {actions && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
          )}
        </div>
      </div>
    </section>
  );
}

/** نام پیش‌فرض برای سازگاری با همهٔ صفحه‌هایی که PageHeader را وارد می‌کنند. */
export const PageHeader = PageHeaderBox;
