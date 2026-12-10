import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyActivityCategory,
  computeGroupProgress,
  computeLineDiff,
  detectDependencyCycle,
  extractMentionUsernames,
  filterActivitiesByCategory,
  filterAndSortTasks,
  formatTaskVisibilityLabel,
  getActivityHref,
  getConversationTurn,
  getKanbanColumnForStatus,
  getStarterTemplate,
  isValidVersionNumber,
  resolveStarterTasks,
  suggestNextVersion,
  validateMilestoneInput,
} from "./workflow-helpers";
import { daysUntil, formatRelative, getZonedYmd, isoToDate, todayIsoDate } from "./format";
import { toJalali } from "./jalali";

test("isoToDate and toJalali keep the same calendar day in Asia/Tehran around UTC midnight", () => {
  const parsed = isoToDate("2026-06-15");
  assert.ok(parsed);
  assert.deepEqual(getZonedYmd(parsed, "Asia/Tehran"), { year: 2026, month: 6, day: 15 });
  assert.deepEqual(getZonedYmd(parsed, "America/Los_Angeles"), { year: 2026, month: 6, day: 15 });

  const nearTehranMidnight = new Date("2026-06-15T21:00:00.000Z");
  const tehranYmd = getZonedYmd(nearTehranMidnight, "Asia/Tehran");
  assert.deepEqual(tehranYmd, { year: 2026, month: 6, day: 16 });
  assert.equal(todayIsoDate(nearTehranMidnight, "Asia/Tehran"), "2026-06-16");

  const jalaliTehran = toJalali(nearTehranMidnight, "Asia/Tehran");
  const jalaliUtc = toJalali(nearTehranMidnight, "UTC");
  assert.equal(jalaliTehran.jd, jalaliUtc.jd + 1);
});

test("daysUntil computes exact calendar day delta in Asia/Tehran", () => {
  const now = new Date("2026-06-15T21:00:00.000Z");
  const dueSameTehranDay = isoToDate("2026-06-16");
  const dueYesterdayTehran = isoToDate("2026-06-15");
  assert.equal(daysUntil(dueSameTehranDay, now, "Asia/Tehran"), 0);
  assert.equal(daysUntil(dueYesterdayTehran, now, "Asia/Tehran"), -1);
});

test("getKanbanColumnForStatus maps all board statuses into 4 columns and excludes BACKLOG", () => {
  assert.equal(getKanbanColumnForStatus("BACKLOG"), null);
  assert.equal(getKanbanColumnForStatus("NOT_STARTED"), "NOT_STARTED");
  assert.equal(getKanbanColumnForStatus("CHANGES_REQUESTED"), "NOT_STARTED");
  assert.equal(getKanbanColumnForStatus("IN_PROGRESS"), "IN_PROGRESS");
  assert.equal(getKanbanColumnForStatus("IN_REVIEW"), "IN_REVIEW");
  assert.equal(getKanbanColumnForStatus("WAITING_FOR_DATA"), "IN_REVIEW");
  assert.equal(getKanbanColumnForStatus("AWAITING_SUPERVISOR_APPROVAL"), "IN_REVIEW");
  assert.equal(getKanbanColumnForStatus("COMPLETED"), "COMPLETED");
  assert.equal(getKanbanColumnForStatus("CANCELLED"), "COMPLETED");
});

test("filterAndSortTasks supports search, canonical/legacy status, priority, overdue and dueDate sorting", () => {
  const now = new Date("2026-06-15T12:00:00.000Z");
  const tasks = [
    {
      id: "1",
      title: "ساخت صفحه ورود",
      description: "NextAuth",
      status: "COMPLETED",
      priority: "NORMAL",
      dueDate: "2026-06-10T12:00:00Z",
      isPrivate: false,
      updatedAt: "2026-06-14T10:00:00Z",
    },
    {
      id: "2",
      title: "رفع باگ پرداخت",
      description: "فوری",
      status: "NOT_STARTED",
      priority: "IMPORTANT",
      dueDate: "2026-06-12T12:00:00Z",
      isPrivate: true,
      updatedAt: "2026-06-15T08:00:00Z",
    },
    {
      id: "3",
      title: "طراحی داشبورد",
      description: "گزارش",
      status: "IN_PROGRESS",
      priority: "NORMAL",
      dueDate: "2026-06-20T12:00:00Z",
      isPrivate: false,
      updatedAt: "2026-06-15T11:00:00Z",
    },
  ];

  assert.deepEqual(
    filterAndSortTasks(tasks, { overdueOnly: true, now }).map((t) => t.id),
    ["2"]
  );
  assert.deepEqual(
    filterAndSortTasks(tasks, { priority: "IMPORTANT", now }).map((t) => t.id),
    ["2"]
  );
  assert.deepEqual(
    filterAndSortTasks(tasks, { query: "داشبورد", now }).map((t) => t.id),
    ["3"]
  );
  assert.deepEqual(
    filterAndSortTasks(tasks, { sortBy: "dueDate", now }).map((t) => t.id),
    ["1", "2", "3"]
  );
  assert.deepEqual(
    filterAndSortTasks(tasks, { sortBy: "updatedAt", now }).map((t) => t.id),
    ["3", "2", "1"]
  );
});

