/**
 * منطق تبويب «حجم الجداول وشكلها» في «إعدادات التقييم» بلا React: الأشكال الجاهزة، و«طبّق على كل الجداول»،
 * و«الشكل الافتراضي»، وعدّ التعديلات، وأعمدة المعاينة وأرقامها التقريبية.
 *
 * المقاسات مأخوذة من صفحة «تقييم الأصول» نفسها (التخطيط الافتراضي للوحات، 2026-12-26): عرض مساحة كل جدول على
 * كل شاشة، وعرض الأعمدة عند 100%، وارتفاع الصف. لذلك الأرقام تقريبية: تتغيّر إن غيّر المستخدم عرض اللوحات.
 */
import type {
  ValuationRowHeight,
  ValuationSettings,
  ValuationTableLook,
  ValuationType,
} from "./asset-valuation/asset-valuation-defaults";
import { lookOf } from "./mv-valuation-settings-api";

export type LookTable = "sp" | "mc" | "cs";
export const LOOK_TABLES: LookTable[] = ["sp", "mc", "cs"];

export const LOOK_ZOOM_MIN = 0.4;
export const LOOK_ZOOM_MAX = 1.4;
export const LOOK_ZOOM_STEP = 0.05;

/**
 * ما يعمل فعلًا في صفحة «تقييم الأصول» لكل جدول:
 *  - جدولا الأصل والتكلفة صف واحد (الأصل الحالي) وبلا عمود لاسم الأصل: لا تلوين ولا تثبيت.
 *  - عناوين جدول التكلفة على سطرين دائمًا، وعناوين جدول الأصل حقول تعديل لا تلتف (خيارها القديم بلا أثر ظاهر).
 */
export const LOOK_SUPPORT: Record<LookTable, { two: boolean; zebra: boolean; pin: boolean }> = {
  sp: { two: false, zebra: false, pin: false },
  mc: { two: true, zebra: true, pin: true },
  cs: { two: false, zebra: false, pin: false },
};

export interface TableLookValues {
  zoom: number;
  fit: boolean;
  rows: ValuationRowHeight;
  two: boolean;
  zebra: boolean;
  pin: boolean;
  colw: Record<string, number>;
}

const clampZoom = (v: number) => Math.min(LOOK_ZOOM_MAX, Math.max(LOOK_ZOOM_MIN, Math.round(v * 100) / 100));

/** قيم جدول واحد من الشكل المحفوظ (بعد التطبيع). */
export function tableLook(raw: ValuationTableLook | undefined | null, t: LookTable): TableLookValues {
  const l = lookOf(raw);
  return {
    zoom: t === "sp" ? l.spt!.z! : t === "mc" ? l.mcz! : l.csz!,
    fit: !!l.fits![t],
    rows: l.rows![t]!,
    two: t === "sp" ? !!l.spt!.two : t === "mc" ? !!l.mct!.two : false,
    zebra: t === "mc" ? !!l.mct!.zebra : false,
    pin: t === "mc" ? !!l.mct!.pin : false,
    colw: { ...(l.colw![t] ?? {}) },
  };
}

/** يكتب قيم جدول واحد في نسخة جديدة من الشكل. الخيارات التي لا تعمل في هذا الجدول تبقى كما هي. */
export function withTableLook(raw: ValuationTableLook | undefined | null, t: LookTable, patch: Partial<TableLookValues>): ValuationTableLook {
  const l = lookOf(raw);
  if (patch.zoom !== undefined) {
    const z = clampZoom(patch.zoom);
    if (t === "sp") l.spt = { ...l.spt, z };
    else if (t === "mc") l.mcz = z;
    else l.csz = z;
  }
  if (patch.fit !== undefined) l.fits = { ...l.fits, [t]: patch.fit };
  if (patch.rows !== undefined) l.rows = { ...l.rows, [t]: patch.rows };
  if (patch.colw !== undefined) l.colw = { ...l.colw, [t]: { ...patch.colw } };
  if (t === "sp" && patch.two !== undefined) l.spt = { ...l.spt, two: patch.two };
  if (t === "mc") {
    const m = { ...l.mct };
    if (patch.two !== undefined) m.two = patch.two;
    if (patch.zebra !== undefined) m.zebra = patch.zebra;
    if (patch.pin !== undefined) m.pin = patch.pin;
    l.mct = m;
  }
  return l;
}

/** القيم الافتراضية الحالية (بلا أي تخصيص). */
export const LOOK_DEFAULT: Omit<TableLookValues, "colw"> = { zoom: 1, fit: false, rows: "n", two: false, zebra: false, pin: false };

