import test from "node:test";
import assert from "node:assert/strict";
import { groupForSwitcher, type SwitcherProject } from "./project-switcher";

const mk = (id: string, name: string, clientName: string, status: SwitcherProject["status"]): SwitcherProject => ({ id, name, clientName, status, phasesDone: 0, phasesTotal: 0 });
const ps = [mk("1", "Rollout", "PT B", "active"), mk("2", "UAT", "PT A", "done"), mk("3", "Migration", "PT A", "active"), mk("4", "Old", "PT C", "done")];

test("groups by client alphabetically, hides done by default", () => {
  const g = groupForSwitcher(ps, "", false, "1");
  assert.deepEqual(g.map((x) => [x.client, x.projects.map((p) => p.id)]), [["PT A", ["3"]], ["PT B", ["1"]]]);
});
test("current project stays visible even when done; showDone reveals the rest", () => {
  assert.deepEqual(groupForSwitcher(ps, "", false, "2").flatMap((g) => g.projects.map((p) => p.id)), ["2", "3", "1"]);
  assert.equal(groupForSwitcher(ps, "", true, "1").flatMap((g) => g.projects).length, 4);
});
test("search matches project or client words, including done projects", () => {
  assert.deepEqual(groupForSwitcher(ps, "pt a", false, "1").flatMap((g) => g.projects.map((p) => p.id)), ["2", "3"]);
  assert.deepEqual(groupForSwitcher(ps, "old", false, "1").flatMap((g) => g.projects.map((p) => p.id)), ["4"]);
  assert.deepEqual(groupForSwitcher(ps, "zzz", false, "1"), []);
});
