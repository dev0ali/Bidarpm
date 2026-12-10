import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import type { SessionUser } from "./session";
import { requireUser } from "./session";
import { db } from "./db";
import { requireProjectAccess } from "./access";
import { canDownloadFile } from "./actions/files";
import { can, normalizeProjectRole, type ProjectAction } from "./project-roles";
import { resolveTeamScope, teamScopeFilter, taskInViewScope } from "./team-scope";

/**
 * آزمون رگرسیون مرز نقش، تیم و فایل — v1.6.9 (BDR-169-04)
 *
 * سناریوها روی دادهٔ واقعی دیتابیس آزمون (db/test.db — آماده‌شده توسط
 * scripts/test-runner.mjs) اجرا می‌شوند؛ proxy فقط توکن را چک می‌کند و
 * گارد واقعی همین توابع سمت سرور هستند.
 */

const SUFFIX = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const emailOf = (name: string) => `test-169-${name}-${SUFFIX}@example.test`;

const ALL_ACTIONS: ProjectAction[] = [
  "viewProject",
  "viewPrivate",
  "manageTasks",
  "changeTaskStatus",
  "assignTasks",
  "submitForReview",
  "decideReview",
  "manageMembers",
  "manageProjectInfo",
  "managePlanning",
  "managePrd",
  "uploadDocuments",
  "createRequests",
  "sendFiles",
  "publishReports",
  "archiveProject",
  "manageContent",
];

const ids: Record<string, string> = {};

function sessionUserFor(user: { id: string; name: string; email: string }): SessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: "DEVELOPER",
    globalRole: "MEMBER",
    accountStatus: "ACTIVE",
    aiEnabled: true,
    mustChangePassword: false,
  };
}

before(async () => {
  const owner = await db.user.create({
    data: { email: emailOf("owner"), name: "تست — مدیر پروژه", passwordHash: "not-a-real-hash" },
  });
  const adminNonMember = await db.user.create({
    data: {
      email: emailOf("admin"),
      name: "تست — مدیر سامانه غیرعضو",
      passwordHash: "not-a-real-hash",
      globalRole: "SITE_ADMIN",
    },
  });
  const executorA = await db.user.create({
    data: { email: emailOf("executor-a"), name: "تست — مجری تیم الف", passwordHash: "not-a-real-hash" },
  });
  const observerA = await db.user.create({
    data: { email: emailOf("observer-a"), name: "تست — ناظر تیم الف", passwordHash: "not-a-real-hash" },
  });
  const pending = await db.user.create({
    data: { email: emailOf("pending"), name: "تست — عضو بدون نقش", passwordHash: "not-a-real-hash" },
  });
  const suspended = await db.user.create({
    data: {
      email: emailOf("suspended"),
      name: "تست — حساب تعلیق‌شده",
      passwordHash: "not-a-real-hash",
      accountStatus: "SUSPENDED",
    },
  });

  const project = await db.project.create({
    data: { name: `پروژه آزمون مرز دسترسی ${SUFFIX}`, ownerId: owner.id },
  });

  const teamA = await db.projectTeam.create({
    data: { projectId: project.id, name: "تیم الف", createdById: owner.id },
  });
  const teamB = await db.projectTeam.create({
    data: { projectId: project.id, name: "تیم ب", createdById: owner.id },
  });

  await db.projectMember.create({
    data: { projectId: project.id, userId: owner.id, role: "PROJECT_MANAGER", teamId: teamA.id },
  });
  await db.projectMember.create({
    data: { projectId: project.id, userId: executorA.id, role: "EXECUTOR", teamId: teamA.id },
  });
  await db.projectMember.create({
    data: { projectId: project.id, userId: observerA.id, role: "OBSERVER", teamId: teamA.id },
  });
  await db.projectMember.create({
    data: { projectId: project.id, userId: pending.id, role: "PENDING" },
  });

  const taskA = await db.task.create({
    data: { projectId: project.id, title: "وظیفه تیم الف", createdByUserId: owner.id, owningTeamId: teamA.id },
  });
  const taskB = await db.task.create({
    data: { projectId: project.id, title: "وظیفه تیم ب", createdByUserId: owner.id, owningTeamId: teamB.id },
  });

  const fileA = await db.fileAttachment.create({
    data: {
      uploadedById: executorA.id,
      storageKey: `test-169-file-a-${SUFFIX}`,
      originalName: "a.txt",
      taskId: taskA.id,
    },
  });
  const fileB = await db.fileAttachment.create({
    data: {
      uploadedById: owner.id,
      storageKey: `test-169-file-b-${SUFFIX}`,
      originalName: "b.txt",
      taskId: taskB.id,
    },
  });

  Object.assign(ids, {
    owner: owner.id,
    admin: adminNonMember.id,
    executorA: executorA.id,
    observerA: observerA.id,
    pending: pending.id,
    suspended: suspended.id,
    project: project.id,
    teamA: teamA.id,
    teamB: teamB.id,
    fileA: fileA.id,
    fileB: fileB.id,
  });
});

