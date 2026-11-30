import test from "node:test";
import assert from "node:assert/strict";
import { defaultCollapsedFor, isPhaseCollapsed, parseCollapseState, withAll, withPhase } from "./project-ui";
import { parseInlineTodo } from "./todo-inline";

test("done phases start collapsed, others open; the user's choice always wins", () => {
  assert.equal(defaultCollapsedFor("done"), true);
  for (const s of ["not_started", "in_progress", "blocked", ""]) assert.equal(defaultCollapsedFor(s), false);
  assert.equal(isPhaseCollapsed({}, "a", true), true);
  assert.equal(isPhaseCollapsed({}, "a", false), false);
  assert.equal(isPhaseCollapsed({ a: false }, "a", true), false); // user opened a done phase
  assert.equal(isPhaseCollapsed({ a: true }, "a", false), true); // user collapsed an open phase
});

test("collapse state: set one, set all, and a hostile or broken stored value is ignored", () => {
  assert.deepEqual(withPhase({ a: true }, "b", false), { a: true, b: false });
  assert.deepEqual(withAll(["a", "b"], true), { a: true, b: true });
  assert.deepEqual(withAll([], true), {});
  assert.deepEqual(parseCollapseState('{"a":true,"b":false}'), { a: true, b: false });
  for (const bad of [null, "", "x", "[]", "1", '"s"', "null"]) assert.deepEqual(parseCollapseState(bad), {}, String(bad));
  assert.deepEqual(parseCollapseState('{"a":"yes","b":1,"c":true}'), { c: true }); // only booleans survive
  assert.deepEqual(parseCollapseState(JSON.stringify({ ["k".repeat(100)]: true, ok: true })), { ok: true });
  assert.equal(Object.keys(parseCollapseState(JSON.stringify(Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`p${i}`, true]))))).length, 200);
});

const PH = new Set(["11111111-1111-4111-8111-111111111111"]);
const base = { title: "  Collect data  ", priority: "high", phase_id: "11111111-1111-4111-8111-111111111111", due_date: "2026-12-04" };

test("inline to-do edit accepts a valid patch and trims the title", () => {
  const r = parseInlineTodo(base, { phaseIds: PH, calendarLinked: false });
  assert.ok(r.ok);
  assert.deepEqual(r.value, { title: "Collect data", priority: "high", phase_id: "11111111-1111-4111-8111-111111111111", due_date: "2026-12-04" });
  const none = parseInlineTodo({ ...base, phase_id: "", due_date: "" }, { phaseIds: PH, calendarLinked: false });
  assert.ok(none.ok && none.value.phase_id === null && none.value.due_date === null); // moving out of a phase / clearing the date
});

test("inline to-do edit rejects bad input with a readable message", () => {
  const ctx = { phaseIds: PH, calendarLinked: false };
  const err = (raw: unknown) => {
    const r = parseInlineTodo(raw, ctx);
    assert.equal(r.ok, false);
    return r.ok ? "" : r.error;
  };
  assert.match(err(null), /Invalid/);
  assert.match(err({ ...base, title: "   " }), /title/);
  assert.match(err({ ...base, title: "x".repeat(501) }), /too long/);
  assert.match(err({ ...base, priority: "urgent" }), /priority/);
  assert.match(err({ ...base, phase_id: "22222222-2222-4222-8222-222222222222" }), /phase/);
  for (const d of ["2026-13-01", "2026-02-30", "04/12/2026", "tomorrow", "2026-1-1"]) assert.match(err({ ...base, due_date: d }), /valid date/, d);
});

test("a to-do linked to a calendar block keeps its date: the date is ignored and left unchanged", () => {
  const r = parseInlineTodo({ ...base, due_date: "2031-01-01" }, { phaseIds: PH, calendarLinked: true });
  assert.ok(r.ok);
  assert.equal("due_date" in r.value, false);
  assert.equal(r.value.title, "Collect data");
});
