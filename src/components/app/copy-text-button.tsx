"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** دکمهٔ کپی متن دلخواه با بازخورد «کپی شد» (BDR-169-08). */
export function CopyTextButton({
  text,
  label = "کپی کد",
  size = "sm",
  variant = "outline",
  iconOnly = false,
  className,
}: {
  text: string;
  label?: string;
  size?: "sm" | "default";
  variant?: "outline" | "ghost" | "secondary";
  iconOnly?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement("textarea");
        el.value = text;
        el.setAttribute("readonly", "");
        el.style.position = "absolute";
        el.style.left = "-9999px";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={iconOnly ? "sm" : size}
      onClick={handleCopy}
      aria-label={label}
      title={label}
      className={cn("shrink-0", className)}
    >
      {copied ? (
        <Check className={cn("h-4 w-4 text-emerald-600", !iconOnly && "ml-1")} />
      ) : (
        <Copy className={cn("h-4 w-4", !iconOnly && "ml-1")} />
      )}
      {!iconOnly && <span>{copied ? "کپی شد" : label}</span>}
    </Button>
  );
}
