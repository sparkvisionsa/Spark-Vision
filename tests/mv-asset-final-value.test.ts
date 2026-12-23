import assert from "node:assert/strict";
import test from "node:test";
import { assetFinalValue } from "../src/components/workspace/workspace-sections/machine-valuation/mv-asset-final-value";

test("asset final value: case table", () => {
  const cases: Array<[Parameters<typeof assetFinalValue>[0], ReturnType<typeof assetFinalValue>]> = [
    [{ opinion: 285000, quantity: 1 }, { unit: 285000, total: 285000 }],
    [{ opinion: 1500.75, quantity: 1 }, { unit: 1500, total: 1500 }],
    [{ opinion: 904.95, quantity: 2 }, { unit: 904, total: 1808 }],
    [{ opinion: 1005.5, quantity: 2, removeDecimals: false }, { unit: 1005.5, total: 2011 }],
    [{ opinion: 1000, quantity: 2.5 }, { unit: 1000, total: 2500 }],
    [{ opinion: 999.9999999999, quantity: 1 }, { unit: 1000, total: 1000 }],
    [{ opinion: 5000, quantity: null }, { unit: 5000, total: 5000 }],
    [{ opinion: 5000, quantity: 0 }, { unit: 5000, total: 0 }],
    [{ opinion: null, quantity: 3 }, null],
  ];
  for (const [input, expected] of cases) assert.deepEqual(assetFinalValue(input), expected, JSON.stringify(input));
});
