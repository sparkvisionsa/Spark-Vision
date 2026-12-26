import assert from "node:assert/strict";
import test from "node:test";
import {
  newValuationType,
  valuationCatalog,
  valuationCostDefaults,
} from "../src/components/workspace/workspace-sections/machine-valuation/asset-valuation/asset-valuation-defaults";
import {
  COST_DIFF_KEYS,
  SPEC_DIFF_KEYS,
  changesCountText,
  columnLibrary,
  columnsDiff,
  copyColumnsInto,
  moveAmongShown,
  reorderById,
} from "../src/components/workspace/workspace-sections/machine-valuation/mv-valuation-columns";

const ids = (list: Array<{ id: string }>) => list.map((c) => c.id).join(",");
const abcd = () => ["a", "b", "c", "d"].map((id) => ({ id }));

test("reorderById: before/after in both directions, same list untouched", () => {
  const list = abcd();
  assert.equal(ids(reorderById(list, "a", "c", "before")), "b,a,c,d");
  assert.equal(ids(reorderById(list, "a", "c", "after")), "b,c,a,d");
  assert.equal(ids(reorderById(list, "d", "b", "before")), "a,d,b,c");
  assert.equal(ids(reorderById(list, "d", "b", "after")), "a,b,d,c");
  assert.equal(ids(reorderById(list, "a", "d", "after")), "b,c,d,a");
  assert.equal(ids(reorderById(list, "d", "a", "before")), "d,a,b,c");
  assert.equal(ids(list), "a,b,c,d", "the input array is not mutated");
  assert.equal(reorderById(list, "b", "b", "after"), list, "dropping on itself changes nothing");
  assert.equal(reorderById(list, "x", "b", "after"), list, "unknown id changes nothing");
});

test("moveAmongShown: arrows move past the next shown neighbour, skipping filtered-out columns", () => {
  const list = abcd();
  // «b» مخفي من القائمة المعروضة (بحث أو فلتر خطوات)
  const shown = ["a", "c", "d"];
  assert.equal(ids(moveAmongShown(list, shown, "a", 1)), "b,c,a,d");
  assert.equal(ids(moveAmongShown(list, shown, "d", -1)), "a,b,d,c");
  assert.equal(moveAmongShown(list, shown, "a", -1), list, "first item cannot go up");
  assert.equal(moveAmongShown(list, shown, "d", 1), list, "last item cannot go down");
  assert.equal(moveAmongShown(list, shown, "b", 1), list, "an item that is not shown does not move");
});

test("columnsDiff: real defaults match themselves; each kind of change counts once", () => {
  const def = newValuationType("general").cols;
  assert.equal(columnsDiff(newValuationType("general").cols, def, SPEC_DIFF_KEYS), 0);

  const now = structuredClone(def);
  now.find((c) => c.id === "maker")!.label = "الصانع";
  assert.equal(columnsDiff(now, def, SPEC_DIFF_KEYS), 1, "rename");

  const loc = now.find((c) => c.id === "loc")!;
  loc.hidden = true;
  loc.label = "المكان";
  assert.equal(columnsDiff(now, def, SPEC_DIFF_KEYS), 2, "rename + hide on one column counts once");

  now.find((c) => c.id === "year")!.nok = !now.find((c) => c.id === "year")!.nok;
  assert.equal(columnsDiff(now, def, SPEC_DIFF_KEYS), 3, "comparison % toggle");

  // نقل عمود واحد إلى آخر القائمة = تغيير واحد، مهما تحرّكت مواضع الباقي
  const moved = reorderById(structuredClone(def), "maker", def[def.length - 1]!.id, "after");
  assert.equal(columnsDiff(moved, def, SPEC_DIFF_KEYS), 1, "one move");

  const added = [...structuredClone(def), { ...def[1]!, id: "x1", label: "جديد" }];
  assert.equal(columnsDiff(added, def, SPEC_DIFF_KEYS), 1, "one added column");
  const removed = structuredClone(def).filter((c) => c.id !== "loc");
  assert.equal(columnsDiff(removed, def, SPEC_DIFF_KEYS), 1, "one removed column");

  // غياب الحقل = false: لا يُحسب تغييرًا
  const sparse = structuredClone(def).map((c) => {
    const copy = { ...c };
    if (!copy.mch) delete copy.mch;
    return copy;
  });
  assert.equal(columnsDiff(sparse, def, SPEC_DIFF_KEYS), 0, "missing flag equals false");
});

