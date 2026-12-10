"use server";

import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { parseUiPrefs } from "@/lib/ui-prefs";

/**
 * BDR-169-59: ذخیرهٔ ترجیح جمع/باز شدن سایدبار در uiPrefsJson.
 * ترجیح بین نشست‌ها و دستگاه‌ها می‌ماند؛ localStorage فقط نسخهٔ سریع اولیه است.
 */
export async function setSidebarCollapsed(collapsed: boolean): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const row = await db.user.findUnique({
    where: { id: user.id },
    select: { uiPrefsJson: true },
  });
  const prefs = parseUiPrefs(row?.uiPrefsJson);
  const next = { ...prefs, sidebarCollapsed: Boolean(collapsed) };
  await db.user.update({
    where: { id: user.id },
    data: { uiPrefsJson: JSON.stringify(next) },
  });
  return { ok: true };
}
