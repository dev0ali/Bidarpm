export type TaskLinkedCommit = {
  id: string;
  sha?: string;
  message?: string;
  clientSummary?: string;
  summaryPublished?: boolean;
};

export type TaskRelatedConversation = {
  id: string;
  title: string;
  status: string;
  taskId: string | null;
};

export type TaskLinkRef = {
  id: string;
  sourceTaskId: string;
  targetTaskId: string;
  type: string;
  sourceTask?: { id: string; title: string; status: string; type?: string };
  targetTask?: { id: string; title: string; status: string; type?: string };
};

export type SubtaskSummary = {
  id: string;
  title: string;
  status: string;
  priority: string;
  isPrivate: boolean;
  dueDate: Date | string | null;
};

export type TaskReviewItem = {
  id: string;
  status: string;
  round: number;
  reason?: string;
  note?: string;
  reviewerName?: string;
  decidedAt?: Date | string | null;
  createdAt?: Date | string;
};

export type TaskRevisionItem = {
  id: string;
  round?: number;
  changedByName?: string;
  actorName?: string;
  actorJobTitle?: string;
  actorProjectRole?: string;
  field: string;
  fromValue?: string;
  toValue?: string;
  beforeJson?: string;
  afterJson?: string;
  reason: string;
  createdAt: Date | string;
};

export type TaskActivityItem = {
  id: string;
  type: string;
  title: string;
  detail?: string | null;
  reason?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  actorName?: string;
  actorJobTitle?: string;
  actorProjectRole?: string;
  createdAt: Date | string;
  isPrivate?: boolean;
};

export type TaskPersonSummary = {
  id: string;
  name: string;
  displayName?: string | null;
  jobTitle?: string | null;
  username?: string | null;
};

export type TaskItem = {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  type?: string;
  position?: number;
  startDate?: Date | string | null;
  dueDate: Date | string | null;
  estimateSize?: string;
  labelsJson?: string;
  checklistJson?: string;
  isBlocked?: boolean;
  blockedReason?: string;
  timeSpentMinutes?: number;
  timeLogJson?: string;
  timeVisibleClient?: boolean;
  isPrivate: boolean;
  parentTaskId?: string | null;
  epicId?: string | null;
  targetReleaseId?: string | null;
  owningTeamId?: string | null;
  milestoneId?: string | null;
  documentId?: string | null;
  assigneeId?: string | null;
  createdByUserId?: string;
  assignee?: TaskPersonSummary | null;
  requester?: TaskPersonSummary | null;
  epic?: { id: string; title: string } | null;
  targetRelease?: { id: string; version: string; title: string } | null;
  milestone?: { id: string; title: string } | null;
  document?: { id: string; title: string } | null;
  subtasks?: SubtaskSummary[];
  reviews?: TaskReviewItem[];
  revisions?: TaskRevisionItem[];
  outgoingLinks?: TaskLinkRef[];
  incomingLinks?: TaskLinkRef[];
  createdAt?: Date | string;
  updatedAt: Date | string;
  createdBy?: { name: string } | null;
  linkedCommits?: TaskLinkedCommit[];
};

export type EpicOption = {
  id: string;
  title: string;
  status: string;
  dueDate?: Date | string | null;
};

export type ReleaseOption = {
  id: string;
  version: string;
  title: string;
  status: string;
};

export type MilestoneOption = {
  id: string;
  title: string;
  dueDate?: Date | string | null;
  status: string;
};

export type SavedViewItem = {
  id: string;
  title: string;
  viewType: string;
  filtersJson: string;
};