test("columnsDiff: cost columns compare name, visibility and order only", () => {
  const def = valuationCostDefaults();
  const now = valuationCostDefaults();
  assert.equal(columnsDiff(now, def, COST_DIFF_KEYS), 0);
  now.find((c) => !c.lock)!.hidden = true;
  now.push({ id: "u1", label: "ملاحظة", t: "txt", custom: true, hidden: false });
  assert.equal(columnsDiff(now, def, COST_DIFF_KEYS), 2);
});

test("changesCountText: Arabic number forms", () => {
  assert.equal(changesCountText(1), "تغيير واحد");
  assert.equal(changesCountText(2), "تغييران");
  assert.equal(changesCountText(3), "3 تغييرات");
  assert.equal(changesCountText(10), "10 تغييرات");
  assert.equal(changesCountText(11), "11 تغييرًا");
});

test("columnLibrary: same source as «إضافة عمود جاهز» — trash, visible category list, catalog; no used or repeated column", () => {
  const catalog = valuationCatalog();
  const type = newValuationType("general");
  const inUse = new Set(type.cols.map((c) => c.id));
  const lib = columnLibrary(type, catalog);
  assert.ok(lib.length > 0);
  assert.ok(lib.every((c) => !inUse.has(c.id)), "no column already in the category");
  assert.equal(new Set(lib.map((c) => c.id)).size, lib.length, "no duplicates");

  // عمود محذوف يرجع للمكتبة أولًا باسمه الحالي
  const [gone] = type.cols.splice(type.cols.findIndex((c) => c.id === "loc"), 1);
  type.trash.push({ ...gone!, label: "الموقع الحالي" });
  // عمود مخفي في قائمة الفئة لا يظهر من القائمة، والعمود الخاص الظاهر يظهر
  type.cat.push({ id: "own", label: "عمود خاص", hidden: false });
  type.cat.find((c) => c.id === "weight")!.hidden = true;
  const lib2 = columnLibrary(type, catalog);
  assert.deepEqual(lib2[0], { id: "loc", label: "الموقع الحالي" });
  assert.ok(lib2.some((c) => c.id === "own"));
  assert.equal(lib2.filter((c) => c.id === "loc").length, 1);
  // ‎weight‎ موجود في الكتالوج أيضًا، فيبقى متاحًا من هناك (نفس السلوك الحالي)
  assert.equal(lib2.filter((c) => c.id === "weight").length, catalog.some((c) => c.id === "weight") ? 1 : 0);
});

test("copyColumnsInto: replaces the columns with a deep copy of the source's, settings included", () => {
  const source = newValuationType("car", "cars", "سيارات");
  source.cols.find((c) => c.id === "vin")!.label = "رقم الهيكل (VIN)";
  source.cols.find((c) => c.id === "color")!.hidden = true;
  source.cols.push({ id: "custom1", label: "عمود خاص", kl: null, base: false, hidden: false, nok: true, mch: false });

  const target = newValuationType("general", "gen", "عام");
  target.trash.push({ ...target.cols.find((c) => c.id === "loc")!, id: "vin" });
  const before = structuredClone(target);

  const out = copyColumnsInto(target, source);
  assert.deepEqual(out.cols, source.cols, "same columns, order and settings");
  assert.notEqual(out.cols, source.cols);
  out.cols[0]!.label = "تغيير";
  assert.notEqual(source.cols[0]!.label, "تغيير", "a copy, not shared objects");

  assert.equal(out.id, "gen");
  assert.equal(out.name, "عام");
  assert.equal(out.tpl, "general");
  for (const c of source.cols) assert.ok(out.cat.some((x) => x.id === c.id), `category list has ${c.id}`);
  assert.ok(out.cat.find((x) => x.id === "custom1"));
  assert.ok(!out.trash.some((c) => c.id === "vin"), "a column now in use leaves the trash");
  assert.deepEqual(target, before, "the target is not mutated");
});
