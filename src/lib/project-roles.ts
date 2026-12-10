/**
 * نقش‌ها و مجوزهای سطح پروژه — v1.6.9
 *
 * فقط ۳ نقش معتبر پروژه‌ای وجود دارد:
 *  - PROJECT_MANAGER: مدیر پروژه
 *  - EXECUTOR: مجری
 *  - OBSERVER: ناظر
 *
 * هر نقش ناشناخته یا «PENDING» فاقد هرگونه مجوز است.
 * عنوان شغلی (jobTitle) و نقش سراسری (SITE_ADMIN / MEMBER) مجوز پروژه نمی‌سازند.
 */

export const PROJECT_ROLES = {
  PROJECT_MANAGER: {
    label: "مدیر پروژه",
    color: "bg-brand-soft text-primary border-primary/20",
  },
  EXECUTOR: {
    label: "مجری",
    color: "bg-sky-50 text-sky-700 border-sky-200",
  },
  OBSERVER: {
    label: "ناظر",
    color: "bg-amber-50 text-amber-800 border-amber-200",
  },
} as const;

export type CanonicalProjectRole = keyof typeof PROJECT_ROLES;
export type ProjectRole = CanonicalProjectRole | "PENDING";

export const PROJECT_ROLE_KEYS = Object.keys(PROJECT_ROLES) as CanonicalProjectRole[];

/** نگاشت نقش‌های قدیمی به ۳ نقش استاندارد v1.6.6؛ نقش ناشناخته به PENDING می‌رود (بدون دسترسی). */
export function normalizeProjectRole(role: string | null | undefined): ProjectRole {
  switch (role) {
    case "OWNER":
    case "PROJECT_MANAGER":
      return "PROJECT_MANAGER";
    case "EXECUTOR":
    case "DEVELOPER":
    case "PRODUCT_MANAGER":
      return "EXECUTOR";
    case "OBSERVER":
    case "STAKEHOLDER":
    case "CLIENT":
      return "OBSERVER";
    case "VIEWER":
    case "PENDING":
    default:
      return "PENDING";
  }
}

export const MANAGING_ROLES: ProjectRole[] = ["PROJECT_MANAGER", "EXECUTOR"];

export type ProjectAction =
  | "viewProject"
  | "viewPrivate"
  | "manageTasks"
  | "changeTaskStatus"
  | "assignTasks"
  | "submitForReview"
  | "decideReview"
  | "manageMembers"
  | "manageProjectInfo"
  | "managePlanning"
  | "managePrd"
  | "uploadDocuments"
  | "createRequests"
  | "sendFiles"
  | "publishReports"
  | "archiveProject"
  | "manageContent";

const PERMISSIONS: Record<ProjectAction, CanonicalProjectRole[]> = {
  viewProject: ["PROJECT_MANAGER", "OBSERVER", "EXECUTOR"],
  viewPrivate: ["PROJECT_MANAGER", "EXECUTOR"],
  manageTasks: ["PROJECT_MANAGER", "EXECUTOR"],
  changeTaskStatus: ["PROJECT_MANAGER", "EXECUTOR"],
  assignTasks: ["PROJECT_MANAGER", "EXECUTOR"],
  submitForReview: ["PROJECT_MANAGER", "EXECUTOR"],
  decideReview: ["PROJECT_MANAGER", "OBSERVER"],
  manageMembers: ["PROJECT_MANAGER"],
  manageProjectInfo: ["PROJECT_MANAGER"],
  managePlanning: ["PROJECT_MANAGER", "EXECUTOR"],
  managePrd: ["PROJECT_MANAGER", "EXECUTOR"],
  uploadDocuments: ["PROJECT_MANAGER", "EXECUTOR"],
  createRequests: ["PROJECT_MANAGER", "EXECUTOR", "OBSERVER"],
  sendFiles: ["PROJECT_MANAGER", "EXECUTOR", "OBSERVER"],
  publishReports: ["PROJECT_MANAGER", "EXECUTOR"],
  archiveProject: ["PROJECT_MANAGER"],
  manageContent: ["PROJECT_MANAGER", "EXECUTOR"],
};

/** بررسی مجوز سمت سرور و رابط کاربری. نقش PENDING هیچ مجوزی ندارد. */
export function can(role: string | null | undefined, action: ProjectAction): boolean {
  const normalized = normalizeProjectRole(role);
  if (normalized === "PENDING") return false;
  return PERMISSIONS[action].includes(normalized);
}

const PERSIAN_ROLE_LABELS = new Set<string>(Object.values(PROJECT_ROLES).map((r) => r.label));

export function projectRoleLabel(role: string | null | undefined): string {
  const trimmed = role?.trim();
  if (trimmed && PERSIAN_ROLE_LABELS.has(trimmed)) {
    return trimmed;
  }
  const normalized = normalizeProjectRole(role);
  if (normalized === "PENDING") return "در انتظار تعیین نقش";
  return PROJECT_ROLES[normalized].label;
}

export function projectRoleColor(role: string | null | undefined): string {
  const normalized = normalizeProjectRole(role);
  if (normalized === "PENDING") {
    return "bg-slate-100 text-slate-500 border-slate-200";
  }
  return PROJECT_ROLES[normalized].color;
}
