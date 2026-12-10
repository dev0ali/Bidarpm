import { redirect } from "next/navigation";
import { getCurrentUser, getDefaultHomePath } from "@/lib/session";

// v1.5: همهٔ اعضای فعال خانهٔ واحد دارند؛ نقش پروژه‌ای در هر پروژه تعیین می‌شود.
export default async function CheckRolePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  redirect(await getDefaultHomePath(user));
}
