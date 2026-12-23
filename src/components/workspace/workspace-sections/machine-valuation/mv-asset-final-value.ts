/**
 * القيمة النهائية للأصل — دالة واحدة بنفس معادلة «رأي القيمة» و«تصدير إكسل» وحزمة «قيمة» على الخادم
 * (‎assetValue‎ في ‎taqeem-valuation.ts‎):
 *   الوحدة = ‎Math.trunc(الرأي)‎ عند «إزالة الكسر العشري» (الافتراضي)، وإلا الرأي مقرّبًا لهللتين.
 *   الإجمالي = الوحدة × الكمية (مقرّبًا لهللتين). الكمية الفارغة = 1.
 * بلا رأي (لا أسلوب، أو سوق بلا مقارن معتمد، أو تكلفة ناقصة) ← ‎null‎ وتُعرض «—».
 */
export interface AssetFinalValueInput {
  /** رأي قيمة الوحدة بعد التصفية (قبل إزالة الكسر). */
  opinion: number | null | undefined;
  quantity?: number | null;
  /** «إزالة الكسر العشري» — مفعّلة ما لم تُلغَ صراحة. */
  removeDecimals?: boolean;
}

export interface AssetFinalValue {
  unit: number;
  total: number;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

export function assetFinalValue({ opinion, quantity, removeDecimals = true }: AssetFinalValueInput): AssetFinalValue | null {
  if (opinion == null || !Number.isFinite(opinion)) return null;
  const qty = quantity != null && Number.isFinite(quantity) ? quantity : 1;
  const unit = removeDecimals ? Math.trunc(opinion + 1e-9) : r2(opinion);
  return { unit, total: r2(unit * qty) };
}

/**
 * القيمة النهائية كما هي مخزّنة ومرسلة لـ«قيمة»: بلا كسور إن كانت ريالًا كاملًا، وإلا هللتان
 * (1,500 ← «1,500»، 1,500.75 ← «1,500.75»، 1,500.5 ← «1,500.50»).
 */
export function finalValueFractionDigits(value: number): 0 | 2 {
  return Math.round(Math.abs(value) * 100) % 100 === 0 ? 0 : 2;
}

export function formatFinalValueAmount(
  value: number,
  locale = "en-US",
  options: Intl.NumberFormatOptions = {},
): string {
  const digits = finalValueFractionDigits(value);
  return new Intl.NumberFormat(locale, { ...options, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}
