import assert from "node:assert/strict";
import test from "node:test";
import { valuationDefaults } from "../src/components/workspace/workspace-sections/machine-valuation/asset-valuation/asset-valuation-defaults";
import { lookOf } from "../src/components/workspace/workspace-sections/machine-valuation/mv-valuation-settings-api";
import {
  LOOK_TABLES,
  activePreset,
  applyPreset,
  applyToAll,
  colwName,
  lookChanges,
  lookMetrics,
  lookPreview,
  resetTable,
  tableLook,
  withTableLook,
} from "../src/components/workspace/workspace-sections/machine-valuation/mv-valuation-look";

/** شكل محفوظ قبل هذه المرحلة (بلا ارتفاع الصفوف ولا خيارات المقارنات). */
const OLD = { spt: { z: 0.9, two: true }, mcz: 0.8, csz: 1.2, fits: { sp: false, mc: true, cs: false }, colw: { sp: { maker: 180 }, mc: {}, cs: {} } };

test("lookOf: saved look without the new keys = current page look", () => {
  const l = lookOf(OLD);
  assert.deepEqual(l.rows, { sp: "n", mc: "n", cs: "n" });
  assert.deepEqual(l.mct, { two: false, zebra: false, pin: false });
  assert.deepEqual(l.spt, { z: 0.9, two: true });
  assert.equal(l.mcz, 0.8);
  assert.deepEqual(l.fits, { sp: false, mc: true, cs: false });
  assert.deepEqual(l.colw!.sp, { maker: 180 });
  // لا شيء محفوظ: كل الجداول 100%، بلا ملاءمة، صفوف «عادي»، والتلوين والتثبيت متوقفان
  const empty = lookOf(undefined);
  assert.deepEqual(empty, {
    spt: { z: 1, two: false }, mcz: 1, csz: 1, fits: { sp: false, mc: false, cs: false }, colw: { sp: {}, mc: {}, cs: {} },
    rows: { sp: "n", mc: "n", cs: "n" }, mct: { two: false, zebra: false, pin: false },
  });
});

test("lookOf: bad values are clamped or ignored", () => {
  const l = lookOf({
    spt: { z: 9 }, mcz: 0.1, csz: "1.2", fits: [true], colw: { sp: { a: -5, b: "x", c: 120.6 }, mc: [1] },
    rows: { sp: "huge", mc: "c", cs: 3 }, mct: { two: "yes", zebra: 1, pin: true },
  });
  assert.equal(l.spt!.z, 1.4);
  assert.equal(l.mcz, 0.4);
  assert.equal(l.csz, 1);
  assert.deepEqual(l.fits, { sp: false, mc: false, cs: false });
  assert.deepEqual(l.colw, { sp: { c: 121 }, mc: {}, cs: {} });
  assert.deepEqual(l.rows, { sp: "n", mc: "c", cs: "n" });
  assert.deepEqual(l.mct, { two: false, zebra: false, pin: true });
  assert.deepEqual(lookOf({ rows: ["c"], mct: [true] }).rows, { sp: "n", mc: "n", cs: "n" });
});

test("tableLook / withTableLook: each table writes to its own keys", () => {
  let l = withTableLook(undefined, "mc", { zoom: 0.83, rows: "r", two: true, zebra: true, pin: true, fit: true });
  assert.equal(l.mcz, 0.83);
  assert.deepEqual(l.mct, { two: true, zebra: true, pin: true });
  assert.equal(l.fits!.mc, true);
  assert.equal(l.rows!.mc, "r");
  l = withTableLook(l, "sp", { zoom: 3, two: true, zebra: true });
  assert.equal(l.spt!.z, 1.4, "zoom is clamped to 140%");
  assert.equal(l.spt!.two, true);
  assert.equal(tableLook(l, "sp").zebra, false, "asset table has no zebra");
  assert.equal(tableLook(l, "cs").two, false);
  assert.deepEqual(tableLook(l, "mc"), { zoom: 0.83, fit: true, rows: "r", two: true, zebra: true, pin: true, colw: {} });
});

test("presets apply to all three tables, keep column widths, and are recognised", () => {
  const dense = applyPreset(OLD, "dense");
  for (const t of LOOK_TABLES) {
    const v = tableLook(dense, t);
    assert.equal(v.zoom, 0.85, t);
    assert.equal(v.rows, "c", t);
    assert.equal(v.fit, false, `${t}: «مضغوط» بلا ملاءمة`);
  }
  assert.equal(dense.mct!.two, true, "two-line headers where they work");
  assert.equal(dense.spt!.two, true, "asset two-line value is kept as saved");
  assert.deepEqual(dense.colw!.sp, { maker: 180 });
  assert.equal(activePreset(dense), "dense");

  const comfy = applyPreset(undefined, "comfy");
  assert.deepEqual([comfy.spt!.z, comfy.mcz, comfy.csz], [1.1, 1.1, 1.1]);
  assert.deepEqual(comfy.rows, { sp: "r", mc: "r", cs: "r" });
  assert.deepEqual(comfy.fits, { sp: false, mc: false, cs: false });
  assert.equal(activePreset(comfy), "comfy");

  assert.deepEqual(applyPreset(dense, "balanced"), { ...lookOf(OLD), spt: { z: 1, two: true }, mcz: 1, csz: 1, fits: { sp: false, mc: false, cs: false } });
  assert.equal(activePreset(undefined), "balanced", "no saved look = «متوازن»");
  assert.equal(activePreset(withTableLook(undefined, "cs", { zoom: 0.9 })), null);
});

