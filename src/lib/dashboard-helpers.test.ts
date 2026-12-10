import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDeveloperSummary,
  classifyMyTaskBucket,
  collectDeveloperActionItems,
  computeProjectHealth,
  computeProjectTaskProgress,
  getClientProgressDisplay,
  getClientProjectStageInfo,
  getHealthBadgeMeta,
  isTaskOverdue,
  normalizeTaskStatus,
  pickNextUpcomingMilestone,
} from "./dashboard-helpers";

test("normalizeTaskStatus maps legacy and canonical statuses cleanly", () => {
  assert.equal(normalizeTaskStatus("TODO"), "NOT_STARTED");
  assert.equal(normalizeTaskStatus("NOT_STARTED"), "NOT_STARTED");
  assert.equal(normalizeTaskStatus("DONE"), "COMPLETED");
  assert.equal(normalizeTaskStatus("COMPLETED"), "COMPLETED");
  assert.equal(normalizeTaskStatus("CANCELED"), "CANCELLED");
  assert.equal(normalizeTaskStatus("CANCELLED"), "CANCELLED");
  assert.equal(normalizeTaskStatus("REVIEW"), "IN_REVIEW");
  assert.equal(normalizeTaskStatus("NEEDS_CHANGES"), "CHANGES_REQUESTED");
  assert.equal(normalizeTaskStatus("WAITING_FOR_INPUT"), "WAITING_FOR_DATA");
  assert.equal(normalizeTaskStatus("AWAITING_SUPERVISOR_APPROVAL"), "AWAITING_SUPERVISOR_APPROVAL");
});

test("isTaskOverdue respects status and Asia/Tehran day boundary", () => {
  const now = new Date("2026-06-15T14:00:00Z");
  assert.equal(isTaskOverdue(new Date("2026-06-14T12:00:00Z"), "NOT_STARTED", now), true);
  assert.equal(isTaskOverdue(new Date("2026-06-14T23:59:00Z"), "NOT_STARTED", now), false);
  assert.equal(isTaskOverdue(new Date("2026-06-15T09:00:00Z"), "NOT_STARTED", now), false);
  assert.equal(isTaskOverdue(new Date("2026-06-10T09:00:00Z"), "COMPLETED", now), false);
  assert.equal(isTaskOverdue(new Date("2026-06-10T09:00:00Z"), "CANCELLED", now), false);
  assert.equal(isTaskOverdue(null, "IN_PROGRESS", now), false);
});

test("computeProjectHealth computes NORMAL, ATTENTION, and OVERDUE without ambiguity", () => {
  const now = new Date("2026-06-15T12:00:00Z");
  const normal = computeProjectHealth({
    status: "ACTIVE",
    deadline: new Date("2026-06-30T12:00:00Z"),
    tasks: [{ status: "IN_PROGRESS", dueDate: new Date("2026-06-25T12:00:00Z") }],
    openBlockerCount: 0,
    now,
  });
  assert.equal(normal.status, "NORMAL");
  assert.equal(normal.label, "روال عادی");

  const attention = computeProjectHealth({
    status: "ACTIVE",
    deadline: new Date("2026-06-30T12:00:00Z"),
    tasks: [{ status: "NOT_STARTED", dueDate: new Date("2026-06-17T12:00:00Z") }],
    openBlockerCount: 0,
    now,
  });
  assert.equal(attention.status, "ATTENTION");
  assert.equal(attention.label, "نیازمند توجه");

  const overdue = computeProjectHealth({
    status: "ACTIVE",
    deadline: new Date("2026-06-30T12:00:00Z"),
    tasks: [{ status: "NOT_STARTED", dueDate: new Date("2026-06-10T12:00:00Z") }],
    openBlockerCount: 0,
    now,
  });
  assert.equal(overdue.status, "OVERDUE");
  assert.equal(overdue.label, "عقب‌افتاده");

  const paused = computeProjectHealth({
    status: "PAUSED",
    deadline: new Date("2026-06-30T12:00:00Z"),
    tasks: [{ status: "NOT_STARTED", dueDate: new Date("2026-06-25T12:00:00Z") }],
    openBlockerCount: 0,
    now,
  });
  assert.equal(paused.status, "ATTENTION");
  assert.match(paused.reason, /متوقف/);

  const operatingCompleted = computeProjectHealth({
    status: "COMPLETED",
    deadline: new Date("2026-06-01T12:00:00Z"),
    tasks: [{ status: "NOT_STARTED", dueDate: new Date("2026-06-01T12:00:00Z") }],
    openBlockerCount: 2,
    now,
  });
  assert.equal(operatingCompleted.status, "NORMAL");
  assert.equal(operatingCompleted.label, "تکمیل‌شده");
});

