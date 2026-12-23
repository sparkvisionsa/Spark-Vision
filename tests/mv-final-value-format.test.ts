import assert from "node:assert/strict";
import test from "node:test";
import { formatFinalValueAmount } from "../src/components/workspace/workspace-sections/machine-valuation/mv-asset-final-value";

test("final value display: the stored number exactly (no rounding, no truncation)", () => {
  const cases: Array<[number, string]> = [
    [1500, "1,500"],
    [1500.75, "1,500.75"],
    [1500.5, "1,500.50"],
    [285000, "285,000"],
  ];
  for (const [value, text] of cases) assert.equal(formatFinalValueAmount(value), text, String(value));
});
