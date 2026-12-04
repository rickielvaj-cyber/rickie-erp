import test from "node:test";
import assert from "node:assert/strict";
import { buildReminders, daysUntil, deadlineWindow, parseDismissed, reminderText, summarizeTodos, todoReminderText, type DeadlineRow } from "./deadlines";

const row = (id: string, date: string, kind: DeadlineRow["kind"] = "project"): DeadlineRow => ({ kind, id, projectId: "p", name: id, projectName: "P", clientName: "C", date });

test("daysUntil counts calendar days across month ends", () => {
  assert.equal(daysUntil("2026-11-30", "2026-12-02"), 2);
  assert.equal(daysUntil("2026-11-30", "2026-11-30"), 0);
  assert.equal(daysUntil("2026-12-01", "2026-11-29"), -2);
});
test("only overdue (<=14d), today and next 3 days are reminded, most urgent first", () => {
  const items = buildReminders([row("far", "2026-12-20"), row("d3", "2026-12-03"), row("d4", "2026-12-04"), row("today", "2026-11-30"), row("od2", "2026-11-28"), row("od20", "2026-11-10")], "2026-11-30");
  assert.deepEqual(items.map((i) => [i.key, i.level]), [["project:od2", "overdue"], ["project:today", "today"], ["project:d3", "soon"]]);
});
test("texts", () => {
  assert.equal(reminderText({ kind: "project", days: 0 }), "Project deadline is today");
  assert.equal(reminderText({ kind: "phase", days: 1 }), "Phase deadline is tomorrow");
  assert.equal(reminderText({ kind: "phase", days: 3 }), "Phase deadline in 3 days");
  assert.equal(reminderText({ kind: "project", days: -1 }), "Project overdue by 1 day");
});
test("window", () => assert.deepEqual(deadlineWindow("2026-11-30"), { from: "2026-11-16", to: "2026-12-03" }));
test("dismissed only counts for the same day and survives junk", () => {
  assert.deepEqual([...parseDismissed(JSON.stringify({ day: "2026-11-30", keys: ["project:a", 5] }), "2026-11-30")], ["project:a"]);
  assert.equal(parseDismissed(JSON.stringify({ day: "2026-11-29", keys: ["x"] }), "2026-11-30").size, 0);
  assert.equal(parseDismissed("{not json", "2026-11-30").size, 0);
  assert.equal(parseDismissed(null, "2026-11-30").size, 0);
});

const todo = (id: string, date: string, title = id) => ({ id, title, due_date: date });

test("to-do summary counts overdue / today / tomorrow and ignores the rest", () => {
  const r = summarizeTodos([todo("a", "2026-11-28", "Old one"), todo("b", "2026-11-30"), todo("c", "2026-11-30"), todo("d", "2026-12-01"), todo("e", "2026-12-02"), todo("f", "2026-08-01")], "2026-11-30");
  assert.deepEqual(r && [r.overdue, r.today, r.tomorrow, r.level, r.headline], [1, 2, 1, "overdue", "Old one"]);
  assert.equal(todoReminderText(r!), "To-dos: 1 overdue · 2 due today · 1 due tomorrow");
});
test("to-do summary level follows the worst case, and is null when nothing qualifies", () => {
  assert.equal(summarizeTodos([todo("a", "2026-12-01")], "2026-11-30")?.level, "soon");
  assert.equal(summarizeTodos([todo("a", "2026-11-30")], "2026-11-30")?.level, "today");
  assert.equal(summarizeTodos([todo("a", "2026-12-05"), todo("b", "2026-01-01")], "2026-11-30"), null);
  assert.equal(summarizeTodos([], "2026-11-30"), null);
});
