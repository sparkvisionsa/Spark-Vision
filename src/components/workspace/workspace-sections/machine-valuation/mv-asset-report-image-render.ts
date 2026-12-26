/**
 * رسم صفحات «صورة حسابات القيمة» لأصل من «تقييم الأصول»: بيانات الأصل، جدول الأسلوب (المقارنات والتسويات
 * أو أسلوب التكلفة)، ورأي القيمة — بتصميم موحّد يُطبع في «حسابات القيمة» بالتقرير النهائي.
 *
 * اللوحات تُبنى كعناصر DOM عادية (المعاينة والصورة من البناء نفسه)، ويُقسّم المحتوى الطويل إلى صفحات
 * مقروءة قبل تحويل كل صفحة إلى PNG عبر SVG ‎foreignObject‎ فيرسمها المتصفح نفسه
 * (حروف عربية متصلة وأرقام مطابقة للمعاينة).
 */
import type {
  AssetReportAsset,
  AssetReportCostCell,
  AssetReportMethod,
  AssetReportModel,
  AssetReportOpinion,
} from "./asset-valuation/asset-valuation-engine";

export type ReportImageOrientation = "auto" | "landscape" | "portrait";
export type ReportImageTextSize = "large" | "medium" | "small";
export type ReportImageApproach = "auto" | "market" | "cost" | "both";
export type ReportImageMode = "combined" | "perAsset";
/** smart: عرض كل عمود يُحسب من قياس نصوصه وأرقامه فعلًا (لا تنكسر القيم داخل الكلمة). */
export type ReportImageColumnSizing = "smart" | "balanced" | "content";
export type ReportImagePctPlacement = "below" | "column";
/** ترتيب صور الأساليب في التقرير: كل صور الأسلوب الأول لكل الأصول، ثم الأسلوب الثاني. */
export type ReportImageApproachOrder = "costFirst" | "marketFirst";

export const DEFAULT_HEADER_COLOR = "#0C447C";

/** درجات الكثافة الجاهزة: حشوة الحقول، ارتفاع السطر، هامش الصورة، المسافة بين الجداول. */
export const REPORT_IMAGE_DENSITY = {
  tight: { cellPadY: 2, cellPadX: 3, lineHeight: 115, pagePadding: 6, sectionGap: 4 },
  compact: { cellPadY: 4, cellPadX: 4, lineHeight: 125, pagePadding: 10, sectionGap: 6 },
  normal: { cellPadY: 7, cellPadX: 6, lineHeight: 145, pagePadding: 16, sectionGap: 9 },
  relaxed: { cellPadY: 10, cellPadX: 9, lineHeight: 155, pagePadding: 24, sectionGap: 14 },
} as const;
export type ReportImageDensity = keyof typeof REPORT_IMAGE_DENSITY;
export const DEFAULT_DENSITY: ReportImageDensity = "tight";

export const REPORT_IMAGE_LIMITS = {
  cellPadY: [0, 14],
  cellPadX: [0, 14],
  lineHeight: [105, 170],
  pagePadding: [0, 40],
  sectionGap: [0, 24],
  photoScale: [50, 200],
  tableScale: [60, 130],
  tableWidthPercent: [60, 100],
} as const;

const clampTo = (value: unknown, [min, max]: readonly [number, number], fallback: number) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export const isHexColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** يصحّح القيم المحفوظة القديمة أو التالفة حتى لا تكسر الرسم. */
export function sanitizeReportImageOptions(o: ReportImageOptions): ReportImageOptions {
  const d = REPORT_IMAGE_DENSITY[DEFAULT_DENSITY];
  const L = REPORT_IMAGE_LIMITS;
  return {
    ...o,
    columnSizing: o.columnSizing === "balanced" || o.columnSizing === "content" ? o.columnSizing : "smart",
    approachOrder: o.approachOrder === "marketFirst" ? "marketFirst" : "costFirst",
    pctPlacement: o.pctPlacement === "column" ? "column" : "below",
    headerColor: isHexColor(o.headerColor) ? o.headerColor : DEFAULT_HEADER_COLOR,
    zebra: o.zebra !== false,
    cellPadY: clampTo(o.cellPadY, L.cellPadY, d.cellPadY),
    cellPadX: clampTo(o.cellPadX, L.cellPadX, d.cellPadX),
    lineHeight: clampTo(o.lineHeight, L.lineHeight, d.lineHeight),
    pagePadding: clampTo(o.pagePadding, L.pagePadding, d.pagePadding),
    sectionGap: clampTo(o.sectionGap, L.sectionGap, d.sectionGap),
    photoScale: clampTo(o.photoScale, L.photoScale, 100),
    tableScale: clampTo(o.tableScale, L.tableScale, 100),
    tableWidthPercent: clampTo(o.tableWidthPercent, L.tableWidthPercent, 100),
  };
}

/** الدرجة الجاهزة المطابقة للقيم الحالية، أو null إن عُدّلت يدويًا. */
export function densityOf(o: ReportImageOptions): ReportImageDensity | null {
  for (const [key, preset] of Object.entries(REPORT_IMAGE_DENSITY) as Array<[ReportImageDensity, (typeof REPORT_IMAGE_DENSITY)[ReportImageDensity]]>) {
    if (
      preset.cellPadY === o.cellPadY &&
      preset.cellPadX === o.cellPadX &&
      preset.lineHeight === o.lineHeight &&
      preset.pagePadding === o.pagePadding &&
      preset.sectionGap === o.sectionGap
    ) return key;
  }
  return null;
}

export interface ReportImageOptions {
  mode: ReportImageMode;
  orientation: ReportImageOrientation;
  textSize: ReportImageTextSize;
  approach: ReportImageApproach;
  /** أي الأسلوبين تأتي صوره أولًا في التقرير. */
  approachOrder: ReportImageApproachOrder;
  title: string;
  /** مقياس الخطوط والمسافات داخل الجداول فقط. */
  tableScale: number;
  /** نسبة عرض الجدول من مساحة الصورة. */
  tableWidthPercent: number;
  /** أعمدة متساوية ومنضبطة، أو أعمدة يتحدد عرضها حسب محتواها. */
  columnSizing: ReportImageColumnSizing;
  /** يلف النص الطويل ويمنع خروجه من حدود الخلية. */
  containCellValues: boolean;
  /** توحيد نسب التعديل بالأسود بدل الأخضر للزيادة والأحمر للنقصان. */
  blackAdjustments: boolean;
  /** مكان نسبة التعديل في جدول المقارنات: تحت القيمة في الخلية نفسها، أو عمود مستقل بجانبها. */
  pctPlacement: ReportImagePctPlacement;
  /** لون رأس الجداول والترويسة (الافتراضي الأزرق الداكن). */
  headerColor: string;
  /** تظليل الصفوف الزوجية بالرمادي الفاتح. */
  zebra: boolean;
  /** الحشوة الرأسية والأفقية داخل الحقول (بكسل). */
  cellPadY: number;
  cellPadX: number;
  /** ارتفاع السطر داخل الحقول (×100). */
  lineHeight: number;
  /** هامش الصورة حول المحتوى (بكسل). */
  pagePadding: number;
  /** المسافة بين الجداول والأقسام (بكسل). */
  sectionGap: number;
  /** حجم صورة الأصل نسبةً إلى حجمها الافتراضي. */
  photoScale: number;
  show: {
    title: boolean;
    assetName: boolean;
    photo: boolean;
    /** جدول بيانات الأصل المستقل (صف واحد) أعلى جدول المقارنات في الوضع المجمّع. */
    assetReference: boolean;
    /** جدول بيانات الأصل فوق جدول التكلفة في الوضع المجمّع. */
    costAssetData: boolean;
    /** صف بيانات الأصل المرجعي داخل جدول المقارنات. */
    subjectRow: boolean;
    /** علامة وتظليل المقارن المعتمد داخل جدول المقارنات. */
    adoptedMark: boolean;
    folder: boolean;
    category: boolean;
    assetType: boolean;
    approach: boolean;
    spec: boolean;
    table: boolean;
    opinion: boolean;
    words: boolean;
    notes: boolean;
  };
  /** أعمدة مستبعدة من الصورة (الافتراضي: كل ما يظهر في الصفحة). */
  hideSpec: string[];
  /** مفاتيح جدول المقارنات: desc, price, bid, sum, after, src, url, ‎c:<id>‎ (العمود)، ‎k:<id>‎ أو ‎k:*‎ (نسب التعديل). */
  hideMarket: string[];
  hideCost: string[];
}

export function defaultReportImageOptions(model?: AssetReportModel | null): ReportImageOptions {
  const show = model?.show;
  return {
    mode: "combined",
    orientation: "landscape",
    textSize: "large",
    approach: "auto",
    approachOrder: "costFirst",
    title: "",
    tableScale: 100,
    tableWidthPercent: 100,
    columnSizing: "smart",
    containCellValues: true,
    blackAdjustments: false,
    pctPlacement: "below",
    headerColor: DEFAULT_HEADER_COLOR,
    zebra: true,
    ...REPORT_IMAGE_DENSITY[DEFAULT_DENSITY],
    photoScale: 100,
    show: {
      title: true,
      assetName: true,
      photo: false,
      assetReference: true,
      costAssetData: false,
      subjectRow: true,
      adoptedMark: false,
      folder: false,
      category: false,
      assetType: false,
      approach: true,
      spec: true,
      table: true,
      opinion: true,
      words: false,
      notes: false,
    },
    hideSpec: [],
    hideMarket: [
      ...(show && !show.desc ? ["desc"] : []),
      ...(show && !show.price ? ["price"] : []),
      ...(show && !show.bid ? ["bid"] : []),
      ...(!show || !show.src ? ["src"] : []),
      "url",
    ],
    hideCost: [],
  };
}

/** يدمج الاختيارات المحفوظة مع الافتراضية: ما لم يُحفظ (اختيار أُضيف بعد الحفظ) يأخذ قيمته الافتراضية. */
export function mergeReportImageOptions(base: ReportImageOptions, saved: ReportImageOptions | null): ReportImageOptions {
  if (!saved) return base;
  return sanitizeReportImageOptions({
    ...base,
    ...saved,
    show: { ...base.show, ...(saved.show ?? {}) },
    hideSpec: Array.isArray(saved.hideSpec) ? saved.hideSpec : base.hideSpec,
    hideMarket: Array.isArray(saved.hideMarket) ? saved.hideMarket : base.hideMarket,
    hideCost: Array.isArray(saved.hideCost) ? saved.hideCost : base.hideCost,
  });
}

type ResolvedLayout = { orientation: Exclude<ReportImageOrientation, "auto">; textSize: ReportImageTextSize };

