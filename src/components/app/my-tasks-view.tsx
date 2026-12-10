"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MyTasksBoard, type MyTaskEntry } from "@/components/app/my-tasks-board";
import { TaskDetailSheet } from "@/components/app/project/task-detail-sheet";
import { getTaskDetailBundle, type TaskDetailBundle } from "@/lib/actions/task-detail";
import type { SavedViewItem } from "@/components/app/project/task-types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Loader2 } from "lucide-react";

export function MyTasksView({
  tasks,
  projects,
  teamNameMap,
  savedViews,
  currentUserId,
}: {
  tasks: MyTaskEntry[];
  projects: { id: string; name: string }[];
  teamNameMap?: Record<string, string>;
  savedViews: SavedViewItem[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [selectedTask, setSelectedTask] = useState<MyTaskEntry | null>(null);
  const [bundle, setBundle] = useState<TaskDetailBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openTask(task: MyTaskEntry) {
    setSelectedTask(task);
    setBundle(null);
    setError(null);
    setLoading(true);
    try {
      const result = await getTaskDetailBundle(task.projectId, task.id);
      if ("error" in result) {
        setError(result.error);
      } else {
        setBundle(result);
      }
    } catch {
      setError("باز کردن جزئیات وظیفه ممکن نشد. دسترسی خود را بررسی کنید.");
    } finally {
      setLoading(false);
    }
  }

  function closeDialog(open: boolean) {
    if (open) return;
    setSelectedTask(null);
    setBundle(null);
    setError(null);
  }

  return (
    <>
      <MyTasksBoard
        tasks={tasks}
        projects={projects}
        teamNameMap={teamNameMap}
        savedViews={savedViews}
        currentUserId={currentUserId}
        onOpenTask={openTask}
      />

      <Dialog open={loading} onOpenChange={(open) => !open && closeDialog(false)}>
        <DialogContent className="sm:max-w-md">
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            در حال بارگذاری جزئیات وظیفه...
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(error)} onOpenChange={(open) => !open && closeDialog(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              باز کردن وظیفه ممکن نشد
            </DialogTitle>
            <DialogDescription>{error}</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end">
            <Button type="button" variant="outline" onClick={() => closeDialog(false)}>
              بستن
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {bundle && selectedTask && !loading && !error && (
        <TaskDetailSheet
          projectId={selectedTask.projectId}
          task={bundle.task}
          allTasks={bundle.allTasks}
          documents={bundle.documents}
          teamName={bundle.teamName}
          teamOptions={bundle.teamOptions}
          editLocked={!bundle.canEditFields}
          epics={bundle.epics}
          releases={bundle.releases}
          milestones={bundle.milestones}
          projectLabels={bundle.projectLabels}
          conversations={bundle.conversations}
          activities={bundle.activities}
          viewerRole={bundle.viewerRole}
          readOnly={bundle.readOnly}
          open
          onOpenChange={closeDialog}
          onChanged={() => router.refresh()}
        />
      )}
    </>
  );
}
