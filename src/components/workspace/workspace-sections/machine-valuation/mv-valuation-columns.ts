/**
 * منطق تبويب «أعمدة الجداول» في «إعدادات التقييم» بلا React: إعادة الترتيب، والفرق عن
 * الافتراضي، ومكتبة الأعمدة، والنسخ من فئة أخرى. لا يغيّر شكل البيانات المحفوظة.
 */
import type {
  ValuationCostColumn,
  ValuationSpecColumn,
  ValuationType,
} from "./asset-valuation/asset-valuation-defaults";

export type ColumnDropPos = "before" | "after";

/** ينقل العنصر ‎dragId‎ إلى قبل/بعد ‎targetId‎ في القائمة الكاملة (السحب من القائمة أو من رأس المعاينة). */
export function reorderById<T extends { id: string }>(list: T[], dragId: string, targetId: string, pos: ColumnDropPos): T[] {
  const from = list.findIndex((x) => x.id === dragId);
  const target = list.findIndex((x) => x.id === targetId);
  if (from < 0 || target < 0 || from === target) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  const to = target > from ? target - 1 : target;
  next.splice(pos === "after" ? to + 1 : to, 0, item!);
  return next;
}

/** يحرّك عنصرًا فوق/تحت جاره الظاهر (الأسهم من الكيبورد)، والقائمة المعروضة قد تكون جزءًا من الكاملة. */
export function moveAmongShown<T extends { id: string }>(list: T[], shownIds: string[], id: string, delta: number): T[] {
  const other = shownIds[shownIds.indexOf(id) + delta];
  if (other === undefined || shownIds.indexOf(id) < 0) return list;
  return reorderById(list, id, other, delta < 0 ? "before" : "after");
}

/** حقول تُقارن بالافتراضي: ما يغيّره المستخدم في هذا التبويب. */
export const SPEC_DIFF_KEYS = ["label", "hidden", "mch", "nok"] as const satisfies ReadonlyArray<keyof ValuationSpecColumn>;
export const COST_DIFF_KEYS = ["label", "hidden"] as const satisfies ReadonlyArray<keyof ValuationCostColumn>;

/** أطول تسلسل مشترك: الأعمدة التي بقيت في ترتيبها النسبي. */
function lcsLength(a: string[], b: string[]): number {
  const row = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let prev = 0;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j]!;
      row[j] = a[i - 1] === b[j - 1] ? prev + 1 : Math.max(row[j]!, row[j - 1]!);
      prev = keep;
    }
  }
  return row[b.length]!;
}

/**
 * عدد التغييرات عن الافتراضي: عمود مضاف + عمود محذوف + عمود تغيّر اسمه أو ظهوره أو إعداده
 * (مرة لكل عمود) + عمود تغيّر مكانه (أقل عدد نقلات يرجع الترتيب).
 */
export function columnsDiff<T extends { id: string }>(now: readonly T[], def: readonly T[], keys: ReadonlyArray<keyof T>): number {
  const before = new Map(def.map((c) => [c.id, c]));
  const after = new Map(now.map((c) => [c.id, c]));
  const added = now.filter((c) => !before.has(c.id)).length;
  const removed = def.filter((c) => !after.has(c.id)).length;
  const value = (c: T, k: keyof T) => (c[k] ?? false) as unknown;
  const changed = now.filter((c) => {
    const d = before.get(c.id);
    return d !== undefined && keys.some((k) => value(c, k) !== value(d, k));
  }).length;
  const common = now.map((c) => c.id).filter((id) => before.has(id));
  const defOrder = def.map((c) => c.id).filter((id) => after.has(id));
  const moved = common.length - lcsLength(common, defOrder);
  return added + removed + changed + moved;
}

/**
 * «مكتبة الأعمدة»: أعمدة جاهزة غير موجودة في الفئة — نفس مصدر «إضافة عمود جاهز»:
 * المحذوفة من الفئة، ثم قائمة الفئة الظاهرة، ثم الكتالوج، بلا تكرار.
 */
export function columnLibrary(
  type: Pick<ValuationType, "cols" | "cat" | "trash">,
  catalog: ReadonlyArray<{ id: string; label: string }>,
): Array<{ id: string; label: string }> {
  const inUse = new Set(type.cols.map((c) => c.id));
  return [
    ...type.trash.map((c) => ({ id: c.id, label: c.label })),
    ...type.cat.filter((c) => !c.hidden).map((c) => ({ id: c.id, label: c.label })),
    ...catalog.map((c) => ({ id: c.id, label: c.label })),
  ].filter((c, i, list) => !inUse.has(c.id) && list.findIndex((q) => q.id === c.id) === i);
}

/**
 * «نسخ الأعمدة من فئة أخرى»: أعمدة الفئة الحالية تُستبدل بنسخة من أعمدة المصدر بإعداداتها.
 * قائمة الفئة (‎cat‎) تُكمَّل بما ينقصها، وما صار مستخدمًا يخرج من المحذوفات — فيبقى ما أُزيل متاحًا في المكتبة.
 */
export function copyColumnsInto(target: ValuationType, source: Pick<ValuationType, "cols">): ValuationType {
  const cols = structuredClone(source.cols);
  const ids = new Set(cols.map((c) => c.id));
  const cat = target.cat.slice();
  for (const c of cols) {
    if (!cat.some((x) => x.id === c.id)) cat.push({ id: c.id, label: c.label, hidden: false, ...(c.kind ? { kind: c.kind } : {}) });
  }
  return { ...target, cols, cat, trash: target.trash.filter((c) => !ids.has(c.id)) };
}

/** «1 تغيير / تغييران / 3 تغييرات / 11 تغييرًا». */
export function changesCountText(n: number): string {
  return n === 1 ? "تغيير واحد" : n === 2 ? "تغييران" : n <= 10 ? `${n} تغييرات` : `${n} تغييرًا`;
}