export type LookPresetId = "comfy" | "balanced" | "dense";
export const LOOK_PRESETS: Array<{ id: LookPresetId; name: string; desc: string; values: Pick<TableLookValues, "zoom" | "rows" | "two" | "fit"> }> = [
  { id: "comfy", name: "مريح", desc: "خط أكبر وصفوف واسعة", values: { zoom: 1.1, rows: "r", two: true, fit: false } },
  { id: "balanced", name: "متوازن", desc: "الشكل الافتراضي", values: { zoom: 1, rows: "n", two: false, fit: false } },
  { id: "dense", name: "مضغوط", desc: "أعمدة أكثر في الشاشة", values: { zoom: 0.85, rows: "c", two: true, fit: false } },
];

/** يطبّق شكلًا جاهزًا على الجداول الثلاثة. «العناوين على سطرين» تُطبَّق حيث تعمل فقط. عرض الأعمدة لا يتغيّر. */
export function applyPreset(raw: ValuationTableLook | undefined | null, id: LookPresetId): ValuationTableLook {
  const p = LOOK_PRESETS.find((x) => x.id === id)!.values;
  let l = lookOf(raw);
  for (const t of LOOK_TABLES) {
    l = withTableLook(l, t, { zoom: p.zoom, rows: p.rows, fit: p.fit, ...(LOOK_SUPPORT[t].two ? { two: p.two } : {}) });
  }
  return l;
}

/** الشكل الجاهز المطابق للجداول الثلاثة الآن (للزر المضغوط)، أو لا شيء. */
export function activePreset(raw: ValuationTableLook | undefined | null): LookPresetId | null {
  for (const preset of LOOK_PRESETS) {
    const p = preset.values;
    const all = LOOK_TABLES.every((t) => {
      const v = tableLook(raw, t);
      return v.zoom === p.zoom && v.rows === p.rows && v.fit === p.fit && (!LOOK_SUPPORT[t].two || v.two === p.two);
    });
    if (all) return preset.id;
  }
  return null;
}

/** «طبّق هذا الشكل على كل الجداول»: الحجم والملاءمة والصفوف والعناوين والتلوين والتثبيت، بلا عرض الأعمدة. */
export function applyToAll(raw: ValuationTableLook | undefined | null, from: LookTable): ValuationTableLook {
  const src = tableLook(raw, from);
  let l = lookOf(raw);
  for (const t of LOOK_TABLES) {
    if (t === from) continue;
    const s = LOOK_SUPPORT[t];
    l = withTableLook(l, t, {
      zoom: src.zoom,
      fit: src.fit,
      rows: src.rows,
      ...(s.two && LOOK_SUPPORT[from].two ? { two: src.two } : {}),
      ...(s.zebra && LOOK_SUPPORT[from].zebra ? { zebra: src.zebra } : {}),
      ...(s.pin && LOOK_SUPPORT[from].pin ? { pin: src.pin } : {}),
    });
  }
  return l;
}

/** «الشكل الافتراضي»: الجدول المختار فقط، بكل قيمه ومنها عرض الأعمدة. */
export function resetTable(raw: ValuationTableLook | undefined | null, t: LookTable): ValuationTableLook {
  return withTableLook(raw, t, { ...LOOK_DEFAULT, colw: {} });
}

/** كل قيمة في الشكل بمسار مسطّح: ‎spt.z‎، ‎fits.mc‎، ‎colw.sp.maker‎… */
function flatLook(raw: unknown): Map<string, unknown> {
  const out = new Map<string, unknown>();
  const walk = (v: unknown, path: string) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, path ? `${path}.${k}` : k);
    } else out.set(path, v);
  };
  walk(lookOf(raw), "");
  return out;
}

/** عدد تعديلات الشكل: كل قيمة تغيّرت = تعديل (حجم جدول، مفتاح، ارتفاع صفوف، عرض عمود…). */
export function lookChanges(now: unknown, saved: unknown): number {
  const a = flatLook(now);
  const b = flatLook(saved);
  let n = 0;
  for (const k of new Set([...a.keys(), ...b.keys()])) if (a.get(k) !== b.get(k)) n++;
  return n;
}

/* ───────── المعاينة ───────── */

export type LookScreen = "1280" | "1440" | "1920";
/** عرض مساحة كل جدول، وارتفاع لوحة «التقييم» في صفحة «تقييم الأصول» بالتخطيط الافتراضي (نافذة 1280×720، 1440×900، 1920×1080). */
export const LOOK_SCREENS: Record<LookScreen, { name: string; sp: number; mc: number; cs: number; pane: number }> = {
  "1280": { name: "لابتوب صغير 1280", sp: 638, mc: 652, cs: 652, pane: 221 },
  "1440": { name: "لابتوب 1440", sp: 734, mc: 748, cs: 748, pane: 315 },
  "1920": { name: "شاشة مكتب 1920", sp: 935, mc: 950, cs: 950, pane: 405 },
};

