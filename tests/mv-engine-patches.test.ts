import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";

const root = path.resolve(__dirname, "..");
const scripts = path.join(root, "scripts", "asset-valuation");
const assets = path.join(root, "src", "components", "workspace", "workspace-sections", "machine-valuation", "asset-valuation");

test("engine and markup patch scripts: applied again change nothing, twice equals once", () => {
  const run = spawnSync(
    "python",
    ["-B", path.join(__dirname, "helpers", "engine_patches_check.py"), scripts,
      path.join(assets, "asset-valuation-engine.js"), path.join(assets, "asset-valuation-markup.ts")],
    { encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONDONTWRITEBYTECODE: "1" } },
  );
  assert.equal(run.status, 0, run.stderr || run.error?.message);
  type Report = { modules: string[]; same: string[]; refuses: string[]; changed: string[]; twiceDiffers: string[] };
  const result = JSON.parse(run.stdout) as Record<"engine" | "markup", Report>;
  assert.ok(result.engine.modules.includes("export_incomplete_patch"), "new Excel patch is hooked into build-engine.py");
  assert.ok(result.engine.modules.length >= 19, `engine patch scripts found: ${result.engine.modules.length}`);
  assert.ok(result.markup.modules.length >= 8, `markup patch scripts found: ${result.markup.modules.length}`);
  for (const kind of ["engine", "markup"] as const) {
    const r = result[kind];
    assert.deepEqual(r.changed, [], `${kind}: scripts that change an already patched file`);
    assert.deepEqual(r.twiceDiffers, [], `${kind}: scripts whose second run differs from the first`);
    assert.equal(r.same.length + r.refuses.length, r.modules.length);
  }
  // ترقيعات المراحل الأخيرة تعيد الملف كما هو (يمكن تشغيلها مباشرة على المحرك المولَّد)
  for (const name of ["localized_number_patch", "cost_warn_patch", "final_value_patch", "export_incomplete_patch", "comp_footer_patch", "comp_cond_patch",
    "method_view_patch", "comp_auto_patch", "comp_sync_patch", "done_dirty_patch"]) {
    assert.ok(result.engine.same.includes(name), `${name} is idempotent`);
  }
});
