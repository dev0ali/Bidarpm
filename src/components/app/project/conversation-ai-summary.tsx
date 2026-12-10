"use client";

import { useState } from "react";
import { Sparkles, X } from "lucide-react";
import { summarizeConversationThread } from "@/lib/actions/ai";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function ConversationAiSummary({
  projectId,
  conversationId,
  messageCount,
}: {
  projectId: string;
  conversationId: string;
  messageCount: number;
}) {
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function handleSummarize() {
    setLoading(true);
    setError("");
    const res = await summarizeConversationThread(projectId, conversationId);
    setLoading(false);
    if (!res.ok || !res.text) {
      setError(res.error || "خلاصه‌سازی گفتگو انجام نشد.");
      return;
    }
    setSummary(res.text);
  }

  if (messageCount < 2) return null;

  return (
    <div className="space-y-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={handleSummarize}
        disabled={loading}
        className="h-8 text-xs whitespace-nowrap shrink-0"
      >
        <Sparkles className="ml-1 h-3.5 w-3.5 text-primary" />
        {loading ? "در حال خلاصه‌سازی..." : "خلاصه گفتگو با AI"}
      </Button>

      {error && (
        <Alert variant="destructive">
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {summary && (
        <div className="relative rounded-lg border border-primary/25 bg-brand-soft/40 p-3 text-xs leading-6 text-foreground">
          <button
            type="button"
            onClick={() => setSummary(null)}
            aria-label="بستن خلاصه"
            className="absolute left-2 top-2 rounded p-1 text-muted-foreground hover:bg-white/70 hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <p className="mb-1 flex items-center gap-1 font-semibold text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            خلاصه هوشمند موضوع
          </p>
          <p className="whitespace-pre-wrap pl-5">{summary}</p>
        </div>
      )}
    </div>
  );
}
