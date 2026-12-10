"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireDeveloper } from "@/lib/session";
import { requireProjectOwner } from "@/lib/access";
import { detectDependencyCycle } from "@/lib/workflow-helpers";
import { logActivity } from "@/lib/notify";

export async function createTaskLink(
  projectId: string,
  input: {
    sourceTaskId: string;
    targetTaskId: string;
    type: "BLOCKS" | "RELATES_TO";
  }
): Promise<{ ok: boolean; error?: string; warning?: string }> {
  try {
    const user = await requireDeveloper();
    await requireProjectOwner(projectId, user);

    const { sourceTaskId, targetTaskId, type } = input;
    if (sourceTaskId === targetTaskId) {
      return { ok: false, error: "یک وظیفه نمی‌تواند پیش‌نیاز خودش باشد." };
    }
    if (type !== "BLOCKS" && type !== "RELATES_TO") {
      return { ok: false, error: "نوع ارتباط معتبر نیست." };
    }

    const [sourceTask, targetTask, existingLinks] = await Promise.all([
      db.task.findFirst({
        where: { id: sourceTaskId, projectId },
        select: { id: true, title: true, dueDate: true },
      }),
      db.task.findFirst({
        where: { id: targetTaskId, projectId },
        select: { id: true, title: true, dueDate: true },
      }),
      db.taskLink.findMany({
        where: { projectId },
        select: { sourceTaskId: true, targetTaskId: true, type: true },
      }),
    ]);

    if (!sourceTask || !targetTask) {
      return { ok: false, error: "کار مبدا یا مقصد در این پروژه یافت نشد." };
    }

    const duplicate = existingLinks.some(
      (l) => l.sourceTaskId === sourceTaskId && l.targetTaskId === targetTaskId
    );
    if (duplicate) {
      return { ok: false, error: "این ارتباط قبلاً ثبت شده است." };
    }

    if (detectDependencyCycle(existingLinks, sourceTaskId, targetTaskId, type)) {
      return {
        ok: false,
        error:
          "این ارتباط باعث ایجاد چرخه وابستگی می‌شود (وظیفهٔ مقصد خودش مستقیم یا غیرمستقیم پیش‌نیاز این وظیفه است).",
      };
    }

    await db.taskLink.create({
      data: {
        projectId,
        sourceTaskId,
        targetTaskId,
        type,
      },
    });

    await logActivity({
      projectId,
      type: "TASK_STATUS_CHANGED",
      title:
        type === "BLOCKS"
          ? `پیش‌نیاز «${sourceTask.title}» برای «${targetTask.title}» ثبت شد`
          : `ارتباط بین «${sourceTask.title}» و «${targetTask.title}» ثبت شد`,
      actorId: user.id,
      isPrivate: true,
    });

    let warning: string | undefined;
    if (
      type === "BLOCKS" &&
      sourceTask.dueDate &&
      targetTask.dueDate &&
      sourceTask.dueDate.getTime() > targetTask.dueDate.getTime()
    ) {
      warning =
        "هشدار تاریخ: موعد کار پیش‌نیاز دیرتر از موعد کار وابسته است؛ بهتر است تاریخ‌ها را بررسی کنید.";
    }

    revalidatePath(`/projects/${projectId}`);
    revalidatePath(`/client/projects/${projectId}`);
    return { ok: true, warning };
  } catch {
    return { ok: false, error: "ثبت وابستگی انجام نشد." };
  }
}

export async function deleteTaskLink(
  projectId: string,
  linkId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireDeveloper();
    await requireProjectOwner(projectId, user);

    await db.taskLink.deleteMany({
      where: { id: linkId, projectId },
    });

    revalidatePath(`/projects/${projectId}`);
    revalidatePath(`/client/projects/${projectId}`);
    return { ok: true };
  } catch {
    return { ok: false, error: "حذف ارتباط انجام نشد." };
  }
}
