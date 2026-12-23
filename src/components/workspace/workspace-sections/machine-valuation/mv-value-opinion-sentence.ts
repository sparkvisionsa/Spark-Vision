import { mvAr } from "./mv-i18n/locales/ar";
import { mvEn } from "./mv-i18n/locales/en";

/** ‎valuationBasis‎ يُحفظ بلغة الواجهة وقت الاختيار: التسمية الإنجليزية ← مقابلها العربي من ‎reportData.options.basis‎. */
const ARABIC_BASIS_BY_ENGLISH = new Map(
  (Object.keys(mvEn.reportData.options.basis) as (keyof typeof mvEn.reportData.options.basis)[]).map((key) => [
    mvEn.reportData.options.basis[key].trim().toLowerCase(),
    mvAr.reportData.options.basis[key],
  ]),
);

/** اسم أساس القيمة بالعربي للتقرير العربي (التسمية الإنجليزية المعروفة تتحوّل، وغيرها كما هو). */
export function arabicValuationBasis(valuationBasis: string | null | undefined): string {
  const basis = String(valuationBasis ?? "").trim();
  return ARABIC_BASIS_BY_ENGLISH.get(basis.toLowerCase()) ?? basis;
}

/**
 * فقرة «رأي القيمة» في التقرير: اسم أساس القيمة من «بيانات التقرير» (‎reportData.valuationBasis‎)،
 * و«لا غير» مرة واحدة فقط — التفقيط الآلي ينتهي أصلًا بـ «ريال سعودي لا غير».
 */
export function valueOpinionSentenceText(
  valuationBasis: string | null | undefined,
  finalValueDisplay: string,
  finalValueWords: string,
): string {
  const basis = arabicValuationBasis(valuationBasis);
  // بلا أساس: نفس الافتراضي في باقي التقرير («على أساس القيمة السوقية»)؛ «أخرى» ليست اسم أساس
  const basisLabel = !basis ? "القيمة السوقية" : /^(أخرى|other)$/i.test(basis) ? "القيمة" : basis;
  const words = finalValueWords.trim();
  const wordsText = !words ? "" : /لا\s*غير[\s.،]*$/.test(words) ? words : `${words} لا غير`;
  return `بعد الأخذ في الاعتبار جميع البيانات ذات الصلة والمبادئ المنصوص عليها، فإننا نرى أن رأي ${basisLabel} (${finalValueDisplay}) ${wordsText}`.trim();
}
