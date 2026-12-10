import { db } from "@/lib/db";
import {
  AUTOMATION_RULE_DEFINITIONS,
  type AutomationRuleKey,
} from "@/lib/constants";
import { notifyProjectMembers } from "@/lib/notify";
import { isTaskOverdue, startOfDay } from "@/lib/dashboard-helpers";

export type ProjectAutomationRuleView = {
  key: AutomationRuleKey;
  title: string;
  description: string;
  enabled: boolean;
  lastRunAt: Date | null;
  lastResult: string;
};

export async function isAutomationRuleEnabled(
  projectId: string,
  ruleKey: AutomationRuleKey
): Promise<boolean> {
  const row = await db.automationRule.findUnique({
    where: { projectId_ruleKey: { projectId, ruleKey } },
    select: { enabled: true },
  });
  return row ? row.enabled : true;
}

export async function recordAutomationTrigger(
  projectId: string,
  ruleKey: AutomationRuleKey,
  result: string,
  dedupeKey = ""
): Promise<void> {
  try {
    await db.automationRule.upsert({
      where: { projectId_ruleKey: { projectId, ruleKey } },
      create: {
        projectId,
        ruleKey,
        enabled: true,
        lastRunAt: new Date(),
        lastResult: result.slice(0, 200),
        lastDedupeKey: dedupeKey.slice(0, 120),
      },
      update: {
        lastRunAt: new Date(),
        lastResult: result.slice(0, 200),
        ...(dedupeKey ? { lastDedupeKey: dedupeKey.slice(0, 120) } : {}),
      },
    });
  } catch {
    // ثبت آمار اتوماسیون نباید جریان اصلی را متوقف کند
  }
}

export async function getProjectAutomationRules(
  projectId: string
): Promise<ProjectAutomationRuleView[]> {
  const rows = await db.automationRule.findMany({
    where: { projectId },
  });
  const byKey = new Map(rows.map((r) => [r.ruleKey, r]));
  return AUTOMATION_RULE_DEFINITIONS.map((def) => {
    const row = byKey.get(def.key);
    return {
      key: def.key,
      title: def.title,
      description: def.description,
      enabled: row ? row.enabled : true,
      lastRunAt: row?.lastRunAt ?? null,
      lastResult: row?.lastResult ?? "",
    };
  });
}

function getIsoDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function getIsoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * ارزیابی قاعده‌های مبتنی بر زمان برای یک پروژه با جلوگیری از اعلان تکراری.
 */
