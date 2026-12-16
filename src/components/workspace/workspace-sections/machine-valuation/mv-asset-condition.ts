/**
 * حالة الأصل — تعريف واحد مشترك بين تبويب «الأصول» وصفحة «تقييم الأصول».
 *
 * قيمة ‎condition‎ في قاعدة البيانات تصل بأشكال مختلفة: مفتاح إنجليزي من تبويب الأصول (‎poor‎، ‎veryGood‎)،
 * أو كلمة إنجليزية من تطبيق خارجي (‎Poor‎، ‎Fair‎)، أو الاسم العربي من قائمة «الحالة» في تقييم الأصول (‎رديء‎).
 * هنا تُردّ كلها إلى مفتاح واحد، فيُختار الخيار المقابل الموجود في القائمة بدل إضافة خيار مكرر.
 */

export const ASSET_CONDITION_KEYS = ["new", "excellent", "good", "veryGood", "acceptable", "poor", "scrape"] as const;

export type AssetConditionKey = (typeof ASSET_CONDITION_KEYS)[number];

/** الأسماء العربية كما في قائمة «الحالة» الافتراضية لتقييم الأصول. */
export const ASSET_CONDITION_AR: Record<AssetConditionKey, string> = {
  new: "جديد",
  excellent: "ممتاز",
  veryGood: "جيد جدًا",
  good: "جيد",
  acceptable: "مقبول",
  poor: "رديء",
  scrape: "خردة",
};

/** يوحّد الكتابة: حالة الأحرف، المسافات، التشكيل والتطويل، وأشكال الألف/الياء/التاء المربوطة. */
function compact(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[\s_\-.]+/g, "");
}

const ALIASES: Record<AssetConditionKey, string[]> = {
  new: ["new", "brand new", "جديد", "جديدة"],
  excellent: ["excellent", "ممتاز", "ممتازة"],
  veryGood: ["very good", "verygood", "جيد جدًا", "جيد جدا", "جيدة جدا"],
  good: ["good", "جيد", "جيدة"],
  acceptable: ["acceptable", "fair", "average", "مقبول", "مقبولة", "متوسط", "متوسطة"],
  poor: ["poor", "bad", "رديء", "ردئ", "رديئ", "ردي", "رديئة", "سيء", "سيئ", "سيئة"],
  scrape: ["scrap", "scrape", "خردة"],
};

const BY_ALIAS = new Map<string, AssetConditionKey>();
for (const key of ASSET_CONDITION_KEYS) {
  BY_ALIAS.set(compact(key), key);
  for (const alias of ALIASES[key]) BY_ALIAS.set(compact(alias), key);
}

/** مفتاح الحالة لأي قيمة معروفة (عربية أو إنجليزية)، أو ‎null‎ لحالة مخصّصة/فارغة. */
export function assetConditionKey(value: unknown): AssetConditionKey | null {
  if (typeof value !== "string") return null;
  const c = compact(value);
  return c ? BY_ALIAS.get(c) ?? null : null;
}

/**
 * يختار من ‎options‎ (أسماء قائمة «الحالة») الخيار المقابل للقيمة القادمة من قاعدة البيانات.
 * المطابقة الحرفية أولًا، ثم بالمفتاح؛ وإن لم يوجد مقابل في القائمة يُعاد الاسم العربي المعروف،
 * والقيمة المخصّصة غير المعروفة تبقى كما هي.
 */
export function matchAssetConditionOption(value: unknown, options: readonly string[]): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (options.includes(trimmed)) return trimmed;
  const key = assetConditionKey(trimmed);
  if (!key) return trimmed;
  return options.find((option) => assetConditionKey(option) === key) ?? ASSET_CONDITION_AR[key];
}

const HAS_ARABIC = /[؀-ۿ]/;

/**
 * يحذف من قائمة «الحالة» الخيارات المكررة لنفس الحالة (مثل ‎poor‎ الذي أُضيف تلقائيًا بجانب ‎رديء‎)،
 * ويبقي الاسم العربي عند التكرار. الحالات المخصّصة غير المعروفة لا تُمس.
 */
export function dedupeAssetConditionList<T extends [string, ...unknown[]]>(list: readonly T[]): T[] {
  const keep = new Map<AssetConditionKey, T>();
  for (const entry of list) {
    const key = assetConditionKey(entry[0]);
    if (!key) continue;
    const current = keep.get(key);
    if (!current || (!HAS_ARABIC.test(current[0]) && HAS_ARABIC.test(entry[0]))) keep.set(key, entry);
  }
  return list.filter((entry) => {
    const key = assetConditionKey(entry[0]);
    return !key || keep.get(key) === entry;
  });
}