test("«طبّق هذا الشكل على كل الجداول» copies everything except column widths", () => {
  let l = withTableLook(OLD, "mc", { zoom: 0.7, fit: true, rows: "c", two: true, zebra: true, pin: true, colw: { price: 90 } });
  l = applyToAll(l, "mc");
  for (const t of ["sp", "cs"] as const) {
    const v = tableLook(l, t);
    assert.deepEqual([v.zoom, v.fit, v.rows], [0.7, true, "c"], t);
  }
  assert.deepEqual(l.colw, { sp: { maker: 180 }, mc: { price: 90 }, cs: {} });
  assert.equal(l.spt!.two, true, "asset two-line stays as saved (not supported in the new tab)");

  const fromSp = applyToAll(withTableLook(l, "sp", { zoom: 1.2, rows: "r", fit: false }), "sp");
  assert.deepEqual(tableLook(fromSp, "mc"), { zoom: 1.2, fit: false, rows: "r", two: true, zebra: true, pin: true, colw: { price: 90 } });
});

test("«الشكل الافتراضي» resets only the selected table, widths included", () => {
  const l = withTableLook(withTableLook(OLD, "mc", { rows: "r", zebra: true, pin: true, two: true, colw: { n: 40 } }), "cs", { rows: "c" });
  const r = resetTable(l, "mc");
  assert.deepEqual(tableLook(r, "mc"), { zoom: 1, fit: false, rows: "n", two: false, zebra: false, pin: false, colw: {} });
  assert.equal(tableLook(r, "cs").rows, "c");
  assert.equal(tableLook(r, "sp").zoom, 0.9);
  assert.deepEqual(r.colw!.sp, { maker: 180 });
  const sp = resetTable(OLD, "sp");
  assert.deepEqual(sp.spt, { z: 1, two: false });
  assert.deepEqual(sp.colw!.sp, {});
});

test("lookChanges counts each changed value; old saved look vs normalised = 0", () => {
  assert.equal(lookChanges(lookOf(OLD), OLD), 0);
  assert.equal(lookChanges(withTableLook(OLD, "mc", { zebra: true }), OLD), 1);
  assert.equal(lookChanges(withTableLook(OLD, "mc", { zebra: true, pin: true, rows: "c" }), OLD), 3);
  assert.equal(lookChanges(withTableLook(OLD, "sp", { colw: { maker: 180, model: 140 } }), OLD), 1);
  // 3 أحجام + 3 ارتفاعات صفوف + إطفاء ملاءمة المقارنات (كانت مفعّلة) + عناوين المقارنات
  assert.equal(lookChanges(applyPreset(OLD, "dense"), OLD), 8);
});

test("preview columns follow the user's visible columns and names", () => {
  const s = valuationDefaults();
  const type = s.TYPES[0]!;
  const sp = lookPreview(s, type, "sp");
  const visible = type.cols.filter((c) => !c.mco && !c.hidden);
  assert.deepEqual(sp.cols.slice(0, visible.length).map((c) => c.label), visible.map((c) => c.label));
  assert.equal(sp.rows.length, 1);
  assert.equal(sp.rows[0]!.cells.length, sp.cols.length);

  const mc = lookPreview(s, type, "mc");
  assert.equal(mc.rows.length, 5, "subject row + 4 comparables");
  assert.equal(mc.rows[0]!.kind, "subj");
  assert.ok(mc.rows.every((r) => r.cells.length === mc.cols.length));
  const withDesc = lookPreview({ ...s, MCO: { ...s.MCO, hd: false } }, type, "mc");
  assert.ok(withDesc.cols.find((c) => c.key === "desc")?.pin);

  const custom = lookPreview({ ...s, UI: withTableLook(s.UI, "cs", { colw: { rcn: 222 } }) }, type, "cs");
  assert.deepEqual(custom.cols.find((c) => c.key === "rcn"), { key: "rcn", label: s.CCOLS.find((c) => c.id === "rcn")!.label, width: 222, custom: true });
  assert.equal(colwName(s, [], "sp", "nope-id"), "nope-id", "unknown width key shows the key itself");
});

test("lookMetrics: fit overrides zoom like the page, rows on screen", () => {
  const widths = [200, 200, 200, 200, 200];
  const plain = lookMetrics(widths, { zoom: 1, fit: false, rows: "n" }, "sp", "1440");
  assert.deepEqual([plain.visible, plain.total, plain.zoom], [3, 5, 1]);
  const fit = lookMetrics(widths, { zoom: 1.3, fit: true, rows: "n" }, "sp", "1440");
  assert.equal(fit.zoom, 0.73);
  assert.equal(fit.visible, 5);
  const floor = lookMetrics(Array(20).fill(200), { zoom: 1, fit: true, rows: "n" }, "sp", "1280");
  assert.equal(floor.zoom, 0.4);
  assert.equal(floor.fitFloor, true);
  const mc = lookMetrics(widths, { zoom: 1, fit: false, rows: "c" }, "mc", "1920");
  assert.equal(mc.rowsOnScreen, Math.floor((405 - 49.2) / 23));
});
