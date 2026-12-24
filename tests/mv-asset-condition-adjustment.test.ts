import assert from "node:assert/strict";
import test from "node:test";
import {
  assetConditionAdjustment,
  assetConditionScore,
} from "../src/components/workspace/workspace-sections/machine-valuation/mv-asset-condition-adjustment";

// قائمة «الحالة» الافتراضية من الأعلى للأقل، وأسماؤها في الواجهة الإنجليزية (‎asset-valuation-i18n-en.ts‎)
const AR = ["جديد", "ممتاز", "جيد جدًا", "جيد", "مقبول", "رديء", "خردة"];
const EN = ["New", "Excellent", "Very good", "Good", "Fair", "Poor", "Scrap"];

test("condition adjustment: every asset × comparable pair is (comparable − asset) × 10", () => {
  let pairs = 0;
  for (let a = 0; a < AR.length; a += 1) {
    for (let c = 0; c < AR.length; c += 1) {
      assert.equal(assetConditionAdjustment(AR[a], AR[c]), (c - a) * 10, `${AR[a]} ← ${AR[c]}`);
      assert.equal(assetConditionAdjustment(EN[a], EN[c]), (c - a) * 10, `${EN[a]} ← ${EN[c]}`);
      pairs += 1;
    }
  }
  assert.equal(pairs, 49);
});

test("condition adjustment: the owner's examples for a «جيد» asset", () => {
  const cases: Array<[string, number]> = [
    ["جيد", 0],
    ["جيد جدًا", -10],
    ["ممتاز", -20],
    ["جديد", -30],
    ["مقبول", 10],
    ["رديء", 20],
    ["خردة", 30],
  ];
  for (const [comparable, expected] of cases) assert.equal(assetConditionAdjustment("جيد", comparable), expected, comparable);
  // الأصل صار «ممتاز»: المقارن الممتاز 0
  assert.equal(assetConditionAdjustment("ممتاز", "ممتاز"), 0);
  assert.equal(Object.is(assetConditionAdjustment("جيد", "جيد"), 0), true, "zero, not -0");
});

test("condition adjustment: «أخرى», empty, custom and non-text conditions give no value", () => {
  const none: Array<[unknown, unknown]> = [
    ["جيد", "أخرى"],
    ["أخرى", "جيد"],
    ["Good", "Other"],
    ["", "جيد"],
    ["جيد", ""],
    ["   ", "جيد"],
    ["جيد", "حالة خاصة"],
    ["تحتاج صيانة", "ممتاز"],
    [null, "جيد"],
    ["جيد", undefined],
    [3, "جيد"],
  ];
  for (const [asset, comparable] of none) {
    assert.equal(assetConditionAdjustment(asset, comparable), null, `${String(asset)} ← ${String(comparable)}`);
  }
});

test("condition adjustment: spelling variants and synonyms match after normalization", () => {
  const same: Array<[string, string]> = [
    ["جيد جداً", "جيد جدًا"],
    ["جيد جدا", "جيد جدًا"],
    ["  جيد   جدًا ", "جيد جدًا"],
    ["جيدة جدا", "جيد جدًا"],
    ["ردئ", "رديء"],
    ["رديئ", "رديء"],
    ["ردىء", "رديء"],
    ["سيء", "رديء"],
    ["ضعيف", "رديء"],
    ["ضعيفة", "رديء"],
    ["جديدة", "جديد"],
    ["ممتازة", "ممتاز"],
    ["جيدة", "جيد"],
    ["مقبولة", "مقبول"],
    ["متوسط", "مقبول"],
    ["خرده", "خردة"],
    ["very-good", "جيد جدًا"],
    ["VeryGood", "جيد جدًا"],
    ["poor", "رديء"],
    ["acceptable", "مقبول"],
    ["scrape", "خردة"],
  ];
  for (const [variant, name] of same) {
    assert.notEqual(assetConditionScore(name), null, name);
    assert.equal(assetConditionScore(variant), assetConditionScore(name), `${variant} = ${name}`);
  }
  // عربي مقابل إنجليزي في الحساب نفسه
  assert.equal(assetConditionAdjustment("جيد", "Very good"), -10);
  assert.equal(assetConditionAdjustment("Good", "ضعيف"), 20);
});
