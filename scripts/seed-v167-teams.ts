/**
 * v1.6.7 seed — project teams, member team assignment, cross-team grants.
 * Idempotent: safe to run multiple times.
 * Run: npx tsx scripts/seed-v167-teams.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const KEY_EMAIL: Record<string, string> = {
  mehdi: "dev@example.com",
  sara: "client@example.com",
  reza: "reza@bidar.local",
  neda: "neda@bidar.local",
  ali: "ali@bidar.local",
  maryam: "maryam@bidar.local",
  kaveh: "kaveh@bidar.local",
  elham: "elham@bidar.local",
  pouya: "pouya@bidar.local",
};

type TeamSpec = { key: string; name: string; description: string };

const PROJECT_TEAMS: Record<string, TeamSpec[]> = {
  "BDR-1001": [
    { key: "dev", name: "تیم توسعه", description: "پیاده‌سازی فروشگاه و اتصال درگاه" },
    { key: "design", name: "طراحی محصول", description: "طراحی رابط کاربری و تجربهٔ خرید" },
  ],
  "BDR-1002": [
    { key: "dev", name: "تیم اپلیکیشن", description: "توسعهٔ اپلیکیشن موبایل مشتریان" },
  ],
  "BDR-1003": [
    { key: "reports", name: "تیم گزارش‌گیری", description: "ساخت داشبورد و گزارش‌های فروش" },
  ],
  "BDR-1004": [
    { key: "dev", name: "تیم توسعه", description: "بازطراحی سایت معرفی شرکت" },
  ],
  "BDR-1005": [
    { key: "dev", name: "تیم توسعه", description: "زمان‌بندی و تست پشتیبان‌گیری" },
  ],
  "BDR-1006": [
    { key: "content", name: "تیم محتوا", description: "تولید محتوای کمپین و خبرنامه" },
    { key: "design", name: "تیم طراحی کمپین", description: "طراحی بنر و هویت بصری کمپین" },
  ],
};

/** عضو → تیم در هر پروژه */
const MEMBER_TEAMS: Record<string, Record<string, string>> = {
  "BDR-1001": { reza: "dev", pouya: "dev", ali: "dev", neda: "design" },
  "BDR-1002": { reza: "dev", ali: "dev", neda: "dev" },
  "BDR-1003": { neda: "reports", pouya: "reports", kaveh: "reports" },
  "BDR-1004": { neda: "dev", pouya: "dev" },
  "BDR-1005": { pouya: "dev" },
  "BDR-1006": { kaveh: "content", elham: "content", neda: "design" },
};

/** مجوزهای مشاهدهٔ بین‌تیمی نمونه */
const GRANTS: {
  project: string;
  sourceTeamKey: string;
  targetType: "TEAM" | "USER";
  targetKey: string;
  resourceType: "TASK" | "REPORT" | "ACTIVITY" | "ALL";
  reason: string;
}[] = [
  {
    project: "BDR-1001",
    sourceTeamKey: "design",
    targetType: "USER",
    targetKey: "maryam",
    resourceType: "TASK",
    reason: "پیگیری وظایف طراحی برای گزارش هیئت‌مدیره",
  },
  {
    project: "BDR-1001",
    sourceTeamKey: "design",
    targetType: "USER",
    targetKey: "sara",
    resourceType: "TASK",
    reason: "نظارت بر تحویل طراحی صفحهٔ پرداخت",
  },
  {
    project: "BDR-1006",
    sourceTeamKey: "content",
    targetType: "USER",
    targetKey: "ali",
    resourceType: "REPORT",
    reason: "مشاهدهٔ گزارش عملکرد تیم محتوا برای هماهنگی محصول",
  },
];

