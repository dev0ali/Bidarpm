"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CopyLinkButton({
  path,
  label = "کپی لینک",
  size = "sm",
  variant = "outline",
  iconOnly = false,
  className,
}: {
  path: string;
  label?: string;
  size?: "sm" | "icon" | "default";
  variant?: "outline" | "ghost" | "secondary";
  iconOnly?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl);
      } else {
        const el = document.createElement("textarea");
        el.value = fullUrl;
        el.setAttribute("readonly", "");
        el.style.position = "absolute";
        el.style.left = "-9999px";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
      toast.success("لینک مستقیم کپی شد.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("کپی لینک انجام نشد.", { duration: Infinity });
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={iconOnly ? "icon" : size}
      onClick={handleCopy}
      aria-label={label}
      title={label}
      className={cn(className)}
    >
      {copied ? (
        <Check className={cn("h-4 w-4 text-emerald-600", !iconOnly && "ml-1")} />
      ) : (
        <Link2 className={cn("h-4 w-4", !iconOnly && "ml-1")} />
      )}
      {!iconOnly && <span>{copied ? "کپی شد" : label}</span>}
    </Button>
  );
}
