import { cn } from "@/lib/utils";

/**
 * حلقهٔ پیشرفت دایره‌ای (SVG) با عدد فارسی در مرکز
 */
export function ProgressRing({
  percent,
  size = 120,
  strokeWidth = 11,
  centerLabel,
  centerSublabel,
  className,
}: {
  percent: number | null;
  size?: number;
  strokeWidth?: number;
  centerLabel: string;
  centerSublabel?: string;
  className?: string;
}) {
  const clamped = percent === null ? 0 : Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className={cn("relative inline-flex shrink-0 flex-col items-center justify-center", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={percent === null ? "پیشرفت ثبت نشده است" : `پیشرفت ${centerLabel}`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="stroke-primary transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-extrabold leading-none text-foreground tabular-nums">
          {centerLabel}
        </span>
        {centerSublabel && (
          <span className="mt-1.5 text-xs text-muted-foreground">{centerSublabel}</span>
        )}
      </div>
    </div>
  );
}
