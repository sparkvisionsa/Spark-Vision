/**
 * تحديث المقارنات من بيانات الأصل في جدول «المقارنات والتسويات» (صفحة «تقييم الأصول»).
 *
 * الخانات المشتركة = ما ينسخه «+ مقارن» من الأصل (الأعمدة المشتركة والحالة بالاسم). مع الأصل لقطة
 * (‎x.val.compBase‎) بقيمه في هذه الخانات عند آخر تحديث للمقارنات. خانة تغيّرت قيمتها في الأصل عن اللقطة:
 *   - كل مقارن قيمته فيها = قيمة اللقطة تمامًا (بعد حذف المسافات الطرفية) يأخذ القيمة الجديدة؛
 *   - مقارن قيمته مختلفة عُدّل يدويًا ويبقى كما هو؛
 *   - ثم تتحدّث اللقطة.
 * أصل بلا لقطة (مشاريع قديمة) تؤخذ لقطته من قيمه الحالية دون تغيير أي مقارن، وخانة جديدة ليست في اللقطة
 * (عمود أُظهر أو أضيف) تدخلها دون تغيير المقارنات. الخانة الفارغة قيمة مثل غيرها («» = «»).
 */

/** قيم الخانات المشتركة: معرّف العمود ← القيمة (الحالة باسمها). */
export type CompSyncValues = Record<string, string>;

export interface CompSyncRow {
  id: string;
  /** قيمة المقارن في كل خانة مشتركة (غير موجودة = فارغة). */
  values: Record<string, string | null | undefined>;
}

export interface CompSyncChange {
  /** معرّف المقارن. */
  row: string;
  field: string;
  from: string;
  to: string;
}

export interface CompSyncPlan {
  /** الخانات التي تأخذ قيمة الأصل الجديدة. */
  changes: CompSyncChange[];
  /** اللقطة بعد التحديث. */
  base: CompSyncValues;
  /** الخانات التي تغيّرت في الأصل عن اللقطة (ولو لم يتغيّر بها مقارن). */
  fields: string[];
}

const clean = (value: unknown): string => (value == null ? "" : String(value)).trim();

const isValues = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

export function planCompSync(
  base: Record<string, unknown> | null | undefined,
  current: Record<string, unknown>,
  rows: readonly CompSyncRow[],
): CompSyncPlan {
  const now: CompSyncValues = {};
  for (const [field, value] of Object.entries(isValues(current) ? current : {})) now[field] = clean(value);
  if (!isValues(base)) return { changes: [], base: now, fields: [] };

  const next: CompSyncValues = {};
  for (const [field, value] of Object.entries(base)) next[field] = clean(value);
  const changes: CompSyncChange[] = [];
  const fields: string[] = [];
  for (const [field, to] of Object.entries(now)) {
    if (!Object.prototype.hasOwnProperty.call(base, field)) {
      next[field] = to;
      continue;
    }
    const from = clean(base[field]);
    next[field] = to;
    if (from === to) continue;
    fields.push(field);
    for (const row of rows) {
      if (clean(row.values?.[field]) === from) changes.push({ row: row.id, field, from, to });
    }
  }
  return { changes, base: next, fields };
}
