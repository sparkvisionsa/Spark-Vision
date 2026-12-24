import assert from "node:assert/strict";
import test from "node:test";
import { planCompSync, type CompSyncRow } from "../src/components/workspace/workspace-sections/machine-valuation/mv-asset-comp-sync";

const rows: CompSyncRow[] = [
  { id: "a", values: { model: "X5", brand: "BMW", cond: "جيد" } },
  { id: "b", values: { model: "X6", brand: "BMW", cond: "جيد" } }, // الموديل عُدّل يدويًا
  { id: "c", values: { model: " X5 ", cond: "ممتاز" } }, // مسافات طرفية، والعلامة فارغة
];

test("comp sync: cells equal to the snapshot take the asset's new value, hand-edited cells stay", () => {
  const plan = planCompSync({ model: "X5", brand: "BMW", cond: "جيد" }, { model: "X7", brand: "BMW", cond: "مقبول" }, rows);
  assert.deepEqual(plan.changes, [
    { row: "a", field: "model", from: "X5", to: "X7" },
    { row: "c", field: "model", from: "X5", to: "X7" },
    { row: "a", field: "cond", from: "جيد", to: "مقبول" },
    { row: "b", field: "cond", from: "جيد", to: "مقبول" },
  ]);
  assert.deepEqual(plan.fields, ["model", "cond"]);
  assert.deepEqual(plan.base, { model: "X7", brand: "BMW", cond: "مقبول" });
});

test("comp sync: no snapshot (old projects) = snapshot of the current values, no comparable changes", () => {
  for (const base of [undefined, null, [] as unknown as Record<string, unknown>, "x" as unknown as Record<string, unknown>]) {
    const plan = planCompSync(base, { model: " X7 ", cond: "جيد" }, rows);
    assert.deepEqual(plan.changes, []);
    assert.deepEqual(plan.fields, []);
    assert.deepEqual(plan.base, { model: "X7", cond: "جيد" });
  }
});

test("comp sync: unchanged asset = no change (trimmed compare), and opening twice changes nothing", () => {
  const base = { model: "X5", brand: "BMW", cond: "جيد" };
  const plan = planCompSync(base, { model: " X5", brand: "BMW ", cond: "جيد" }, rows);
  assert.deepEqual(plan.changes, []);
  assert.deepEqual(plan.fields, []);
  assert.deepEqual(plan.base, base);
  assert.deepEqual(planCompSync(plan.base, { model: "X5", brand: "BMW", cond: "جيد" }, rows).changes, []);
});

test("comp sync: a shared cell missing from the snapshot joins it without touching comparables", () => {
  const plan = planCompSync({ model: "X5" }, { model: "X5", year: "2020" }, [{ id: "a", values: {} }]);
  assert.deepEqual(plan.changes, []);
  assert.deepEqual(plan.fields, []);
  assert.deepEqual(plan.base, { model: "X5", year: "2020" });
});

test("comp sync: snapshot cells no longer shared are kept; empty is a value like any other", () => {
  const plan = planCompSync({ model: "", color: "أبيض" }, { model: "X5" }, rows.concat([{ id: "d", values: { model: undefined } }]));
  assert.deepEqual(plan.changes, [{ row: "d", field: "model", from: "", to: "X5" }]);
  assert.deepEqual(plan.base, { model: "X5", color: "أبيض" });
  // الأصل فُرّغت قيمته: المقارنات المساوية للقطة تُفرَّغ
  const cleared = planCompSync({ brand: "BMW" }, { brand: "" }, rows);
  assert.deepEqual(cleared.changes.map((c) => [c.row, c.to]), [["a", ""], ["b", ""]]);
});
