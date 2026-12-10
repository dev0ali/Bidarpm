"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Plus, ListTodo, NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { createTask } from "@/lib/actions/tasks";
import { createDailyLog } from "@/lib/actions/logs";
import { todayIsoDate } from "@/lib/format";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";
import { MentionTextarea } from "@/components/app/mention-textarea";
import { AssigneeSelect } from "@/components/app/project/assignee-select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type QuickProjectOption = {
  id: string;
  name: string;
};

/** سبک مشترک دکمهٔ زرد «اقدام اصلی» — تنها عنصر زرد غالب صفحه (طرح 12-10-26 §6) */
const GOLD_ACTION_CLASS =
  "border-0 bg-brand-gold font-bold text-[#3a2604] shadow-[0_6px_18px_rgba(245,196,24,0.35)] hover:bg-brand-gold/90";

/**
 * اقدام‌های ساخت (ثبت وظیفه / ثبت گزارش / پروژهٔ جدید) با دیالوگ‌های مشترک.
 * variant="buttons": ردیف دکمه در سربرگ صفحه‌ها.
 * variant="menu": منوی کشویی «ایجاد جدید» در سایدبار و کشوی موبایل — دکمهٔ زرد تمام‌عرض
 *   (در حالت جمع‌شده فقط آیکون) و آیتم‌های منو همان دیالوگ‌ها را باز می‌کنند.
 */
