import { IdeaCreateDialog, IdeaRow, type IdeaItem } from "@/components/app/project/idea-row";
import { EmptyState } from "@/components/app/empty-state";
import { IDEA_STATUS } from "@/lib/constants";
import { faNum } from "@/lib/format";

export function IdeasTab({
  projectId,
  ideas,
  canManage,
  isProjectManager = false,
  teams = [],
  currentUserId = "",
  selectedIdeaId,
}: {
  projectId: string;
  ideas: IdeaItem[];
  canManage: boolean;
  isProjectManager?: boolean;
  teams?: { id: string; name: string }[];
  currentUserId?: string;
  selectedIdeaId?: string;
}) {
  const counts = Object.keys(IDEA_STATUS).map((key) => ({
    key,
    label: IDEA_STATUS[key as keyof typeof IDEA_STATUS].label,
    value: ideas.filter((i) => i.status === key).length,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {counts
            .filter((c) => c.value > 0 || c.key === "NEW" || c.key === "NEEDS_INFO")
            .map((c) => (
              <span
                key={c.key}
                className="rounded-full border border-border/90 bg-card px-3 py-1 text-xs font-medium text-muted-foreground tabular-nums shadow-2xs"
              >
                {c.label}: <strong className="text-foreground">{faNum(c.value)}</strong>
              </span>
            ))}
        </div>
        <IdeaCreateDialog projectId={projectId} />
      </div>

      <p className="rounded-2xl border border-primary/15 bg-brand-soft/45 p-3.5 text-xs leading-6 text-muted-foreground">
        مرکز درخواست‌ها: ثبت درخواست جدید به معنی اضافه شدن خودکار آن به تعهدات فعلی پروژه نیست.
        پس از بررسی توسعه‌دهنده، در صورت نیاز تبدیل به وظیفهٔ پروژه می‌شود و وضعیت پیشرفت آن قابل پیگیری است.
      </p>

      {ideas.length === 0 ? (
        <EmptyState
          title="هنوز درخواستی ثبت نشده است"
          description="اعضای سازمان، مدیران و ناظران می‌توانند باگ، قابلیت جدید، تغییر یا سؤال خود را اینجا ثبت کنند تا بدون گم شدن بررسی شود."
        />
      ) : (
        <div className="space-y-3">
          {ideas.map((i) => (
            <IdeaRow
              key={i.id}
              projectId={projectId}
              idea={{ ...i, createdAt: i.createdAt }}
              canManage={canManage}
              isProjectManager={isProjectManager}
              teams={teams}
              currentUserId={currentUserId}
              highlighted={selectedIdeaId === i.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}
