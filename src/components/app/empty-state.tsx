import { cn } from "@/lib/utils";
import { Inbox, RotateCcw, SearchX, CircleAlert, Ban } from "lucide-react";

/**
 * حالت‌های یکدست فهرست‌ها — BDR-169-18.
 * چهار حالت جدا: خالی واقعی، فیلتر خالی، خطای دریافت، خطای مجوز.
 * آیکون خطی، تک‌رنگ و حداکثر ۶۴ پیکسل؛ بدون تصویر تزئینی.
 */
export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-white px-6 py-12 text-center",
        className
      )}
    >
      <div className="rounded-full bg-muted p-3" aria-hidden="true">
        {icon ?? <Inbox className="h-5 w-5 text-muted-foreground" />}
      </div>
      <div>
        <p className="font-medium">{title}</p>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

/** حالت خالی ناشی از فیلتر — «با این فیلترها موردی پیدا نشد.» */
export function FilteredEmptyState({
  title = "با این فیلترها موردی پیدا نشد.",
  description,
  onClear,
  className,
}: {
  title?: string;
  description?: string;
  onClear?: React.ReactNode;
  className?: string;
}) {
  return (
    <EmptyState
      title={title}
      description={description}
      icon={<SearchX className="h-5 w-5 text-muted-foreground" />}
      action={
        onClear ? (
          <div className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {onClear}
          </div>
        ) : undefined
      }
      className={className}
    />
  );
}

/** حالت خالی ناشی از محدودهٔ تیمی — «در محدودهٔ تیم‌های قابل مشاهده، موردی نیست.» */
export function TeamScopeEmptyState({
  description,
  className,
}: {
  description?: string;
  className?: string;
}) {
  return (
    <EmptyState
      title="در محدودهٔ تیم‌های قابل مشاهده، موردی نیست."
      description={
        description ??
        "موردی در محدودهٔ دید تیمی شما نیست. برای دسترسی بیشتر، از مدیر پروژه مجوز بگیرید."
      }
      className={className}
    />
  );
}

/** حالت خطای دریافت داده — با دکمهٔ «تلاش دوباره». */
export function ErrorState({
  title = "دریافت اطلاعات انجام نشد",
  message,
  onRetry,
  className,
}: {
  title?: string;
  message: string;
  onRetry?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-rose-200 bg-rose-50/60 px-6 py-12 text-center",
        className
      )}
    >
      <div className="rounded-full bg-rose-100 p-3" aria-hidden="true">
        <CircleAlert className="h-5 w-5 text-rose-600" />
      </div>
      <div>
        <p className="font-medium text-rose-800">{title}</p>
        <p className="mt-1 text-sm text-rose-800/80">{message}</p>
      </div>
      {onRetry}
    </div>
  );
}

/** حالت خطای مجوز (۴۰۳) — بدون دکمهٔ تلاش دوباره (BDR-169-31). */
export function PermissionDeniedState({
  className,
}: {
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-muted/40 px-6 py-12 text-center",
        className
      )}
    >
      <div className="rounded-full bg-muted p-3" aria-hidden="true">
        <Ban className="h-5 w-5 text-muted-foreground" />
      </div>
      <p className="font-medium">
        شما اجازهٔ انجام این کار را ندارید.
      </p>
      <p className="max-w-md text-sm leading-6 text-muted-foreground">
        اگر فکر می‌کنید اشتباه است با مدیر پروژه تماس بگیرید.
      </p>
    </div>
  );
}
