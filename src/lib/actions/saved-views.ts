"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireProjectAccess } from "@/lib/access";

const savedViewFiltersSchema = z.object({
  query: z.string().max(150).optional().default(""),
  status: z.string().max(40).optional().default("ALL"),
  priority: z.string().max(40).optional().default("ALL"),
  type: z.string().max(40).optional().default("ALL"),
  epicId: z.string().max(80).optional().default("ALL"),
  label: z.string().max(60).optional().default("ALL"),
  overdueOnly: z.boolean().optional().default(false),
  blockedOnly: z.boolean().optional().default(false),
  sortBy: z.enum(["default", "dueDate", "updatedAt", "position"]).optional().default("default"),
});

export type SavedViewFilters = z.infer<typeof savedViewFiltersSchema>;

export async function createSavedView(input: {
  projectId?: string | null;
  title: string;
  viewType: "BOARD" | "LIST" | "BACKLOG" | "MY_TASKS";
  filters: SavedViewFilters;
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const user = await requireUser();
    const title = input.title.trim();
    if (title.length < 2 || title.length > 60) {
      return { ok: false, error: "نام نما باید بین ۲ تا ۶۰ نویسه باشد." };
    }

    if (input.projectId) {
      await requireProjectAccess(input.projectId, user);
    }

    const parsedFilters = savedViewFiltersSchema.safeParse(input.filters);
    if (!parsedFilters.success) {
      return { ok: false, error: "تنظیمات فیلتر معتبر نیست." };
    }

    const created = await db.savedView.create({
      data: {
        userId: user.id,
        projectId: input.projectId || null,
        title,
        viewType: input.viewType,
        filtersJson: JSON.stringify(parsedFilters.data),
      },
    });

    if (input.projectId) revalidatePath(`/projects/${input.projectId}`);
    revalidatePath("/tasks");
    return { ok: true, id: created.id };
  } catch {
    return { ok: false, error: "ذخیره نما انجام نشد." };
  }
}

export async function deleteSavedView(viewId: string, projectId?: string | null): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    const user = await requireUser();
    await db.savedView.deleteMany({
      where: { id: viewId, userId: user.id },
    });
    if (projectId) revalidatePath(`/projects/${projectId}`);
    revalidatePath("/tasks");
    return { ok: true };
  } catch {
    return { ok: false, error: "حذف نما انجام نشد." };
  }
}
