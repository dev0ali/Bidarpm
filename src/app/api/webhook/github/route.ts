import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { decrypt, verifyGitHubSignature } from "@/lib/crypto";
import { logActivity } from "@/lib/notify";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";

type PushCommit = {
  id: string;
  message: string;
  added?: string[];
  removed?: string[];
  modified?: string[];
  author?: { name?: string; email?: string };
  url?: string;
};

// سقف اندازهٔ Payload برای جلوگیری از مصرف بی‌رویهٔ حافظه
const MAX_PAYLOAD_BYTES = 1024 * 1024;
const MAX_COMMITS_PER_PUSH = 100;


async function readBodyLimited(
  req: NextRequest,
  maxBytes: number
): Promise<{ body: string; tooLarge: boolean }> {
  if (!req.body) return { body: "", tooLarge: false };
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { body: "", tooLarge: true };
      }
      chunks.push(value);
    }
    return {
      body: Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString("utf8"),
      tooLarge: false,
    };
  } catch {
    await reader.cancel().catch(() => undefined);
    throw new Error("Unable to read webhook body");
  }
}

/**
 * دریافت Webhook از GitHub
 * آدرس: /api/webhook/github?project=<projectId>
 * امضای x-hub-signature-256 در سمت سرور بررسی می‌شود.
 */
export async function POST(req: NextRequest) {
  const projectId = req.nextUrl.searchParams.get("project");
  if (!projectId || projectId.length > 128) {
    return NextResponse.json({ ok: false, error: "project is required" }, { status: 400 });
  }

  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    if (!/^\d+$/.test(contentLengthHeader)) {
      return NextResponse.json({ ok: false, error: "invalid content length" }, { status: 400 });
    }
    if (Number(contentLengthHeader) > MAX_PAYLOAD_BYTES) {
      return NextResponse.json({ ok: false, error: "payload too large" }, { status: 413 });
    }
  }

  const ip = await getClientIp();
  const limit = await rateLimit(`github-webhook:${projectId}:${ip}`, 120, 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { ok: false, error: "rate limited" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const integration = await db.gitIntegration.findUnique({ where: { projectId } });
  if (!integration) {
    return NextResponse.json({ ok: false, error: "integration not found" }, { status: 404 });
  }

  const secret = decrypt(integration.webhookSecret);
  if (!secret) {
    return NextResponse.json({ ok: false, error: "webhook secret missing" }, { status: 500 });
  }

  let rawBody: string;
  try {
    const result = await readBodyLimited(req, MAX_PAYLOAD_BYTES);
    if (result.tooLarge) {
      return NextResponse.json({ ok: false, error: "payload too large" }, { status: 413 });
    }
    rawBody = result.body;
  } catch {
    return NextResponse.json({ ok: false, error: "unable to read payload" }, { status: 400 });
  }

  // Invalid requests must not mutate integration state; otherwise anyone who
  // knows a project ID can alter its error banner and force unnecessary writes.
  const signature = req.headers.get("x-hub-signature-256");
  if (!verifyGitHubSignature(rawBody, signature, secret)) {
    return NextResponse.json({ ok: false, error: "invalid signature" }, { status: 401 });
  }

  const event = req.headers.get("x-github-event") || "ping";
  let payload: {
    ref?: string;
    commits?: PushCommit[];
    repository?: { full_name?: string };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "invalid json" }, { status: 400 });
  }

  if (event === "ping") {
    return NextResponse.json({ ok: true, message: "pong" });
  }
  if (event !== "push") {
    return NextResponse.json({ ok: true, ignored: event });
  }

  // A signed push must identify exactly the repository configured for this
  // integration. Missing identity is not treated as a match.
  const payloadRepo = (payload.repository?.full_name || "").trim().toLowerCase();
  const configuredRepo = (integration.repoFullName || "").trim().toLowerCase();
  if (!payloadRepo || !configuredRepo || payloadRepo !== configuredRepo) {
    await db.gitIntegration.update({
      where: { projectId },
      data: { lastError: "Webhook برای Repository پیکربندی‌شده معتبر نیست." },
    });
    return NextResponse.json({ ok: false, error: "repository mismatch" }, { status: 400 });
  }

  const ref = payload.ref || "";
  if (!ref.startsWith("refs/heads/")) {
    return NextResponse.json({ ok: true, ignored: "non-branch ref" });
  }
  const branch = ref.slice("refs/heads/".length);
  if (!branch || branch !== integration.branch) {
    return NextResponse.json({ ok: true, ignored: "branch" });
  }

  const commits = Array.isArray(payload.commits) ? payload.commits : [];
  if (commits.length > MAX_COMMITS_PER_PUSH) {
    return NextResponse.json({ ok: false, error: "too many commits" }, { status: 413 });
  }
  let created = 0;
  const repoUrl = (integration.repoUrl || "").replace(/\/+$/, "");

  for (const c of commits) {
    const sha = typeof c?.id === "string" ? c.id.toLowerCase() : "";
    if (!/^[a-f0-9]{40}$/.test(sha)) continue;

    const added = Array.isArray(c.added) ? c.added.length : 0;
    const removed = Array.isArray(c.removed) ? c.removed.length : 0;
    const modified = Array.isArray(c.modified) ? c.modified.length : 0;
    const filesChanged = Math.min(10_000, added + removed + modified);

    try {
      const exists = await db.gitCommit.findUnique({
        where: { integrationId_sha: { integrationId: integration.id, sha } },
      });
      if (exists) continue;

      await db.gitCommit.create({
        data: {
          integrationId: integration.id,
          sha,
          message: typeof c.message === "string" ? c.message.slice(0, 10_000) : "",
          authorName: typeof c.author?.name === "string" ? c.author.name.slice(0, 200) : "نامشخص",
          authorEmail: typeof c.author?.email === "string" ? c.author.email.slice(0, 254) : "",
          branch,
          committedAt: new Date(),
          // Do not persist a URL supplied by the webhook payload.
          url: `${repoUrl}/commit/${sha}`,
          filesChanged,
        },
      });
      created += 1;
    } catch {
      // SHA تکراری یا خطای موقت؛ از ثبت تکراری جلوگیری می‌شود
    }
  }

  await db.gitIntegration.update({
    where: { projectId },
    data: {
      lastSyncAt: new Date(),
      lastError: "",
      status: integration.status === "ERROR" ? "NOT_CONNECTED" : integration.status,
    },
  });

  if (created > 0) {
    await logActivity({
      projectId,
      type: "COMMITS_RECEIVED",
      title: `${created} Commit از GitHub دریافت شد`,
      isPrivate: true,
    });
  }

  return NextResponse.json({ ok: true, created });
}
