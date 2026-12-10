// BDR-169-37 (v1.6.9): گارد دسترسی پنل کارفرما
// همان بررسی موجود در صفحهٔ /client — بدون هیچ تغییری در منطق مجوزها
// (src/lib/access.ts و src/lib/project-roles.ts دست‌نخورده‌اند).
// کاربر دارای فقط نقش‌های اجرایی (manageContent) به داشبورد داخلی هدایت می‌شود.

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getUserProjectScopes } from "@/lib/access";
import { can } from "@/lib/project-roles";

export async function requireClientUser() {
  const user = await requireUser();
  const scopes = await getUserProjectScopes(user.id);
  const clientScopes = scopes.filter((scope) => !can(scope.role, "manageContent"));
  if (scopes.length > 0 && clientScopes.length === 0) redirect("/dashboard");
  return { user, clientScopes };
}
