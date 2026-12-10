import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getDashboardData } from "@/lib/dashboard-data";
import { DashboardOverview } from "@/components/app/dashboard-overview";

export const metadata: Metadata = { title: "داشبورد من" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireUser();
  // BDR-169-67/73 (v1.6.9.8): نقش کارفرما داشبورد داخلی نمی‌بیند؛ خانهٔ او /client است.
  if (user.role === "CLIENT") redirect("/client");
  const data = await getDashboardData({ id: user.id, globalRole: user.globalRole });

  return <DashboardOverview user={{ id: user.id, name: user.name }} data={data} />;
}
