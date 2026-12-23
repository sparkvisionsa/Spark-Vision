/**
 * توحيد النص العربي للبحث (يُطبَّق على كلمة البحث وعلى النص المبحوث فيه معًا):
 *  - أ / إ / آ / ٱ ← ا
 *  - ة ← ه
 *  - ى ← ي
 *  - حذف التشكيل والتطويل (ـ)
 *  - الأرقام العربية (٠-٩) والفارسية (۰-۹) ← لاتينية
 *  - حروف صغيرة للنص اللاتيني
 * للمقارنة فقط: لا يُحفظ ولا يُعرض.
 */
export function normalizeArabicSearch(value: string | null | undefined): string {
  return String(value ?? "")
    // التشكيل فقط (‎U+064B–U+065F‎ و‎U+0670‎ وعلامات القرآن): المدى القديم ‎U+064B–U+0670‎ كان يشمل
    // الأرقام العربية (‎U+0660–U+0669‎) فتُمسح بدل أن تُحوَّل
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/ـ/g, "")
    .replace(/[آأإٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩۰-۹]/g, latinDigit)
    .toLocaleLowerCase()
    .trim();
}

/** جدول الأرقام الوحيد: العربية (٠-٩) والفارسية (۰-۹) ← لاتينية. */
function latinDigit(digit: string): string {
  const code = digit.charCodeAt(0);
  return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
}

/** الأرقام العربية والفارسية ← لاتينية، دون أي تغيير آخر في النص. */
export function normalizeDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, latinDigit);
}

/**
 * نص رقم مكتوب بأي لوحة مفاتيح ← صيغة لاتينية: «١٢٫٥» ← «12.5»، «١٬٢٠٠» ← «1200».
 * «٫» فاصلة عشرية، و«٬» و«,» والمسافات فواصل آلاف تُحذف.
 */
export function normalizeLocalizedNumberText(value: unknown): string {
  return normalizeDigits(String(value ?? ""))
    .replace(/٫/g, ".")
    .replace(/[,٬\s]/g, "");
}

/**
 * قراءة متسامحة كما في صفحة «تقييم الأصول» (‎parseFloat‎): يُقرأ الرقم في أول النص ويُهمل ما بعده.
 * يرجع ‎null‎ إن لم يوجد رقم.
 */
export function parseLocalizedNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const parsed = parseFloat(normalizeLocalizedNumberText(value));
  return Number.isFinite(parsed) ? parsed : null;
}

/** قراءة صارمة لما يُرسل للخادم: النص كله رقم («٢٠١٩» ← 2019)، وإلا ‎null‎. */
export function parseStrictLocalizedNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = normalizeLocalizedNumberText(value);
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}
