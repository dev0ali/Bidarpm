import { cn } from "@/lib/utils";
import { APP_NAME } from "@/lib/constants";

type BeidarLogoProps = {
  tone?: "on-light" | "on-dark";
  size?: "sm" | "md" | "lg";
  showTitle?: boolean;
  className?: string;
};

const LOGO_HEIGHT: Record<NonNullable<BeidarLogoProps["size"]>, string> = {
  sm: "h-5 sm:h-6 w-auto",
  md: "h-7 sm:h-8 w-auto",
  lg: "h-9 w-auto",
};

export function BeidarLogo({
  tone = "on-light",
  size = "md",
  showTitle = true,
  className,
}: BeidarLogoProps) {
  if (tone === "on-dark") {
    return (
      <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
        <img
          src="/brand/bidar-logo-white.png"
          alt="لوگوی بیدار"
          width={369}
          height={94}
          className={cn(LOGO_HEIGHT[size], "shrink-0 object-contain")}
        />
        {showTitle && (
          <span className="truncate text-xs font-bold leading-snug text-white sm:text-sm">
            {APP_NAME}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <img
        src="/brand/bidar-logo-color.webp"
        alt="لوگوی بیدار"
        width={384}
        height={95}
        className={cn(LOGO_HEIGHT[size], "shrink-0 object-contain")}
      />
      {showTitle && (
        <span className="whitespace-nowrap text-xs font-bold text-primary sm:text-sm md:text-base">
          {APP_NAME}
        </span>
      )}
    </span>
  );
}