/** ارتفاع الصف عند 100% لكل ارتفاع (يطابق table_look_patch: الخانات بارتفاع 28 / 34 / 42 وفي المقارنات 22 / 27.2 / 34). */
export const LOOK_ROW_H: Record<LookTable, Record<ValuationRowHeight, number>> = {
  sp: { c: 28, n: 34, r: 42 },
  mc: { c: 23, n: 28.2, r: 35 },
  cs: { c: 28, n: 34, r: 42 },
};
/** ارتفاع رأس الجدول عند 100%. */
const HEAD_H: Record<LookTable, number> = { sp: 28.9, mc: 49.2, cs: 36 };
/** حجم خط البيانات عند 100%. */
const DATA_FONT: Record<LookTable, number> = { sp: 11.48, mc: 10.63, cs: 11.48 };

export interface LookPreviewCol {
  key: string;
  label: string;
  /** العرض عند 100% (مخصص أو تقديري). */
  width: number;
  custom: boolean;
  /** عمود «الوصف» في المقارنات: يُثبَّت عند تفعيل التثبيت. */
  pin?: boolean;
  /** خانة «%» بجانب عمود في المقارنات. */
  pct?: boolean;
}
export interface LookPreviewRow {
  kind?: "subj" | "adopted";
  cells: string[];
}

const DASH = "—";
/** صف المثال لجدول الأصل وصف «الأصل محل التقييم» في المقارنات (من بيانات المثال في التصميم). */
const SP_SAMPLE: Record<string, string> = {
  atype: "معدة", maker: "Toyota", model: "8FBE15", serial: "TY-8F-55210", year: "2019", cond: "جيد جدًا", qty: "2",
  power: "1.5 طن", hrs: "9,800", loc: "المستودع", _opr: "30,000", _tot: "60,000",
};
const MC_SAMPLE: Array<Record<string, string>> = [
  { n: "1", adp: "", desc: "رافعة مماثلة — حراج", price: "32,000", "year:v": "2019", "year:k": "0%", "cond:v": "جيد جدًا", "cond:k": "0%", "hrs:v": "10,500", "hrs:k": "0%", sum: "0%", adj: "32,000", src: "حراج" },
  { n: "2", adp: "✓", desc: "رافعة مماثلة — السوق", price: "30,000", "year:v": "2019", "year:k": "0%", "cond:v": "جيد جدًا", "cond:k": "0%", "hrs:v": "9,600", "hrs:k": "0%", sum: "0%", adj: "30,000", src: "السوق" },
  { n: "3", adp: "", desc: "رافعة أحدث — وكيل", price: "34,000", "year:v": "2020", "year:k": "−3%", "cond:v": "ممتاز", "cond:k": "−2%", "hrs:v": "6,200", "hrs:k": "0%", sum: "−5%", adj: "32,300", src: "وكيل" },
  { n: "4", adp: "", desc: "رافعة أقدم — مزاد", price: "29,500", "year:v": "2017", "year:k": "+5%", "cond:v": "جيد", "cond:k": "+4%", "hrs:v": "14,800", "hrs:k": "0%", sum: "+9%", adj: "32,155", src: "مزاد" },
];
const CS_SAMPLE: Record<string, string> = {
  rcn: "420,000", year: "2016", vyear: "2026", agev: "10", life: "20", cond: "جيد", phys: "50%", depv: "210,000", dc: "210,000", op: "210,000", opr: "210,000",
};

