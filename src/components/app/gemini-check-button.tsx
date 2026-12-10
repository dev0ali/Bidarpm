"use client";

import { useState } from "react";
import { checkGeminiConnection } from "@/lib/actions/ai";
import { Button } from "@/components/ui/button";

export function GeminiCheckButton() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState<boolean | null>(null);

  async function handleClick() {
    setPending(true);
    setMessage("");
    setOk(null);
    try {
      const result = await checkGeminiConnection();
      setMessage(result.message);
      setOk(result.ok);
    } catch {
      setMessage("بررسی اتصال انجام نشد؛ بعداً دوباره تلاش کنید.");
      setOk(false);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleClick}
        disabled={pending}
      >
        {pending ? "در حال بررسی..." : "بررسی اتصال Gemini"}
      </Button>
      {message && (
        <p
          className={
            ok
              ? "text-xs text-emerald-700"
              : "text-xs text-rose-700"
          }
        >
          {message}
        </p>
      )}
    </div>
  );
}