export function DashboardQuickActions({
  canCreateProject = false,
  taskProjects,
  reportProjects,
  variant = "buttons",
  collapsed = false,
}: {
  canCreateProject?: boolean;
  taskProjects: QuickProjectOption[];
  reportProjects: QuickProjectOption[];
  variant?: "buttons" | "menu";
  /** BDR-169-59: در سایدبار جمع‌شده فقط آیکون + می‌ماند */
  collapsed?: boolean;
}) {
  const router = useRouter();
  const isMenu = variant === "menu";

  const [taskOpen, setTaskOpen] = useState(false);
  const [taskProjectId, setTaskProjectId] = useState(taskProjects[0]?.id ?? "");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskPriority, setTaskPriority] = useState("NORMAL");
  const [taskAssigneeId, setTaskAssigneeId] = useState("");
  const [taskPrivate, setTaskPrivate] = useState(false);
  const [taskState, setTaskState] = useState<ActionState>({ ok: false });
  const [taskPending, setTaskPending] = useState(false);

  const [logOpen, setLogOpen] = useState(false);
  const [logProjectId, setLogProjectId] = useState(reportProjects[0]?.id ?? "");
  const [logPublish, setLogPublish] = useState(false);
  const [logState, setLogState] = useState<ActionState>({ ok: false });
  const [logPending, setLogPending] = useState(false);

  const hasTask = taskProjects.length > 0;
  const hasLog = reportProjects.length > 0;
  const hasAny = hasTask || hasLog || canCreateProject;

  function openTaskDialog() {
    setTaskProjectId(taskProjects[0]?.id ?? "");
    setTaskDesc("");
    setTaskAssigneeId("");
    setTaskState({ ok: false });
    setTaskOpen(true);
  }

  function openLogDialog() {
    setLogProjectId(reportProjects[0]?.id ?? "");
    setLogState({ ok: false });
    setLogOpen(true);
  }

  async function handleTaskSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!taskProjectId) return;
    setTaskPending(true);
    setTaskState({ ok: false });
    const fd = new FormData(e.currentTarget);
    fd.set("description", taskDesc);
    fd.set("priority", taskPriority);
    fd.set("assigneeId", taskAssigneeId || "NONE");
    if (taskPrivate) fd.set("isPrivate", "on");
    else fd.delete("isPrivate");

    const res = await createTask(taskProjectId, { ok: false }, fd);
    setTaskPending(false);
    setTaskState(res);
    if (res.ok) {
      toast.success(res.success || "وظیفه جدید ثبت شد.");
      setTaskOpen(false);
      setTaskDesc("");
      setTaskPrivate(false);
      setTaskAssigneeId("");
      setTaskPriority("NORMAL");
      router.refresh();
    } else {
      toast.error(res.error || "ثبت وظیفه انجام نشد.", { duration: Infinity });
    }
  }

  async function handleLogSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!logProjectId) return;
    setLogPending(true);
    setLogState({ ok: false });
    const fd = new FormData(e.currentTarget);
    if (logPublish) fd.set("publish", "on");
    else fd.delete("publish");

    const res = await createDailyLog(logProjectId, { ok: false }, fd);
    setLogPending(false);
    setLogState(res);
    if (res.ok) {
      toast.success(res.success || "گزارش ثبت شد.");
      setLogOpen(false);
      setLogPublish(false);
      router.refresh();
    } else {
      toast.error(res.error || "ثبت گزارش انجام نشد.", { duration: Infinity });
    }
  }

  return (
    <>
      {isMenu ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              disabled={!hasAny}
              aria-label={hasAny ? "ایجاد جدید" : "ایجاد جدید (عضو پروژه‌ای نیستید)"}
              className={cn(
                "h-10 shrink-0 justify-center gap-1 rounded-xl",
                collapsed ? "w-10 px-0" : "w-full px-3",
                hasAny ? GOLD_ACTION_CLASS : "text-[color:var(--sidebar-fg-faint)]"
              )}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="sidebar-collapsible">ایجاد جدید</span>
              <ChevronDown
                className="sidebar-collapsible h-4 w-4 opacity-80"
                aria-hidden="true"
              />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="bottom" sideOffset={6} className="w-52">
            {hasTask ? (
              <DropdownMenuItem onSelect={openTaskDialog}>
                <ListTodo className="ml-2 h-4 w-4" />
                ثبت وظیفه
              </DropdownMenuItem>
            ) : null}
            {hasLog ? (
              <DropdownMenuItem onSelect={openLogDialog}>
                <NotebookPen className="ml-2 h-4 w-4" />
                ثبت گزارش
              </DropdownMenuItem>
            ) : null}
            {canCreateProject && (
              <DropdownMenuItem asChild>
                <Link href="/projects/new">
                  <Plus className="ml-2 h-4 w-4" />
                  پروژه جدید
                </Link>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <div className="flex flex-wrap items-center gap-2.5">
          {hasTask && (
            <Button type="button" size="sm" className={cn("shrink-0 whitespace-nowrap rounded-xl", GOLD_ACTION_CLASS)} onClick={openTaskDialog}>
              <ListTodo className="ml-1 h-4 w-4" />
              + ثبت وظیفه
            </Button>
          )}

          {hasLog && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 whitespace-nowrap rounded-xl border-border bg-card font-semibold text-foreground hover:bg-muted"
              onClick={openLogDialog}
            >
              <NotebookPen className="ml-1 h-4 w-4" />
              ثبت گزارش
            </Button>
          )}

          {canCreateProject && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="shrink-0 whitespace-nowrap rounded-xl border-border bg-card font-semibold text-foreground hover:bg-muted"
            >
              <Link href="/projects/new">
                <Plus className="ml-1 h-4 w-4" />
                پروژه جدید
              </Link>
            </Button>
          )}
        </div>
      )}

      <Dialog open={taskOpen} onOpenChange={setTaskOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>ثبت وظیفه</DialogTitle>
            <DialogDescription>
              وظیفهٔ جدید به‌طور خودکار در وضعیت «انجام نشده» روی برد پروژه قرار می‌گیرد. می‌توانید با تایپ @ عضو پروژه را منشن کنید.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleTaskSubmit} className="space-y-4">
            {taskState.error && (
              <Alert variant="destructive">
                <AlertDescription>{taskState.error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label>پروژه *</Label>
              <Select
                value={taskProjectId}
                onValueChange={(nextId) => {
                  setTaskProjectId(nextId);
                  setTaskAssigneeId("");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="انتخاب پروژه" />
                </SelectTrigger>
                <SelectContent>
                  {taskProjects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-task-title">عنوان وظیفه *</Label>
              <Input
                id="quick-task-title"
                name="title"
                required
                minLength={2}
                placeholder="مثلاً: طراحی فرم ورود"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-task-desc">توضیحات (با پشتیبانی از @mention)</Label>
              <MentionTextarea
                id="quick-task-desc"
                projectId={taskProjectId}
                value={taskDesc}
                onChange={setTaskDesc}
                rows={3}
                placeholder="توضیحات و معیار انجام؛ برای اشاره به همکار @ بزنید..."
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>مسئول انجام</Label>
                <AssigneeSelect
                  projectId={taskProjectId}
                  value={taskAssigneeId}
                  onChange={setTaskAssigneeId}
                />
              </div>
              <div className="space-y-2">
                <Label>اولویت</Label>
                <Select value={taskPriority} onValueChange={setTaskPriority}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NORMAL">عادی</SelectItem>
                    <SelectItem value="IMPORTANT">بالا</SelectItem>
                    <SelectItem value="URGENT">فوری</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-task-due">موعد انجام</Label>
              <JalaliDatePicker id="quick-task-due" name="dueDate" />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="quick-task-private"
                checked={taskPrivate}
                onCheckedChange={(v) => setTaskPrivate(Boolean(v))}
              />
              <Label htmlFor="quick-task-private" className="text-sm font-normal">
                فقط داخلی (مخفی از ناظران پروژه)
              </Label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTaskOpen(false)}>
                انصراف
              </Button>
              <Button type="submit" disabled={taskPending}>
                {taskPending ? "در حال ذخیره..." : "ثبت وظیفه"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={logOpen} onOpenChange={setLogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>ثبت سریع گزارش پیشرفت</DialogTitle>
            <DialogDescription>
              گزارش به‌صورت پیش‌نویس ذخیره می‌شود مگر اینکه گزینهٔ انتشار را انتخاب کنید.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleLogSubmit} className="space-y-4">
            {logState.error && (
              <Alert variant="destructive">
                <AlertDescription>{logState.error}</AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>پروژه *</Label>
                <Select value={logProjectId} onValueChange={setLogProjectId}>
                  <SelectTrigger>
                    <SelectValue placeholder="انتخاب پروژه" />
                  </SelectTrigger>
                  <SelectContent>
                    {reportProjects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-log-date">تاریخ گزارش</Label>
                <JalaliDatePicker
                  id="quick-log-date"
                  name="logDate"
                  defaultValue={todayIsoDate()}
                  allowClear={false}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-log-done">امروز چه وظیفه‌ای انجام شد؟ *</Label>
              <Textarea id="quick-log-done" name="doneText" rows={3} required minLength={3} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-log-next">قدم بعدی چیست؟</Label>
              <Textarea id="quick-log-next" name="nextText" rows={2} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-log-blocker">آیا مانعی وجود دارد؟ (اختیاری)</Label>
              <Textarea id="quick-log-blocker" name="blockerText" rows={2} />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="quick-log-publish"
                checked={logPublish}
                onCheckedChange={(v) => setLogPublish(Boolean(v))}
              />
              <Label htmlFor="quick-log-publish" className="text-sm font-normal">
                انتشار برای اعضای پروژه
              </Label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLogOpen(false)}>
                انصراف
              </Button>
              <Button type="submit" disabled={logPending}>
                {logPending ? "در حال ذخیره..." : logPublish ? "ثبت و انتشار" : "ذخیره پیش‌نویس"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
