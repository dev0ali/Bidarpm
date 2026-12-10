"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function PasswordInput({
  className,
  onKeyDown,
  onKeyUp,
  ...props
}: Omit<React.ComponentProps<"input">, "type">) {
  const [visible, setVisible] = React.useState(false);
  const [capsLockOn, setCapsLockOn] = React.useState(false);

  function checkCapsLock(e: React.KeyboardEvent<HTMLInputElement>) {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  }

  return (
    <div className="space-y-1">
      <div className="relative">
        <Input
          {...props}
          type={visible ? "text" : "password"}
          dir="ltr"
          onKeyDown={(e) => {
            checkCapsLock(e);
            onKeyDown?.(e);
          }}
          onKeyUp={(e) => {
            checkCapsLock(e);
            onKeyUp?.(e);
          }}
          className={cn("pr-10", className)}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? "مخفی کردن رمز عبور" : "نمایش رمز عبور"}
          title={visible ? "مخفی کردن رمز عبور" : "نمایش رمز عبور"}
          className="absolute inset-y-0 right-1.5 my-auto flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {capsLockOn ? (
        <p role="status" className="text-xs text-amber-700">
          کلید Caps Lock روشن است
        </p>
      ) : null}
    </div>
  );
}
