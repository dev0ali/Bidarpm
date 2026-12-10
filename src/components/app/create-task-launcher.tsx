"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { NewTaskDialog } from "@/components/app/project/new-task-dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function CreateTaskLauncher({
  projects,
}: {
  projects: { id: string; name: string }[];
}) {
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");

  if (projects.length === 0) {
    return (
      <span className="text-xs text-muted-foreground">
        برای ثبت وظیفه، ابتدا عضو یک پروژه شوید.
      </span>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div className="hidden items-center gap-2 sm:flex">
        <Select value={projectId} onValueChange={setProjectId}>
          <SelectTrigger className="h-9 w-44" aria-label="پروژهٔ مقصد">
            <SelectValue placeholder="پروژه" />
          </SelectTrigger>
          <SelectContent>
            {projects.map((project) => (
              <SelectItem key={project.id} value={project.id}>
                {project.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <NewTaskDialog
          projectId={projectId}
          trigger={
            <Button size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" />
              ثبت وظیفه
            </Button>
          }
        />
      </div>
      {/* BDR-169-20 §10: در موبایل، دکمهٔ شناور «وظیفهٔ جدید» در گوشهٔ پایین‌چپ (RTL) بالای نوار پایین */}
      <NewTaskDialog
        projectId={projectId}
        trigger={
          <button
            type="button"
            aria-label="وظیفهٔ جدید"
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 active:scale-95 sm:hidden"
          >
            <Plus className="h-6 w-6" aria-hidden="true" />
          </button>
        }
      />
    </div>
  );
}
