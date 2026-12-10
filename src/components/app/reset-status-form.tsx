"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const CODE_REGEX = /^PR-(?:\d{6}|\d{8})$/;

export function ResetStatusForm({ initialCode }: { initialCode: string }) {
  const [value, setValue] = useState(initialCode);
  const normalized = value.trim().toUpperCase();
  const isValid = CODE_REGEX.test(normalized);

  return (
    <form method="get" action="/reset-status" className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="min-w-0 flex-1">
          <Label htmlFor="tracking-code" className="sr-only">
            کد پیگیری
          </Label>
          <Input
            id="tracking-code"
            name="code"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\s+/g, "").toUpperCase())}
            placeholder="PR-12345678"
            dir="ltr"
            aria-describedby="tracking-code-help"
            className="font-mono"
            required
          />
        </div>
        <Button type="submit" disabled={!isValid} className="shrink-0">
          نمایش وضعیت
        </Button>
      </div>
      <p id="tracking-code-help" className="text-xs text-muted-foreground">
        نمونهٔ قالب کد پیگیری: <span dir="ltr" className="font-mono">PR-12345678</span>
      </p>
    </form>
  );
}
