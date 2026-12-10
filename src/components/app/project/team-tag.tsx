import { Users2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** نشان تیم مالک وظیفه — v1.6.7 */
export function TeamTag({
  name,
  className,
}: {
  name?: string | null;
  className?: string;
}) {
  if (!name) return null;
  return (
    <span
      title={`تیم مالک: ${name}`}
      className={cn(
        "inline-flex max-w-[130px] shrink-0 items-center gap-1 rounded-md bg-violet-50 px-1.5 py-0.5 text-xs font-medium text-violet-700 border border-violet-200",
        className
      )}
    >
      <Users2 className="h-3 w-3 shrink-0" />
      <span className="truncate">{name}</span>
    </span>
  );
}
