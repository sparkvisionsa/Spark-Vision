import assert from "node:assert/strict";
import test from "node:test";
import { saudiRiyalWords } from "../src/lib/saudi-riyal-words";
import {
  arabicRiyalWordsOverLimit,
  numberToArabicRiyalWords,
} from "../src/components/workspace/workspace-sections/machine-valuation/mv-arabic-number-words";

const CASES: Array<[number, string]> = [
  [1, "ريال سعودي واحد لا غير"],
  [2, "ريالان سعوديان لا غير"],
  // قرار صاحب المنتج: 11–99 (ومعها المئات) قبل «ريال» مباشرة مفرد مضاف
  [98000, "ثمانية وتسعون ألف ريال سعودي لا غير"],
  [125000, "مائة وخمسة وعشرون ألف ريال سعودي لا غير"],
  [11000000, "أحد عشر مليون ريال سعودي لا غير"],
  [11000000000, "أحد عشر مليار ريال سعودي لا غير"],
  [98000.5, "ثمانية وتسعون ألف ريال سعودي وخمسون هللة لا غير"],
  [125750, "مائة وخمسة وعشرون ألفًا وسبعمائة وخمسون ريالًا سعوديًا لا غير"],
  [3000, "ثلاثة آلاف ريال سعودي لا غير"],
  [11000, "أحد عشر ألف ريال سعودي لا غير"],
  [103000, "مائة وثلاثة آلاف ريال سعودي لا غير"],
  [200000, "مائتا ألف ريال سعودي لا غير"],
  [5, "خمسة ريالات سعودية لا غير"],
  [15, "خمسة عشر ريالًا سعوديًا لا غير"],
  [1000, "ألف ريال سعودي لا غير"],
  [766458, "سبعمائة وستة وستون ألفًا وأربعمائة وثمانية وخمسون ريالًا سعوديًا لا غير"],
  [1500.75, "ألف وخمسمائة ريال سعودي وخمس وسبعون هللة لا غير"],
  [0.01, "هللة واحدة لا غير"],
  [0.02, "هللتان لا غير"],
  [0.05, "خمس هللات لا غير"],
  [0.1, "عشر هللات لا غير"],
  [0.12, "اثنتا عشرة هللة لا غير"],
  [0.21, "إحدى وعشرون هللة لا غير"],
  [0.5, "خمسون هللة لا غير"],
  [1.11, "ريال سعودي واحد وإحدى عشرة هللة لا غير"],
  [2.02, "ريالان سعوديان وهللتان لا غير"],
  [2000, "ألفا ريال سعودي لا غير"],
  [2500, "ألفان وخمسمائة ريال سعودي لا غير"],
  [2000.5, "ألفا ريال سعودي وخمسون هللة لا غير"],
  [2000000, "مليونا ريال سعودي لا غير"],
  [2002000, "مليونان وألفا ريال سعودي لا غير"],
  [1000000, "مليون ريال سعودي لا غير"],
  [1000000000000, ""],
];

test("number words: case table", () => {
  for (const [value, words] of CASES) assert.equal(numberToArabicRiyalWords(value), words, String(value));
});

test("number words: over the limit gives no partial text", () => {
  assert.equal(arabicRiyalWordsOverLimit(1000000000000), true);
  assert.equal(arabicRiyalWordsOverLimit(999999999999.99), false);
  assert.equal(numberToArabicRiyalWords(1234567890123), "");
});

test("number words: the helper tool copy writes the same text", () => {
  // تحت حد التقرير: نفس النص حرفيًا (فوقه الأداة تكتب حتى التريليون)
  for (const [value, words] of CASES) if (words) assert.equal(saudiRiyalWords(String(value)), words, String(value));
  assert.equal(saudiRiyalWords("١٬٥٠٠٫٧٥"), "ألف وخمسمائة ريال سعودي وخمس وسبعون هللة لا غير");
  assert.equal(saudiRiyalWords("٠٫٥"), "خمسون هللة لا غير");
  assert.equal(saudiRiyalWords("0"), "صفر ريال سعودي لا غير");
  assert.equal(saudiRiyalWords("abc"), "");
});

test("number words: the helper tool accepts up to 15 digits (trillions)", () => {
  assert.equal(saudiRiyalWords("1000000000000"), "تريليون ريال سعودي لا غير");
  assert.equal(saudiRiyalWords("2000000000000"), "تريليونا ريال سعودي لا غير");
  assert.equal(saudiRiyalWords("5000000000000"), "خمسة تريليونات ريال سعودي لا غير");
  assert.equal(
    saudiRiyalWords("999999999999999.99"),
    "تسعمائة وتسعة وتسعون تريليونًا وتسعمائة وتسعة وتسعون مليارًا وتسعمائة وتسعة وتسعون مليونًا" +
      " وتسعمائة وتسعة وتسعون ألفًا وتسعمائة وتسعة وتسعون ريالًا سعوديًا وتسع وتسعون هللة لا غير",
  );
  assert.equal(saudiRiyalWords("1234567890123.05"), "تريليون ومائتان وأربعة وثلاثون مليارًا وخمسمائة وسبعة وستون مليونًا وثمانمائة وتسعون ألفًا ومائة وثلاثة وعشرون ريالًا سعوديًا وخمس هللات لا غير");
  assert.equal(saudiRiyalWords("1000000000000000"), "");
});
