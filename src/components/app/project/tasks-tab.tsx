import { TaskList } from "@/components/app/project/task-list";
import type {
  MilestoneOption,
  ReleaseOption,
  SavedViewItem,
  TaskActivityItem,
  TaskItem,
  TaskRelatedConversation,
} from "@/components/app/project/task-types";

export function TasksTab({
  projectId,
  tasks,
  documents = [],
  releases = [],
  milestones = [],
  projectLabels = [],
  savedViews = [],
  conversations = [],
  activities = [],
  viewerRole,
  readOnly = false,
  selectedTaskId,
  openNew = false,
  teams = [],
  myTeamName = null,
  currentUserId = "",
}: {
  projectId: string;
  tasks: TaskItem[];
  documents?: { id: string; title: string }[];
  releases?: ReleaseOption[];
  milestones?: MilestoneOption[];
  projectLabels?: string[];
  savedViews?: SavedViewItem[];
  conversations?: TaskRelatedConversation[];
  activities?: TaskActivityItem[];
  viewerRole?: string;
  readOnly?: boolean;
  selectedTaskId?: string;
  openNew?: boolean;
  teams?: { id: string; name: string; isActive?: boolean }[];
  myTeamName?: string | null;
  currentUserId?: string;
}) {
  return (
    <TaskList
      projectId={projectId}
      tasks={tasks}
      documents={documents}
      releases={releases}
      milestones={milestones}
      projectLabels={projectLabels}
      savedViews={savedViews}
      conversations={conversations}
      activities={activities}
      viewerRole={viewerRole}
      readOnly={readOnly}
      selectedTaskId={selectedTaskId}
      openNew={openNew}
      teams={teams}
      myTeamName={myTeamName}
      currentUserId={currentUserId}
    />
  );
}
