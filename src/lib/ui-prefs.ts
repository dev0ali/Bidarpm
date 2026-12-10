import { db } from "@/lib/db";

/** BDR-169-59: ترجیح‌های رابط کاربر در User.uiPrefsJson — بدون ستون جدید. */
export type UiPrefs = {
  sidebarCollapsed?: boolean;
};

export function parseUiPrefs(json: string | null | undefined): UiPrefs {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>;
      return {
        sidebarCollapsed:
          typeof obj.sidebarCollapsed === "boolean" ? obj.sidebarCollapsed : undefined,
      };
    }
  } catch {
    // JSON نامعتبر.safe: ترجیح خالی
  }
  return {};
}

/** خواندن ترجیح رابط کاربر بدون بارگذاری کل رکورد کاربر. */
export async function getUiPrefs(userId: string): Promise<UiPrefs> {
  const row = await db.user.findUnique({
    where: { id: userId },
    select: { uiPrefsJson: true },
  });
  return parseUiPrefs(row?.uiPrefsJson);
}
