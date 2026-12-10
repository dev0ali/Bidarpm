import { cn } from "@/lib/utils";

/**
 * آواتار کاربر — v1.6.9.3 (BDR-169-36 §3):
 *  - سه اندازهٔ استاندارد: ۲۴، ۳۲ و ۴۰ پیکسل.
 *  - بدون عکس: حرف اول نام و نام خانوادگی با نیم‌فاصله، مثل «م‌ک» برای مهدی کاظمی.
 *  - رنگ پس‌زمینه از هش شناسهٔ کاربر از میان ۸ رنگ ثابت — هر کاربر همیشه یک رنگ.
 *  - aria-label با نام کاربر (برای صفحه‌خوان).
 */

/** ۸ رنگ ثابت با متن سفید با کنتراست کافی */
const AVATAR_COLORS = [
  "#92400e",
  "#166534",
  "#1e40af",
  "#5b21b6",
  "#9d174d",
  "#115e59",
  "#9a3412",
  "#334155",
];

export function avatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

/** حروف اول نام + نیم‌فاصلهٔ ZWNJ (U+200C) بین نام و نام خانوادگی */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}\u200C${parts[1][0]}`;
}

export function UserAvatar({
  name,
  imageUrl,
  id,
  size = "md",
  suspended = false,
  className,
}: {
  name: string;
  imageUrl?: string | null;
  /** شناسهٔ کاربر — مبنای رنگ ثابت (اگر نبود، از نام) */
  id?: string;
  size?: "sm" | "md" | "lg" | "xs" | "xl";
  /** حساب تعلیق‌شده: آواتار خاکستری (BDR-169-36 §4) */
  suspended?: boolean;
  className?: string;
}) {
  // BDR-169-36 §3: اندازه‌های استاندارد ۲۴/۳۲/۴۰ (xs/xl برای سازگاری نگه داشته شده‌اند)
  const sizeCls = {
    xs: "h-6 w-6 text-xs",
    sm: "h-6 w-6 text-xs",
    md: "h-8 w-8 text-xs",
    lg: "h-10 w-10 text-sm",
    xl: "h-10 w-10 text-sm",
  }[size];

  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt={name}
        className={cn(
          "shrink-0 rounded-full object-cover",
          sizeCls,
          suspended && "opacity-50 grayscale",
          className
        )}
      />
    );
  }

  const bg = suspended ? "#9ca3af" : avatarColor(id?.trim() || name);

  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white select-none",
        sizeCls,
        className
      )}
      style={{ backgroundColor: bg }}
    >
      {initialsOf(name)}
    </span>
  );
}