export async function evaluateProjectAutomations(projectId: string): Promise<void> {
  try {
    const project = await db.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        name: true,
        status: true,
        createdAt: true,
        automationRules: true,
        tasks: {
          where: {
            type: { notIn: ["EPIC", "SUBTASK"] },
            parentTaskId: null,
            status: { notIn: ["COMPLETED", "DONE", "CANCELLED", "CANCELED"] },
            dueDate: { not: null },
          },
          select: { id: true, title: true, dueDate: true, status: true },
        },
        milestones: {
          where: {
            status: { not: "COMPLETED" },
            dueDate: { not: null },
          },
          select: { id: true, title: true, dueDate: true },
        },
        projectUpdates: {
          where: { isPublished: true },
          orderBy: { publishedAt: "desc" },
          take: 1,
          select: { publishedAt: true, createdAt: true },
        },
      },
    });
    if (!project || project.status === "ARCHIVED" || project.status === "COMPLETED") {
      return;
    }

    const now = new Date();
    const todayStart = startOfDay(now);
    const todayKey = getIsoDayKey(now);
    const next24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const next3d = new Date(todayStart.getTime() + 3 * 24 * 60 * 60 * 1000);
    const rulesByKey = new Map(project.automationRules.map((r) => [r.ruleKey, r]));

    const isEnabled = (key: AutomationRuleKey) => rulesByKey.get(key)?.enabled ?? true;
    const prevDedupe = (key: AutomationRuleKey) => rulesByKey.get(key)?.lastDedupeKey ?? "";

    // ۱. یادآور ۲۴ ساعت مانده به سررسید
    if (isEnabled("DUE_SOON_24H")) {
      const dueSoon = project.tasks.filter(
        (t) => t.dueDate && t.dueDate >= now && t.dueDate <= next24h
      );
      if (dueSoon.length > 0) {
        const dedupeKey = `${todayKey}:${dueSoon.map((t) => t.id).sort().join(",")}`;
        if (prevDedupe("DUE_SOON_24H") !== dedupeKey) {
          await notifyProjectMembers({
            projectId,
            onlyRoles: ["OWNER"],
            type: "DUE_SOON_24H",
            title:
              dueSoon.length === 1
                ? `یادآور سررسید ۲۴ ساعته: «${dueSoon[0].title}» در ${project.name}`
                : `${dueSoon.length.toLocaleString("fa-IR")} کار تا ۲۴ ساعت آینده در «${project.name}» موعد دارند`,
            link: `/projects/${projectId}?tab=tasks&due=today`,
          });
          await recordAutomationTrigger(
            projectId,
            "DUE_SOON_24H",
            `اعلان برای ${dueSoon.length} کار نزدیک به سررسید`,
            dedupeKey
          );
        }
      }
    }

    // ۲. هشدار عقب‌افتادگی کار
    if (isEnabled("TASK_OVERDUE")) {
      const overdue = project.tasks.filter(
        (t) => t.dueDate && isTaskOverdue(t.dueDate, t.status, now)
      );
      if (overdue.length > 0) {
        const dedupeKey = `${todayKey}:${overdue.map((t) => t.id).sort().join(",")}`;
        if (prevDedupe("TASK_OVERDUE") !== dedupeKey) {
          await notifyProjectMembers({
            projectId,
            onlyRoles: ["OWNER"],
            type: "TASK_OVERDUE",
            title:
              overdue.length === 1
                ? `وظیفه عقب‌افتاده: «${overdue[0].title}» در ${project.name}`
                : `${overdue.length.toLocaleString("fa-IR")} وظیفه عقب‌افتاده در «${project.name}»`,
            link: `/projects/${projectId}?tab=tasks&due=overdue`,
          });
          await recordAutomationTrigger(
            projectId,
            "TASK_OVERDUE",
            `هشدار برای ${overdue.length} وظیفه عقب‌افتاده`,
            dedupeKey
          );
        }
      }
    }

    // ۳. یادآور نزدیک شدن به نقطه عطف (<= ۳ روز)
    if (isEnabled("MILESTONE_NEAR")) {
      const nearMilestones = project.milestones.filter(
        (m) => m.dueDate && m.dueDate >= todayStart && m.dueDate <= next3d
      );
      if (nearMilestones.length > 0) {
        const dedupeKey = `${todayKey}:${nearMilestones.map((m) => m.id).sort().join(",")}`;
        if (prevDedupe("MILESTONE_NEAR") !== dedupeKey) {
          await notifyProjectMembers({
            projectId,
            onlyRoles: ["OWNER"],
            type: "MILESTONE_NEAR",
            title:
              nearMilestones.length === 1
                ? `نقطه عطف نزدیک: «${nearMilestones[0].title}» در ${project.name}`
                : `${nearMilestones.length.toLocaleString("fa-IR")} نقطه عطف نزدیک در «${project.name}»`,
            link: `/projects/${projectId}?tab=roadmap`,
          });
          await recordAutomationTrigger(
            projectId,
            "MILESTONE_NEAR",
            `یادآور برای ${nearMilestones.length} نقطه عطف`,
            dedupeKey
          );
        }
      }
    }

    // ۴. یادآور گزارش هفتگی
    if (isEnabled("WEEKLY_UPDATE_REMINDER") && project.status === "ACTIVE") {
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const lastPublished = project.projectUpdates[0];
      const lastDate = lastPublished?.publishedAt ?? lastPublished?.createdAt ?? null;
      const projectOlderThan7d = project.createdAt < sevenDaysAgo;
      const needsWeekly = projectOlderThan7d && (!lastDate || lastDate < sevenDaysAgo);
      if (needsWeekly) {
        const weekKey = getIsoWeekKey(now);
        if (prevDedupe("WEEKLY_UPDATE_REMINDER") !== weekKey) {
          await notifyProjectMembers({
            projectId,
            onlyRoles: ["OWNER"],
            type: "WEEKLY_UPDATE_REMINDER",
            title: `یادآور گزارش هفتگی برای پروژه «${project.name}»`,
            body: "بیش از ۷ روز از آخرین گزارش وضعیت هفتگی این پروژه گذشته است.",
            link: `/projects/${projectId}?tab=logs`,
          });
          await recordAutomationTrigger(
            projectId,
            "WEEKLY_UPDATE_REMINDER",
            "یادآور هفتگی ثبت شد",
            weekKey
          );
        }
      }
    }
  } catch {
    // اجرای ارزیابی نباید رندر صفحه را مختل کند
  }
}
