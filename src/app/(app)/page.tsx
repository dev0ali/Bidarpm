import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { getDashboardData } from "@/lib/dashboard-data";
import { DashboardOverview } from "@/components/app/dashboard-overview";

export const metadata: Metadata = { title: "خانه" };
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requireUser();
  const data = await getDashboardData({ id: user.id, globalRole: user.globalRole });

  return <DashboardOverview user={{ id: user.id, name: user.name }} data={data} />;
}