/** عرض عمود في جدول الأصل عند 100% (عنوانه حقل تعديل بطول الاسم + أزرار الإخفاء/الحذف)، مقيس من الصفحة. */
function spWidth(label: string, kind: "base" | "removable" | "qty" | "value"): number {
  const len = label.trim().length;
  const w = kind === "qty" ? 109 + 6.6 * len : kind === "value" ? 112 + 6.6 * len : 120 + 6.6 * len + (kind === "removable" ? 25 : 0);
  return Math.round(Math.max(102, w));
}
/** أعمدة جدول المقارنات: أقل عرض للعمود في الصفحة، ويزيد إن طال العنوان (حقل بطول الاسم). */
const MC_MIN: Record<string, number> = { n: 17, adp: 52, desc: 150, price: 110, bid: 110, sum: 86, adj: 112, src: 110, url: 160, v: 128, k: 58 };
function mcWidth(kind: keyof typeof MC_MIN, label: string, two: boolean): number {
  const min = MC_MIN[kind]!;
  if (kind === "v" && !two) return min; // عنوان العمود حقل بعرض ثابت
  const len = label.trim().length;
  const chars = two ? Math.max(...label.trim().split(/\s+/).map((w) => w.length), Math.ceil(len / 2)) : len + 1;
  return Math.round(Math.max(min, 5.3 * chars + (two ? 16 : 8)));
}
/** أعمدة جدول التكلفة: العنوان مربع نص بعرض ثابت؛ الأعمدة ذات زر «إرجاع المحسوب» أعرض قليلًا. */
const CS_W: Record<string, number> = { rcn: 148, cond: 157, depv: 157, dc: 157, funcv: 157, econv: 157, disv: 157, dis: 157, base: 157, scrapv: 157 };

const hl = (s: ValuationSettings, key: string, name: string) => (s.HL && typeof s.HL[key] === "string" && s.HL[key]!.trim() ? s.HL[key]! : name);

/**
 * أعمدة المعاينة وصفوفها: أعمدة المستخدم الظاهرة فعلًا بأسمائها، وقيم المثال الثابتة (‎«—»‎ لما لا قيمة له).
 * جدولا الأصل والتكلفة صف واحد كما في الصفحة؛ المقارنات صف «الأصل محل التقييم» ثم 4 مقارنات.
 */
export function lookPreview(settings: ValuationSettings, type: ValuationType, t: LookTable): { cols: LookPreviewCol[]; rows: LookPreviewRow[] } {
  const v = tableLook(settings.UI, t);
  const w = (key: string, est: number) => (v.colw[key] ? { width: v.colw[key]!, custom: true } : { width: est, custom: false });
  if (t === "sp") {
    const cols: LookPreviewCol[] = type.cols
      .filter((c) => !c.mco && !c.hidden)
      .map((c) => ({
        key: c.id,
        label: c.label,
        ...w(c.id, spWidth(c.label, c.kind === "qty" ? "qty" : c.base ? "base" : "removable")),
      }));
    // «التصفية %» لا يظهر إلا بعد تفعيل نسبة التصفية في الأصل
    if (!settings.XH?.opr) cols.push({ key: "_opr", label: hl(settings, "sp:opr", "رأي قيمة الوحدة"), ...w("_opr", spWidth(hl(settings, "sp:opr", "رأي قيمة الوحدة"), "value")) });
    if (!settings.XH?.tot) cols.push({ key: "_tot", label: hl(settings, "sp:tot", "رأي القيمة النهائية"), ...w("_tot", spWidth(hl(settings, "sp:tot", "رأي القيمة النهائية"), "value")) });
    return { cols, rows: [{ cells: cols.map((c) => SP_SAMPLE[c.key] ?? DASH) }] };
  }
  if (t === "cs") {
    const cols: LookPreviewCol[] = settings.CCOLS.filter((c) => !c.hidden && !c.g).map((c) => ({ key: c.id, label: c.label, ...w(c.id, CS_W[c.id] ?? 149) }));
    return { cols, rows: [{ cells: cols.map((c) => CS_SAMPLE[c.key] ?? DASH) }] };
  }
  const M = settings.MCO ?? { hp: false, hb: false, hd: true, hs: true, hu: true };
  const col = (key: string, kind: keyof typeof MC_MIN, label: string, extra?: Partial<LookPreviewCol>): LookPreviewCol => ({ key, label, ...w(key, mcWidth(kind, label, v.two)), ...extra });
  const spec = type.cols.filter((c) => c.kind !== "qty" && !c.hidden && !c.mch);
  const cols: LookPreviewCol[] = [
    col("n", "n", hl(settings, "mc:n", "#")),
    col("adp", "adp", hl(settings, "mc:adopt", "معتمد")),
    ...(M.hd ? [] : [col("desc", "desc", hl(settings, "mc:desc", "الوصف"), { pin: true })]),
    ...(M.hp ? [] : [col("price", "price", hl(settings, "mc:price", "السعر المطلوب"))]),
    ...(M.hb ? [] : [col("bid", "bid", hl(settings, "mc:bid", "السوم"))]),
    ...spec.flatMap((c) => [
      col(`${c.id}:v`, "v", c.label),
      ...(c.nok ? [] : [col(`${c.id}:k`, "k", hl(settings, `mc:k:${c.id}`, "%"), { pct: true })]),
    ]),
    col("sum", "sum", hl(settings, "mc:sum", "مجموع المعاملات")),
    col("adj", "adj", hl(settings, "mc:after", "القيمة بعد التسويات")),
    ...(M.hs ? [] : [col("src", "src", hl(settings, "mc:src", "المصدر"))]),
    ...(M.hu ? [] : [col("url", "url", hl(settings, "mc:url", "رابط المصدر"))]),
  ];
  // صف الأصل: «الأصل محل التقييم» في عمود الوصف (أو «الأصل» في عمود «معتمد» إن كان الوصف مخفيًا) وقيم الأصل في أعمدته
  const subj = cols.map((c) =>
    c.key === "n" ? DASH : c.key === "desc" ? "الأصل محل التقييم" : c.key === "adp" ? (M.hd ? "الأصل" : "") : c.key.endsWith(":v") ? SP_SAMPLE[c.key.slice(0, -2)] ?? DASH : DASH,
  );
  const rows: LookPreviewRow[] = [
    { kind: "subj", cells: subj },
    ...MC_SAMPLE.map((r) => ({ kind: r.adp === "✓" ? ("adopted" as const) : undefined, cells: cols.map((c) => (c.key === "adp" ? r.adp! : r[c.key] ?? DASH)) })),
  ];
  return { cols, rows };
}

