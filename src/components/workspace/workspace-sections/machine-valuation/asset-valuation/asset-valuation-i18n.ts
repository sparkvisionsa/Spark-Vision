/**
 * الواجهة الإنجليزية لصفحة «تقييم الأصول».
 *
 * الصفحة منقولة من مصدر عربي (المحرّك + الهيكل + الأنماط)، لذلك تُترجم نصوصها عند التركيب:
 *  - نصوص المحرّك تمر عبر `HOST.tr` (انظر scripts/asset-valuation/i18n-engine.cjs).
 *  - الهيكل والأنماط يُترجمان كاملين، والأنماط تُعكس من اليمين لليسار إلى اليسار لليمين.
 *  - القيم الافتراضية المحفوظة (الحالات، الأعمدة، الفئات، أنواع الأصول) تبقى عربية في قاعدة البيانات،
 *    فتُعرض مترجمة وتُعاد للعربية عند الحفظ — فلا تتأثر الواجهة العربية ولا بقية النظام.
 */
import { AV_EN_PHRASES, AV_EN_RUNS } from "./asset-valuation-i18n-en";
import { AV_VOCAB } from "./asset-valuation-vocab";

export type AvLang = "ar" | "en";
export type AvTranslate = (text: string) => string;

const AR_LETTERS = "\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF";
/** A run of Arabic text: Arabic characters with single spaces / joiners between them. */
const AR_RUN = new RegExp(`[${AR_LETTERS}](?:[${AR_LETTERS}\\u200c\\u200f ]*[${AR_LETTERS}])?`, "g");
const PUNCT: Record<string, string> = { "«": "“", "»": "”", "؟": "?", "،": ",", "؛": ";", "٪": "%", "←": "→" };
const PUNCT_RE = /[«»؟،؛٪←]/g;
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PHRASE_RE = new RegExp(
  [...AV_EN_PHRASES].sort((a, b) => b[0].length - a[0].length).map(([ar]) => escapeRe(ar)).join("|"),
  "g",
);
const PHRASES = new Map(AV_EN_PHRASES);
/**
 * صياغة عربية معتمدة لبعض نصوص المصدر في الواجهة العربية (المحرّك مولَّد ولا يُعدَّل يدويًا):
 * تُستبدل الكلمة كاملة فقط، فلا تتأثر القيم المحفوظة ولا الإنجليزية.
 */
const AR_WORDING = new Map<string, string>([["ناقص", "غير مكتمل"]]);
const arabicWording: AvTranslate = (text) => (typeof text === "string" ? AR_WORDING.get(text) ?? text : text);
const warned = new Set<string>();

/** Arabic → English for the page's own text (in the Arabic interface: the approved wording only). */
export function createAvTranslator(lang: AvLang): AvTranslate {
  if (lang !== "en") return arabicWording;
  const cache = new Map<string, string>();
  return (text) => {
    if (typeof text !== "string" || !text) return text;
    const hit = cache.get(text);
    if (hit !== undefined) return hit;
    const out = text
      .replace(PHRASE_RE, (m) => PHRASES.get(m) ?? m)
      .replace(AR_RUN, (run) => {
        const en = AV_EN_RUNS[run];
        if (en !== undefined) return en;
        // جداول الأرقام العربية/الفارسية تُستخدم لتحويل الأرقام وتبقى كما هي
        if (/^[٠-٩۰-۹]+$/.test(run)) return run;
        if (process.env.NODE_ENV !== "production" && !warned.has(run)) {
          warned.add(run);
          console.warn("[asset-valuation] missing English text:", run);
        }
        return run;
      })
      .replace(PUNCT_RE, (c) => PUNCT[c] ?? c);
    cache.set(text, out);
    return out;
  };
}

/** The page markup in the interface language (the source page is `.app[dir=rtl]`). */
export function avMarkup(markup: string, lang: AvLang, tr: AvTranslate): string {
  if (lang !== "en") {
    return markup.replace('data-f="todo" aria-pressed="false">ناقص<', 'data-f="todo" aria-pressed="false">غير مكتمل<');
  }
  return tr(markup.replace('<div class="app" dir="rtl">', '<div class="app" dir="ltr">'));
}

// ---------------------------------------------------------------------------------------------
// Styles: the source CSS is written for a right-to-left page with physical left/right values.
// For English the whole sheet is mirrored, the way rtlcss does it, then a few icon rules follow.
// ---------------------------------------------------------------------------------------------

const SWAP_SIDE = (text: string) => text.replace(/left|right/g, (m) => (m === "left" ? "right" : "left"));
/** Splits a CSS value on top-level spaces (keeps calc(…) / var(…) together). */
function splitValue(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of value) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (/\s/.test(ch) && depth === 0) {
      if (cur) parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}

const FOUR_SIDED = new Set(["margin", "padding", "border-width", "border-color", "border-style", "inset", "scroll-margin", "scroll-padding"]);