test("extractMentionUsernames deduplicates and parses @mentions safely", () => {
  assert.deepEqual(
    extractMentionUsernames("لطفاً @Ali_Dev و @sara.pm بررسی کنند، همچنین @ali_dev تایید نهایی بزند."),
    ["ali_dev", "sara.pm"]
  );
  assert.deepEqual(extractMentionUsernames("ایمیل info@company.ir منشن نیست"), []);
});

test("isValidVersionNumber and suggestNextVersion enforce semantic versioning", () => {
  assert.equal(isValidVersionNumber("1.0"), true);
  assert.equal(isValidVersionNumber("2.1.3"), true);
  assert.equal(isValidVersionNumber("v1.0"), false);
  assert.equal(isValidVersionNumber("1"), false);
  assert.equal(suggestNextVersion("1.0"), "1.1");
  assert.equal(suggestNextVersion("2.3.4"), "2.3.5");
});

test("validateMilestoneInput requires valid title and at least one linked task", () => {
  assert.equal(validateMilestoneInput({ title: "ا", linkedTaskIds: ["t1"] }).ok, false);
  assert.equal(validateMilestoneInput({ title: "فاز اول", linkedTaskIds: [] }).ok, false);
  assert.equal(validateMilestoneInput({ title: "فاز اول", linkedTaskIds: ["t1"] }).ok, true);
});

test("computeLineDiff marks removed, added and unchanged lines", () => {
  const diff = computeLineDiff("خط یک\nخط قدیمی\nخط سه", "خط یک\nخط جدید\nخط سه");
  assert.deepEqual(diff, [
    { kind: "same", text: "خط یک" },
    { kind: "removed", text: "خط قدیمی" },
    { kind: "added", text: "خط جدید" },
    { kind: "same", text: "خط سه" },
  ]);
});

test("getConversationTurn determines turn owner accurately for EXECUTOR and OBSERVER", () => {
  assert.equal(
    getConversationTurn({ status: "WAITING_CLIENT", createdByRole: "EXECUTOR" }).turn,
    "CLIENT"
  );
  assert.equal(
    getConversationTurn({
      status: "ANSWERED",
      createdByRole: "OBSERVER",
      lastMessageAuthorRole: "OBSERVER",
    }).turn,
    "DEVELOPER"
  );
  assert.equal(
    getConversationTurn({
      status: "OPEN",
      createdByRole: "OBSERVER",
      lastMessageAuthorRole: null,
    }).turn,
    "DEVELOPER"
  );
  assert.equal(getConversationTurn({ status: "CLOSED" }).turn, "CLOSED");
});

test("resolveStarterTasks returns only user-selected tasks from valid templates", () => {
  const picked = resolveStarterTasks("WEBSITE", ["web-home-design", "web-contact", "unknown"]);
  assert.equal(picked.length, 2);
  assert.deepEqual(
    picked.map((t) => t.key),
    ["web-home-design", "web-contact"]
  );
  assert.deepEqual(resolveStarterTasks("EMPTY", ["web-home-design"]), []);
  assert.deepEqual(resolveStarterTasks("INVALID", ["web-home-design"]), []);
});

test("activity filters and direct links route accurately", () => {
  const activities = [
    { id: "1", type: "LOG_PUBLISHED" },
    { id: "2", type: "TASK_DONE" },
    { id: "3", type: "APPROVAL_DECIDED" },
    { id: "4", type: "RELEASE_PUBLISHED" },
    { id: "5", type: "IDEA_CREATED" },
  ];

  assert.equal(classifyActivityCategory("LOG_PUBLISHED"), "LOGS");
  assert.equal(classifyActivityCategory("APPROVAL_DECIDED"), "CONVERSATIONS");
  assert.equal(filterActivitiesByCategory(activities, "ALL").length, 5);
  assert.deepEqual(
    filterActivitiesByCategory(activities, "CONVERSATIONS").map((a) => a.id),
    ["3", "5"]
  );
  assert.deepEqual(
    filterActivitiesByCategory(activities, "RELEASES").map((a) => a.id),
    ["4"]
  );

  assert.equal(getActivityHref("p1", "TASK_CREATED", false), "/projects/p1?tab=tasks");
  assert.equal(getActivityHref("p1", "IDEA_CREATED", false), "/projects/p1?tab=conversations&section=ideas");
  assert.equal(getActivityHref("p1", "RELEASE_PUBLISHED", true), "/client/projects/p1?tab=logs");
  assert.equal(getActivityHref("p1", "RELEASE_PUBLISHED", false), "/projects/p1?tab=roadmap");
});

