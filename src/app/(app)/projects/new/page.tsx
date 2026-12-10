import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { NewProjectForm } from "@/components/app/new-project-form";
import { PageHeader } from "@/components/app/page-header";

export const metadata: Metadata = { title: "پروژهٔ جدید" };

export default async function NewProjectPage() {
  const user = await requireUser();

  const [users, teams] = await Promise.all([
    db.user.findMany({
      where: { accountStatus: "ACTIVE" },
      select: {
        id: true,
        name: true,
        displayName: true,
        username: true,
        jobTitle: true,
        avatarFile: { select: { id: true, deletedAt: true } },
      },
      orderBy: { name: "asc" },
      take: 200,
    }),
    db.team.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        members: { select: { userId: true } },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="ساخت پروژهٔ جدید"
        description="در سه مرحله ساده: اطلاعات پروژه، انتخاب اعضا و نقش‌ها، و بررسی نهایی."
      />
      <NewProjectForm
        currentUserId={user.id}
        users={users.map((u) => ({
          id: u.id,
          name: u.displayName || u.name,
          username: u.username ?? undefined,
          jobTitle: u.jobTitle ?? undefined,
          avatarUrl:
            u.avatarFile && !u.avatarFile.deletedAt
              ? `/api/files/${u.avatarFile.id}`
              : null,
        }))}
        teams={teams.map((t) => ({
          id: t.id,
          name: t.name,
          memberIds: t.members.map((m) => m.userId),
        }))}
      />
    </div>
  );
}