test("buildDeveloperSummary computes accurate counts across ACTIVE and OPERATING projects", () => {
  const now = new Date("2026-06-15T12:00:00Z");
  const summary = buildDeveloperSummary({
    projects: [{ status: "ACTIVE" }, { status: "OPERATING" }, { status: "PAUSED" }],
    tasks: [
      { status: "IN_PROGRESS", dueDate: new Date("2026-06-14T10:00:00Z") },
      { status: "IN_PROGRESS", dueDate: new Date("2026-06-20T10:00:00Z") },
      { status: "NOT_STARTED", dueDate: new Date("2026-06-12T10:00:00Z") },
      { status: "COMPLETED", dueDate: new Date("2026-06-01T10:00:00Z") },
    ],
    waitingClientCount: 3,
    now,
  });

  assert.deepEqual(summary, {
    activeProjects: 2,
    inProgressTasks: 2,
    overdueTasks: 2,
    waitingClient: 3,
  });
});

test("collectDeveloperActionItems sorts strictly by priority 1..5 and includes unpublished drafts", () => {
  const now = new Date("2026-06-15T12:00:00Z");
  const items = collectDeveloperActionItems({
    conversations: [
      {
        id: "c1",
        projectId: "p1",
        projectName: "پروژه یک",
        title: "سؤال از ناظر",
        status: "OPEN",
        updatedAt: new Date("2026-06-15T10:00:00Z"),
        createdByRole: "OBSERVER",
        lastMessageAuthorRole: "OBSERVER",
      },
      {
        id: "c2",
        projectId: "p1",
        projectName: "پروژه یک",
        title: "منتظر بررسی ناظر",
        status: "WAITING_CLIENT",
        updatedAt: new Date("2026-06-15T11:00:00Z"),
        createdByRole: "EXECUTOR",
        lastMessageAuthorRole: "EXECUTOR",
      },
    ],
    ideas: [
      {
        id: "i1",
        projectId: "p1",
        projectName: "پروژه یک",
        title: "فیلتر جدید",
        status: "NEW",
        createdAt: new Date("2026-06-14T10:00:00Z"),
      },
      {
        id: "i2",
        projectId: "p1",
        projectName: "پروژه یک",
        title: "پیشنهاد ردشده",
        status: "REJECTED",
        createdAt: new Date("2026-06-14T10:00:00Z"),
      },
    ],
    overdueTasks: [
      {
        id: "t1",
        projectId: "p1",
        projectName: "پروژه یک",
        title: "وظیفه عقب‌افتاده",
        dueDate: new Date("2026-06-12T10:00:00Z"),
      },
    ],
    draftLogs: [
      {
        id: "l1",
        projectId: "p1",
        projectName: "پروژه یک",
        doneText: "تکمیل فرم ورود",
        updatedAt: new Date("2026-06-15T08:00:00Z"),
      },
    ],
    invitations: [
      {
        id: "inv1",
        projectId: "p1",
        projectName: "پروژه یک",
        email: "expired@example.com",
        expiresAt: new Date("2026-06-10T10:00:00Z"),
        acceptedAt: null,
        cancelledAt: null,
      },
      {
        id: "inv2",
        projectId: "p1",
        projectName: "پروژه یک",
        email: "active@example.com",
        expiresAt: new Date("2026-06-22T10:00:00Z"),
        acceptedAt: null,
        cancelledAt: null,
      },
    ],
    gitIntegrations: [
      {
        projectId: "p1",
        projectName: "پروژه یک",
        status: "ERROR",
        lastError: "توکن معتبر نیست",
        updatedAt: new Date("2026-06-15T09:00:00Z"),
      },
    ],
    geminiNotice: { show: true },
    now,
  });

  assert.deepEqual(
    items.map((x) => x.kind),
    [
      "CLIENT_QUESTION",
      "CLIENT_IDEA",
      "OVERDUE_TASK",
      "UNPUBLISHED_DRAFT",
      "INVITE_EXPIRING",
      "INTEGRATION_ERROR",
      "INTEGRATION_ERROR",
    ]
  );
  assert.equal(items[0].href, "/projects/p1?tab=conversations&c=c1");
  assert.equal(items[2].href, "/projects/p1?tab=tasks&task=t1");
  assert.equal(items[3].href, "/projects/p1?tab=logs");
  assert.equal(items[4].href, "/projects/p1?tab=settings");
  assert.equal(items[5].href, "/projects/p1?tab=github");
});

test("classifyMyTaskBucket classifies overdue, today, upcoming, and in-progress tasks", () => {
  const now = new Date("2026-06-15T12:00:00Z");
  assert.equal(
    classifyMyTaskBucket({ status: "NOT_STARTED", dueDate: new Date("2026-06-15T12:00:00Z") }, now),
    "TODAY"
  );
  assert.equal(
    classifyMyTaskBucket({ status: "NOT_STARTED", dueDate: new Date("2026-06-18T12:00:00Z") }, now),
    "UPCOMING"
  );
  assert.equal(
    classifyMyTaskBucket({ status: "NOT_STARTED", dueDate: new Date("2026-06-10T12:00:00Z") }, now),
    "OVERDUE"
  );
  assert.equal(
    classifyMyTaskBucket({ status: "IN_PROGRESS", dueDate: null }, now),
    "IN_PROGRESS"
  );
});