test("formatTaskVisibilityLabel and formatRelative return clear Persian phrases", () => {
  assert.equal(formatTaskVisibilityLabel(true), "فقط داخلی");
  assert.equal(formatTaskVisibilityLabel(false), "قابل مشاهده برای ناظران");
  const now = new Date("2026-06-15T12:00:00Z");
  const tenMinutesAgo = new Date("2026-06-15T11:50:00Z");
  assert.match(formatRelative(tenMinutesAgo, now), /دقیقه پیش/);
});

test("detectDependencyCycle prevents self-loops, 2-node loops, and 3-node transitive cycles", () => {
  const links = [
    { sourceTaskId: "A", targetTaskId: "B", type: "BLOCKS" },
    { sourceTaskId: "B", targetTaskId: "C", type: "BLOCKS" },
  ];

  assert.equal(detectDependencyCycle(links, "A", "A", "BLOCKS"), true);
  assert.equal(detectDependencyCycle(links, "B", "A", "BLOCKS"), true);
  assert.equal(detectDependencyCycle(links, "C", "A", "BLOCKS"), true);
  assert.equal(detectDependencyCycle(links, "A", "C", "BLOCKS"), false);
  assert.equal(detectDependencyCycle(links, "D", "A", "BLOCKS"), false);
  assert.equal(detectDependencyCycle(links, "C", "A", "RELATES_TO"), false);
});

test("computeGroupProgress and canonical status filters work accurately", () => {
  const group = computeGroupProgress([
    { status: "COMPLETED", type: "TASK", parentTaskId: null, isPrivate: false },
    { status: "BACKLOG", type: "TASK", parentTaskId: null, isPrivate: false },
    { status: "IN_REVIEW", type: "BUG", parentTaskId: null, isPrivate: true },
    { status: "CANCELLED", type: "TASK", parentTaskId: null, isPrivate: false },
    { status: "COMPLETED", type: "SUBTASK", parentTaskId: "p1", isPrivate: false },
  ]);
  // BDR-17 (v1.6.8): بک‌لاگ، لغوشده، Epic و زیروظیفه از مخرج پیشرفت خارج‌اند؛
  // فقط وظیفهٔ در بازبینی باقی می‌ماند (done=1، active=2 شامل تکمیل‌شده و در بازبینی).
  assert.deepEqual(group, { done: 1, active: 2, percent: 50 });

  const tasks = [
    {
      id: "t1",
      title: "وظیفه بک‌لاگ",
      description: "",
      status: "BACKLOG",
      priority: "NORMAL",
      type: "TASK",
      isBlocked: false,
      labelsJson: '["Frontend"]',
      dueDate: null,
      isPrivate: false,
      updatedAt: "2026-06-15T10:00:00Z",
    },
    {
      id: "t2",
      title: "وظیفه منتظر دیتا",
      description: "",
      status: "WAITING_FOR_DATA",
      priority: "URGENT",
      type: "BUG",
      isBlocked: true,
      labelsJson: '["Backend"]',
      dueDate: null,
      isPrivate: false,
      updatedAt: "2026-06-15T11:00:00Z",
    },
  ];

  assert.deepEqual(
    filterAndSortTasks(tasks, { status: "WAITING_FOR_DATA" }).map((t) => t.id),
    ["t2"]
  );
  assert.deepEqual(
    filterAndSortTasks(tasks, { blockedOnly: true }).map((t) => t.id),
    ["t2"]
  );
  assert.deepEqual(
    filterAndSortTasks(tasks, { label: "Frontend" }).map((t) => t.id),
    ["t1"]
  );
});

test("ECOMMERCE starter template includes epics, milestones, and mapped tasks", () => {
  const tpl = getStarterTemplate("ECOMMERCE");
  assert.ok((tpl.epics?.length ?? 0) >= 2);
  assert.ok((tpl.milestones?.length ?? 0) >= 2);
  assert.ok(tpl.tasks.every((t) => Boolean(t.epicKey)));
});
