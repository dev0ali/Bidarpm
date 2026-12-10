"use server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { getUserProjectScopes } from "@/lib/access";
import { can } from "@/lib/project-roles";

export type GlobalSearchHit = {
  id: string;
  kind: "PROJECT" | "TASK" | "IDEA" | "DOCUMENT" | "RELEASE" | "CONVERSATION" | "MILESTONE";
  title: string;
  subtitle: string;
  href: string;
};

export async function globalSearchAction(rawQuery: string): Promise<{
  ok: boolean;
  items: GlobalSearchHit[];
}> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, items: [] };

  const q = rawQuery.trim().slice(0, 80);
  const scopes = await getUserProjectScopes(user.id);
  const scopeByProject = new Map(scopes.map((scope) => [scope.projectId, scope]));
  const projectIds = scopes.map((scope) => scope.projectId);
  const terms = [{ title: { contains: q } }, { description: { contains: q } }];
  const projectPath = (projectId: string) =>
    can(scopeByProject.get(projectId)?.role ?? "PENDING", "manageContent")
      ? `/projects/${projectId}`
      : `/client/projects/${projectId}`;

  if (q.length < 2) {
    // نمایش پروژه‌های اخیر هنگام باز کردن بدون عبارت جست‌وجو یا عبارت کوتاه
    const recentProjects = await db.project.findMany({
      where: { id: { in: projectIds }, status: { not: "ARCHIVED" } },
      orderBy: { updatedAt: "desc" },
      take: 6,
      select: { id: true, name: true, clientName: true },
    });

    return {
      ok: true,
      items: recentProjects.map((p) => ({
        id: p.id,
        kind: "PROJECT",
        title: p.name,
        subtitle: p.clientName ? `پروژه · ${p.clientName}` : "پروژه",
        href: projectPath(p.id),
      })),
    };
  }

  const [projects, tasks, ideas, documents, releases, conversations, milestones] =
    await Promise.all([
      db.project.findMany({
        where: {
          id: { in: projectIds },
          OR: [
            { name: { contains: q } },
            { description: { contains: q } },
            { clientName: { contains: q } },
          ],
        },
        take: 5,
        select: { id: true, name: true, clientName: true },
      }),
      db.task.findMany({
        where: {
          OR: scopes.map((scope) => ({
            projectId: scope.projectId,
            ...(!can(scope.role, "viewPrivate") ? { isPrivate: false } : {}),
            ...(scope.teamScope.mode === "ALL"
              ? {}
              : {
                  OR: [
                    { owningTeamId: { in: scope.teamScope.teamIds.length ? scope.teamScope.teamIds : ["__none__"] } },
                    { assigneeId: user.id },
                  ],
                }),
            OR: terms,
          })),
        },
        take: 8,
        select: {
          id: true,
          projectId: true,
          title: true,
          type: true,
          project: { select: { name: true } },
        },
      }),
      db.idea.findMany({
        where: {
          projectId: { in: projectIds },
          OR: [{ title: { contains: q } }, { body: { contains: q } }],
        },
        take: 5,
        select: {
          id: true,
          projectId: true,
          title: true,
          project: { select: { name: true } },
        },
      }),
      db.document.findMany({
        where: {
          OR: scopes.map((scope) => ({
            projectId: scope.projectId,
            ...(!can(scope.role, "viewPrivate") && !can(scope.role, "managePrd")
              ? { isPublished: true }
              : {}),
            OR: [{ title: { contains: q } }, { content: { contains: q } }],
          })),
        },
        take: 5,
        select: {
          id: true,
          projectId: true,
          title: true,
          project: { select: { name: true } },
        },
      }),
      db.release.findMany({
        where: {
          OR: scopes.map((scope) => ({
            projectId: scope.projectId,
            ...(!can(scope.role, "manageContent") ? { status: "PUBLISHED" } : {}),
            OR: [
              { version: { contains: q } },
              { title: { contains: q } },
              { clientSummary: { contains: q } },
              ...(can(scope.role, "manageContent") ? [{ notes: { contains: q } }] : []),
            ],
          })),
        },
        take: 5,
        select: {
          id: true,
          projectId: true,
          version: true,
          title: true,
          project: { select: { name: true } },
        },
      }),
      db.conversation.findMany({
        where: {
          projectId: { in: projectIds },
          OR: [{ title: { contains: q } }, { body: { contains: q } }],
        },
        take: 5,
        select: {
          id: true,
          projectId: true,
          title: true,
          project: { select: { name: true } },
        },
      }),
      db.milestone.findMany({
        where: {
          OR: scopes.map((scope) => ({
            projectId: scope.projectId,
            ...(!can(scope.role, "viewPrivate") ? { isPrivate: false } : {}),
            OR: [{ title: { contains: q } }, { description: { contains: q } }],
          })),
        },
        take: 4,
        select: {
          id: true,
          projectId: true,
          title: true,
          project: { select: { name: true } },
        },
      }),
    ]);

  const items: GlobalSearchHit[] = [
    ...projects.map((p) => ({
      id: `p-${p.id}`,
      kind: "PROJECT" as const,
      title: p.name,
      subtitle: p.clientName ? `پروژه · ${p.clientName}` : "پروژه",
      href: projectPath(p.id),
    })),
    ...tasks.map((t) => ({
      id: `t-${t.id}`,
      kind: "TASK" as const,
      title: t.title,
      subtitle: `${t.project.name} · ${t.type === "EPIC" ? "بخش بزرگ" : "کار"}`,
      href: `${projectPath(t.projectId)}?tab=tasks&task=${t.id}`,
    })),
    ...ideas.map((i) => ({
      id: `i-${i.id}`,
      kind: "IDEA" as const,
      title: i.title,
      subtitle: `${i.project.name} · درخواست`,
      href: `${projectPath(i.projectId)}?tab=conversations&section=ideas&idea=${i.id}`,
    })),
    ...conversations.map((c) => ({
      id: `c-${c.id}`,
      kind: "CONVERSATION" as const,
      title: c.title,
      subtitle: `${c.project.name} · گفت‌وگو`,
      href: `${projectPath(c.projectId)}?tab=conversations&c=${c.id}`,
    })),
    ...documents.map((d) => ({
      id: `d-${d.id}`,
      kind: "DOCUMENT" as const,
      title: d.title,
      subtitle: `${d.project.name} · سند`,
      href: `${projectPath(d.projectId)}?tab=documents`,
    })),
    ...releases.map((r) => ({
      id: `r-${r.id}`,
      kind: "RELEASE" as const,
      title: r.title ? `${r.version} — ${r.title}` : r.version,
      subtitle: `${r.project.name} · نسخه`,
      href: `${projectPath(r.projectId)}?tab=logs`,
    })),
    ...milestones.map((m) => ({
      id: `m-${m.id}`,
      kind: "MILESTONE" as const,
      title: m.title,
      subtitle: `${m.project.name} · نقطه عطف`,
      href: `${projectPath(m.projectId)}?tab=roadmap`,
    })),
  ];

  return { ok: true, items: items.slice(0, 24) };
}
