"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireDeveloper } from "@/lib/session";
import { requireProjectManager } from "@/lib/access";
import { AUTOMATION_RULE_DEFINITIONS } from "@/lib/constants";

const VALID_RULE_KEYS = new Set<string>(AUTOMATION_RULE_DEFINITIONS.map((r) => r.key));

export async function toggleAutomationRule(
  projectId: string,
  ruleKey: string,
  enabled: boolean
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireDeveloper();
    await requireProjectManager(projectId, user);
    if (!VALID_RULE_KEYS.has(ruleKey)) {
      return { ok: false, error: "شناسه قاعده معتبر نیست." };
    }

    await db.automationRule.upsert({
      where: { projectId_ruleKey: { projectId, ruleKey } },
      create: { projectId, ruleKey, enabled },
      update: { enabled },
    });

    revalidatePath(`/projects/${projectId}`);
    return { ok: true };
  } catch {
    return { ok: false, error: "تغییر وضعیت قاعده اتوماسیون انجام نشد." };
  }
}
