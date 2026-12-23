import {
  ARABIC_RIYAL_WORDS_TOOL_MAX,
  riyalWordsFromParts,
} from "../components/workspace/workspace-sections/machine-valuation/mv-arabic-number-words";

export function sanitizeSaudiRiyalAmount(input: string): string {
  const normalized = input
    .replace(/[٠-٩]/g, (value) => String(value.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (value) => String(value.charCodeAt(0) - 1776))
    .replace(/٫/g, ".");
  let whole = "";
  let fraction = "";
  let hasDecimal = false;
  for (const character of normalized) {
    if (/\d/.test(character)) {
      if (hasDecimal) fraction += character;
      else whole += character;
    } else if (character === "." && whole && !hasDecimal) {
      hasDecimal = true;
    }
  }
  const safeWhole = whole.slice(0, 15);
  const safeFraction = fraction.slice(0, 2);
  if (!safeWhole) return "";
  return hasDecimal ? `${safeWhole}.${safeFraction}` : safeWhole;
}

/**
 * أداة «المبلغ بالحروف»: حتى 15 رقمًا (التريليون) كما يسمح الحقل، والهللات بالحروف.
 * صياغة «ريال» و«هللة» نفس دالة التقرير وحزمة «قيمة» (‎riyalWordsFromParts‎).
 * الريالات والهللات تُقرأ من النص نفسه (لا من رقم عشري) حتى لا يضيع شيء في المبالغ الكبيرة.
 */
export function saudiRiyalWords(input: string | number): string {
  const normalized = String(input)
    .replace(/[٠-٩]/g, (v) => String(v.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (v) => String(v.charCodeAt(0) - 1776))
    .replace(/[,\s٬]/g, "")
    .replace("٫", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return "";
  const [wholeRaw, fractionRaw = ""] = normalized.split(".");
  const whole = Number(wholeRaw);
  if (!Number.isSafeInteger(whole) || whole > ARABIC_RIYAL_WORDS_TOOL_MAX) return "";
  const fraction = fractionRaw ? Number(fractionRaw.padEnd(2, "0")) : 0;
  return riyalWordsFromParts(whole, fraction);
}
