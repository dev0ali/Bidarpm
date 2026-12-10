import assert from "node:assert/strict";
import test from "node:test";
import { can, normalizeProjectRole, projectRoleLabel, type ProjectAction } from "./project-roles";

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

/**
 * ماتریس مستقل انتظارات — v1.6.9 (BDR-169-24).
 * این جدول عمداً جدا از PERMISSIONS در project-roles.ts نوشته شده تا تغییر
 * ناخواستهٔ مجوزها در تست آشکار شود.
 */
const EXPECTED: Record<string, Record<ProjectAction, boolean>> = {
  PROJECT_MANAGER: {
    viewProject: true,
    viewPrivate: true,
    manageTasks: true,
    changeTaskStatus: true,
    assignTasks: true,
    submitForReview: true,
    decideReview: true,
    manageMembers: true,
    manageProjectInfo: true,
    managePlanning: true,
    managePrd: true,
    uploadDocuments: true,
    createRequests: true,
    sendFiles: true,
    publishReports: true,
    archiveProject: true,
    manageContent: true,
  },
  EXECUTOR: {
    viewProject: true,
    viewPrivate: true,
    manageTasks: true,
    changeTaskStatus: true,
    assignTasks: true,
    submitForReview: true,
    decideReview: false,
    manageMembers: false,
    manageProjectInfo: false,
    managePlanning: true,
    managePrd: true,
    uploadDocuments: true,
    createRequests: true,
    sendFiles: true,
    publishReports: true,
    archiveProject: false,
    manageContent: true,
  },
  OBSERVER: {
    viewProject: true,
    viewPrivate: false,
    manageTasks: false,
    changeTaskStatus: false,
    assignTasks: false,
    submitForReview: false,
    decideReview: true,
    manageMembers: false,
    manageProjectInfo: false,
    managePlanning: false,
    managePrd: false,
    uploadDocuments: false,
    createRequests: true,
    sendFiles: true,
    publishReports: false,
    archiveProject: false,
    manageContent: false,
  },
};

test("v1.6.9 matrix: can برای هر نقش و هر مجوز دقیقاً مطابق ماتریس است", () => {
  for (const [role, expectations] of Object.entries(EXPECTED)) {
    for (const action of ALL_ACTIONS) {
      assert.equal(
        can(role, action),
        expectations[action as ProjectAction],
        `${role} / ${action}`
      );
    }
  }
});

test("v1.6.9 matrix: نقش PENDING برای هیچ مجوزی true نمی‌گیرد", () => {
  assert.equal(normalizeProjectRole("PENDING"), "PENDING");
  for (const action of ALL_ACTIONS) {
    assert.equal(can("PENDING", action), false, `PENDING / ${action}`);
    assert.equal(can(null, action), false, `null / ${action}`);
  }
});

test("v1.6.9 roles normalize strictly to PROJECT_MANAGER, EXECUTOR, OBSERVER, or PENDING", () => {
  assert.equal(normalizeProjectRole("OWNER"), "PROJECT_MANAGER");
  assert.equal(normalizeProjectRole("PROJECT_MANAGER"), "PROJECT_MANAGER");
  assert.equal(normalizeProjectRole("EXECUTOR"), "EXECUTOR");
  assert.equal(normalizeProjectRole("DEVELOPER"), "EXECUTOR");
  assert.equal(normalizeProjectRole("PRODUCT_MANAGER"), "EXECUTOR");
  assert.equal(normalizeProjectRole("OBSERVER"), "OBSERVER");
  assert.equal(normalizeProjectRole("STAKEHOLDER"), "OBSERVER");
  assert.equal(normalizeProjectRole("CLIENT"), "OBSERVER");
  assert.equal(normalizeProjectRole("VIEWER"), "PENDING");
  assert.equal(normalizeProjectRole("PENDING"), "PENDING");
  assert.equal(normalizeProjectRole(null), "PENDING");
  assert.equal(normalizeProjectRole("UNKNOWN_ROLE"), "PENDING");
});

test("PENDING members have zero permissions including viewProject", () => {
  assert.equal(can("PENDING", "viewProject"), false);
  assert.equal(can("PENDING", "viewPrivate"), false);
  assert.equal(can("PENDING", "manageTasks"), false);
  assert.equal(can("PENDING", "createRequests"), false);
  assert.equal(can(null, "viewProject"), false);
  assert.equal(projectRoleLabel("PENDING"), "در انتظار تعیین نقش");
});

test("OBSERVER can view project and decide reviews, but cannot edit tasks or private data", () => {
  assert.equal(can("OBSERVER", "viewProject"), true);
  assert.equal(can("OBSERVER", "decideReview"), true);
  assert.equal(can("OBSERVER", "createRequests"), true);
  assert.equal(can("OBSERVER", "sendFiles"), true);
  assert.equal(can("OBSERVER", "viewPrivate"), false);
  assert.equal(can("OBSERVER", "manageTasks"), false);
  assert.equal(can("OBSERVER", "changeTaskStatus"), false);
  assert.equal(can("OBSERVER", "assignTasks"), false);
  assert.equal(can("OBSERVER", "uploadDocuments"), false);
  assert.equal(can("OBSERVER", "manageMembers"), false);
});

test("EXECUTOR can manage tasks, submit reviews, upload documents, and publish reports, but not manage members or decide final reviews", () => {
  assert.equal(can("EXECUTOR", "viewProject"), true);
  assert.equal(can("EXECUTOR", "viewPrivate"), true);
  assert.equal(can("EXECUTOR", "manageTasks"), true);
  assert.equal(can("EXECUTOR", "changeTaskStatus"), true);
  assert.equal(can("EXECUTOR", "assignTasks"), true);
  assert.equal(can("EXECUTOR", "submitForReview"), true);
  assert.equal(can("EXECUTOR", "uploadDocuments"), true);
  assert.equal(can("EXECUTOR", "managePlanning"), true);
  assert.equal(can("EXECUTOR", "publishReports"), true);
  assert.equal(can("EXECUTOR", "decideReview"), false);
  assert.equal(can("EXECUTOR", "manageMembers"), false);
  assert.equal(can("EXECUTOR", "manageProjectInfo"), false);
});

test("PROJECT_MANAGER has full project authority including members and project info", () => {
  assert.equal(can("PROJECT_MANAGER", "viewProject"), true);
  assert.equal(can("PROJECT_MANAGER", "decideReview"), true);
  assert.equal(can("PROJECT_MANAGER", "manageMembers"), true);
  assert.equal(can("PROJECT_MANAGER", "manageProjectInfo"), true);
  assert.equal(can("PROJECT_MANAGER", "archiveProject"), true);
  assert.equal(can("PROJECT_MANAGER", "uploadDocuments"), true);
});

test("projectRoleLabel preserves canonical Persian snapshots while normalizeProjectRole remains strict", () => {
  assert.equal(projectRoleLabel("مدیر پروژه"), "مدیر پروژه");
  assert.equal(projectRoleLabel("مجری"), "مجری");
  assert.equal(projectRoleLabel("ناظر"), "ناظر");
  assert.equal(normalizeProjectRole("مدیر پروژه"), "PENDING");
});

