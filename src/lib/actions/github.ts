"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireDeveloper } from "@/lib/session";
import { requireProjectManager } from "@/lib/access";
import { encrypt, randomToken } from "@/lib/crypto";
import { logActivity, notifyProjectMembers } from "@/lib/notify";
import type { ActionState } from "@/lib/actions/auth";

export type ConnectResult = ActionState & {
  webhookUrl?: string;
  webhookSecret?: string;
  repoFullName?: string;
};

type RepoInfo = { owner: string; repo: string };

function parseGitHubRepo(url: string): RepoInfo | null {
  const match = url
    .trim()
    .replace(/\.git$/i, "")
    .match(/^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/);
  if (!match) return null;
  return { owner: match[1], repo: match[2] };
}

async function assertOwner(projectId: string) {
  const user = await requireDeveloper();
  await requireProjectManager(projectId, user);
  return user;
}

export async function connectRepo(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ConnectResult> {
  const user = await assertOwner(projectId);
  const repoUrl = String(formData.get("repoUrl") || "").trim();
  const branch = String(formData.get("branch") || "main").trim() || "main";
  const providedSecret = String(formData.get("webhookSecret") || "").trim();

  const info = parseGitHubRepo(repoUrl);
  if (!info) {
    return { ok: false, error: "آدرس معتبر GitHub وارد کنید (مثل https://github.com/user/repo)." };
  }

  const token = process.env.GITHUB_TOKEN;
  let verified = false;
  let apiError = "";

  if (token) {
    try {
      const res = await fetch(`https://api.github.com/repos/${info.owner}/${info.repo}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "project-desk",
        },
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) verified = true;
      else apiError = `GitHub پاسخ ${res.status} داد.`;
    } catch {
      apiError = "ارتباط با GitHub برقرار نشد.";
    }
  }

  const secret = providedSecret || randomToken(24);
  const repoFullName = `${info.owner}/${info.repo}`;

  await db.gitIntegration.upsert({
    where: { projectId },
    update: {
      repoUrl,
      repoFullName,
      branch,
      webhookSecret: encrypt(secret),
      status: verified ? "CONNECTED" : "NOT_CONNECTED",
      lastError: apiError || (token ? "" : "توکن API تنظیم نشده؛ فقط Webhook فعال است."),
    },
    create: {
      projectId,
      repoUrl,
      repoFullName,
      branch,
      webhookSecret: encrypt(secret),
      status: verified ? "CONNECTED" : "NOT_CONNECTED",
      lastError: apiError || (token ? "" : "توکن API تنظیم نشده؛ فقط Webhook فعال است."),
    },
  });

  await logActivity({
    projectId,
    type: "GIT_CONNECTED",
    title: `Repository «${repoFullName}» متصل شد`,
    actorId: user.id,
    isPrivate: true,
  });

  revalidatePath(`/projects/${projectId}`);

  return {
    ok: true,
    success: verified
      ? "Repository متصل شد."
      : "اطلاعات Repository ذخیره شد. اتصال کامل API هنوز برقرار نیست.",
    webhookUrl: `/api/webhook/github?project=${projectId}`,
    webhookSecret: secret,
    repoFullName,
  };
}

export async function disconnectRepo(projectId: string): Promise<void> {
  const user = await assertOwner(projectId);
  await db.gitIntegration.deleteMany({ where: { projectId } });
  await logActivity({
    projectId,
    type: "GIT_DISCONNECTED",
    title: "اتصال GitHub قطع شد",
    actorId: user.id,
    isPrivate: true,
  });
  revalidatePath(`/projects/${projectId}`);
}

export async function syncCommits(projectId: string): Promise<{
  ok: boolean;
  message: string;
  count?: number;
}> {
  const user = await assertOwner(projectId);
  const integration = await db.gitIntegration.findUnique({ where: { projectId } });
  if (!integration) return { ok: false, message: "Repository متصل نیست." };

  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    return {
      ok: false,
      message: "توکن GitHub تنظیم نشده است؛ Sync دستی ممکن نیست. Webhook همچنان کار می‌کند.",
    };
  }

  const info = parseGitHubRepo(integration.repoUrl);
  if (!info) return { ok: false, message: "آدرس Repository معتبر نیست." };

  try {
    const res = await fetch(
      `https://api.github.com/repos/${info.owner}/${info.repo}/commits?sha=${encodeURIComponent(
        integration.branch
      )}&per_page=30`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "project-desk",
        },
        signal: AbortSignal.timeout(15000),
      }
    );

    if (!res.ok) {
      const message = `GitHub پاسخ ${res.status} داد.`;
      await db.gitIntegration.update({
        where: { projectId },
        data: { status: "ERROR", lastError: message },
      });
      return { ok: false, message };
    }

    const commits = (await res.json()) as Array<{
      sha: string;
      commit: {
        message: string;
        author: { name: string; email: string; date: string } | null;
      };
      author: { login: string } | null;
      html_url: string;
    }>;

    let created = 0;
    for (const c of commits) {
      const exists = await db.gitCommit.findUnique({
        where: { integrationId_sha: { integrationId: integration.id, sha: c.sha } },
      });
      if (exists) continue;
      await db.gitCommit.create({
        data: {
          integrationId: integration.id,
          sha: c.sha,
          message: c.commit.message,
          authorName: c.commit.author?.name || c.author?.login || "نامشخص",
          authorEmail: c.commit.author?.email || "",
          branch: integration.branch,
          committedAt: new Date(c.commit.author?.date || Date.now()),
          url: c.html_url,
        },
      });
      created += 1;
    }

    await db.gitIntegration.update({
      where: { projectId },
      data: { status: "CONNECTED", lastSyncAt: new Date(), lastError: "" },
    });

    if (created > 0) {
      await logActivity({
        projectId,
        type: "COMMITS_SYNCED",
        title: `${created} Commit از GitHub دریافت شد`,
        actorId: user.id,
        isPrivate: true,
      });
    }

    revalidatePath(`/projects/${projectId}`);
    return { ok: true, message: `${created} Commit جدید دریافت شد.`, count: created };
  } catch {
    const message = "ارتباط با GitHub برقرار نشد.";
    await db.gitIntegration.update({
      where: { projectId },
      data: { status: "ERROR", lastError: message },
    });
    return { ok: false, message };
  }
}

export async function saveCommitClientUpdate(
  projectId: string,
  commitId: string,
  input: {
    clientSummary: string;
    summaryPublished: boolean;
    linkedTaskId?: string | null;
  }
): Promise<{ ok: boolean; message: string }> {
  const user = await assertOwner(projectId);

  const commit = await db.gitCommit.findFirst({
    where: { id: commitId, integration: { projectId } },
  });
  if (!commit) return { ok: false, message: "Commit یافت نشد." };

  const cleanSummary = input.clientSummary.trim().slice(0, 1200);
  if (input.summaryPublished && cleanSummary.length < 3) {
    return {
      ok: false,
      message: "برای انتشار در نمای نظارت، ابتدا خلاصهٔ قابل فهمی بنویسید.",
    };
  }

  let validTaskId: string | null = null;
  if (input.linkedTaskId && input.linkedTaskId !== "NONE") {
    const task = await db.task.findFirst({
      where: { id: input.linkedTaskId, projectId },
      select: { id: true },
    });
    if (!task) {
      return { ok: false, message: "وظیفهٔ انتخاب‌شده در این پروژه نیست." };
    }
    validTaskId = task.id;
  }

  await db.gitCommit.update({
    where: { id: commit.id },
    data: {
      clientSummary: cleanSummary,
      summaryPublished: input.summaryPublished,
      linkedTaskId: validTaskId,
    },
  });

  if (input.summaryPublished && !commit.summaryPublished) {
    await logActivity({
      projectId,
      type: "COMMIT_SUMMARY_PUBLISHED",
      title: `خلاصهٔ پیشرفت در نمای نظارت منتشر شد: ${cleanSummary.slice(0, 80)}`,
      actorId: user.id,
      isPrivate: false,
    });
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  return {
    ok: true,
    message: input.summaryPublished
      ? "خلاصه ذخیره و در نمای نظارت منتشر شد."
      : "خلاصه به‌صورت پیش‌نویس خصوصی ذخیره شد.",
  };
}

export async function saveWebhookReceived(
  projectId: string,
  count: number
): Promise<void> {
  await logActivity({
    projectId,
    type: "COMMITS_RECEIVED",
    title: `${count} Commit از Webhook دریافت شد`,
    isPrivate: true,
  });
  await notifyProjectMembers({
    projectId,
    type: "COMMITS_RECEIVED",
    title: `${count} Commit جدید در پروژه ثبت شد`,
    link: `/projects/${projectId}?tab=github`,
    onlyRoles: ["OWNER"],
  });
}