/** اسم عمود عرضه مخصص: من أعمدة المعاينة، ثم من أعمدة الفئات الأخرى وأعمدة التكلفة، وإلا المفتاح نفسه. */
export function colwName(settings: ValuationSettings, cols: LookPreviewCol[], t: LookTable, key: string): string {
  const hit = cols.find((c) => c.key === key);
  if (hit) return hit.pct ? `${hit.label} — ${cols[cols.indexOf(hit) - 1]?.label ?? ""}`.trim() : hit.label;
  const base = t === "mc" ? key.replace(/:(v|k)$/, "") : key;
  if (t === "cs") return settings.CCOLS.find((c) => c.id === key)?.label ?? key;
  const fixed: Record<string, string> = { _f: "التصفية %", _opr: "رأي قيمة الوحدة", _tot: "رأي القيمة النهائية", n: "#", adp: "معتمد", desc: "الوصف", price: "السعر المطلوب", bid: "السوم", sum: "مجموع المعاملات", adj: "القيمة بعد التسويات", src: "المصدر", url: "رابط المصدر" };
  if (fixed[key]) return fixed[key]!;
  for (const ty of settings.TYPES) {
    const c = ty.cols.find((x) => x.id === base) ?? ty.trash.find((x) => x.id === base);
    if (c) return key.endsWith(":k") ? `% ${c.label}` : c.label;
  }
  return key;
}

export interface LookMetrics {
  /** الحجم الفعلي (بعد الملاءمة إن كانت مفعّلة). */
  zoom: number;
  visible: number;
  total: number;
  fontPx: number;
  rowPx: number;
  /** صفوف تظهر معًا في لوحة «التقييم» (المقارنات فقط). */
  rowsOnScreen: number;
  /** الملاءمة مفعّلة ولم يكفِ أقل حجم (40%). */
  fitFloor: boolean;
}

/**
 * أرقام المعاينة التقريبية لشاشة ما. الملاءمة كما في الصفحة: الحجم = أصغر ما يُظهر الجدول كاملًا (حتى 100%، ولا يقل عن 40%)
 * بغض النظر عن الحجم المختار.
 */
export function lookMetrics(widths: number[], v: Pick<TableLookValues, "zoom" | "fit" | "rows">, t: LookTable, screen: LookScreen): LookMetrics {
  const avail = LOOK_SCREENS[screen][t];
  const natural = widths.reduce((a, b) => a + b, 0);
  let zoom = v.zoom;
  let fitFloor = false;
  if (v.fit && natural > 0) {
    const z = Math.floor(((avail - 2) / natural) * 100) / 100;
    zoom = Math.max(LOOK_ZOOM_MIN, Math.min(1, z));
    fitFloor = z < LOOK_ZOOM_MIN;
  }
  let visible = 0;
  let acc = 0;
  for (const w of widths) {
    acc += w * zoom;
    if (acc <= avail + 0.5) visible++;
    else break;
  }
  const rowPx = LOOK_ROW_H[t][v.rows] * zoom;
  const rowsOnScreen = Math.max(1, Math.floor((LOOK_SCREENS[screen].pane - HEAD_H[t] * zoom) / rowPx));
  return {
    zoom,
    visible,
    total: widths.length,
    fontPx: Math.round(DATA_FONT[t] * zoom * 10) / 10,
    rowPx: Math.round(rowPx),
    rowsOnScreen,
    fitFloor,
  };
}
