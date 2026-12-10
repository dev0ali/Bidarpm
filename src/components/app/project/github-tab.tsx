import { ExternalLink, GitCommitHorizontal, Link2, Tag } from "lucide-react";
import { GithubConnectForm } from "@/components/app/project/github-connect-form";
import { GithubSyncButton } from "@/components/app/project/github-sync-button";
import { DisconnectRepoButton } from "@/components/app/project/disconnect-repo-button";
import { CommitSummaryButton } from "@/components/app/project/commit-summary-button";
import { ReleaseCreateDialog } from "@/components/app/project/release-create-dialog";
import { ReleaseList, type ReleaseItem } from "@/components/app/project/release-list";
import { StatusBadge } from "@/components/app/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GIT_STATUS } from "@/lib/constants";
import { formatDateTime, faNum } from "@/lib/format";

export function GithubTab({
  projectId,
  integration,
  commits,
  releases,
  tasks = [],
}: {
  projectId: string;
  integration: {
    repoUrl: string;
    repoFullName: string;
    branch: string;
    status: string;
    lastError: string;
    lastSyncAt: Date | null;
  } | null;
  commits: {
    id: string;
    sha: string;
    message: string;
    authorName: string;
    authorEmail: string;
    branch: string;
    committedAt: Date;
    url: string;
    filesChanged: number;
    clientSummary?: string;
    summaryPublished?: boolean;
    linkedTaskId?: string | null;
    linkedTask?: { id: string; title: string } | null;
  }[];
  releases: ReleaseItem[];
  tasks?: { id: string; title: string }[];
}) {
  const status = integration
    ? GIT_STATUS[integration.status as keyof typeof GIT_STATUS]
    : GIT_STATUS.NOT_CONNECTED;

  const healthLabel = !integration
    ? "قطع‌شده"
    : integration.status === "ERROR"
      ? "دارای خطا"
      : integration.status === "CONNECTED"
        ? "سالم و متصل"
        : "ناقص (فقط Webhook فعال است)";

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">وضعیت اتصال</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">سلامت اتصال</span>
              <StatusBadge label={healthLabel} color={status.color} />
            </div>
            {integration ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Repository</span>
                  <a
                    href={integration.repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-primary hover:underline"
                    dir="ltr"
                  >
                    {integration.repoFullName || integration.repoUrl}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">شاخهٔ پیش‌فرض</span>
                  <Badge variant="outline" dir="ltr">
                    {integration.branch}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">آخرین دریافت موفق</span>
                  <span>{formatDateTime(integration.lastSyncAt)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">تعداد Commitها</span>
                  <span className="tabular-nums">{faNum(commits.length)}</span>
                </div>
                {integration.lastError && (
                  <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700">
                    {integration.lastError}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-2">
                  <GithubSyncButton projectId={projectId} />
                  <DisconnectRepoButton projectId={projectId} />
                </div>
              </>
            ) : (
              <p className="rounded-lg bg-muted p-3 text-xs leading-6 text-muted-foreground">
                هنوز Repository متصل نشده است. با ذخیرهٔ آدرس، Webhook و Sync آماده می‌شوند.
              </p>
            )}
            <p className="rounded-lg bg-muted/60 p-3 text-xs leading-6 text-muted-foreground">
              Commit یک تغییر ثبت‌شده در کد است؛ Release نسخهٔ آمادهٔ محصول است. ناظران
              بدون دسترسی فنی فقط خلاصه‌هایی را می‌بینند که صریحاً منتشر کرده باشید.
            </p>
          </CardContent>
        </Card>

        <GithubConnectForm
          projectId={projectId}
          currentRepoUrl={integration?.repoUrl}
          currentBranch={integration?.branch}
        />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center justify-between text-base">
            <span className="flex items-center gap-2">
              <GitCommitHorizontal className="h-4 w-4" />
              Commitهای دریافتی
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {faNum(commits.length)} Commit
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {commits.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              هنوز Commitی دریافت نشده است. Webhook را تنظیم کنید یا از Sync دستی استفاده
              کنید.
            </p>
          ) : (
            <div className="space-y-2">
              {commits.map((c) => (
                <div key={c.id} className="rounded-lg border bg-white p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="line-clamp-2 text-sm font-medium">{c.message.split("\n")[0]}</p>
                      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span dir="ltr" className="font-mono">
                          {c.sha.slice(0, 7)}
                        </span>
                        <span dir="ltr">{c.branch}</span>
                        <span>{c.authorName}</span>
                        <span>{formatDateTime(c.committedAt)}</span>
                        {c.filesChanged > 0 && <Badge variant="outline">{faNum(c.filesChanged)} فایل</Badge>}
                        {c.linkedTask && (
                          <Badge variant="secondary" className="gap-1">
                            <Link2 className="h-3 w-3" />
                            {c.linkedTask.title}
                          </Badge>
                        )}
                        {c.summaryPublished && (
                          <Badge className="bg-emerald-600 text-xs">
                            منتشرشده برای ناظران
                          </Badge>
                        )}
                      </p>
                      {c.clientSummary && (
                        <p className="rounded bg-muted/60 px-2.5 py-1.5 text-xs leading-5 text-foreground">
                          خلاصهٔ منتشرشده: {c.clientSummary}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <CommitSummaryButton
                        projectId={projectId}
                        commitId={c.id}
                        commitMessage={c.message}
                        initialSummary={c.clientSummary || ""}
                        initialPublished={Boolean(c.summaryPublished)}
                        initialTaskId={c.linkedTaskId ?? null}
                        tasks={tasks}
                      />
                      {c.url && (
                        <Button asChild variant="ghost" size="sm">
                          <a
                            href={c.url}
                            target="_blank"
                            rel="noreferrer"
                            aria-label="مشاهده در GitHub"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center justify-between text-base">
            <span className="flex items-center gap-2">
              <Tag className="h-4 w-4" />
              نسخه‌های محصول (Release)
            </span>
            <ReleaseCreateDialog projectId={projectId} />
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ReleaseList projectId={projectId} releases={releases} />
        </CardContent>
      </Card>
    </div>
  );
}
