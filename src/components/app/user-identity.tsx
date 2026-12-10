import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/app/user-avatar";

/**
 * BDR-169-54: هویت یکدست کاربر — آواتار + نام (خط اول) + سمت (خط دوم).
 * اگر jobTitle خالی باشد، نقش پروژه‌ای/سراسری جای آن می‌نشیند تا چیدمان نشکند.
 */
export function UserIdentity({
  name,
  jobTitle,
  roleLabel,
  imageUrl,
  id,
  size = "md",
  showTitle = true,
  suspended = false,
  className,
  nameClassName,
  titleClassName,
}: {
  name: string;
  jobTitle?: string | null;
  /** جایگزین سمت وقتی jobTitle خالی است (نقش سراسری یا پروژه‌ای) */
  roleLabel?: string | null;
  imageUrl?: string | null;
  id?: string;
  size?: "sm" | "md" | "lg";
  showTitle?: boolean;
  suspended?: boolean;
  className?: string;
  nameClassName?: string;
  titleClassName?: string;
}) {
  const title = (jobTitle?.trim() || roleLabel?.trim() || "عضو سازمان").trim();
  const avatarSize = size === "lg" ? "lg" : size === "sm" ? "sm" : "md";

  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <UserAvatar
        name={name}
        imageUrl={imageUrl}
        id={id}
        size={avatarSize}
        suspended={suspended}
      />
      <span className="min-w-0 flex-1 text-right">
        <span
          className={cn(
            "block truncate text-sm font-medium leading-5 text-foreground",
            nameClassName
          )}
        >
          {name}
        </span>
        {showTitle && (
          <span
            className={cn(
              "block truncate text-xs leading-5 text-muted-foreground",
              titleClassName
            )}
            title={title}
          >
            {title}
          </span>
        )}
      </span>
    </span>
  );
}