function mirrorDeclaration(prop: string, rawValue: string): [string, string] {
  const important = /!important\s*$/i.test(rawValue);
  let value = rawValue.replace(/\s*!important\s*$/i, "").trim();
  const p = prop.toLowerCase();
  let outProp = prop;

  if (p === "left" || p === "right") {
    // 50% + translate(-50%) centres the element: mirroring it would push it off-centre
    if (value !== "50%") outProp = p === "left" ? "right" : "left";
  } else if (/^(margin|padding)-(left|right)$/.test(p) || /^border-(left|right)(-|$)/.test(p)) {
    outProp = SWAP_SIDE(p);
    value = value.replace(/safe-area-inset-(left|right)/g, (m) => SWAP_SIDE(m));
  } else if (/^border-(top|bottom)-(left|right)-radius$/.test(p)) {
    outProp = SWAP_SIDE(p);
  } else if (p === "text-align" || p === "float" || p === "clear") {
    value = value.replace(/^(left|right)$/, (m) => SWAP_SIDE(m));
  } else if (p === "background-position" || p === "background-position-x") {
    value = SWAP_SIDE(value);
  } else if (FOUR_SIDED.has(p)) {
    const v = splitValue(value);
    if (v.length === 4) value = [v[0], v[3], v[2], v[1]].join(" ");
  } else if (p === "border-radius" && !value.includes("/")) {
    const v = splitValue(value);
    if (v.length === 2) value = [v[1], v[0]].join(" ");
    else if (v.length === 3) value = [v[1], v[0], v[1], v[2]].join(" ");
    else if (v.length === 4) value = [v[1], v[0], v[3], v[2]].join(" ");
  } else if (p === "transform" || p === "rotate") {
    // a mirrored shape needs the opposite rotation (chevrons, the legend arrow…)
    value = value.replace(/rotate\((-?)([\d.]+)deg\)/g, (_m, sign: string, deg: string) =>
      Number(deg) === 0 || Number(deg) === 180 || Number(deg) === 360 ? `rotate(${sign}${deg}deg)` : `rotate(${sign ? "" : "-"}${deg}deg)`,
    );
  } else if (p === "cursor") {
    value = value.replace(/\b(e|w)-resize\b/, (m) => (m[0] === "e" ? "w-resize" : "e-resize"));
  }
  return [outProp, important ? `${value}!important` : value];
}

export function mirrorCss(css: string): string {
  // a declaration follows "{" or ";" — selectors with pseudo-classes never reach the known properties
  return css.replace(/([{;]\s*)([-a-zA-Z]+)(\s*:\s*)([^;{}]*)/g, (whole, lead: string, prop: string, colon: string, value: string) => {
    if (!value.trim()) return whole;
    const [p, v] = mirrorDeclaration(prop, value);
    return lead + p + colon + v;
  });
}

/**
 * English-only additions:
 *  - direction-dependent icons (chevrons, arrows, the fold / strip icons) point the other way;
 *  - the % sign follows the number (Arabic writes it first: ‎٪5‎);
 *  - the longer English progress label keeps a gap before its percentage.
 */
const LTR_EXTRA = `
svg:has(> path[d="M15 6l-6 6 6 6"]),svg:has(> path[d="M9 6l6 6-6 6"]),svg:has(> path[d="M13 6l6 6-6 6M5 6l6 6-6 6"]),
svg:has(> path[d="M19 12H5M12 19l-7-7 7-7"]),svg:has(> path[d="M7 9l3 3-3 3"]),svg:has(> #lbLayP){transform:scaleX(-1)}
.kc>span,.kc>i{order:1}
.progress .row{gap:6px}
`;

/** The page styles in the interface language: translated content strings + a mirrored layout for English. */
export function avStyles(css: string, lang: AvLang, tr: AvTranslate): string {
  if (lang !== "en") return css;
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return mirrorCss(tr(noComments)) + LTR_EXTRA;
}

// ---------------------------------------------------------------------------------------------
// Stored vocabulary: default labels saved in project settings and on assets stay Arabic.
// ---------------------------------------------------------------------------------------------

export interface AvVocab {
  toEn<T>(value: T): T;
  toAr<T>(value: T): T;
}

const CATEGORY_AR = /^فئة (\d+)$/;
const CATEGORY_EN = /^Category (\d+)$/;

function deepMap<T>(value: T, fn: (s: string) => string): T {
  if (typeof value === "string") return fn(value) as unknown as T;
  if (Array.isArray(value)) return value.map((item) => deepMap(item, fn)) as unknown as T;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = deepMap(v, fn);
    return out as T;
  }
  return value;
}

/**
 * Maps every string that is exactly one of the default labels (deeply, values only — keys and ids
 * are untouched). The mapping is one-to-one, so load → save keeps the stored Arabic as it was.
 */
export function createAvVocab(lang: AvLang, tr: AvTranslate): AvVocab {
  if (lang !== "en") return { toEn: (v) => v, toAr: (v) => v };
  const arToEn = new Map<string, string>();
  const enToAr = new Map<string, string>();
  for (const ar of AV_VOCAB) {
    const en = tr(ar);
    if (en === ar) continue;
    const taken = enToAr.get(en);
    if (taken !== undefined && taken !== ar) {
      if (process.env.NODE_ENV !== "production") console.warn("[asset-valuation] two labels share one English name:", en);
      continue;
    }
    arToEn.set(ar, en);
    enToAr.set(en, ar);
  }
  const en = (s: string) => arToEn.get(s) ?? s.replace(CATEGORY_AR, "Category $1");
  const ar = (s: string) => enToAr.get(s) ?? s.replace(CATEGORY_EN, "فئة $1");
  return { toEn: (v) => deepMap(v, en), toAr: (v) => deepMap(v, ar) };
}
