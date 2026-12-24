/**
 * نسبة الحالة في جدول المقارنات بأسلوب السوق (صفحة «تقييم الأصول»): تُكتب في خانة % لعمود «الحالة».
 *
 * درجات ثابتة من الأعلى للأقل: جديد 0، ممتاز 1، جيد جدًا 2، جيد 3، مقبول 4، رديء 5، خردة 6.
 * النسبة = (درجة المقارن − درجة الأصل) × 10: المقارن الأعلى حالة بالسالب والأقل بالموجب.
 * مثال: الأصل «جيد» ← المقارن «جيد جدًا» ‎-10‎، «ممتاز» ‎-20‎، «مقبول» ‎+10‎.
 *
 * المطابقة بالاسم بعد التطبيع ومرادفات ‎mv-asset-condition.ts‎ (عربي أو إنجليزي، فتعمل في الواجهة الإنجليزية
 * بأسماء ‎Good‎ و‎Very good‎…)، و«ضعيف» = رديء. لا نسبة (‎null‎) لحالة فارغة أو «أخرى» أو مضافة من المستخدم.
 */
import { assetConditionKey, type AssetConditionKey } from "./mv-asset-condition";

export const ASSET_CONDITION_SCORE: Readonly<Record<AssetConditionKey, number>> = {
  new: 0,
  excellent: 1,
  veryGood: 2,
  good: 3,
  acceptable: 4,
  poor: 5,
  scrape: 6,
};

/** «ضعيف» = رديء (خاص بهذا الحساب، فلا يتغيّر توحيد الحالات في بقية الصفحات). */
function isWeak(value: string): boolean {
  const c = value.trim().replace(/[ً-ٰـ]/g, "").replace(/\s+/g, "");
  return c === "ضعيف" || c === "ضعيفة" || c === "ضعيفه";
}

/** درجة الحالة، أو ‎null‎ لحالة فارغة/غير معروفة. */
export function assetConditionScore(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const key = assetConditionKey(value);
  if (key) return ASSET_CONDITION_SCORE[key];
  return isWeak(value) ? ASSET_CONDITION_SCORE.poor : null;
}

/** نسبة الحالة للمقارن (رقم صحيح، مضاعفات 10)، أو ‎null‎ إن تعذّر حسابها فتبقى الخانة كما هي. */
export function assetConditionAdjustment(assetCondition: unknown, comparableCondition: unknown): number | null {
  const asset = assetConditionScore(assetCondition);
  const comparable = assetConditionScore(comparableCondition);
  if (asset == null || comparable == null) return null;
  return (comparable - asset) * 10;
}
