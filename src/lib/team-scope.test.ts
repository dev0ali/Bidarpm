import assert from "node:assert/strict";
import test from "node:test";
import { teamScopeFilter, taskInViewScope, type TeamScope } from "./team-scope";

/**
 * آزمون‌های مرز تیمی — v1.6.9 (BDR-169-24)
 * «دید» جدا از «اختیار تصمیم» است: taskInViewScope مرجع واحد در محدودهٔ دید بودن وظیفه است.
 */

test("teamScopeFilter: حالت ALL همه‌چیز را آزاد می‌گذارد", () => {
  assert.equal(teamScopeFilter({ mode: "ALL" }), undefined);
});

test("teamScopeFilter: حالت TEAMS فقط وظایف همان تیم‌ها را نگه می‌دارد", () => {
  const scope: TeamScope = { mode: "TEAMS", teamIds: ["team-a"] };
  assert.deepEqual(teamScopeFilter(scope), { owningTeamId: { in: ["team-a"] } });

  const empty: TeamScope = { mode: "TEAMS", teamIds: [] };
  const filter = teamScopeFilter(empty) as { owningTeamId: { in: string[] } };
  // بدون تیم، هیچ شناسهٔ واقعی‌ای در فیلتر نیست (فقط مقدار نگه‌دارندهٔ غیرقابل‌تطبیق)
  assert.equal(filter.owningTeamId.in.includes("team-a"), false);
  assert.equal(filter.owningTeamId.in.includes(""), false);
});

test("taskInViewScope: مجاز — وظیفهٔ تیم خود در محدودهٔ دید است", () => {
  const scope: TeamScope = { mode: "TEAMS", teamIds: ["team-a"] };
  assert.equal(
    taskInViewScope(scope, { owningTeamId: "team-a", isPrivate: false }, false),
    true
  );
  assert.equal(
    taskInViewScope(scope, { owningTeamId: "team-a", isPrivate: true }, true),
    true
  );
});

test("taskInViewScope: غیرمجاز — وظیفهٔ تیم دیگر حتی برای مجری رد می‌شود", () => {
  const scope: TeamScope = { mode: "TEAMS", teamIds: ["team-a"] };
  assert.equal(
    taskInViewScope(scope, { owningTeamId: "team-b", isPrivate: false }, true),
    false
  );
  assert.equal(
    taskInViewScope(scope, { owningTeamId: "team-b", isPrivate: false }, false),
    false
  );
});

test("taskInViewScope: مجوز بین‌تیمی صریح، وظیفهٔ تیم دیگر را به محدودهٔ دید می‌آورد", () => {
  const granted: TeamScope = { mode: "TEAMS", teamIds: ["team-a", "team-b"] };
  assert.equal(
    taskInViewScope(granted, { owningTeamId: "team-b", isPrivate: false }, false),
    true
  );
});

test("taskInViewScope: وظیفهٔ خصوصی برای بی‌مجوزِ دید خصوصی حتی در همان تیم رد می‌شود", () => {
  const scope: TeamScope = { mode: "TEAMS", teamIds: ["team-a"] };
  assert.equal(
    taskInViewScope(scope, { owningTeamId: "team-a", isPrivate: true }, false),
    false
  );
});

test("taskInViewScope: وظیفهٔ بدون تیم در حالت TEAMS دیده نمی‌شود؛ در حالت ALL دیده می‌شود", () => {
  const teams: TeamScope = { mode: "TEAMS", teamIds: ["team-a"] };
  assert.equal(taskInViewScope(teams, { owningTeamId: null, isPrivate: false }, true), false);
  assert.equal(taskInViewScope({ mode: "ALL" }, { owningTeamId: null, isPrivate: false }, false), true);
});