/** عرض الصفحة بالبكسل: أعرض = نص أصغر في التقرير وصفوف أكثر في الصفحة. */
export function sheetWidth(o: ResolvedLayout) {
  const table = { landscape: { large: 1120, medium: 1280, small: 1480 }, portrait: { large: 800, medium: 920, small: 1060 } };
  return table[o.orientation][o.textSize];
}

/** الأسلوب/الأساليب التي تُرسم لهذا الأصل. */
export function approachesFor(asset: AssetReportAsset, approach: ReportImageApproach): AssetReportMethod[] {
  if (approach === "auto") return [asset.method];
  if (approach === "both") {
    const out: AssetReportMethod[] = [];
    if (asset.market.rows.length || asset.method === "market") out.push("market");
    if (asset.cost.has || asset.method === "cost") out.push("cost");
    return out.length ? out : [asset.method];
  }
  return [approach];
}

/** الأسلوبان بالترتيب المختار للتقرير. */
export const approachSequence = (order: ReportImageApproachOrder): AssetReportMethod[] =>
  order === "marketFirst" ? ["market", "cost"] : ["cost", "market"];

/**
 * صور التفاصيل بترتيب التقرير: كل أصول الأسلوب الأول ثم كل أصول الثاني،
 * والأصول داخل كل مجموعة بترتيبها في القائمة.
 */
export function detailSequence<A extends AssetReportAsset>(
  assets: A[],
  approach: ReportImageApproach,
  order: ReportImageApproachOrder,
): Array<{ asset: A; method: AssetReportMethod }> {
  return approachSequence(order).flatMap((method) =>
    assets.filter((asset) => approachesFor(asset, approach).includes(method)).map((asset) => ({ asset, method })),
  );
}

export interface RenderContext {
  model: AssetReportModel;
  dir: "rtl" | "ltr";
  /** نصوص الصورة بلغة الواجهة. */
  L: (ar: string, en: string) => string;
  fontFamily: string;
  /** صورة الأصل (data URL) إن وُجدت. */
  photo?: string | null;
  /** المبلغ كتابةً (عربي فقط). */
  words?: (value: number) => string;
}

/* ───────── تنسيق الأرقام ───────── */

const nfMax2 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const nf2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DASH = "—";
const money = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? DASH : nfMax2.format(n));
const signedPct = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n) || n === 0 ? (n === 0 ? "0%" : DASH) : `${n > 0 ? "+" : "−"}${nfMax2.format(Math.abs(n))}%`;
const opinionMoney = (n: number | null, round: boolean) =>
  n == null || !Number.isFinite(n) ? DASH : round ? nfMax2.format(n) : nf2.format(n);

function costText(cell: AssetReportCostCell): string {
  const v = cell.v;
  if (v == null || v === "") return DASH;
  if (typeof v === "string") return v;
  if (!Number.isFinite(v)) return DASH;
  switch (cell.f) {
    case "pct":
      return `${nfMax2.format(v)}%`;
    case "year":
      return String(Math.round(v));
    case "num":
      return nfMax2.format(v);
    default:
      return nfMax2.format(v);
  }
}

/* ───────── التصميم ───────── */

const INK = "#0a1f33";

/* ألوان الترويسة: الافتراضي يطابق التصميم الأصلي تمامًا، وأي لون آخر تُشتق درجاته منه. */
type Rgb = [number, number, number];
const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const hexOf = (c: Rgb) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as Rgb;
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
function luminance([r, g, b]: Rgb) {
  const ch = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}
const inkOn = (c: Rgb) => (luminance(c) > 0.42 ? INK : "#ffffff");