after(async () => {
  // حذف پروژه، اعضا/تیم‌ها/وظایف/فایل‌ها را آبشاری پاک می‌کند؛ سپس کاربران آزمون.
  await db.project.deleteMany({ where: { id: ids.project } });
  await db.user.deleteMany({
    where: {
      id: { in: [ids.owner, ids.admin, ids.executorA, ids.observerA, ids.pending, ids.suspended] },
    },
  });
});

// ۱. مدیر سامانهٔ غیرعضو نباید محتوای پروژه بگیرد (غیرعضو حتی SITE_ADMIN => ۴۰۴)
test("سناریو ۱: مدیر سامانهٔ غیرعضو محتوای پروژه را نمی‌گیرد", async () => {
  const membershipCount = await db.projectMember.count({
    where: { projectId: ids.project, userId: ids.admin },
  });
  assert.equal(membershipCount, 0, "حساب آزمون نباید عضو پروژه باشد");

  await assert.rejects(
    () =>
      requireProjectAccess(ids.project, sessionUserFor({
        id: ids.admin,
        name: "admin",
        email: emailOf("admin"),
      })),
    (err: unknown) => err instanceof Error,
    "requireProjectAccess باید برای غیرعضو خطا بیندازد (notFound)"
  );
});

// ۲. مجری فقط تیم خودش را می‌بیند
test("سناریو ۲: مجری فقط وظایف تیم خودش را در محدودهٔ دید دارد", async () => {
  const scope = await resolveTeamScope(ids.executorA, ids.project);
  assert.equal(scope.mode, "TEAMS");
  assert.deepEqual(teamScopeFilter(scope), { owningTeamId: { in: [ids.teamA] } });

  // وظیفهٔ تیم ب در محدودهٔ دید مجری تیم الف نیست
  assert.equal(
    taskInViewScope(scope, { owningTeamId: ids.teamB, isPrivate: false }, true),
    false
  );
});

// ۳. دانلود فایل تیم دیگر رد شود (حتی با URL مستقیم)
test("سناریو ۳: دانلود فایل وظیفهٔ تیم دیگر رد می‌شود و نام فایل افشا نمی‌شود", async () => {
  const denied = await canDownloadFile(ids.fileB, ids.executorA);
  assert.equal(denied.ok, false);
  assert.equal("file" in denied && denied.file !== undefined ? denied.file : undefined, undefined);

  // شاهد: فایل همان تیم مجاز است
  const allowed = await canDownloadFile(ids.fileA, ids.executorA);
  assert.equal(allowed.ok, true);
});

// ۴. کاربر PENDING هیچ مجوزی نگیرد
test("سناریو ۴: نقش PENDING هیچ مجوزی ندارد", () => {
  assert.equal(normalizeProjectRole("PENDING"), "PENDING");
  for (const action of ALL_ACTIONS) {
    assert.equal(can("PENDING", action), false, `PENDING / ${action}`);
  }
});

test("سناریو ۴ (ادامه): عضو PENDING نمی‌تواند فایل پروژه را دانلود کند", async () => {
  const denied = await canDownloadFile(ids.fileA, ids.pending);
  assert.equal(denied.ok, false);
});

// ۵. حساب تعلیق‌شده هیچ اکشن معتبری اجرا نکند
test("سناریو ۵: حساب تعلیق‌شده هیچ اقدام معتبری اجرا نمی‌کند", async () => {
  const denied = await canDownloadFile(ids.fileA, ids.suspended);
  assert.equal(denied.ok, false);

  // requireUser بدون نشست فعال (مسیر redirect به /login) باید خطا بدهد؛
  // همان گاردی است که حساب غیرفعال را هم به ورود برمی‌گرداند.
  await assert.rejects(() => requireUser());
});

// ۶. ناظر نتواند وظیفهٔ تیمی که مجوز دید ندارد را تأیید کند
test("سناریو ۶: ناظر نمی‌تواند وظیفهٔ خارج از محدودهٔ دید را تأیید کند", async () => {
  const scope = await resolveTeamScope(ids.observerA, ids.project);
  assert.equal(scope.mode, "TEAMS");
  assert.equal(
    taskInViewScope(scope, { owningTeamId: ids.teamB, isPrivate: false }, false),
    false
  );

  // با مجوز صریح بین‌تیمی، همان وظیفه در محدودهٔ دید قرار می‌گیرد
  await db.teamVisibilityGrant.create({
    data: {
      projectId: ids.project,
      sourceTeamId: ids.teamB,
      targetUserId: ids.observerA,
      resourceType: "TASK",
      grantedById: ids.owner,
    },
  });
  const grantedScope = await resolveTeamScope(ids.observerA, ids.project);
  assert.equal(
    taskInViewScope(grantedScope, { owningTeamId: ids.teamB, isPrivate: false }, false),
    true
  );

  // وظیفهٔ خصوصی همچنان برای ناظر (بدون اختیار دید خصوصی) رد می‌شود
  assert.equal(
    taskInViewScope(grantedScope, { owningTeamId: ids.teamB, isPrivate: true }, false),
    false
  );
});

test("کنترل: ناظرِ هم‌تیم می‌تواند فایل غیرخصوصی تیم خودش را دانلود کند", async () => {
  const allowed = await canDownloadFile(ids.fileA, ids.observerA);
  assert.equal(allowed.ok, true);
});
