"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Zap } from "lucide-react";
import { toast } from "sonner";
import { toggleAutomationRule } from "@/lib/actions/automations";
import type { ProjectAutomationRuleView } from "@/lib/automation-engine";
import { formatDateTime } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

export function AutomationsCard({
  projectId,
  rules,
}: {
  projectId: string;
  rules: ProjectAutomationRuleView[];
}) {
  const router = useRouter();
  const [localState, setLocalState] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(rules.map((r) => [r.key, r.enabled]))
  );
  const [savingKey, setSavingKey] = useState<string | null>(null);

  async function handleToggle(ruleKey: string, next: boolean) {
    setLocalState((prev) => ({ ...prev, [ruleKey]: next }));
    setSavingKey(ruleKey);
    const res = await toggleAutomationRule(projectId, ruleKey, next);
    setSavingKey(null);
    if (!res.ok) {
      setLocalState((prev) => ({ ...prev, [ruleKey]: !next }));
      toast.error(res.error || "تغییر وضعیت انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success(next ? "قاعده اتوماسیون فعال شد." : "قاعده اتوماسیون غیرفعال شد.");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Zap className="h-4 w-4 text-primary" />
          قواعد هوشمند و اتوماسیون پروژه
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          این قواعد به‌صورت خودکار اعلان‌ها و یادآورهای مهم پروژه را مدیریت می‌کنند.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {rules.map((rule) => {
          const enabled = localState[rule.key] ?? rule.enabled;
          return (
            <div
              key={rule.key}
              className="flex items-start justify-between gap-3 rounded-lg border bg-white p-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-foreground">{rule.title}</p>
                  {rule.lastRunAt && (
                    <Badge variant="outline" className="text-xs tabular-nums">
                      آخرین اجرا: {formatDateTime(rule.lastRunAt)}
                    </Badge>
                  )}
                </div>
                <p className="text-xs leading-5 text-muted-foreground">{rule.description}</p>
                {rule.lastResult && (
                  <p className="text-xs text-primary">{rule.lastResult}</p>
                )}
              </div>
              <Switch
                dir="ltr"
                checked={enabled}
                disabled={savingKey === rule.key}
                onCheckedChange={(v) => void handleToggle(rule.key, v)}
                aria-label={rule.title}
                className="mt-0.5 shrink-0"
              />
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