test("getClientProgressDisplay handles 0 tasks and clamps percentages using وظیفه terminology", () => {
  const empty = getClientProgressDisplay(0, 0);
  assert.equal(empty.percent, null);
  // BDR-17 (v1.6.8): بدون دادهٔ واجد شرایط، «اطلاعات کافی نیست» نمایش داده می‌شود.
  assert.equal(
    empty.explanation,
    "وظیفهٔ اجراییِ وارد برنامه‌ای در این دامنه ثبت نشده است — اطلاعات کافی نیست"
  );

  const partial = getClientProgressDisplay(3, 4);
  assert.equal(partial.percent, 75);
  assert.match(partial.fractionLabel, /وظیفه تکمیل‌شده از/);
  // BDR-17 (v1.6.8): تعریف مرجع پیشرفت (بدون بک‌لاگ/لغوشده/زیروظیفه) در توضیح آمده است.
  assert.match(partial.explanation, /وظایف اجرایی تکمیل‌شده ÷ وظایف اجرایی وارد برنامه/);

  const overflowSafe = getClientProgressDisplay(10, 4);
  assert.equal(overflowSafe.percent, 100);
});

test("getClientProjectStageInfo produces plain-language observer stage phrases", () => {
  assert.equal(
    getClientProjectStageInfo({ status: "ACTIVE", pendingClientCount: 2 }).statusLabel,
    "منتظر بررسی شما"
  );
  assert.equal(
    getClientProjectStageInfo({
      status: "ACTIVE",
      pendingClientCount: 0,
      currentTaskTitle: "تست نهایی",
    }).statusLabel,
    "در حال انجام"
  );
  assert.equal(
    getClientProjectStageInfo({ status: "PAUSED", pendingClientCount: 1 }).statusLabel,
    "متوقف‌شده"
  );
  assert.equal(
    getClientProjectStageInfo({ status: "COMPLETED", pendingClientCount: 0 }).statusLabel,
    "تکمیل‌شده"
  );
});

test("pickNextUpcomingMilestone chooses earliest non-past deadline, task, or event", () => {
  const now = new Date("2026-06-15T12:00:00Z");
  const next = pickNextUpcomingMilestone({
    deadline: new Date("2026-06-25T10:00:00Z"),
    tasks: [
      { title: "گذشته", dueDate: new Date("2026-06-10T10:00:00Z"), status: "NOT_STARTED" },
      { title: "تکمیل‌شده", dueDate: new Date("2026-06-16T10:00:00Z"), status: "COMPLETED" },
      { title: "موعد نزدیک", dueDate: new Date("2026-06-18T10:00:00Z"), status: "IN_PROGRESS" },
    ],
    events: [{ title: "جلسه دمو", eventDate: new Date("2026-06-17T10:00:00Z") }],
    now,
  });

  assert.ok(next);
  assert.equal(next.title, "جلسه دمو");
  assert.equal(next.kind, "event");
});

test("computeProjectTaskProgress excludes EPIC, SUBTASK, CANCELLED, and client-private tasks", () => {
  const sampleTasks = [
    { status: "COMPLETED", type: "TASK", parentTaskId: null, isPrivate: false },
    { status: "IN_PROGRESS", type: "FEATURE", parentTaskId: null, isPrivate: false },
    { status: "COMPLETED", type: "TASK", parentTaskId: null, isPrivate: true },
    { status: "COMPLETED", type: "EPIC", parentTaskId: null, isPrivate: false },
    { status: "COMPLETED", type: "SUBTASK", parentTaskId: "t1", isPrivate: false },
    { status: "CANCELLED", type: "BUG", parentTaskId: null, isPrivate: false },
  ];

  assert.deepEqual(computeProjectTaskProgress(sampleTasks), { done: 2, active: 3 });
  assert.deepEqual(computeProjectTaskProgress(sampleTasks, { forClient: true }), {
    done: 1,
    active: 2,
  });
});

test("getHealthBadgeMeta returns Persian labels for v1.6.6 and legacy health states", () => {
  assert.equal(getHealthBadgeMeta("NORMAL").label, "روال عادی");
  assert.equal(getHealthBadgeMeta("ON_TRACK").label, "روال عادی");
  assert.equal(getHealthBadgeMeta("AT_RISK").label, "نیازمند توجه");
  assert.equal(getHealthBadgeMeta("OVERDUE").label, "عقب‌افتاده");
  assert.equal(getHealthBadgeMeta("OFF_TRACK").label, "عقب‌افتاده");
  assert.equal(getHealthBadgeMeta("NO_UPDATE").label, "بدون گزارش جدید");
});
