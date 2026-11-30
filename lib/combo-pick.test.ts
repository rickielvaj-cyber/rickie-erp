import test from "node:test";
import assert from "node:assert/strict";
import { exactOption, filterOptions, type ComboOption } from "./combo-pick";

const opts: ComboOption[] = [
  { id: "a", label: "PT WANXINDA INDONESIA — Phase 1 rollout" },
  { id: "b", label: "Edot — Migration", keywords: ["PT Edot Indonesia"] },
  { id: "c", label: "PT SEMARAK — UAT" },
];

test("empty query returns all, sorted", () => {
  assert.deepEqual(filterOptions(opts, "").map((o) => o.id), ["b", "c", "a"]);
});
test("words in any order match label or keywords", () => {
  assert.deepEqual(filterOptions(opts, "wanx rollout").map((o) => o.id), ["a"]);
  assert.deepEqual(filterOptions(opts, "indonesia edot").map((o) => o.id), ["b"]);
  assert.deepEqual(filterOptions(opts, "zzz"), []);
});
test("starts-with first", () => {
  assert.equal(filterOptions(opts, "pt")[0].id, "c");
});
test("exact label", () => {
  assert.equal(exactOption(opts, " edot  — migration ")?.id, "b");
  assert.equal(exactOption(opts, "edot"), null);
  assert.equal(exactOption(opts, ""), null);
});
