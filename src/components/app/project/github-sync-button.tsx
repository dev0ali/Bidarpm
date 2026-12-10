"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { syncCommits } from "@/lib/actions/github";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function GithubSyncButton({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSync() {
    setPending(true);
    setMessage(null);
    const res = await syncCommits(projectId);
    setPending(false);
    setMessage({ ok: res.ok, text: res.message });
    if (res.ok) router.refresh();
  }

  return (
    <div className="space-y-2">
      <Button onClick={handleSync} disabled={pending} size="sm">
        <RefreshCw className={`ml-1 h-4 w-4 ${pending ? "animate-spin" : ""}`} />
        {pending ? "در حال همگام‌سازی..." : "Sync دستی از GitHub"}
      </Button>
      {message && (
        <Alert variant={message.ok ? "default" : "destructive"}>
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