async function main() {
  const users = await db.user.findMany({
    where: { email: { in: Object.values(KEY_EMAIL) } },
    select: { id: true, email: true, name: true, displayName: true },
  });
  const uid = (key: string) => users.find((u) => u.email === KEY_EMAIL[key])?.id;
  const uname = (key: string) => {
    const u = users.find((x) => x.email === KEY_EMAIL[key]);
    return u?.displayName || u?.name || key;
  };

  const projects = await db.project.findMany({ where: { code: { startsWith: "BDR-" } } });
  const projectByCode = new Map(projects.map((p) => [p.code, p]));

  let teamsCreated = 0;
  let membersMoved = 0;
  let tasksReassigned = 0;
  let grantsCreated = 0;

  for (const [code, specs] of Object.entries(PROJECT_TEAMS)) {
    const project = projectByCode.get(code);
    if (!project) continue;
    for (let i = 0; i < specs.length; i += 1) {
      const spec = specs[i];
      const existing = await db.projectTeam.findFirst({
        where: { projectId: project.id, name: spec.name },
      });
      const team =
        existing ??
        (await db.projectTeam.create({
          data: {
            projectId: project.id,
            name: spec.name,
            description: spec.description,
            position: i,
            createdById: uid("mehdi"),
          },
        }));
      if (!existing) teamsCreated += 1;
      (project as unknown as { teamMap?: Map<string, string> }).teamMap =
        (project as unknown as { teamMap?: Map<string, string> }).teamMap ?? new Map();
      (project as unknown as { teamMap?: Map<string, string> }).teamMap!.set(spec.key, team.id);
    }
  }

  // تیم پیش‌فرض برای پروژه‌های بدون هیچ تیمی
  for (const project of projects) {
    const count = await db.projectTeam.count({ where: { projectId: project.id } });
    if (count === 0) {
      await db.projectTeam.create({
        data: {
          projectId: project.id,
          name: "تیم توسعه",
          description: "تیم پیش‌فرض پروژه",
          position: 0,
          createdById: uid("mehdi"),
        },
      });
      teamsCreated += 1;
    }
  }

  // اتصال اعضا به تیم‌های مشخص‌شده
  for (const [code, map] of Object.entries(MEMBER_TEAMS)) {
    const project = projectByCode.get(code);
    if (!project) continue;
    const teamRows = await db.projectTeam.findMany({ where: { projectId: project.id } });
    const teamByKey = new Map<string, string>();
    const specList = PROJECT_TEAMS[code];
    for (const spec of specList) {
      const row = teamRows.find((t) => t.name === spec.name);
      if (row) teamByKey.set(spec.key, row.id);
    }
    for (const [userKey, teamKey] of Object.entries(map)) {
      const userId = uid(userKey);
      const teamId = teamByKey.get(teamKey);
      if (!userId || !teamId) continue;
      const member = await db.projectMember.findUnique({
        where: { projectId_userId: { projectId: project.id, userId } },
      });
      if (!member) continue;
      if (member.teamId !== teamId) {
        await db.projectMember.update({
          where: { id: member.id },
          data: { teamId },
        });
        membersMoved += 1;
      }
    }
  }

  // انتقال وظایف به تیمِ مسئول انجام (اگر عضو تیمی دارد)
  const tasks = await db.task.findMany({
    where: { projectId: { in: projects.map((p) => p.id) }, assigneeId: { not: null } },
    select: { id: true, projectId: true, assigneeId: true, owningTeamId: true },
  });
  const memberTeamMap = new Map<string, string>();
  const members = await db.projectMember.findMany({
    where: { projectId: { in: projects.map((p) => p.id) }, teamId: { not: null }, isActive: true },
    select: { projectId: true, userId: true, teamId: true },
  });
  for (const m of members) {
    if (m.teamId) memberTeamMap.set(`${m.projectId}:${m.userId}`, m.teamId);
  }
  for (const t of tasks) {
    if (!t.assigneeId) continue;
    const targetTeam = memberTeamMap.get(`${t.projectId}:${t.assigneeId}`);
    if (targetTeam && targetTeam !== t.owningTeamId) {
      await db.task.update({ where: { id: t.id }, data: { owningTeamId: targetTeam } });
      tasksReassigned += 1;
    }
  }

  // مجوزهای مشاهدهٔ بین‌تیمی نمونه
  for (const spec of GRANTS) {
    const project = projectByCode.get(spec.project);
    if (!project) continue;
    const teamRows = await db.projectTeam.findMany({ where: { projectId: project.id } });
    const sourceTeam = teamRows.find(
      (t) => t.name === PROJECT_TEAMS[spec.project].find((s) => s.key === spec.sourceTeamKey)?.name
    );
    if (!sourceTeam) continue;
    const targetUserId = spec.targetType === "USER" ? uid(spec.targetKey) : null;
    const duplicate = await db.teamVisibilityGrant.findFirst({
      where: {
        projectId: project.id,
        sourceTeamId: sourceTeam.id,
        resourceType: spec.resourceType,
        revokedAt: null,
        OR: [
          ...(targetUserId ? [{ targetUserId }] : []),
          ...(spec.targetType === "TEAM"
            ? [
                {
                  targetTeamId:
                    teamRows.find(
                      (t) =>
                        t.name ===
                        PROJECT_TEAMS[spec.project].find((s) => s.key === spec.targetKey)?.name
                    )?.id ?? "__none__",
                },
              ]
            : []),
        ],
      },
    });
    if (duplicate) continue;
    await db.teamVisibilityGrant.create({
      data: {
        projectId: project.id,
        sourceTeamId: sourceTeam.id,
        targetUserId,
        resourceType: spec.resourceType,
        grantedById: uid("mehdi")!,
        reason: spec.reason,
      },
    });
    grantsCreated += 1;
  }

  // پیوست رویدادهای فعالیت به تیم مالک وظیفه
  const updatedActivities = await db.$executeRawUnsafe(`
    UPDATE "ActivityLog"
    SET "teamId" = COALESCE((SELECT t."owningTeamId" FROM "Task" t WHERE t."id" = "ActivityLog"."entityId"), '')
    WHERE "entityType" = 'TASK' AND "entityId" != '' AND "teamId" = ''
  `);

  console.log("v1.6.7 team seed completed:", {
    teamsCreated,
    membersMoved,
    tasksReassigned,
    grantsCreated,
    activitiesLinkedToTeam: updatedActivities,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