/** متغيرات CSS للون الترويسة المختار (لا شيء للون الافتراضي). */
export function headerColorVars(hex: string): Record<string, string> {
  if (!/^#[0-9a-f]{6}$/i.test(hex) || hex.toLowerCase() === DEFAULT_HEADER_COLOR.toLowerCase()) return {};
  const c = rgbOf(hex);
  const ink = inkOn(c);
  const group = mix(c, WHITE, 0.2);
  const deep = mix(c, BLACK, 0.25);
  const light = ink !== "#ffffff";
  return {
    "--rp-accent": hexOf(c),
    "--rp-accent-ink": ink,
    "--rp-accent-text": luminance(c) > 0.3 ? hexOf(mix(c, BLACK, 0.5)) : hexOf(c),
    "--rp-accent-group": hexOf(group),
    "--rp-accent-group-ink": inkOn(group),
    "--rp-accent-deep": hexOf(deep),
    "--rp-accent-deep-ink": inkOn(deep),
    "--rp-accent-soft": hexOf(mix(c, WHITE, 0.89)),
    "--rp-accent-softer": hexOf(mix(c, WHITE, 0.91)),
    "--rp-accent-tint": hexOf(mix(c, WHITE, 0.93)),
    "--rp-accent-muted": light ? "rgba(10,31,51,.72)" : "rgba(255,255,255,.82)",
    "--rp-th-line": light ? "rgba(10,31,51,.14)" : "rgba(255,255,255,.18)",
  };
}

function sheetCss(font: string, dir: "rtl" | "ltr") {
  return `
.rp{--rp-table-scale:1;--rp-table-width:100%;--rp-pad-y:7px;--rp-pad-x:6px;--rp-lh:1.45;--rp-gap:9px;--rp-photo:1;--rp-accent:#0C447C;--rp-accent-ink:#fff;--rp-accent-text:#0C447C;--rp-accent-group:#2f6aa3;--rp-accent-group-ink:#fff;--rp-accent-deep:#09345f;--rp-accent-deep-ink:#fff;--rp-accent-soft:#e8f1fb;--rp-accent-softer:#eaf2fb;--rp-accent-tint:#eef5fc;--rp-accent-muted:#cfe0f3;--rp-th-line:rgba(255,255,255,.18);background:#fff;color:#0f172a;font-family:${font};direction:${dir};padding:26px 30px 18px;box-sizing:border-box;font-size:14px;line-height:var(--rp-lh);-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
.rp *{box-sizing:border-box}
.rp .n{direction:ltr;unicode-bidi:isolate;font-variant-numeric:tabular-nums}
.rp .hd{display:flex;align-items:stretch;gap:14px;padding-bottom:11px;border-bottom:3px solid var(--rp-accent)}
.rp .hd.c{padding-bottom:10px;border-bottom-width:2px}
.rp .ph{width:calc(112px * var(--rp-photo));height:calc(84px * var(--rp-photo));border-radius:10px;object-fit:cover;border:1px solid #dbe3ea;flex:none;background:#f1f5f9}
.rp .ttl{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:5px}
.rp .kick{font-size:12px;font-weight:700;color:var(--rp-accent-text);letter-spacing:0}
.rp h1{margin:0;font-size:20px;font-weight:700;color:${INK};line-height:1.3}
.rp .hd.c h1{font-size:17px}
.rp .chips{display:flex;flex-wrap:wrap;gap:6px}
.rp .chip{font-size:12px;color:#334155;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:999px;padding:2px 10px;white-space:nowrap}
.rp .chip b{font-weight:700;color:${INK};unicode-bidi:plaintext}
.rp .badge{flex:none;align-self:center;text-align:center;border-radius:12px;background:var(--rp-accent);color:var(--rp-accent-ink);padding:8px 14px;min-width:130px}
.rp .badge small{display:block;font-size:11px;opacity:.85;font-weight:500}
.rp .badge b{display:block;font-size:15px;font-weight:700;margin-top:2px}
.rp .sec{margin-top:14px}
.rp .sec>h2{margin:0 0 calc(3px + var(--rp-gap) * .45);font-size:14.5px;font-weight:700;color:var(--rp-accent-text);display:flex;align-items:center;gap:8px}
.rp .sec>h2:before{content:"";width:4px;height:15px;border-radius:2px;background:var(--rp-accent);flex:none}
.rp .sec>h2 em{font-style:normal;font-size:11.5px;font-weight:500;color:#64748b}
.rp table{width:var(--rp-table-width);margin-inline:auto;border-collapse:separate;border-spacing:0;border:1px solid #cfd8e1;border-radius:10px;overflow:hidden;table-layout:fixed;font-size:calc(14px * var(--rp-table-scale))}
.rp th{background:var(--rp-accent);color:var(--rp-accent-ink);font-weight:600;font-size:calc(12.5px * var(--rp-table-scale));line-height:max(1.05,calc(var(--rp-lh) - .15));padding:var(--rp-pad-y) var(--rp-pad-x);text-align:center;vertical-align:middle;word-wrap:break-word}
.rp th+th{border-inline-start:1px solid var(--rp-th-line)}
.rp td{padding:var(--rp-pad-y) var(--rp-pad-x);text-align:center;vertical-align:middle;border-top:1px solid #e3e9ef;word-wrap:break-word;overflow-wrap:anywhere;unicode-bidi:plaintext}
.rp h1,.rp .v,.rp .nt{unicode-bidi:plaintext}
.rp td+td{border-inline-start:1px solid #eef2f6}
.rp .band+.band{margin-top:max(0px,calc(var(--rp-gap) - 1px))}
.rp .band td{font-weight:600;color:${INK};background:#fff}
.rp .band td.name{text-align:start;font-weight:700}
.rp .band td.m{color:#94a3b8;font-weight:500}
.rp .band th.g{background:var(--rp-accent-group);color:var(--rp-accent-group-ink)}
.rp .band td.ov{background:#fffbeb}
.rp .band th.fin,.rp .band td.fin{background:var(--rp-accent-soft);color:${INK}}
.rp .band th.fin{background:var(--rp-accent-deep);color:var(--rp-accent-deep-ink)}
.rp table.cmp{table-layout:auto}
.rp .cmp th,.rp .cmp td{overflow-wrap:normal;word-break:normal}
.rp .cmp td .k,.rp .cmp .nw{white-space:nowrap}
.rp .cmp thead tr+tr th{font-size:calc(11px * var(--rp-table-scale));font-weight:600;background:var(--rp-accent-group);color:var(--rp-accent-group-ink);border-top:1px solid var(--rp-th-line);border-inline-start:1px solid var(--rp-th-line);padding-block:max(1px,calc(var(--rp-pad-y) * .55))}
.rp .cmp td.kc{white-space:nowrap;padding-inline:max(2px,calc(var(--rp-pad-x) * .7))}
.rp .cmp td.kc .k{margin-top:0}
.rp.columns-balanced table.cmp,.rp.columns-balanced table.all{table-layout:fixed}
.rp.columns-content table{table-layout:auto}
.rp.contain-values th,.rp.contain-values td{max-width:100%;white-space:normal;overflow-wrap:anywhere;word-break:break-word}
.rp.contain-values .cmp .nw,.rp.contain-values .cmp td .k{white-space:normal}
.rp.contain-values .cmp td.kc .k{white-space:nowrap}
.rp.free-values th,.rp.free-values td{overflow-wrap:normal;word-break:normal}
.rp:not(.no-zebra) .cmp tbody tr:nth-child(even) td{background:#f8fafc}
.rp .cmp tr.sub td{background:var(--rp-accent-softer) !important;font-weight:700;color:${INK}}
.rp .cmp tr.sub td.lb{font-size:calc(11.5px * var(--rp-table-scale));white-space:nowrap;overflow-wrap:normal}
.rp .cmp tr.adp td{background:#ecfdf5 !important}
.rp .cmp td.d{text-align:start;font-size:calc(12.5px * var(--rp-table-scale))}
.rp .cmp td.use{font-weight:700;color:${INK};box-shadow:inset 0 -2px 0 var(--rp-accent)}
.rp .cmp td.u{font-size:calc(11px * var(--rp-table-scale));color:#475569;word-break:break-all;overflow-wrap:anywhere;text-align:start;max-width:170px}
.rp .cmp .v{display:block}
.rp .cmp .k{display:inline-block;margin-top:2px;font-size:calc(11px * var(--rp-table-scale));font-weight:700;border-radius:999px;padding:0 7px;background:#f1f5f9;color:#475569}
.rp .cmp .k.pos{background:#dcfce7;color:#166534}
.rp .cmp .k.neg{background:#fee2e2;color:#991b1b}
.rp .cmp.mono-adjustments .k,.rp .cmp.mono-adjustments .k.pos,.rp .cmp.mono-adjustments .k.neg{background:#f1f5f9;color:#000}
.rp .cmp .sum.pos{color:#166534;font-weight:700}
.rp .cmp .sum.neg{color:#991b1b;font-weight:700}
.rp .cmp td.af{font-weight:700;color:${INK}}
.rp .cmp tbody tr td.ano{background:#fff !important;font-weight:700;color:${INK};border-inline-end:1px solid #e3e9ef}
.rp .cost-ano{display:flex;align-items:stretch;gap:max(2px,calc(var(--rp-gap) * .6))}
.rp .cost-ano .cost-bands{flex:1;min-width:0}
.rp .ano-col{flex:none;display:flex;flex-direction:column;min-width:calc(64px * var(--rp-table-scale));border:1px solid #cfd8e1;border-radius:10px;overflow:hidden;text-align:center}
.rp .ano-col .ano-h{background:var(--rp-accent);color:var(--rp-accent-ink);font-weight:600;font-size:calc(12.5px * var(--rp-table-scale));line-height:max(1.05,calc(var(--rp-lh) - .15));padding:var(--rp-pad-y) var(--rp-pad-x)}
.rp .ano-col .ano-v{flex:1;display:flex;align-items:center;justify-content:center;font-weight:700;color:${INK};font-size:calc(14px * var(--rp-table-scale));padding:var(--rp-pad-y) var(--rp-pad-x);border-top:1px solid #e3e9ef}
.rp .ok{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:#059669;color:#fff;font-size:11px;font-weight:700;margin-inline-start:4px}
.rp .sm{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.rp .sm div{border:1px solid #dbe3ea;border-radius:9px;padding:5px 12px;font-size:12.5px;color:#334155;background:#f8fafc}
.rp .sm b{color:${INK};font-weight:700;margin-inline-start:6px}
.rp .sm div.a{background:#ecfdf5;border-color:#a7f3d0}
.rp .empty{border:1px dashed #cbd5e1;border-radius:10px;padding:12px;text-align:center;color:#64748b;font-size:13px}
.rp .op{display:flex;gap:8px;align-items:stretch}
.rp .ob{flex:1;min-width:0;border:1px solid #dbe3ea;border-radius:11px;padding:9px 12px;background:#fff}
.rp .ob small{display:block;font-size:11.5px;color:#64748b;font-weight:500}
.rp .ob b{display:block;font-size:17px;font-weight:700;color:${INK};margin-top:2px}
.rp .ob.fin{background:var(--rp-accent);border-color:var(--rp-accent);flex:1.35}
.rp .ob.fin small{color:var(--rp-accent-muted)}
.rp .ob.fin b{color:var(--rp-accent-ink);font-size:20px}
.rp .ob .cur{font-size:11.5px;font-weight:500;margin-inline-start:4px;opacity:.8}
.rp .wd{margin-top:7px;font-size:12.5px;color:#334155;background:#f8fafc;border-radius:9px;padding:6px 12px;border:1px solid #e2e8f0}
.rp .wd b{color:${INK}}
.rp .nt{font-size:12.5px;color:#334155;white-space:pre-wrap;border:1px solid #e2e8f0;border-radius:10px;padding:8px 12px;background:#fcfdfe}
.rp .ft{margin-top:12px;padding-top:7px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;gap:12px;font-size:11px;color:#64748b}
.rp table.all{table-layout:auto}
.rp .all th,.rp .all td{padding:var(--rp-pad-y) var(--rp-pad-x);overflow-wrap:anywhere;word-break:normal}
.rp:not(.no-zebra) .all tbody tr:nth-child(even) td{background:#f8fafc}
.rp .all td.name{text-align:start;font-weight:700;color:${INK};min-width:calc(90px + var(--rp-pad-x) * 10)}
.rp .all td.txt{text-align:start;min-width:calc(40px + var(--rp-pad-x) * 4)}
.rp .all td.total{font-weight:700;color:${INK};background:var(--rp-accent-tint)}
.rp .aph{width:calc(58px * var(--rp-photo));height:calc(42px * var(--rp-photo));border-radius:6px;object-fit:cover;border:1px solid #dbe3ea;background:#f1f5f9;display:block;margin:auto}
.rp .group .sec{margin-top:7px}
.rp.per-asset{padding:16px 18px 12px}
.rp.per-asset .hd{gap:11px;padding-bottom:8px}
.rp.per-asset .ph{width:calc(104px * var(--rp-photo));height:calc(78px * var(--rp-photo));border-radius:8px}
.rp.per-asset .sec{margin-top:var(--rp-gap)}
.rp.per-asset .opinion-top{margin-top:max(0px,calc(var(--rp-gap) - 1px))}
.rp.per-asset .opinion-top>h2{display:none}
.rp.per-asset .opinion-top .ob{padding:7px 10px;border-radius:8px}
.rp.per-asset .opinion-top .ob b{font-size:16px}
.rp.per-asset .opinion-top .ob.fin b{font-size:18px}
.rp.per-asset .opinion-top .wd{margin-top:5px;padding:5px 10px}
.rp.per-asset .ft{margin-top:8px;padding-top:5px}
.rp.combined-summary,.rp.combined-detail{padding:14px 16px 12px}
.rp.combined-summary .sec:first-of-type,.rp.combined-detail .sec:first-of-type{margin-top:0}
.rp.combined-detail .sec{margin-top:var(--rp-gap)}
.rp .ci{display:block}
.rp table.smart-fit th,.rp table.smart-fit td{white-space:normal;overflow-wrap:normal;word-break:normal;max-width:none;min-width:0}
.rp table.smart-fit .ci{white-space:normal;overflow-wrap:break-word;word-break:normal}
.rp table.smart-fit .ci .nw{white-space:normal}
.rp table.smart-fit .ci.fit-nw,.rp table.smart-fit .ci.fit-nw *,.rp table.smart-fit .ci .n,.rp table.smart-fit .ci .k{white-space:nowrap}
.rp table.smart-fit td.u .ci{word-break:break-all;overflow-wrap:anywhere}
.rp table.fit-measure{table-layout:auto !important;width:max-content !important;max-width:none !important}
.rp table.fit-measure th,.rp table.fit-measure td{max-width:none !important;min-width:0 !important}
.rp table.fit-measure .ci,.rp table.fit-measure .ci *{white-space:nowrap !important;overflow-wrap:normal !important;word-break:normal !important}
.rp table.fit-measure .ci{display:inline-block;width:max-content}
.rp table.fit-measure.fit-min .ci,.rp table.fit-measure.fit-min .ci *{white-space:normal !important}
.rp table.fit-measure.fit-min .ci{width:min-content}
.rp table.fit-measure.fit-min .ci .n,.rp table.fit-measure.fit-min .ci .k{white-space:nowrap !important}
.rp table.fit-measure.fit-min td.u .ci{word-break:break-all !important}
`;
}

/* ───────── أدوات DOM ───────── */

type Child = Node | string | null | undefined | false;

function h(tag: string, cls?: string | null, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  for (const c of children) {
    if (c == null || c === false) continue;
    el.append(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return el;
}
const num = (text: string, cls = "n") => h("span", cls, text);

/** شرائح جدولية (صف عناوين + صف قيم) تلتف على أكثر من شريحة بدل جدول أعرض من الصفحة. */
function bands(
  cells: Array<{ label: string; value: Node | string; th?: string; td?: string }>,
  perRow: number,
  /** حقول فارغة تكمل الشريحة الأخيرة لتطابق أعمدة ما قبلها (غير مطلوبة مع العرض الذكي). */
  fill = true,
): HTMLElement[] {
  const out: HTMLElement[] = [];
  // توزيع متوازن: 9 أعمدة على صفين = 5 + 4 بدل 8 + 1
  perRow = Math.ceil(cells.length / Math.ceil(cells.length / Math.max(1, perRow)));
  for (let i = 0; i < cells.length; i += perRow) {
    const slice = cells.slice(i, i + perRow);
    const table = h("table", "band");
    const cg = h("colgroup");
    slice.forEach(() => cg.append(h("col")));
    table.append(cg);
    const head = h("tr");
    const body = h("tr");
    slice.forEach((c) => {
      head.append(h("th", c.th ?? null, c.label));
      body.append(h("td", c.td ?? null, c.value));
    });
    // الشريحة الأخيرة الأقصر تبقى بعرض أعمدة الشرائح السابقة
    for (let k = slice.length; fill && k < Math.min(perRow, cells.length); k += 1) {
      cg.append(h("col"));
      head.append(h("th", null));
      body.append(h("td", null));
      (head.lastChild as HTMLElement).style.background = "#f1f5f9";
      (body.lastChild as HTMLElement).style.background = "#f8fafc";
    }
    table.append(h("thead", null, head), h("tbody", null, body));
    out.push(table);
  }
  return out;
}

function section(title: string, note?: string | null) {
  const el = h("div", "sec", h("h2", null, title, note ? h("em", null, note) : null));
  return el;
}

/* ───────── أقسام الصفحة ───────── */

interface Block {
  /** يُبنى عند الحاجة (عنصر جديد لكل محاولة قياس). */
  build: () => HTMLElement;
  /** وحدات قابلة للتقسيم (صفوف المقارنات أو شرائح بيانات/تكلفة). */
  units?: number;
  /** يبني جزءًا متصلًا من الوحدة؛ النهاية غير مشمولة. */
  buildRange?: (from: number, to: number, cont: boolean) => HTMLElement;
}

function methodLabel(ctx: RenderContext, m: AssetReportMethod) {
  return m === "market" ? ctx.L("أسلوب السوق", "Market approach") : ctx.L("أسلوب التكلفة", "Cost approach");
}

function header(ctx: RenderContext, asset: AssetReportAsset, m: AssetReportMethod, o: ReportImageOptions, cont: boolean) {
  const chips = h(
    "div",
    "chips",
    o.show.folder && asset.folder ? h("span", "chip", `${ctx.L("المجلد", "Folder")}: `, h("b", null, asset.folder)) : null,
    o.show.category && asset.category ? h("span", "chip", `${ctx.L("الفئة", "Category")}: `, h("b", null, asset.category)) : null,
    o.show.assetType && asset.atype ? h("span", "chip", `${ctx.L("نوع الأصل", "Asset type")}: `, h("b", null, asset.atype)) : null,
  );
  const kick = (o.title || ctx.L("حسابات القيمة", "Value calculations")).trim();
  const showChips = chips.childNodes.length > 0;
  const ttl = h(
    "div",
    "ttl",
    o.show.title && kick ? h("div", "kick", cont ? `${kick} · ${ctx.L("تابع", "continued")}` : kick) : null,
    o.show.assetName
      ? h("h1", null, o.mode === "combined" ? `${ctx.L("الأصل المرتبط", "Related asset")}: ${asset.name}` : asset.name)
      : null,
    !cont && showChips ? chips : null,
  );
  const showTitleArea = ttl.childNodes.length > 0;
  const badge = o.show.approach
    ? h("div", "badge", h("small", null, ctx.L("الأسلوب", "Approach")), h("b", null, methodLabel(ctx, m)))
    : null;
  const photo =
    !cont && o.show.photo && ctx.photo
      ? (() => {
          const img = h("img", "ph") as HTMLImageElement;
          img.src = ctx.photo!;
          img.alt = "";
          return img;
        })()
      : null;
  if (!photo && !showTitleArea && !badge) return null;
  return h("div", cont ? "hd c" : "hd", photo, showTitleArea ? ttl : null, badge);
}

/** مفتاح مقارنة العناوين: «الكمية» و«الكمية :» و«  الكمية» عمود واحد. */
export const normLabel = (label: string) =>
  label.replace(/[‎‏؜]/g, "").replace(/[\s:：]+/g, " ").trim().toLowerCase();

type SpecCol = AssetReportAsset["spec"][number];
interface SpecSkip {
  kinds?: string[];
  ids?: Iterable<string>;
  labels?: Iterable<string>;
}

/**
 * أعمدة بيانات الأصل بلا تكرار: عمود واحد لكل عنوان (حتى لو تكرر في إعدادات الفئة بمعرّفين)،
 * مع استبعاد ما يظهر في مكان آخر من الصورة نفسها (الكمية في رأي القيمة، السنة والحالة في جدول التكلفة…).
 */
function specColumns(asset: AssetReportAsset, o: ReportImageOptions, skip: SpecSkip = {}): SpecCol[] {
  const ids = new Set(skip.ids ?? []);
  const labels = new Set([...(skip.labels ?? [])].map(normLabel));
  const seen = new Set<string>();
  return asset.spec.filter((c) => {
    if (o.hideSpec.includes(c.id) || ids.has(c.id) || skip.kinds?.includes(c.kind)) return false;
    const key = normLabel(c.label) || c.id;
    if (labels.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** أعمدة متحدة عبر عدة أصول حسب العنوان، مع كل المعرّفات التي تحمل العنوان نفسه. */
export function groupColumnsByLabel(list: Array<{ key: string; label: string }>) {
  const out: Array<{ key: string; label: string; keys: string[] }> = [];
  const byLabel = new Map<string, (typeof out)[number]>();
  for (const item of list) {
    const norm = normLabel(item.label) || item.key;
    const found = byLabel.get(norm);
    if (found) {
      if (!found.keys.includes(item.key)) found.keys.push(item.key);
      continue;
    }
    const group = { key: item.key, label: item.label, keys: [item.key] };
    byLabel.set(norm, group);
    out.push(group);
  }
  return out;
}

function specBlock(
  ctx: RenderContext,
  asset: AssetReportAsset,
  o: ReportImageOptions,
  perRow: number,
  singleRow = false,
  skip: SpecSkip = {},
  assetNumber: string | null = null,
): Block | null {
  const cols = specColumns(asset, o, skip);
  const cells = cols.map((c) => ({
    label: c.label,
    value: c.value ? c.value : DASH,
    td: c.value ? undefined : "m",
  }));
  if (o.mode === "perAsset") {
    const assetIndex = ctx.model.assets.findIndex((item) => item.id === asset.id);
    cells.unshift({
      label: ctx.L("رقم الأصل", "Asset no."),
      value: assetIndex >= 0 ? String(assetIndex + 1) : DASH,
      td: "n",
    });
  }
  if (o.mode === "combined") {
    cells.unshift(
      { label: ctx.L("رقم الأصل", "Asset no."), value: assetNumber ?? DASH, td: "n" },
      { label: ctx.L("اسم الأصل", "Asset name"), value: asset.name || DASH, td: "name" },
    );
  }
  if (!cells.length) return null;
  const units = Math.max(1, Math.ceil(cells.length / perRow));
  const buildRange = (from: number, to: number, cont: boolean) => {
    const el = section(
      ctx.L("بيانات الأصل", "Asset data"),
      cont && o.mode === "perAsset" ? ctx.L("(تابع)", "(continued)") : null,
    );
    bands(cells.slice(from * perRow, to * perRow), perRow, o.columnSizing !== "smart").forEach((b) => {
      b.classList.add("spec-data");
      // العرض الذكي يقيس الحقول ويصغّر الخط عند الحاجة فقط، فلا يُصغَّر مسبقًا حسب عدد الأعمدة.
      if (singleRow && o.columnSizing !== "smart") {
        b.classList.add("landscape-single");
        const fontSize = Math.max(8, Math.min(12.5, 108 / Math.max(1, cells.length)));
        b.querySelectorAll<HTMLElement>("th,td").forEach((cell) => {
          cell.style.fontSize = `calc(${fontSize}px * var(--rp-table-scale))`;
          cell.style.paddingInline =
            cells.length > 10 ? "max(1px, calc(var(--rp-pad-x) * .5))" : "max(2px, calc(var(--rp-pad-x) * .85))";
        });
      }
      el.append(b);
    });
    return el;
  };
  return {
    build: () => buildRange(0, units, false),
    units,
    buildRange,
  };
}

function compBlock(ctx: RenderContext, asset: AssetReportAsset, o: ReportImageOptions, assetNumber: string | null = null): Block {
  const H = ctx.model.headers;
  const hide = new Set(o.hideMarket);
  const mk = asset.market;
  const cols = mk.cols.filter((c) => !hide.has(`c:${c.id}`));
  const showDesc = !hide.has("desc");
  const showPrice = !hide.has("price");
  const showBid = !hide.has("bid");
  const showSum = !hide.has("sum");
  const showAfter = !hide.has("after");
  const showSrc = !hide.has("src");
  const showUrl = !hide.has("url");
  const title = ctx.L("جدول المقارنات والتسويات", "Comparables and adjustments");
  const pctOn = (c: (typeof cols)[number]) => c.pct && !hide.has("k:*") && !hide.has(`k:${c.id}`);
  /** نسبة التعديل في عمود مستقل: رأس مزدوج (العنوان فوق «القيمة» و«المعامل %»). */
  const splitPct = o.pctPlacement === "column" && cols.some(pctOn);

  const head = () => {
    const top = h("tr");
    const sub = h("tr");
    const cg = h("colgroup");
    const add = (label: string, width: number | null, pctCol = false) => {
      const th = h("th", null, label) as HTMLTableCellElement;
      if (splitPct) {
        if (pctCol) th.colSpan = 2;
        else th.rowSpan = 2;
      }
      top.append(th);
      const col = h("col");
      if (width) col.style.width = `${width}px`;
      cg.append(col);
      if (pctCol) {
        sub.append(h("th", null, ctx.L("القيمة", "Value")), h("th", null, ctx.L("المعامل %", "Adj. %")));
        const pc = h("col");
        pc.style.width = "70px";
        cg.append(pc);
      }
    };
    if (assetNumber != null) add(ctx.L("رقم الأصل", "Asset no."), 64);
    add(H.n, 58);
    if (showDesc) add(H.desc, null);
    if (showPrice) add(H.price, 96);
    if (showBid) add(H.bid, 96);
    cols.forEach((c) => add(c.label, null, splitPct && pctOn(c)));
    if (showSum) add(H.sum, 84);
    if (showAfter) add(H.after, 108);
    if (showSrc) add(H.src, 92);
    if (showUrl) add(H.url, 150);
    return { rows: splitPct ? [top, sub] : [top], cg };
  };

  const pctPill = (k: number | null) =>
    h("span", k == null || k === 0 ? "k" : k > 0 ? "k pos" : "k neg", num(k == null ? "0%" : signedPct(k), "n"));

  const valueCell = (v: string, k: number | null, pct: boolean) => {
    // القيم القصيرة (موديل، سنة، حالة) لا تنكسر؛ الجدول يصغّر خطه إن لزم
    const td = h("td", null, h("span", v.length <= 14 ? "v nw" : "v", v || DASH));
    if (pct) td.append(pctPill(k));
    return td;
  };

  const subjectRow = () => {
    const tr = h("tr", "sub");
    tr.append(h("td", "lb", ctx.L("الأصل", "Subject")));
    if (showDesc) tr.append(h("td", "d", ctx.L("الأصل محل التقييم", "Subject asset")));
    if (showPrice) tr.append(h("td", null, DASH));
    if (showBid) tr.append(h("td", null, DASH));
    cols.forEach((c) => {
      const v = mk.subject[c.id] || DASH;
      tr.append(h("td", v.length <= 14 ? "nw" : null, v));
      if (splitPct && pctOn(c)) tr.append(h("td", "kc", ""));
    });
    if (showSum) tr.append(h("td", null, DASH));
    if (showAfter) tr.append(h("td", null, DASH));
    if (showSrc) tr.append(h("td", null, ""));
    if (showUrl) tr.append(h("td", null, ""));
    return tr;
  };

  const compRow = (i: number) => {
    const r = mk.rows[i]!;
    const markAdopted = r.adopted && o.show.adoptedMark;
    const tr = h("tr", markAdopted ? "adp" : null);
    tr.append(h("td", null, num(String(r.n)), markAdopted ? h("span", "ok", "✓") : null));
    if (showDesc) tr.append(h("td", "d", r.desc || DASH));
    if (showPrice) tr.append(h("td", r.basis === "price" && showBid ? "use" : null, num(money(r.price))));
    if (showBid) tr.append(h("td", r.basis === "bid" && showPrice ? "use" : null, num(money(r.bid))));
    cols.forEach((c) => {
      const f = r.f[c.id] ?? { v: "", k: null };
      if (splitPct && pctOn(c)) tr.append(valueCell(f.v, null, false), h("td", "kc", pctPill(f.k)));
      else tr.append(valueCell(f.v, f.k, pctOn(c)));
    });
    if (showSum) {
      const s = r.sum;
      tr.append(h("td", null, num(signedPct(s), `n sum ${s > 0 ? "pos" : s < 0 ? "neg" : ""}`)));
    }
    if (showAfter) tr.append(h("td", "af", num(money(r.after))));
    if (showSrc) tr.append(h("td", null, r.src || DASH));
    if (showUrl) tr.append(h("td", "u", r.url || DASH));
    return tr;
  };

  if (!mk.rows.length) {
    return {
      build: () => {
        const el = section(title);
        el.append(
          h(
            "table",
            "cmp",
            h("tbody", null, h("tr", null, h("td", "empty", ctx.L("لا توجد مقارنات لهذا الأصل بعد.", "No comparables for this asset yet.")))),
          ),
        );
        return el;
      },
    };
  }

  const build = (from: number, to: number, cont: boolean) => {
    const el = section(title, cont && o.mode === "perAsset" ? ctx.L("(تابع)", "(continued)") : null);
    const table = h("table", o.blackAdjustments ? "cmp mono-adjustments" : "cmp");
    const { rows, cg } = head();
    const tbody = h("tbody");
    // يمكن إخفاء صف الأصل المرجعي مستقلًا عن صف تعريف الأصل أعلى الجدول.
    if (o.show.subjectRow) tbody.append(subjectRow());
    for (let i = from; i < to; i += 1) tbody.append(compRow(i));
    // «رقم الأصل»: خلية واحدة مدمجة على كل صفوف الجدول في هذه الصفحة
    if (assetNumber != null && tbody.firstElementChild) {
      const cell = h("td", "n ano", num(assetNumber)) as HTMLTableCellElement;
      cell.rowSpan = tbody.children.length;
      tbody.firstElementChild.prepend(cell);
    }
    table.append(cg, h("thead", null, ...rows), tbody);
    el.append(table);
    return el;
  };
  return {
    build: () => build(0, mk.rows.length, false),
    units: Math.max(1, mk.rows.length),
    buildRange: (from, to, cont) => build(from, to, cont),
  };
}

function costBlock(
  ctx: RenderContext,
  asset: AssetReportAsset,
  o: ReportImageOptions,
  perRow: number,
  assetNumber: string | null = null,
  /** كل الأعمدة في صف واحد (مع «احتواء» إن بقي الخط مقروءًا)، وإلا الشرائح المعتادة. */
  single = false,
): Block {
  const cols = asset.cost.cols.filter((c) => !o.hideCost.includes(c.id));
  const title = ctx.L("جدول أسلوب التكلفة", "Cost approach table");
  if (!asset.cost.has || !cols.length) {
    return {
      build: () => {
        const el = section(title);
        el.append(
          h(
            "table",
            "cost-empty",
            h(
              "tbody",
              null,
              h(
                "tr",
                null,
                h(
                  "td",
                  "empty",
                  asset.cost.has
                    ? ctx.L("لم تُختر أعمدة لجدول التكلفة.", "No cost columns selected.")
                    : ctx.L("لم تُدخل تكلفة الإحلال الحديثة لهذا الأصل بعد.", "Replacement cost has not been entered for this asset."),
                ),
              ),
            ),
          ),
        );
        return el;
      },
    };
  }
  const cells = cols.map((c) => {
    const fin = c.id === "op" || c.id === "opr";
    const txt = costText(c);
    return {
      label: c.label,
      value: c.f === "text" ? txt : num(txt),
      th: fin ? "fin" : c.group ? "g" : undefined,
      td: [fin ? "fin" : "", c.manual ? "ov" : "", txt === DASH ? "m" : ""].filter(Boolean).join(" ") || undefined,
    };
  });
  // «رقم الأصل» (المجمّع): أول خلية إن كان الجدول شريحة واحدة، وإلا عمود جانبي واحد بطول الشرائح
  const numberLabel = ctx.L("رقم الأصل", "Asset no.");
  const numberFirst = assetNumber != null && (single || cells.length + 1 <= perRow);
  if (numberFirst) cells.unshift({ label: numberLabel, value: num(assetNumber), th: undefined, td: "n" });
  const numberSide = assetNumber != null && !numberFirst;
  const rowSize = single ? cells.length : perRow;
  const units = Math.max(1, Math.ceil(cells.length / rowSize));
  const buildRange = (from: number, to: number, cont: boolean) => {
    const el = section(title, cont && o.mode === "perAsset" ? ctx.L("(تابع)", "(continued)") : null);
    const list = bands(cells.slice(from * rowSize, to * rowSize), rowSize, o.columnSizing !== "smart");
    list.forEach((b) => b.classList.add("cost-data", ...(single ? ["cost-single"] : [])));
    if (numberSide) {
      const stack = h("div", "cost-bands", ...list);
      el.append(h("div", "cost-ano", h("div", "ano-col", h("div", "ano-h", numberLabel), h("div", "ano-v", num(assetNumber!))), stack));
    } else list.forEach((b) => el.append(b));
    return el;
  };
  return { build: () => buildRange(0, units, false), units, buildRange };
}

function opinionBlock(ctx: RenderContext, asset: AssetReportAsset, m: AssetReportMethod, o: ReportImageOptions): Block {
  const H = ctx.model.headers;
  const op: AssetReportOpinion = m === "market" ? asset.market.opinion : asset.cost.opinion;
  const cur = ctx.model.currency;
  const box = (label: string, value: string, cls?: string, withCur = true) =>
    h("div", cls ? `ob ${cls}` : "ob", h("small", null, label), h("b", null, num(value), withCur && value !== DASH ? h("span", "cur", cur) : null));
  return {
    build: () => {
      const el = section(ctx.L("رأي القيمة", "Value opinion"));
      if (o.mode === "perAsset") el.classList.add("opinion-top");
      const row = h(
        "div",
        "op",
        box(
          m === "market"
            ? ctx.L("المقارن المعتمد بعد التسويات", "Adopted comparable after adjustments")
            : ctx.L("قيمة الوحدة بأسلوب التكلفة", "Unit value (cost approach)"),
          money(op.base),
        ),
        asset.useF ? box(H.f, op.factor == null ? DASH : `${nfMax2.format(op.factor)}%`, undefined, false) : null,
        box(H.opr, opinionMoney(op.unit, asset.round)),
        box(ctx.L("الكمية", "Quantity"), nfMax2.format(op.qty), undefined, false),
        box(H.tot, opinionMoney(op.total, asset.round), "fin"),
      );
      el.append(row);
      if (o.show.words && ctx.words && op.total != null && Number.isFinite(op.total)) {
        const w = ctx.words(op.total);
        if (w) el.append(h("div", "wd", h("b", null, w)));
      }
      return el;
    },
  };
}

function notesBlock(ctx: RenderContext, asset: AssetReportAsset): Block | null {
  const text = [asset.desc, asset.notes].filter(Boolean).join("\n");
  if (!text) return null;
  return {
    build: () => {
      const el = section(ctx.L("الوصف والملاحظات", "Description and notes"));
      el.append(h("div", "nt", text));
      return el;
    },
  };
}

/* ───────── بناء صفحات الصور ───────── */

export interface ReportPage {
  assetId: string;
  method: AssetReportMethod;
  orientation: Exclude<ReportImageOrientation, "auto">;
  index: number;
  count: number;
  el: HTMLElement;
}

/** ينشئ حاوية قياس خارج الشاشة (يجب إزالتها بعد الانتهاء). */
export function createMeasureHost(): HTMLElement {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;left:-200000px;top:0;pointer-events:none;z-index:-1;contain:layout style";
  document.body.appendChild(host);
  return host;
}

function newPage(ctx: RenderContext, width: number, options: ReportImageOptions) {
  const o = sanitizeReportImageOptions(options);
  const page = h("div", "rp");
  page.setAttribute("dir", ctx.dir);
  page.style.width = `${width}px`;
  page.style.setProperty("--rp-table-scale", String(o.tableScale / 100));
  page.style.setProperty("--rp-table-width", `${o.tableWidthPercent}%`);
  page.style.setProperty("--rp-pad-y", `${o.cellPadY}px`);
  page.style.setProperty("--rp-pad-x", `${o.cellPadX}px`);
  page.style.setProperty("--rp-lh", String(o.lineHeight / 100));
  page.style.setProperty("--rp-gap", `${o.sectionGap}px`);
  page.style.setProperty("--rp-photo", String(o.photoScale / 100));
  for (const [name, value] of Object.entries(headerColorVars(o.headerColor))) page.style.setProperty(name, value);
  const pad = o.pagePadding;
  page.style.padding = `${Math.round(pad * 0.875)}px ${pad}px ${Math.round(pad * 0.75)}px`;
  page.classList.add(`columns-${o.columnSizing}`);
  page.classList.add(o.containCellValues ? "contain-values" : "free-values");
  if (!o.zebra) page.classList.add("no-zebra");
  const style = document.createElement("style");
  style.textContent = sheetCss(ctx.fontFamily, ctx.dir);
  page.append(style);
  return page;
}

/* ───────── العرض الذكي للأعمدة ─────────
 * يقيس كل حقل مرتين (سطر واحد، وأضيق عرض دون كسر الكلمة) ثم يوزّع عرض الجدول:
 * الأرقام والقيم القصيرة لا تلتف أبدًا، والنصوص تلتف بين الكلمات فقط، والعناوين على سطرين كحد أقصى
 * ما أمكن. إن لم يتسع الجدول يصغُر خطه تدريجيًا، ثم تُلفّ القيم النصية بين كلماتها، وأخيرًا تتسع الصورة.
 */

const FIT_NUMERIC = /^[\s\d.,%+\-−–—/:()×#٠-٩٫٬]*$/;
/** قيمة نصية بهذا الطول أو أقصر تبقى على سطر واحد. */
const FIT_SHORT = 16;
const FIT_FONT_STRICT = 10;
const FIT_FONT_FLOOR = 8.5;

interface FitCell {
  ci: HTMLElement;
  col: number;
  span: number;
  head: boolean;
  pad: number;
  numeric: boolean;
  short: boolean;
  single: boolean;
  media: boolean;
  url: boolean;
  maxC: number;
  minC: number;
}

/** خريطة الحقول إلى الأعمدة (مع الدمج الأفقي والرأسي) ولفّ محتوى كل حقل لقياسه. */
function fitCellsOf(table: HTMLTableElement): { cells: FitCell[]; ncols: number } | null {
  const rows = Array.from(table.rows);
  if (!rows.length || table.querySelector("td.empty")) return null;
  const taken: Array<Set<number>> = rows.map(() => new Set());
  const cells: FitCell[] = [];
  let ncols = 0;
  rows.forEach((row, r) => {
    let c = 0;
    for (const cell of Array.from(row.cells)) {
      while (taken[r]!.has(c)) c += 1;
      const span = Math.max(1, cell.colSpan);
      for (let dr = 0; dr < Math.max(1, cell.rowSpan) && r + dr < rows.length; dr += 1)
        for (let dc = 0; dc < span; dc += 1) taken[r + dr]!.add(c + dc);
      let ci = cell.firstElementChild as HTMLElement | null;
      if (!ci || !ci.classList.contains("ci") || cell.childNodes.length !== 1) {
        ci = document.createElement("div");
        ci.className = "ci";
        ci.append(...Array.from(cell.childNodes));
        cell.append(ci);
      }
      // القيمة نفسها دون شارة النسبة التي تظهر تحتها.
      const text = (ci.querySelector(".v")?.textContent ?? ci.textContent ?? "").replace(/\s+/g, " ").trim();
      cells.push({
        ci,
        col: c,
        span,
        head: cell.tagName === "TH",
        pad: 0,
        numeric: FIT_NUMERIC.test(text),
        short: text.length <= FIT_SHORT,
        single: !/\s/.test(text),
        media: !!ci.querySelector("img"),
        url: cell.classList.contains("u"),
        maxC: 0,
        minC: 0,
      });
      c += span;
      ncols = Math.max(ncols, c);
    }
  });
  return cells.length ? { cells, ncols } : null;
}

function measureFitCells(table: HTMLTableElement, cells: FitCell[], scale: number) {
  table.style.setProperty("--rp-table-scale", String(scale));
  table.classList.add("fit-measure");
  for (const cell of cells) cell.maxC = cell.ci.getBoundingClientRect().width;
  table.classList.add("fit-min");
  for (const cell of cells) cell.minC = cell.ci.getBoundingClientRect().width;
  table.classList.remove("fit-measure", "fit-min");
}

/** حدود كل عمود: أدنى عرض مقبول، العرض المفضّل، وعرض السطر الواحد. */
function fitColumnBounds(cells: FitCell[], ncols: number, scale: number, relaxed: boolean) {
  const min = new Array<number>(ncols).fill(0);
  const pref = new Array<number>(ncols).fill(0);
  const max = new Array<number>(ncols).fill(0);
  const rigid = new Set<FitCell>();
  const spanned: FitCell[] = [];
  for (const cell of cells) {
    const one = Math.ceil(cell.maxC + cell.pad + 1);
    const wrap = Math.ceil(cell.minC + cell.pad + 1);
    // كلمة/رمز واحد (موديل، رقم هيكل) لا يُكسر حتى عند الواصلة.
    const keepLine = cell.media || (!cell.head && !cell.url && (cell.numeric || cell.single || (!relaxed && cell.short)));
    if (keepLine) rigid.add(cell);
    const lo = keepLine ? one : Math.min(one, cell.url ? Math.max(wrap, 80 * scale) : wrap);
    // النصوص الطويلة: ثلاثة أسطر تقريبًا، والعناوين سطران، دون ضغطها إلى كلمة في كل سطر.
    const want = keepLine ? one : Math.min(one, Math.max(lo, cell.head ? one / 2 : Math.max(one / 3, 120 * scale)));
    if (cell.span > 1) {
      spanned.push(cell);
      continue;
    }
    min[cell.col] = Math.max(min[cell.col]!, lo);
    pref[cell.col] = Math.max(pref[cell.col]!, want);
    max[cell.col] = Math.max(max[cell.col]!, one);
  }
  for (const cell of spanned) {
    const cols = Array.from({ length: cell.span }, (_, i) => cell.col + i).filter((i) => i < ncols);
    const need = (arr: number[], value: number) => {
      const have = cols.reduce((s, i) => s + arr[i]!, 0);
      if (value > have) arr[cols[0]!] = arr[cols[0]!]! + (value - have);
    };
    const one = Math.ceil(cell.maxC + cell.pad + 1);
    const wrap = Math.ceil(cell.minC + cell.pad + 1);
    need(min, Math.min(one, wrap));
    need(pref, Math.min(one, Math.max(wrap, one / 2)));
    need(max, one);
  }
  for (let i = 0; i < ncols; i += 1) {
    pref[i] = Math.max(pref[i]!, min[i]!);
    max[i] = Math.max(max[i]!, pref[i]!);
  }
  return { min, pref, max, rigid, sumMin: min.reduce((s, v) => s + v, 0) };
}

/** يرفع الأعمدة نحو هدف ما ضمن المساحة المتاحة (بالتناسب مع ما ينقص كل عمود). */
function growColumns(widths: number[], target: number[], avail: number) {
  const room = avail - widths.reduce((s, v) => s + v, 0);
  if (room <= 0) return;
  const gaps = widths.map((w, i) => Math.max(0, target[i]! - w));
  const need = gaps.reduce((s, v) => s + v, 0);
  if (need <= 0) return;
  const k = Math.min(1, room / need);
  gaps.forEach((g, i) => (widths[i] = widths[i]! + g * k));
}

/** يضبط جدولًا واحدًا ويعيد مقدار ما يزيد عن المساحة المتاحة (0 إن اتسع). */
function smartFitTable(table: HTMLTableElement, target: number, baseScale: number, allowWrapValues: boolean): number {
  const prepared = fitCellsOf(table);
  if (!prepared) return Math.max(0, table.offsetWidth - target);
  const { cells, ncols } = prepared;
  table.classList.remove("smart-fit", "fit-relaxed");
  table.style.removeProperty("width");
  table.style.removeProperty("table-layout");
  for (const cell of cells) {
    const td = cell.ci.parentElement!;
    const cs = getComputedStyle(td);
    cell.pad =
      parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
  }
  const ts = getComputedStyle(table);
  const avail = Math.floor(target - parseFloat(ts.borderLeftWidth) - parseFloat(ts.borderRightWidth));

  let scale = baseScale;
  let relaxed = false;
  measureFitCells(table, cells, scale);
  let bounds = fitColumnBounds(cells, ncols, scale, relaxed);
  const shrinkTo = (floorFont: number) => {
    const floor = Math.min(baseScale, floorFont / 14);
    for (let step = 0; bounds.sumMin > avail && scale > floor + 1e-4 && step < 14; step += 1) {
      // تقدير مباشر للخط المناسب ثم تصحيح بخطوات صغيرة.
      const estimate = scale * (avail / bounds.sumMin) * 0.995;
      scale = Math.max(floor, Math.min(scale - 0.01, Math.floor(estimate * 200) / 200));
      measureFitCells(table, cells, scale);
      bounds = fitColumnBounds(cells, ncols, scale, relaxed);
    }
  };
  shrinkTo(FIT_FONT_STRICT);
  if (bounds.sumMin > avail && allowWrapValues) {
    relaxed = true;
    bounds = fitColumnBounds(cells, ncols, scale, relaxed);
    shrinkTo(FIT_FONT_FLOOR);
  }

  const widths = bounds.min.slice();
  growColumns(widths, bounds.pref, avail);
  growColumns(widths, bounds.max, avail);
  const used = widths.reduce((s, v) => s + v, 0);
  if (used < avail && used > 0) {
    const k = avail / used;
    for (let i = 0; i < ncols; i += 1) widths[i] = widths[i]! * k;
  }
  const px = widths.map((w) => Math.floor(w * 100) / 100);
  const total = px.reduce((s, v) => s + v, 0);

  let cg = Array.from(table.children).find((el) => el.tagName === "COLGROUP") as HTMLElement | undefined;
  if (!cg) {
    cg = document.createElement("colgroup");
    table.prepend(cg);
  }
  while (cg.children.length > ncols) cg.lastElementChild!.remove();
  while (cg.children.length < ncols) cg.append(document.createElement("col"));
  Array.from(cg.children).forEach((col, i) => ((col as HTMLElement).style.width = `${px[i]}px`));

  for (const cell of cells) cell.ci.classList.toggle("fit-nw", bounds.rigid.has(cell));
  table.classList.add("smart-fit");
  if (relaxed) table.classList.add("fit-relaxed");
  table.style.tableLayout = "fixed";
  table.style.width = `${Math.ceil(total + parseFloat(ts.borderLeftWidth) + parseFloat(ts.borderRightWidth))}px`;
  table.style.setProperty("--rp-table-scale", String(scale));
  table.dataset.font = String(Math.round(14 * scale * 100) / 100);
  return Math.max(0, Math.ceil(total - avail));
}

function smartFitPage(page: HTMLElement) {
  const tables = Array.from(page.querySelectorAll<HTMLTableElement>("table.cmp,table.all,table.band"));
  if (!tables.length) return;
  const pageScale = parseFloat(page.style.getPropertyValue("--rp-table-scale")) || 1;
  const widthPct = (parseFloat(page.style.getPropertyValue("--rp-table-width")) || 100) / 100;
  const allowWrapValues = page.classList.contains("contain-values");
  const run = () =>
    tables.reduce((extra, table) => {
      const box = table.parentElement;
      if (!box) return extra;
      return Math.max(extra, smartFitTable(table, box.clientWidth * widthPct, pageScale, allowWrapValues));
    }, 0);
  const extra = run();
  // ما زال أعرض بعد أصغر خط وأقصى التفاف: نوسّع الصورة بدل قص أي عمود، ثم نعيد التوزيع.
  if (extra > 1) {
    page.style.width = `${Math.ceil(page.offsetWidth + extra / widthPct + 4)}px`;
    run();
  }
}

/** يصغّر خط جدول المقارنات إن كان أعرض من الصفحة. */
function fitTables(page: HTMLElement) {
  if (page.classList.contains("columns-smart")) {
    smartFitPage(page);
    return;
  }
  // جدول التكلفة في صف واحد يُضبط بالعرض الذكي في كل الأوضاع: أعمدة أضيق ونص يلتف داخل الخلية.
  const pageScale = parseFloat(page.style.getPropertyValue("--rp-table-scale")) || 1;
  const widthPct = (parseFloat(page.style.getPropertyValue("--rp-table-width")) || 100) / 100;
  page.querySelectorAll<HTMLTableElement>("table.cost-single").forEach((table) => {
    const box = table.parentElement;
    if (box) smartFitTable(table, box.clientWidth * widthPct, pageScale, page.classList.contains("contain-values"));
  });
  let extraWidth = 0;
  page.querySelectorAll<HTMLElement>("table.cmp,table.all").forEach((table) => {
    const box = table.parentElement;
    if (!box) return;
    for (let size = 13; size >= 9.5 && table.offsetWidth > box.clientWidth + 1; size -= 0.5) {
      table.style.fontSize = `${size}px`;
      table.querySelectorAll<HTMLElement>("th").forEach((th) => (th.style.fontSize = `${Math.max(9, size - 0.5)}px`));
    }
    extraWidth = Math.max(extraWidth, table.scrollWidth - box.clientWidth);
  });
  // إذا بقي جدول أعرض من اللوحة بعد أصغر خط مسموح، نوسّع اللوحة نفسها بدل
  // قص أي عمود. التقرير سيحتوي الصورة كاملة داخل اتجاه الصفحة المختار.
  if (extraWidth > 1) page.style.width = `${Math.ceil(page.offsetWidth + extraWidth + 4)}px`;
}

export interface AggregateReportImage {
  kind: "assets" | "comparisons" | "cost";
  assetIds: string[];
  method: AssetReportMethod;
  orientation: Exclude<ReportImageOrientation, "auto">;
  index: number;
  count: number;
  displayName: string;
  el: HTMLElement;
}

/**
 * النمط الافتراضي: صورة ملخص واحدة لكل الأصول، ثم صور تفاصيل السوق/التكلفة حسب حجم الجداول.
 */
export function buildAggregateReportImages(
  assets: AssetReportAsset[],
  ctx: RenderContext,
  o: ReportImageOptions,
  host: HTMLElement,
  photos: Record<string, string | null> = {},
): AggregateReportImage[] {
  const orientation: Exclude<ReportImageOrientation, "auto"> = o.orientation === "portrait" ? "portrait" : "landscape";
  const layout: ResolvedLayout = { orientation, textSize: o.textSize };
  const width = sheetWidth(layout);
  const out: AggregateReportImage[] = [];

  // الصورة الأولى: صف واحد لكل أصل مع بياناته ورأي القيمة المعتمد.
  const assetPage = newPage(ctx, width, o);
  assetPage.classList.add("combined-summary");
  // كل عمود يظهر مرة واحدة: الكمية مع رأي القيمة، ونوع الأصل/المجلد/الفئة في أعمدتها الثابتة إن ظهرت.
  const fixedLabels = [
    o.show.assetName ? ctx.L("الأصل", "Asset") : "",
    o.show.folder ? ctx.L("المجلد", "Folder") : "",
    o.show.category ? ctx.L("الفئة", "Category") : "",
    o.show.assetType ? ctx.L("نوع الأصل", "Asset type") : "",
    o.show.approach ? ctx.L("الأسلوب", "Approach") : "",
    o.show.opinion ? ctx.model.headers.opr : "",
    o.show.opinion ? ctx.model.headers.tot : "",
    o.show.notes ? ctx.L("الوصف والملاحظات", "Description and notes") : "",
  ].filter(Boolean);
  const qtyCol = assets.flatMap((asset) => asset.spec).find((col) => col.kind === "qty");
  const showQty = o.show.opinion && !o.hideSpec.includes(qtyCol?.id ?? "qty");
  const skip: SpecSkip = {
    kinds: [...(o.show.opinion ? ["qty"] : []), ...(o.show.assetType ? ["atype"] : [])],
    labels: [...fixedLabels, ...(showQty ? [qtyCol?.label ?? ctx.L("الكمية", "Quantity")] : [])],
  };
  const specDefs = groupColumnsByLabel(
    assets.flatMap((asset) => specColumns(asset, o, skip).map((col) => ({ key: col.id, label: col.label }))),
  );
  const table = h("table", "all");
  const head = h("tr", null, h("th", null, ctx.L("رقم الأصل", "Asset no.")));
  if (o.show.photo) head.append(h("th", null, ctx.L("الصورة", "Photo")));
  if (o.show.assetName) head.append(h("th", null, ctx.L("اسم الأصل", "Asset name")));
  if (o.show.folder) head.append(h("th", null, ctx.L("المجلد", "Folder")));
  if (o.show.category) head.append(h("th", null, ctx.L("الفئة", "Category")));
  if (o.show.assetType) head.append(h("th", null, ctx.L("نوع الأصل", "Asset type")));
  if (o.show.spec) specDefs.forEach((col) => head.append(h("th", null, col.label)));
  if (o.show.approach) head.append(h("th", null, ctx.L("الأسلوب", "Approach")));
  if (o.show.opinion) {
    if (showQty) head.append(h("th", null, qtyCol?.label || ctx.L("الكمية", "Quantity")));
    head.append(h("th", null, ctx.model.headers.opr));
    head.append(h("th", null, ctx.model.headers.tot));
    if (o.show.words && ctx.words) head.append(h("th", null, ctx.L("القيمة كتابةً", "Value in words")));
  }
  if (o.show.notes) head.append(h("th", null, ctx.L("الوصف والملاحظات", "Description and notes")));
  const body = h("tbody");
  assets.forEach((asset, index) => {
    const row = h("tr", null, h("td", "n", String(index + 1)));
    if (o.show.photo) {
      const td = h("td");
      const src = photos[asset.id];
      if (src) {
        const img = h("img", "aph") as HTMLImageElement;
        img.src = src;
        img.alt = "";
        td.append(img);
      } else td.append(DASH);
      row.append(td);
    }
    if (o.show.assetName) row.append(h("td", "name", asset.name || DASH));
    if (o.show.folder) row.append(h("td", "txt", asset.folder || DASH));
    if (o.show.category) row.append(h("td", "txt", asset.category || DASH));
    if (o.show.assetType) row.append(h("td", "txt", asset.atype || DASH));
    if (o.show.spec) {
      specDefs.forEach((col) => {
        const value = asset.spec.find((c) => col.keys.includes(c.id) && c.value)?.value;
        row.append(h("td", "txt", value || DASH));
      });
    }
    if (o.show.approach) row.append(h("td", null, methodLabel(ctx, asset.method)));
    if (o.show.opinion) {
      const opinion = asset.method === "market" ? asset.market.opinion : asset.cost.opinion;
      if (showQty) row.append(h("td", "n", nfMax2.format(opinion.qty)));
      row.append(h("td", "n", opinionMoney(opinion.unit, asset.round)));
      row.append(h("td", "n total", opinionMoney(opinion.total, asset.round)));
      if (o.show.words && ctx.words) {
        row.append(h("td", "txt", opinion.total != null && Number.isFinite(opinion.total) ? ctx.words(opinion.total) || DASH : DASH));
      }
    }
    if (o.show.notes) row.append(h("td", "txt", [asset.desc, asset.notes].filter(Boolean).join(" — ") || DASH));
    body.append(row);
  });
  table.append(h("thead", null, head), body);
  const assetSection = section(ctx.L("بيانات الأصول والنتائج المعتمدة", "Asset data and adopted results"));
  assetSection.append(table);
  assetPage.append(assetSection);
  host.append(assetPage);
  fitTables(assetPage);
  out.push({
    kind: "assets",
    assetIds: assets.map((asset) => asset.id),
    method: "market",
    orientation,
    index: 1,
    count: 1,
    displayName: ctx.L("جدول جميع الأصول وحسابات القيمة", "All assets and value calculations"),
    el: assetPage,
  });

  // صور التفاصيل: كل أصول الأسلوب الأول ثم الثاني (حسب «ترتيب الأساليب»)، مع تقسيم تلقائي يحافظ على وضوح الصفوف والجداول.
  // رقم الأصل في جداول التفاصيل = رقمه في جدول الملخص أعلاه
  const numberOf = new Map(assets.map((asset, index) => [asset.id, index + 1] as const));
  for (const { asset, method } of detailSequence(assets, o.approach, o.approachOrder)) {
    const pages = buildAssetPages(asset, method, { ...ctx, photo: o.show.photo ? photos[asset.id] ?? null : null }, o, host, numberOf.get(asset.id));
    pages.forEach((page) => {
      const label = method === "market" ? ctx.L("تفاصيل أسلوب السوق", "Market approach details") : ctx.L("تفاصيل أسلوب التكلفة", "Cost approach details");
      out.push({
        kind: method === "market" ? "comparisons" : "cost",
        assetIds: [asset.id],
        method,
        orientation: page.orientation,
        index: page.index,
        count: page.count,
        displayName: `${asset.name} — ${label}`,
        el: page.el,
      });
    });
  }

  return out;
}

/** يبني صور أصل واحد لأسلوب واحد، ويقسّم التفاصيل تلقائيًا عند تجاوز مقاس صفحة مقروءة. */
export function buildAssetPages(
  asset: AssetReportAsset,
  method: AssetReportMethod,
  ctx: RenderContext,
  o: ReportImageOptions,
  host: HTMLElement,
  /** رقم الأصل في جدول الملخص (الوضع المجمّع)؛ بدونه يُستخدم ترتيبه في قائمة الأصول. */
  assetNo?: number,
): ReportPage[] {
  if (o.orientation !== "auto") return buildSheetFor(asset, method, ctx, o, host, { orientation: o.orientation, textSize: o.textSize }, assetNo);
  // «تلقائي»: نفضّل الطولي ما دام الجدول مقروءًا؛ وإلا نستخدم العرضي ثم نوزّع الصفوف حسب الارتفاع.
  const portrait = buildSheetFor(asset, method, ctx, o, host, { orientation: "portrait", textSize: o.textSize }, assetNo);
  const portraitFont = minTableFont(portrait);
  if (portraitFont >= READABLE_TABLE_FONT) return portrait;
  const landscape = buildSheetFor(asset, method, ctx, o, host, { orientation: "landscape", textSize: o.textSize }, assetNo);
  const pickLandscape = minTableFont(landscape) > portraitFont;
  (pickLandscape ? portrait : landscape).forEach((p) => p.el.remove());
  return pickLandscape ? landscape : portrait;
}

/** أصغر خط يقبله «تلقائي» للطولي، وجدول التكلفة في صف واحد (بنسبة «حجم الجداول»). */
const READABLE_TABLE_FONT = 11;

function minTableFont(pages: ReportPage[]) {
  let min = 13;
  pages.forEach((p) =>
    p.el.querySelectorAll<HTMLElement>("table.cmp,table.cost-data").forEach((t) => {
      const f = parseFloat(t.dataset.font ?? t.style.fontSize);
      if (Number.isFinite(f)) min = Math.min(min, f);
    }),
  );
  return min;
}

/**
 * يقيس جدول التكلفة في صف واحد على صفحة مؤقتة: هل يبقى خطه مقروءًا بعد الضبط؟ الحد نسبي لـ«حجم الجداول»
 * (‎data-font‎ يبدأ من 14 × الحجم)، فاختيار حجم أصغر لا يمنع الصف الواحد وحده.
 */
function costFitsOneRow(
  ctx: RenderContext,
  asset: AssetReportAsset,
  o: ReportImageOptions,
  width: number,
  perRow: number,
  assetNumber: string | null,
  host: HTMLElement,
): boolean {
  if (!asset.cost.has) return false;
  const page = newPage(ctx, width, o);
  page.classList.add(o.mode === "perAsset" ? "per-asset" : "combined-detail");
  page.append(costBlock(ctx, asset, o, perRow, assetNumber, true).build());
  host.append(page);
  fitTables(page);
  const font = parseFloat(page.querySelector<HTMLElement>("table.cost-single")?.dataset.font ?? "");
  // لم يتسع إلا بتوسيع الصورة نفسها = لا يتسع في صف واحد
  const widened = page.style.width !== `${width}px`;
  page.remove();
  const readable = Math.round(READABLE_TABLE_FONT * Math.min(1, o.tableScale / 100) * 100) / 100;
  return !widened && Number.isFinite(font) && font >= readable;
}

function buildSheetFor(
  asset: AssetReportAsset,
  method: AssetReportMethod,
  ctx: RenderContext,
  o: ReportImageOptions,
  host: HTMLElement,
  layout: ResolvedLayout,
  assetNo?: number,
): ReportPage[] {
  const width = sheetWidth(layout);
  // «رقم الأصل» في جداول الوضع المجمّع = رقمه في جدول الملخص (التفصيل يعرضه في بيانات الأصل كما كان)
  const assetNumber =
    o.mode === "combined"
      ? assetNo != null
        ? String(assetNo)
        : (() => {
            const index = ctx.model.assets.findIndex((item) => item.id === asset.id);
            return index >= 0 ? String(index + 1) : DASH;
          })()
      : null;
  const maxHeight = Math.round(width * (layout.orientation === "landscape" ? 0.72 : 1.42));
  const perRow = Math.max(4, Math.round((width - 60) / (layout.orientation === "landscape" ? 150 : 140)));
  const specSingleRow = layout.orientation === "landscape";
  const blocks: Block[] = [];
  if (o.show.opinion && o.mode === "perAsset") blocks.push(opinionBlock(ctx, asset, method, o));
  // المجمّع: فوق المقارنات حسب assetReference، وفوق التكلفة حسب costAssetData (أو إن أُخفي جدول الأسلوب، كي لا تفرغ الصورة)
  const showAssetData =
    o.show.spec &&
    (o.mode === "perAsset" || (method === "market" ? o.show.assetReference : o.show.costAssetData || !o.show.table));
  if (showAssetData) {
    // لا يتكرر عمود في الصورة نفسها: الكمية تظهر في رأي القيمة، ونوع الأصل في الترويسة،
    // والسنة والحالة وغيرهما في جدول التكلفة إن كان ظاهرًا.
    const opinionShown = o.show.opinion && o.mode === "perAsset";
    const costCols =
      o.show.table && method === "cost" && asset.cost.has ? asset.cost.cols.filter((c) => !o.hideCost.includes(c.id)) : [];
    const skip: SpecSkip = {
      kinds: [...(opinionShown ? ["qty"] : []), ...(o.mode === "perAsset" && o.show.assetType ? ["atype"] : [])],
      ids: costCols.map((c) => c.id),
      labels: [...costCols.map((c) => c.label), ...(opinionShown ? [ctx.L("الكمية", "Quantity")] : [])],
    };
    const b = specBlock(ctx, asset, o, specSingleRow ? Number.MAX_SAFE_INTEGER : perRow, specSingleRow, skip, assetNumber);
    if (b) blocks.push(b);
  }
  if (o.show.table) {
    if (method === "market") blocks.push(compBlock(ctx, asset, o, assetNumber));
    else {
      // «احتواء»: جدول التكلفة في صف واحد ما دام خطه لا يقل عن حد «تلقائي»، وإلا الشرائح المعتادة
      const single = o.containCellValues && costFitsOneRow(ctx, asset, o, width, perRow, assetNumber, host);
      blocks.push(costBlock(ctx, asset, o, perRow, assetNumber, single));
    }
  }
  if (o.show.notes && o.mode === "perAsset") {
    const b = notesBlock(ctx, asset);
    if (b) blocks.push(b);
  }

  type Part = { block: Block; from: number; to: number };
  const makePage = (parts: Part[], continued: boolean, index = 1, count = 1) => {
    const page = newPage(ctx, width, o);
    if (o.mode === "perAsset") {
      page.classList.add("per-asset");
      const pageHeader = header(ctx, asset, method, o, continued);
      if (pageHeader) page.append(pageHeader);
    } else {
      page.classList.add("combined-detail");
    }
    parts.forEach(({ block, from, to }) =>
      page.append(block.buildRange ? block.buildRange(from, to, from > 0) : block.build()),
    );
    if (o.mode === "perAsset") {
      page.append(
        h(
          "div",
          "ft",
          h("span", null, `${ctx.L("من خطوة «تقييم الأصول»", "From the asset valuation step")} · ${methodLabel(ctx, method)}`),
          h("span", null, count > 1 ? ctx.L(`صفحة ${index} من ${count}`, `Page ${index} of ${count}`) : ctx.L("صورة كاملة", "Complete image")),
        ),
      );
    }
    host.append(page);
    fitTables(page);
    return page;
  };

  const fits = (parts: Part[], continued: boolean) => {
    const page = makePage(parts, continued);
    const ok = page.offsetHeight <= maxHeight;
    page.remove();
    return ok;
  };

  const pageParts: Part[][] = [];
  let current: Part[] = [];
  for (const block of blocks) {
    const units = Math.max(1, block.units ?? 1);
    let from = 0;
    while (from < units) {
      let best = from;
      for (let to = from + 1; to <= units; to += 1) {
        const candidate = [...current, { block, from, to }];
        if (fits(candidate, pageParts.length > 0) || (!current.length && to === from + 1)) best = to;
        else break;
      }
      if (best === from) {
        if (current.length) pageParts.push(current);
        current = [];
        continue;
      }
      current.push({ block, from, to: best });
      from = best;
      if (from < units) {
        pageParts.push(current);
        current = [];
      }
    }
  }
  if (current.length || !pageParts.length) pageParts.push(current);

  const count = pageParts.length;
  return pageParts.map((parts, index) => ({
    assetId: asset.id,
    method,
    orientation: layout.orientation,
    index: index + 1,
    count,
    el: makePage(parts, index > 0, index + 1, count),
  }));
}

/* ───────── الخطوط والتحويل إلى صورة ───────── */

const FONT_CSS_URL =
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap";
export const REPORT_FONT_STACK = `"IBM Plex Sans Arabic", Tahoma, Arial, sans-serif`;
export const REPORT_FALLBACK_FONT_STACK = `Tahoma, Arial, sans-serif`;

let fontPromise: Promise<string | null> | null = null;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * ‎@font-face‎ لخط IBM Plex Sans Arabic مضمّنًا (data URLs) حتى يُرسم داخل الصورة كما في المعاينة.
 * يعيد null إن تعذّر (تُستخدم Tahoma في المعاينة والصورة معًا فتبقيان متطابقتين).
 */
export function loadEmbeddedFontCss(): Promise<string | null> {
  if (fontPromise) return fontPromise;
  fontPromise = (async () => {
    try {
      const res = await fetch(FONT_CSS_URL, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) return null;
      const css = await res.text();
      const faces = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*{[^}]*})/g)]
        .filter((m) => m[1] === "arabic" || m[1] === "latin")
        .map((m) => m[2]!);
      if (!faces.length) return null;
      const out = await Promise.all(
        faces.map(async (face) => {
          const url = /url\(([^)]+)\)/.exec(face)?.[1]?.replace(/["']/g, "");
          if (!url) return null;
          const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
          if (!r.ok) return null;
          const data = await blobToDataUrl(await r.blob());
          return face.replace(/url\([^)]+\)/, `url(${data})`);
        }),
      );
      if (out.some((f) => !f)) return null;
      await Promise.all(
        ["400", "600", "700"].map((w) => document.fonts.load(`${w} 14px "IBM Plex Sans Arabic"`, "ابج 123")),
      ).catch(() => undefined);
      if (!document.fonts.check(`700 14px "IBM Plex Sans Arabic"`, "ابج")) return null;
      return out.join("\n");
    } catch {
      return null;
    }
  })();
  return fontPromise;
}

/** يحوّل صفحة (موجودة في حاوية القياس) إلى PNG بدقة ‎scale‎. */
export async function pageToPngBlob(page: HTMLElement, fontCss: string | null, scale = 3): Promise<Blob> {
  const width = Math.ceil(page.offsetWidth);
  const height = Math.ceil(page.offsetHeight);
  const clone = page.cloneNode(true) as HTMLElement;
  clone.style.margin = "0";
  const xhtml = new XMLSerializer().serializeToString(clone);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    (fontCss ? `<defs><style>${escapeXml(fontCss)}</style></defs>` : "") +
    `<foreignObject x="0" y="0" width="${width}" height="${height}">${xhtml}</foreignObject></svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const img = new Image();
  img.decoding = "sync";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("تعذّر رسم الصورة."));
    img.src = url;
  });
  await img.decode().catch(() => undefined);
  const canvas = document.createElement("canvas");
  // الصفحة الناتجة لا تُقص. نخفض كثافة البكسل فقط عند الاقتراب من حدود Canvas الشائعة.
  const maxEdge = 16_000;
  const maxPixels = 48_000_000;
  const safeScale = Math.min(
    scale,
    maxEdge / Math.max(1, width, height),
    Math.sqrt(maxPixels / Math.max(1, width * height)),
  );
  canvas.width = Math.max(1, Math.round(width * safeScale));
  canvas.height = Math.max(1, Math.round(height * safeScale));
  const g = canvas.getContext("2d");
  if (!g) throw new Error("تعذّر رسم الصورة.");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.scale(safeScale, safeScale);
  g.drawImage(img, 0, 0, width, height);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("تعذّر إنشاء الصورة."))), "image/png"),
  );
}

function escapeXml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** صورة مصغّرة (data URL) لصورة الأصل في الترويسة. */
export async function thumbnailDataUrl(src: string, max = 420): Promise<string | null> {
  try {
    // ملفات المشروع من نفس الموقع؛ روابط التخزين الخارجي تُجلب بدون بيانات الدخول (CORS)
    const res = await fetch(src, { credentials: "same-origin", mode: "cors" });
    if (!res.ok) return null;
    const bitmap = await createImageBitmap(await res.blob());
    const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * k));
    canvas.height = Math.max(1, Math.round(bitmap.height * k));
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.86);
  } catch {
    return null;
  }
}
