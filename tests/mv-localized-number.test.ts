import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeArabicSearch,
  parseLocalizedNumber,
  parseStrictLocalizedNumber,
} from "../src/lib/normalize-arabic-search";

test("number parsing: case table", () => {
  const cases: Array<[unknown, number | null]> = [
    ["12٫5", 12.5],
    ["١٬٢٠٠", 1200],
    ["۱۲۳", 123],
    ["٢٠١٩", 2019],
    ["1,500.75", 1500.75],
    ["١٢٫٥", 12.5],
    [" 7 ", 7],
    [42, 42],
    ["", null],
    [null, null],
    ["abc", null],
  ];
  for (const [input, expected] of cases) assert.equal(parseLocalizedNumber(input), expected, String(input));
});

test("number parsing: strict reading for what is sent to the server", () => {
  assert.equal(parseStrictLocalizedNumber("٢٠١٩"), 2019);
  assert.equal(parseStrictLocalizedNumber("۲۰۱۹"), 2019);
  assert.equal(parseStrictLocalizedNumber("12٫5"), 12.5);
  assert.equal(parseStrictLocalizedNumber("2019 م"), null);
  assert.equal(parseStrictLocalizedNumber(""), null);
});

test("number parsing: search normalization is unchanged", () => {
  assert.equal(normalizeArabicSearch("أحمد ۱۲"), "احمد 12");
  assert.equal(normalizeArabicSearch("مدرسة"), "مدرسه");
});
