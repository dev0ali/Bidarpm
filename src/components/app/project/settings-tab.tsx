import { EditProjectForm } from "@/components/app/project/edit-project-form";
import { DangerZone } from "@/components/app/project/danger-zone";
import { AutomationsCard } from "@/components/app/project/automations-card";
import { CrossTeamGrants, TeamsManager } from "@/components/app/project/teams-manager";
import type { ProjectTeamView, TeamGrantView } from "@/lib/actions/project-teams";
import type { ProjectAutomationRuleView } from "@/lib/automation-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, faNum } from "@/lib/format";
import { projectRoleLabel } from "@/lib/project-roles";

export function SettingsTab({
  project,
  automationRules = [],
  teams = [],
  grants = [],
  grantMembers = [],
  isProjectManager = false,
}: {
  project: {
    id: string;
    name: string;
    description: string;
    goal: string;
    clientName: string | null;
    clientEmail: string | null;
    startDate: Date | null;
    deadline: Date | null;
    status: string;
    color: string;
    repoUrl: string;
    riskNote: string;
    createdAt: Date;
    updatedAt: Date;
    code?: string;
    impact?: { tasks: number; documents: number; conversations: number };
    members: { role: string; user: { name: string; email: string } }[];
  };
  automationRules?: ProjectAutomationRuleView[];
  teams?: ProjectTeamView[];
  grants?: TeamGrantView[];
  grantMembers?: { userId: string; name: string }[];
  isProjectManager?: boolean;
}) {
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <EditProjectForm project={project} />

        <div className="space-y-6">
          <TeamsManager projectId={project.id} teams={teams} isProjectManager={isProjectManager} />

          <CrossTeamGrants
            projectId={project.id}
            grants={grants}
            teams={teams.map((t) => ({ id: t.id, name: t.name, isActive: t.isActive }))}
            members={grantMembers}
            isProjectManager={isProjectManager}
          />

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">اعضای پروژه</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {project.members.map((m, i) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <div>
                    <p>{m.user.name}</p>
                    <p className="text-xs text-muted-foreground" dir="ltr">
                      {m.user.email}
                    </p>
                  </div>
                  <Badge variant="outline">
                    {projectRoleLabel(m.role)}
                  </Badge>
                </div>
              ))}
              <p className="mt-2 text-xs text-muted-foreground">
                افزودن یا ویرایش اعضا از تب «اعضا و نقش‌ها» انجام می‌شود؛ انتخاب فقط از کاربران
                ثبت‌نام‌شدهٔ سامانه است.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">اطلاعات ثبت</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-xs text-muted-foreground">
              <p>ساخت پروژه: {formatDateTime(project.createdAt)}</p>
              <p>آخرین ویرایش: {formatDateTime(project.updatedAt)}</p>
              <p>تعداد اعضا: {faNum(project.members.length)}</p>
            </CardContent>
          </Card>

          <DangerZone
            projectId={project.id}
            status={project.status}
            projectCode={project.code}
            impact={project.impact}
          />
        </div>
      </div>

      {automationRules.length > 0 && (
        <AutomationsCard projectId={project.id} rules={automationRules} />
      )}
    </div>
  );
}
