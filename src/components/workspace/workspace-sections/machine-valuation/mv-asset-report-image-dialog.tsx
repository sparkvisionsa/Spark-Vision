"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  ImagePlus,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type {
  AssetReportMethod,
  AssetReportModel,
  AssetReportSource,
  AssetValuationDetail,
} from "./asset-valuation/asset-valuation-engine";
import { arabicRiyalWordsOverLimit, numberToArabicRiyalWords } from "./mv-arabic-number-words";
import {
  REPORT_FALLBACK_FONT_STACK,
  REPORT_FONT_STACK,
  approachesFor,
  approachSequence,
  buildAggregateReportImages,
  buildAssetPages,
  createMeasureHost,
  DEFAULT_HEADER_COLOR,
  defaultReportImageOptions,
  densityOf,
  detailSequence,
  groupColumnsByLabel,
  isHexColor,
  loadEmbeddedFontCss,
  mergeReportImageOptions,
  REPORT_IMAGE_DENSITY,
  REPORT_IMAGE_LIMITS,
  pageToPngBlob,
  thumbnailDataUrl,
  type RenderContext,
  type ReportImageApproach,
  type ReportImageApproachOrder,
  type ReportImageDensity,
  type ReportImageMode,
  type ReportImageOptions,
} from "./mv-asset-report-image-render";
import {
  assetReportImageCounts,
  loadAccountingStore,
  publishAssetReportImages,
  type AssetReportImageFile,
} from "./mv-asset-report-image-publish";

type Scope = "current" | "folder" | "all";
const PREFS_KEY = "mv:asset-report-image:v6";
/** الإصدار السابق: تُنقل اختياراته كما هي، عدا الكثافة وعرض الأعمدة فتأخذ الافتراضي الجديد (مضغوط جدًا + ذكي). */
const PREV_PREFS_KEY = "mv:asset-report-image:v5";

/** القيمة بالحروف في الصورة: فوق حد التفقيط تظهر رسالة واضحة بدل نص ناقص. */
function assetValueWords(value: number): string {
  return numberToArabicRiyalWords(value) || (arabicRiyalWordsOverLimit(value) ? "المبلغ أكبر من أن يُكتب بالحروف" : "");
}

function readPrefs(): { options: ReportImageOptions | null; scope: Scope } {
  try {
    type Stored = { options?: Partial<ReportImageOptions>; scope?: Scope } | null;
    let raw = JSON.parse(localStorage.getItem(PREFS_KEY) || "null") as Stored;
    if (!raw) {
      raw = JSON.parse(localStorage.getItem(PREV_PREFS_KEY) || "null") as Stored;
      if (raw?.options) {
        const options = { ...raw.options };
        for (const key of ["cellPadY", "cellPadX", "lineHeight", "pagePadding", "sectionGap", "columnSizing"] as const) delete options[key];
        raw = { ...raw, options };
      }
    }
    return { options: (raw?.options as ReportImageOptions | undefined) ?? null, scope: raw?.scope ?? "all" };
  } catch {
    return { options: null, scope: "all" };
  }
}

/** ألوان جاهزة لرأس الجداول؛ الأول هو الافتراضي. */
const HEADER_COLORS: Array<{ value: string; ar: string; en: string }> = [
  { value: DEFAULT_HEADER_COLOR, ar: "أزرق (افتراضي)", en: "Blue (default)" },
  { value: "#1E3A5F", ar: "كحلي", en: "Navy" },
  { value: "#0F766E", ar: "فيروزي", en: "Teal" },
  { value: "#166534", ar: "أخضر", en: "Green" },
  { value: "#7F1D1D", ar: "عنابي", en: "Maroon" },
  { value: "#8A6A1F", ar: "ذهبي", en: "Gold" },
  { value: "#5B21B6", ar: "بنفسجي", en: "Purple" },
  { value: "#334155", ar: "رمادي داكن", en: "Slate" },
  { value: "#111827", ar: "أسود", en: "Black" },
];

/* ───────── عناصر صغيرة ───────── */

function Group({
  title,
  children,
  hint,
  collapsible = false,
  defaultOpen = false,
}: {
  title: string;
  children: ReactNode;
  hint?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
}) {
  const shell = "mx-3 mt-3 rounded-xl border border-slate-200 bg-white shadow-sm";
  if (collapsible) {
    return (
      <details className={cn(shell, "group overflow-hidden")} open={defaultOpen || undefined}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 marker:content-none">
          <div className="min-w-0">
            <h3 className="text-[12.5px] font-bold text-slate-800">{title}</h3>
            {hint ? <p className="mt-0.5 text-[11px] leading-5 text-slate-500">{hint}</p> : null}
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-slate-100 px-3.5 py-3">{children}</div>
      </details>
    );
  }
  return (
    <section className={cn(shell, "px-3.5 py-3")}>
      <h3 className="text-[12.5px] font-bold text-slate-800">{title}</h3>
      {hint ? <p className="mt-0.5 text-[11.5px] leading-5 text-slate-500">{hint}</p> : null}
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Segmented<T extends string>({ value, onChange, options, label }: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string; disabled?: boolean }>;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-slate-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-8 rounded-lg px-2 py-1 text-[12px] font-bold leading-4 transition disabled:opacity-40",
            value === o.value ? "bg-white text-slate-900 shadow-sm ring-1 ring-black/5" : "text-slate-500 hover:text-slate-800",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Tick({ checked, onChange, label, disabled }: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label className={cn("flex items-center gap-2 py-1 text-[12.5px] font-semibold", disabled ? "opacity-40" : "cursor-pointer text-slate-700")}>
      <input
        type="checkbox"
        className="h-4 w-4 accent-[#0C447C]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function Chips({ items, hidden, onToggle, label }: {
  items: Array<{ key: string; label: string }>;
  hidden: string[];
  onToggle: (key: string) => void;
  label: string;
}) {
  if (!items.length) return null;
  return (
    <div className="mt-1.5">
      <p className="mb-1 text-[11.5px] font-bold text-slate-500">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => {
          const on = !hidden.includes(item.key);
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(item.key)}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-bold transition",
                on
                  ? "border-[#0C447C] bg-[#0C447C] text-white"
                  : "border-slate-200 bg-white text-slate-400 line-through decoration-slate-300 hover:text-slate-600",
              )}
            >
              {on ? <Check className="h-3 w-3" /> : null}
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Slider({ id, label, value, min, max, step = 1, onChange, format, disabled }: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  disabled?: boolean;
}) {
  return (
    <div className={cn("mt-2", disabled && "opacity-40")}>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[11.5px] font-bold text-slate-600">
          {label}
        </label>
        <output htmlFor={id} className="min-w-12 text-left text-[12px] font-black tabular-nums text-[#0C447C]" dir="ltr">
          {format ? format(value) : `${value}px`}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-0.5 h-2 w-full cursor-pointer accent-[#0C447C] disabled:cursor-not-allowed"
      />
    </div>
  );
}

function SubHead({ children }: { children: ReactNode }) {
  return <p className="mb-0.5 mt-3 border-t border-slate-100 pt-2.5 text-[11.5px] font-black text-slate-800 first:mt-0 first:border-t-0 first:pt-0">{children}</p>;
}

function HeaderColorPicker({ value, onChange, L }: {
  value: string;
  onChange: (value: string) => void;
  L: (ar: string, en: string) => string;
}) {
  const current = value.toLowerCase();
  const custom = !HEADER_COLORS.some((c) => c.value.toLowerCase() === current);
  return (
    <div>
      <div role="radiogroup" aria-label={L("لون رأس الجداول", "Table header color")} className="flex flex-wrap items-center gap-1.5">
        {HEADER_COLORS.map((c) => {
          const on = c.value.toLowerCase() === current;
          return (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={L(c.ar, c.en)}
              title={L(c.ar, c.en)}
              onClick={() => onChange(c.value)}
              className={cn(
                "grid h-7 w-7 place-items-center rounded-full ring-offset-2 transition hover:scale-110",
                on ? "ring-2 ring-slate-900" : "ring-1 ring-black/10",
              )}
              style={{ background: c.value }}
            >
              {on ? <Check className="h-3.5 w-3.5 text-white drop-shadow" /> : null}
            </button>
          );
        })}
        <label
          title={L("لون مخصص", "Custom color")}
          className={cn(
            "relative grid h-7 w-7 cursor-pointer place-items-center overflow-hidden rounded-full ring-offset-2 transition hover:scale-110",
            custom ? "ring-2 ring-slate-900" : "ring-1 ring-black/10",
          )}
          style={{ background: custom ? value : "conic-gradient(#ef4444,#f59e0b,#22c55e,#06b6d4,#6366f1,#d946ef,#ef4444)" }}
        >
          {custom ? <Check className="h-3.5 w-3.5 text-white drop-shadow" /> : null}
          <input
            type="color"
            value={value}
            aria-label={L("لون مخصص", "Custom color")}
            onChange={(e) => isHexColor(e.target.value) && onChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
      </div>
      <div className="mt-1.5 flex items-center gap-2 text-[11px] font-semibold text-slate-500">
        <span className="inline-block h-3 w-8 rounded-sm" style={{ background: value }} />
        <span dir="ltr" className="font-mono uppercase">{value}</span>
        {current !== DEFAULT_HEADER_COLOR.toLowerCase() ? (
          <button type="button" onClick={() => onChange(DEFAULT_HEADER_COLOR)} className="ms-auto text-[#0C447C] underline-offset-2 hover:underline">
            {L("الأزرق الافتراضي", "Default blue")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/* ───────── النافذة ───────── */

export default function MvAssetReportImageDialog({
  open,
  onClose,
  projectId,
  source,
  loadDetail,
  lang,
  onOpenReport,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  source: AssetReportSource | null;
  loadDetail: (id: string) => Promise<AssetValuationDetail>;
  lang: "ar" | "en";
  onOpenReport: () => void;
}) {
  const L = useCallback((ar: string, en: string) => (lang === "en" ? en : ar), [lang]);
  const dir = lang === "en" ? "ltr" : "rtl";
  const [model, setModel] = useState<AssetReportModel | null>(null);
  const [scope, setScope] = useState<Scope>("all");
  const [options, setOptions] = useState<ReportImageOptions>(() => defaultReportImageOptions());
  /** المعاينة تتبع الإعدادات دون أن تبطئ تحريك المنزلقات. */
  const previewOptions = useDeferredValue(options);
  const initialOptions = useRef(options);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [font, setFont] = useState<string | null | undefined>(undefined);
  const [photos, setPhotos] = useState<Record<string, string | null>>({});
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [busy, setBusy] = useState<{ text: string; done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ tone: "ok" | "error"; text: string; report?: boolean } | null>(null);
  const [armed, setArmed] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const [settingsCollapsed, setSettingsCollapsed] = useState(false);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLElement | null>(null);
  const loadingPhotos = useRef(new Set<string>());

  /* فتح: بيانات حديثة من الصفحة + التفضيلات المحفوظة + صور التقرير الحالية */
  const refresh = useCallback(() => {
    if (!source) return;
    setModel(source.model());
  }, [source]);

  useEffect(() => {
    if (!open || !source) return;
    const m = source.model();
    const prefs = readPrefs();
    setModel(m);
    setScope(prefs.scope);
    setOptions(mergeReportImageOptions(defaultReportImageOptions(m), prefs.options));
    setResult(null);
    setPreviewIdx(0);
    setSettingsCollapsed(false);
    void loadEmbeddedFontCss().then(setFont);
    void loadAccountingStore(projectId)
      .then((store) => setCounts(assetReportImageCounts(store)))
      .catch(() => undefined);
  }, [open, projectId, source]);

  useEffect(() => {
    // لا تُكتب القيم الافتراضية الأولى فوق التفضيلات المحفوظة قبل تحميلها
    if (!open || options === initialOptions.current) return;
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ options, scope }));
    } catch {
      /* التخزين غير متاح */
    }
  }, [open, options, scope]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose, open]);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  /* حاوية القياس */
  useEffect(() => {
    if (!open) return;
    const host = createMeasureHost();
    hostRef.current = host;
    return () => {
      host.remove();
      hostRef.current = null;
    };
  }, [open]);

  const ids = useMemo(() => {
    if (!source || !model) return [] as string[];
    if (scope === "all") return source.all();
    if (scope === "folder") return source.inFolder();
    const cur = source.current();
    return cur ? [cur] : [];
  }, [model, scope, source]);
  const assets = useMemo(
    () => (model ? ids.map((id) => model.assets.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a) : []),
    [ids, model],
  );
  const previewAsset = assets[Math.min(previewIdx, Math.max(0, assets.length - 1))] ?? null;
  /** عند اختيار عدة أصول تُتخطى الأصول التي لم يُحدَّد لها رأي قيمة بعد (صفحاتها فارغة). */
  const hasValue = useCallback(
    (a: (typeof assets)[number]) =>
      approachesFor(a, options.approach).some((m) => (m === "market" ? a.market.opinion.unit : a.cost.opinion.unit) != null),
    [options.approach],
  );
  /** صورة حسابات القيمة تُنتج فقط لأصل محفوظ «✓ التقييم مكتمل». */
  const incomplete = useMemo(() => assets.filter((a) => !a.complete), [assets]);
  const targets = useMemo(
    () => assets.filter((a) => a.complete && (scope === "current" || hasValue(a))),
    [assets, hasValue, scope],
  );
  const skipped = assets.length - incomplete.length - targets.length;
  const previewBlocked = options.mode === "perAsset" && !!previewAsset && !previewAsset.complete;
  const folderName = source?.folder() ?? null;
  const usesMarket = options.mode === "combined"
    ? assets.some((a) => a.market.rows.length > 0)
    : assets.some((a) => approachesFor(a, options.approach).includes("market"));
  const usesCost = assets.some((a) => approachesFor(a, options.approach).includes("cost"));

  /* صورة الأصل للترويسة */
  const ensurePhoto = useCallback(
    async (assetId: string): Promise<string | null> => {
      if (assetId in photos) return photos[assetId] ?? null;
      try {
        const detail = await loadDetail(assetId);
        const pick =
          detail.images.find((im) => im.key === detail.mainKey) ??
          detail.images.find((im) => im.report) ??
          detail.images[0];
        const data = pick ? await thumbnailDataUrl(pick.src) : null;
        setPhotos((p) => ({ ...p, [assetId]: data }));
        return data;
      } catch {
        setPhotos((p) => ({ ...p, [assetId]: null }));
        return null;
      }
    },
    [loadDetail, photos],
  );

  const ensurePhotosFor = useCallback(
    async (list: typeof assets) => {
      const ready: Record<string, string | null> = { ...photos };
      for (const asset of list) {
        if (!options.show.photo) break;
        ready[asset.id] = asset.id in ready ? ready[asset.id] ?? null : await ensurePhoto(asset.id);
      }
      return ready;
    },
    [ensurePhoto, options.show.photo, photos],
  );

  useEffect(() => {
    if (!open || !options.show.photo) return;
    const wanted = options.mode === "combined" ? targets : previewAsset ? [previewAsset] : [];
    const missing = wanted.filter((asset) => !(asset.id in photos) && !loadingPhotos.current.has(asset.id));
    if (!missing.length) return;
    missing.forEach((asset) => loadingPhotos.current.add(asset.id));
    void (async () => {
      for (const asset of missing) {
        try {
          await ensurePhoto(asset.id);
        } finally {
          loadingPhotos.current.delete(asset.id);
        }
      }
    })();
  }, [ensurePhoto, open, options.mode, options.show.photo, photos, previewAsset, targets]);

  const ctxFor = useCallback(
    (photo: string | null): RenderContext | null =>
      model
        ? {
            model,
            dir,
            L,
            fontFamily: font ? REPORT_FONT_STACK : REPORT_FALLBACK_FONT_STACK,
            photo,
            words: lang === "ar" ? assetValueWords : undefined,
          }
        : null,
    [L, dir, font, lang, model],
  );

  /* المعاينة: نفس الصورة الكاملة، مصغّرة لعرض اللوحة */
  useEffect(() => {
    const box = previewRef.current;
    const host = hostRef.current;
    if (!open || !box || !host || font === undefined) return;
    box.replaceChildren();
    const o = previewOptions;
    if (o.mode === "perAsset" && (!previewAsset || !previewAsset.complete)) {
      setPageCount(0);
      return;
    }
    if (o.mode === "combined" && !targets.length) {
      setPageCount(0);
      return;
    }
    const ctx = ctxFor(o.mode === "perAsset" && o.show.photo && previewAsset ? photos[previewAsset.id] ?? null : null);
    if (!ctx) return;
    const pages = o.mode === "combined"
      ? buildAggregateReportImages(targets, ctx, o, host, photos)
      : detailSequence([previewAsset!], o.approach, o.approachOrder).flatMap(({ method }) =>
          buildAssetPages(previewAsset!, method, ctx, o, host),
        );
    const avail = Math.max(240, box.clientWidth - 2);
    for (const page of pages) {
      const w = page.el.offsetWidth;
      const hgt = page.el.offsetHeight;
      const k = Math.min(1, avail / w);
      const frame = document.createElement("div");
      frame.className = "mx-auto mb-2 overflow-hidden rounded-lg bg-white shadow-md ring-1 ring-slate-200";
      frame.style.width = `${Math.round(w * k)}px`;
      frame.style.height = `${Math.round(hgt * k)}px`;
      page.el.style.transformOrigin = dir === "rtl" ? "top right" : "top left";
      page.el.style.transform = `scale(${k})`;
      frame.append(page.el);
      box.append(frame);
    }
    host.replaceChildren();
    setPageCount(pages.length);
  }, [ctxFor, dir, font, open, previewOptions, photos, previewAsset, settingsCollapsed, targets]);

  /* قوائم الأعمدة (اتحاد أعمدة الأصول المختارة) */
  const columnLists = useMemo(() => {
    // عمود واحد لكل عنوان حتى لو تكرر بمعرّفين في إعدادات الفئات
    const uniq = (list: Array<{ key: string; label: string }>) => groupColumnsByLabel(list);
    const spec = uniq(assets.flatMap((a) => a.spec.map((c) => ({ key: c.id, label: c.label }))));
    const H = model?.headers;
    const marketFixed = H
      ? [
          { key: "desc", label: H.desc },
          { key: "price", label: H.price },
          { key: "bid", label: H.bid },
        ]
      : [];
    const marketCols = assets.flatMap((a) => a.market.cols.map((c) => ({ key: `c:${c.id}`, label: c.label })));
    const marketEnd = H
      ? [
          { key: "sum", label: H.sum },
          { key: "after", label: H.after },
          { key: "src", label: H.src },
          { key: "url", label: H.url },
        ]
      : [];
    const cost = uniq(assets.flatMap((a) => a.cost.cols.map((c) => ({ key: c.id, label: c.label }))));
    return { spec, market: uniq([...marketFixed, ...marketCols, ...marketEnd]), cost };
  }, [assets, model]);

  // رسالة النتيجة السابقة لا تبقى بعد تغيير الاختيار
  useEffect(() => {
    if (!busy) setResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, scope]);

  const set = (patch: Partial<ReportImageOptions>) => setOptions((o) => ({ ...o, ...patch }));
  const toggleIn = (key: "hideSpec" | "hideMarket" | "hideCost", value: string, group: string[] = [value]) =>
    setOptions((o) => {
      const list = o[key];
      const hiding = !group.every((v) => list.includes(v));
      if (key === "hideMarket" && hiding) {
        // يبقى عمود سعر واحد على الأقل
        if ((group.includes("price") && list.includes("bid")) || (group.includes("bid") && list.includes("price"))) return o;
      }
      return {
        ...o,
        [key]: hiding ? [...new Set([...list, ...group])] : list.filter((v) => !group.includes(v)),
      };
    });
  /** شرائح مجمّعة بالعنوان: تظهر مخفية فقط إذا أُخفيت كل معرّفاتها. */
  const chipProps = (key: "hideSpec" | "hideMarket" | "hideCost", groups: Array<{ key: string; label: string; keys: string[] }>) => ({
    items: groups,
    hidden: groups.filter((g) => g.keys.every((k) => options[key].includes(k))).map((g) => g.key),
    onToggle: (k: string) => toggleIn(key, k, groups.find((g) => g.key === k)?.keys ?? [k]),
  });
  const density = densityOf(options);
  const pctsHidden = options.hideMarket.includes("k:*");

  const inReport = assets.filter((a) => (counts.get(a.id) ?? 0) > 0).length;
  const dirtyNames = assets.filter((a) => a.dirty).map((a) => a.name);

  /* إنشاء الصور ورفعها */
  const buildFiles = async (onStep: (done: number, total: number) => void) => {
    const host = hostRef.current;
    if (!host || !model) throw new Error(L("تعذّر تجهيز الصور.", "Couldn't prepare the images."));
    const files: AssetReportImageFile[] = [];
    if (options.mode === "combined") {
      const photoMap = await ensurePhotosFor(targets);
      const ctx = ctxFor(null)!;
      const pages = buildAggregateReportImages(targets, ctx, options, host, photoMap);
      for (const page of pages) {
        const isAssets = page.kind === "assets";
        const displayName = page.count > 1
          ? `${page.displayName} (${L(`صفحة ${page.index} من ${page.count}`, `Page ${page.index} of ${page.count}`)})`
          : page.displayName;
        files.push({
          assetId: page.assetIds[0]!,
          assetIds: isAssets ? page.assetIds : undefined,
          assetName: isAssets ? L("جميع الأصول", "All assets") : page.displayName,
          displayName,
          kind: page.kind,
          method: page.method,
          approachId: page.kind === "comparisons" ? "comparisons" : page.method,
          orientation: page.orientation,
          index: page.index,
          count: page.count,
          blob: await pageToPngBlob(page.el, font ?? null, 3),
        });
      }
      host.replaceChildren();
      onStep(targets.length, targets.length);
      return files;
    }
    // كل أصول الأسلوب الأول ثم الثاني (حسب «ترتيب الأساليب»)
    const sequence = detailSequence(targets, options.approach, options.approachOrder);
    let done = 0;
    for (const { asset, method } of sequence) {
      const photo = options.show.photo ? await ensurePhoto(asset.id) : null;
      const ctx = ctxFor(photo)!;
      const pages = buildAssetPages(asset, method, ctx, options, host);
      for (const page of pages) {
        files.push({
          assetId: asset.id,
          assetName: asset.name,
          method,
          kind: "asset",
          orientation: page.orientation,
          index: page.index,
          count: page.count,
          blob: await pageToPngBlob(page.el, font ?? null, 3),
        });
      }
      host.replaceChildren();
      done += 1;
      onStep(done, sequence.length);
    }
    return files;
  };

  const methodName = (m: AssetReportMethod) => (m === "market" ? L("أسلوب السوق", "Market approach") : L("أسلوب التكلفة", "Cost approach"));

  const addToReport = async () => {
    if (!targets.length || busy) return;
    setResult(null);
    try {
      setBusy({ text: L("جارٍ إنشاء الصور", "Creating images"), done: 0, total: targets.length });
      const files = await buildFiles((d, t) => setBusy({ text: L("جارٍ إنشاء الصور", "Creating images"), done: d, total: t }));
      setBusy({ text: L("جارٍ إضافتها إلى التقرير", "Adding to the report"), done: 0, total: files.length });
      const store = await publishAssetReportImages({
        projectId,
        files,
        // صور قديمة لأصول صارت غير مكتملة تُزال في الطريق نفسه
        replaceAssetIds: [...targets, ...incomplete.filter((a) => (counts.get(a.id) ?? 0) > 0)].map((a) => a.id),
        labels: {
          source: L("تقييم الأصول", "Asset valuation"),
          method: methodName,
          page: (i, n) => L(`صفحة ${i} من ${n}`, `page ${i} of ${n}`),
        },
        replaceAllAssetReportImages: options.mode === "combined",
        order: {
          first: approachSequence(options.approachOrder)[0]!,
          assetIds: source?.all() ?? targets.map((a) => a.id),
          // صور كل الأصول (المجمّع، أو اختيار يشمل كل الأصول) تُرتَّب كلها؛ أصل أو مجلد يبقى في مكانه
          everyAsset: options.mode === "combined" || (source?.all() ?? []).every((id) => ids.includes(id)),
        },
        onProgress: (d, t) => setBusy({ text: L("جارٍ إضافتها إلى التقرير", "Adding to the report"), done: d, total: t }),
      });
      setCounts(assetReportImageCounts(store));
      setResult({
        tone: "ok",
        report: true,
        text: L(
          `تمت إضافة ${files.length === 1 ? "صورة واحدة" : files.length === 2 ? "صورتين" : files.length <= 10 ? `${files.length} صور` : `${files.length} صورة`} إلى «حسابات القيمة» في التقرير النهائي.`,
          `Added ${files.length} image${files.length === 1 ? "" : "s"} to “Value calculations” in the final report.`,
        ),
      });
    } catch (error) {
      setResult({ tone: "error", text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(null);
    }
  };

  const removeFromReport = async () => {
    if (!armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    setResult(null);
    try {
      setBusy({ text: L("جارٍ الإزالة من التقرير", "Removing from the report"), done: 0, total: 1 });
      const store = await publishAssetReportImages({
        projectId,
        files: [],
        replaceAssetIds: assets.map((a) => a.id),
        labels: { source: L("تقييم الأصول", "Asset valuation"), method: methodName, page: () => "" },
        replaceAllAssetReportImages: options.mode === "combined",
      });
      setCounts(assetReportImageCounts(store));
      setResult({ tone: "ok", text: L("أُزيلت صور هذه الأصول من التقرير.", "Removed these assets' images from the report.") });
    } catch (error) {
      setResult({ tone: "error", text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(null);
    }
  };

  const downloadPreview = async () => {
    const host = hostRef.current;
    if (!host || busy || (options.mode === "combined" ? !targets.length : !previewAsset?.complete)) return;
    try {
      setBusy({ text: L("جارٍ تجهيز التنزيل", "Preparing download"), done: 0, total: 1 });
      if (options.mode === "combined") {
        const photoMap = await ensurePhotosFor(targets);
        const pages = buildAggregateReportImages(targets, ctxFor(null)!, options, host, photoMap);
        for (const page of pages) {
          const blob = await pageToPngBlob(page.el, font ?? null, 3);
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `${page.kind === "assets" ? "all-assets-values" : `${page.displayName}-${page.method}`}${page.count > 1 ? `-${page.index}` : ""}.png`.replace(/[\\/:*?"<>|\s]+/g, "-");
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
        }
        host.replaceChildren();
        return;
      }
      const photo = options.show.photo ? await ensurePhoto(previewAsset!.id) : null;
      const ctx = ctxFor(photo)!;
      for (const { method } of detailSequence([previewAsset!], options.approach, options.approachOrder)) {
        const pages = buildAssetPages(previewAsset!, method, ctx, options, host);
        for (const page of pages) {
          const blob = await pageToPngBlob(page.el, font ?? null, 3);
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `${previewAsset!.name}-${method}${page.count > 1 ? `-${page.index}` : ""}.png`.replace(/[\\/:*?"<>|\s]+/g, "-");
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
        }
        host.replaceChildren();
      }
    } catch (error) {
      setResult({ tone: "error", text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(null);
    }
  };

  if (!open || typeof document === "undefined") return null;

  const approachOptions: Array<{ value: ReportImageApproach; label: string }> = [
    { value: "auto", label: L("المعتمد لكل أصل", "Adopted per asset") },
    { value: "market", label: L("السوق", "Market") },
    { value: "cost", label: L("التكلفة", "Cost") },
    { value: "both", label: L("الاثنين", "Both") },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/70 p-1 backdrop-blur-[2px] sm:p-2" dir={dir}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={L("إعداد جداول التقييم للتقرير", "Prepare valuation tables for report")}
        className="flex h-[calc(100dvh-8px)] w-full max-w-none flex-col overflow-hidden rounded-xl bg-white shadow-2xl sm:h-[calc(100dvh-16px)]"
      >
        {/* الرأس */}
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="text-[16px] font-bold text-slate-900">{L("إعداد جداول التقييم للتقرير", "Prepare valuation tables for report")}</h2>
            <p className="mt-0.5 text-[12px] leading-5 text-slate-500">
              {L(
                "اختر الأصول والبيانات المطلوبة، راجع المعاينة، ثم أضف الجداول مباشرة إلى التقرير.",
                "Choose the assets and data, review the preview, then add the tables directly to the report.",
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={!!busy}
            aria-label={L("إغلاق", "Close")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* الإعدادات */}
          {!settingsCollapsed ? (
          <aside className="order-1 max-h-[42vh] min-h-0 shrink-0 overflow-y-auto border-b border-slate-200 bg-slate-50 pb-3 lg:max-h-none lg:w-[320px] lg:border-b-0 lg:border-e">
            <Group
              title={L("طريقة عرض الجداول", "Table layout")}
              hint={L("الجداول المجمّعة هي الاختيار الافتراضي للتقرير.", "Combined tables are the default report option.")}
            >
              <Segmented<ReportImageMode>
                label={L("طريقة التوليد", "Generation method")}
                value={options.mode}
                onChange={(mode) => {
                  set({ mode });
                  setPreviewIdx(0);
                }}
                options={[
                  { value: "combined", label: L("جداول مجمّعة", "Combined tables") },
                  { value: "perAsset", label: L("تفصيل كل أصل", "Per asset") },
                ]}
              />
              <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
                {options.mode === "combined"
                  ? L("صورة ملخص لجميع الأصول، ثم صور تفاصيل السوق أو التكلفة بعدد يتكيف مع حجم الجداول والصفوف.", "One all-assets summary, then as many market or cost detail images as the tables and rows require.")
                  : L("صور تفصيلية لكل أصل وأسلوب، تُقسّم تلقائيًا عند زيادة حجم الجداول.", "Detailed images per asset and approach, split automatically when tables grow.")}
              </p>
            </Group>

            <Group title={L("الأصول المشمولة", "Included assets")}>
              <Segmented<Scope>
                label={L("الأصول", "Assets")}
                value={scope}
                onChange={(v) => {
                  setScope(v);
                  setPreviewIdx(0);
                }}
                options={[
                  { value: "current", label: L("الأصل الحالي", "Current asset") },
                  {
                    value: "folder",
                    label: folderName ? L(`المجلد (${source?.inFolder().length ?? 0})`, `Folder (${source?.inFolder().length ?? 0})`) : L("المجلد", "Folder"),
                    disabled: !folderName,
                  },
                  { value: "all", label: L(`الكل (${source?.all().length ?? 0})`, `All (${source?.all().length ?? 0})`) },
                ]}
              />
              {scope === "folder" && folderName ? (
                <p className="mt-1.5 text-[11.5px] text-slate-500">{folderName}</p>
              ) : null}
            </Group>

            <Group
              title={L("ترتيب الأساليب", "Approach order")}
              hint={L(
                "صور الأسلوب الأول لكل الأصول، ثم الثاني. يتطبّق عند إنشاء صور كل الأصول.",
                "Images of the first approach for all assets, then the second. Applied when you create images for all assets.",
              )}
            >
              <Segmented<ReportImageApproachOrder>
                label={L("ترتيب الأساليب", "Approach order")}
                value={options.approachOrder}
                onChange={(approachOrder) => set({ approachOrder })}
                options={[
                  { value: "costFirst", label: L("التكلفة أولًا", "Cost first") },
                  { value: "marketFirst", label: L("السوق أولًا", "Market first") },
                ]}
              />
            </Group>

            {options.mode === "perAsset" ? (
              <Group title={L("أسلوب التقييم في الصورة", "Approach shown")}>
                <Segmented<ReportImageApproach> label={L("الأسلوب", "Approach")} value={options.approach} onChange={(v) => set({ approach: v })} options={approachOptions} />
              </Group>
            ) : null}

            <Group
              title={options.mode === "combined" ? L("أعمدة جدول الأصول", "Asset table columns") : L("بيانات الملخص والترويسة", "Summary and header details")}
              hint={L("صورة الأصل وبيانات المجلد والفئة والنوع مخفية افتراضيًا، ويمكن إظهارها عند الحاجة.", "The asset photo, folder, category, and type are hidden by default and can be enabled when needed.")}
              collapsible
            >
              <div className="grid grid-cols-2 gap-x-2">
                {options.mode === "perAsset" ? (
                  <Tick label={L("عنوان الصورة", "Image title")} checked={options.show.title} onChange={(v) => set({ show: { ...options.show, title: v } })} />
                ) : null}
                <Tick label={L("اسم الأصل", "Asset name")} checked={options.show.assetName} onChange={(v) => set({ show: { ...options.show, assetName: v } })} />
                <Tick label={L("صورة الأصل", "Asset photo")} checked={options.show.photo} onChange={(v) => set({ show: { ...options.show, photo: v } })} />
                <Tick label={L("معلومات المجلد", "Folder information")} checked={options.show.folder} onChange={(v) => set({ show: { ...options.show, folder: v } })} />
                <Tick label={L("فئة الأصل", "Asset category")} checked={options.show.category} onChange={(v) => set({ show: { ...options.show, category: v } })} />
                <Tick label={L("نوع الأصل", "Asset type")} checked={options.show.assetType} onChange={(v) => set({ show: { ...options.show, assetType: v } })} />
                <Tick label={L("شارة الأسلوب", "Approach badge")} checked={options.show.approach} onChange={(v) => set({ show: { ...options.show, approach: v } })} />
              </div>
            </Group>

            <Group
              title={options.mode === "combined" ? L("محتوى الجداول", "Table content") : L("محتوى الحسابات", "Calculation content")}
              collapsible
            >
              <div className="grid grid-cols-2 gap-x-2">
                <Tick label={L("بيانات الأصل", "Asset data")} checked={options.show.spec} onChange={(v) => set({ show: { ...options.show, spec: v } })} />
                <Tick
                  label={L("جدول الأسلوب", "Approach table")}
                  checked={options.show.table}
                  onChange={(v) => set({ show: { ...options.show, table: v } })}
                />
                <Tick label={L("رأي القيمة", "Value opinion")} checked={options.show.opinion} onChange={(v) => set({ show: { ...options.show, opinion: v } })} />
                {lang === "ar" ? (
                  <Tick
                    label="القيمة كتابةً"
                    checked={options.show.words}
                    disabled={!options.show.opinion}
                    onChange={(v) => set({ show: { ...options.show, words: v } })}
                  />
                ) : null}
                <Tick label={L("الوصف والملاحظات", "Description & notes")} checked={options.show.notes} onChange={(v) => set({ show: { ...options.show, notes: v } })} />
              </div>
            </Group>

            {options.mode === "combined" && (usesMarket || usesCost) ? (
              <Group
                title={
                  usesMarket && usesCost
                    ? L("إعدادات صفوف الجداول", "Table row settings")
                    : usesMarket
                      ? L("إعدادات صفوف المقارنات", "Comparison row settings")
                      : L("إعدادات جدول التكلفة", "Cost table settings")
                }
                hint={
                  usesMarket
                    ? L(
                        "الخيار الأول يعرض جدول بيانات أصل مستقلًا من صف واحد فوق المقارنات. الخيار الثاني يعرض صف «الأصل» داخل جدول المقارنات نفسه.",
                        "The first option adds a separate one-row asset-data table above comparables. The second adds the subject row inside the comparables table.",
                      )
                    : L("يعرض بيانات الأصل في جدول من صف واحد فوق جدول التكلفة.", "Shows the asset data in a one-row table above the cost table.")
                }
              >
                <div className="space-y-1">
                  {usesMarket ? (
                    <Tick
                      label={L("إظهار جدول بيانات الأصل فوق المقارنات", "Show asset-data table above comparables")}
                      checked={options.show.assetReference}
                      disabled={!options.show.table}
                      onChange={(v) => set({ show: { ...options.show, assetReference: v } })}
                    />
                  ) : null}
                  {usesCost ? (
                    <Tick
                      label={L("بيانات الأصل فوق جدول التكلفة", "Asset data above the cost table")}
                      checked={options.show.costAssetData}
                      disabled={!options.show.table}
                      onChange={(v) => set({ show: { ...options.show, costAssetData: v } })}
                    />
                  ) : null}
                  {usesMarket ? (
                    <>
                      <Tick
                        label={L("إظهار صف «الأصل» كأول صف داخل جدول المقارنات", "Show subject as the first comparables row")}
                        checked={options.show.subjectRow}
                        disabled={!options.show.table}
                        onChange={(v) => set({ show: { ...options.show, subjectRow: v } })}
                      />
                      <Tick
                        label={L("إظهار علامة المقارن المعتمد ✓", "Show adopted comparable checkmark ✓")}
                        checked={options.show.adoptedMark}
                        disabled={!options.show.table}
                        onChange={(v) => set({ show: { ...options.show, adoptedMark: v } })}
                      />
                    </>
                  ) : null}
                </div>
              </Group>
            ) : null}

            <Group
              title={L("الأعمدة", "Columns")}
              hint={L("اضغط على العمود لإظهاره أو إخفائه في الصورة. الصفحة نفسها لا تتغير.", "Tap a column to show or hide it in the image. The page itself doesn't change.")}
              collapsible
            >
              {options.show.spec ? (
                <Chips label={L("بيانات الأصل", "Asset data")} {...chipProps("hideSpec", columnLists.spec)} />
              ) : null}
              {options.show.table && usesMarket ? (
                <>
                  <Chips label={L("جدول المقارنات", "Comparables table")} {...chipProps("hideMarket", columnLists.market)} />
                  <div className="mt-1.5">
                    <Tick
                      label={L("إظهار نسب التعديل %", "Show adjustment %")}
                      checked={!pctsHidden}
                      onChange={() => toggleIn("hideMarket", "k:*")}
                    />
                    <div className={cn("mb-1 mt-0.5", pctsHidden && "pointer-events-none opacity-40")}>
                      <Segmented
                        label={L("مكان نسبة التعديل", "Adjustment % placement")}
                        value={options.pctPlacement}
                        onChange={(v) => set({ pctPlacement: v })}
                        options={[
                          { value: "below", label: L("تحت القيمة", "Under value"), disabled: pctsHidden },
                          { value: "column", label: L("عمود منفصل", "Separate column"), disabled: pctsHidden },
                        ]}
                      />
                    </div>
                    <Tick
                      label={L("عرض نسب التعديل بالأسود", "Show adjustment percentages in black")}
                      checked={options.blackAdjustments}
                      disabled={pctsHidden}
                      onChange={(v) => set({ blackAdjustments: v })}
                    />
                  </div>
                </>
              ) : null}
              {options.show.table && usesCost ? (
                <Chips label={L("جدول التكلفة", "Cost table")} {...chipProps("hideCost", columnLists.cost)} />
              ) : null}
            </Group>

            <Group title={L("ضغط المحتوى والمساحات", "Content density and spacing")} collapsible defaultOpen>
              <Segmented<ReportImageDensity | "custom">
                label={L("درجة الضغط", "Density")}
                value={density ?? "custom"}
                onChange={(v) => v !== "custom" && set({ ...REPORT_IMAGE_DENSITY[v] })}
                options={[
                  { value: "tight", label: L("مضغوط جدًا", "Tightest") },
                  { value: "compact", label: L("مضغوط", "Compact") },
                  { value: "normal", label: L("عادي", "Normal") },
                  { value: "relaxed", label: L("مريح", "Relaxed") },
                ]}
              />
              {!density ? <p className="mt-1 text-[11px] font-semibold text-slate-500">{L("قيم مخصصة", "Custom values")}</p> : null}

              <SubHead>{L("مساحة الحقول", "Cell space")}</SubHead>
              <Slider id="avr-pad-y" label={L("الحشوة الرأسية", "Vertical padding")} value={options.cellPadY} min={REPORT_IMAGE_LIMITS.cellPadY[0]} max={REPORT_IMAGE_LIMITS.cellPadY[1]} onChange={(v) => set({ cellPadY: v })} />
              <Slider id="avr-pad-x" label={L("الحشوة الأفقية", "Horizontal padding")} value={options.cellPadX} min={REPORT_IMAGE_LIMITS.cellPadX[0]} max={REPORT_IMAGE_LIMITS.cellPadX[1]} onChange={(v) => set({ cellPadX: v })} />
              <Slider id="avr-lh" label={L("ارتفاع السطر", "Line height")} value={options.lineHeight} min={REPORT_IMAGE_LIMITS.lineHeight[0]} max={REPORT_IMAGE_LIMITS.lineHeight[1]} step={5} format={(v) => (v / 100).toFixed(2)} onChange={(v) => set({ lineHeight: v })} />
              <Slider id="avr-table-scale" label={L("حجم خط الجداول", "Table font size")} value={options.tableScale} min={REPORT_IMAGE_LIMITS.tableScale[0]} max={REPORT_IMAGE_LIMITS.tableScale[1]} step={5} format={(v) => `${v}%`} onChange={(v) => set({ tableScale: v })} />
              <div className="mt-2.5">
                <Tick label={L("احتواء القيم داخل الحقول", "Keep values inside cells")} checked={options.containCellValues} onChange={(v) => set({ containCellValues: v })} />
              </div>
              <p className="mb-1 mt-1.5 text-[11.5px] font-bold text-slate-600">{L("عرض الأعمدة", "Column widths")}</p>
              <Segmented
                label={L("عرض الأعمدة", "Column widths")}
                value={options.columnSizing}
                onChange={(v) => set({ columnSizing: v })}
                options={[
                  { value: "smart", label: L("ذكي", "Smart") },
                  { value: "balanced", label: L("متساوية", "Balanced") },
                  { value: "content", label: L("حسب المحتوى", "Fit content") },
                ]}
              />

              <SubHead>{L("مساحة الصورة", "Image space")}</SubHead>
              <Slider id="avr-page-pad" label={L("هامش الصورة", "Image margin")} value={options.pagePadding} min={REPORT_IMAGE_LIMITS.pagePadding[0]} max={REPORT_IMAGE_LIMITS.pagePadding[1]} step={2} onChange={(v) => set({ pagePadding: v })} />
              <Slider id="avr-gap" label={L("المسافة بين الجداول", "Space between tables")} value={options.sectionGap} min={REPORT_IMAGE_LIMITS.sectionGap[0]} max={REPORT_IMAGE_LIMITS.sectionGap[1]} onChange={(v) => set({ sectionGap: v })} />
              <Slider id="avr-table-width" label={L("عرض الجدول داخل الصورة", "Table width in the image")} value={options.tableWidthPercent} min={REPORT_IMAGE_LIMITS.tableWidthPercent[0]} max={REPORT_IMAGE_LIMITS.tableWidthPercent[1]} step={5} format={(v) => `${v}%`} onChange={(v) => set({ tableWidthPercent: v })} />
              <Slider
                id="avr-photo"
                label={options.show.photo ? L("حجم صورة الأصل", "Asset photo size") : L("حجم صورة الأصل (فعّل «صورة الأصل»)", "Asset photo size (enable “Asset photo”)")}
                value={options.photoScale}
                min={REPORT_IMAGE_LIMITS.photoScale[0]}
                max={REPORT_IMAGE_LIMITS.photoScale[1]}
                step={10}
                format={(v) => `${v}%`}
                disabled={!options.show.photo}
                onChange={(v) => set({ photoScale: v })}
              />
            </Group>

            <Group title={L("الألوان", "Colors")} collapsible defaultOpen>
              <p className="mb-1.5 text-[11.5px] font-bold text-slate-600">{L("لون رأس الجداول والترويسة", "Table header color")}</p>
              <HeaderColorPicker value={options.headerColor} onChange={(headerColor) => set({ headerColor })} L={L} />
              <div className="mt-2.5 border-t border-slate-100 pt-1.5">
                <Tick label={L("تظليل الصفوف بالرمادي بالتناوب", "Gray alternate-row shading")} checked={options.zebra} onChange={(v) => set({ zebra: v })} />
              </div>
            </Group>

            <Group title={L("شكل الصفحة", "Page layout")} collapsible>
              <Segmented
                label={L("اتجاه الصفحة", "Orientation")}
                value={options.orientation}
                onChange={(v) => set({ orientation: v })}
                options={[
                  { value: "auto", label: L("تلقائي", "Auto") },
                  { value: "landscape", label: L("عرضية", "Landscape") },
                  { value: "portrait", label: L("طولية", "Portrait") },
                ]}
              />
              <p className="mb-1 mt-2.5 text-[11.5px] font-bold text-slate-500">{L("حجم النص في التقرير", "Text size in the report")}</p>
              <Segmented
                label={L("حجم النص", "Text size")}
                value={options.textSize}
                onChange={(v) => set({ textSize: v })}
                options={[
                  { value: "large", label: L("كبير", "Large") },
                  { value: "medium", label: L("متوسط", "Medium") },
                  { value: "small", label: L("صغير", "Small") },
                ]}
              />
              <p className="mt-1 text-[11px] leading-5 text-slate-500">
                {L("يبقى جدول ملخص الأصول في صورة واحدة، أما تفاصيل السوق والتكلفة فتُقسّم تلقائيًا إلى صور مقروءة بحسب عدد الصفوف وحجم الجداول.", "The assets summary stays in one image; market and cost details split automatically into readable images based on table and row size.")}
              </p>
              {options.mode === "perAsset" ? (
                <>
                  <label className="mt-2.5 block text-[11.5px] font-bold text-slate-500" htmlFor="avr-title">
                    {L("العنوان أعلى الصورة", "Title above the image")}
                  </label>
                  <Input
                    id="avr-title"
                    value={options.title}
                    placeholder={L("حسابات القيمة", "Value calculations")}
                    onChange={(e) => set({ title: e.target.value })}
                    className="mt-1 h-9 text-[13px]"
                  />
                </>
              ) : null}
            </Group>

            <div className="px-4 pb-4 pt-1">
              <button
                type="button"
                className="text-[11.5px] font-semibold text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
                onClick={() => setOptions(defaultReportImageOptions(model))}
              >
                {L("إرجاع الإعدادات الافتراضية للصورة", "Reset image settings")}
              </button>
            </div>
          </aside>
          ) : null}

          {/* المعاينة */}
          <div className="order-2 flex min-h-[280px] min-w-0 flex-1 flex-col bg-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2">
              <div className="flex min-w-0 items-center gap-1.5">
                {options.mode === "perAsset" && assets.length > 1 ? (
                  <>
                    <button
                      type="button"
                      aria-label={L("الأصل السابق", "Previous asset")}
                      disabled={previewIdx <= 0}
                      onClick={() => setPreviewIdx((i) => Math.max(0, i - 1))}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                    >
                      {dir === "rtl" ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                    </button>
                    <span className="text-[12px] font-bold tabular-nums text-slate-500">
                      {Math.min(previewIdx + 1, assets.length)} / {assets.length}
                    </span>
                    <button
                      type="button"
                      aria-label={L("الأصل التالي", "Next asset")}
                      disabled={previewIdx >= assets.length - 1}
                      onClick={() => setPreviewIdx((i) => Math.min(assets.length - 1, i + 1))}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                    >
                      {dir === "rtl" ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>
                  </>
                ) : null}
                <span className="truncate text-[13px] font-bold text-slate-800">
                  {options.mode === "combined" ? L("معاينة الجداول المجمّعة", "Combined tables preview") : previewAsset?.name ?? ""}
                </span>
                {pageCount > 1 ? (
                  <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    {L(pageCount === 2 ? "صورتان" : `${pageCount} صور`, `${pageCount} images`)}
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 px-2 text-[12px]"
                  onClick={() => setSettingsCollapsed((value) => !value)}
                  title={settingsCollapsed ? L("إظهار الإعدادات", "Show settings") : L("توسيع مساحة المعاينة", "Expand preview area")}
                >
                  {settingsCollapsed
                    ? (dir === "rtl" ? <ChevronLeft className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />)
                    : (dir === "rtl" ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />)}
                  {settingsCollapsed ? L("إظهار الإعدادات", "Show settings") : L("توسيع المعاينة", "Expand preview")}
                </Button>
                <Button type="button" size="sm" variant="ghost" className="h-8 gap-1 text-[12px]" onClick={refresh} disabled={!!busy}>
                  <RefreshCw className="h-3.5 w-3.5" /> {L("تحديث من الصفحة", "Refresh from page")}
                </Button>
                <Button type="button" size="sm" variant="ghost" className="h-8 gap-1 text-[12px]" onClick={() => void downloadPreview()} disabled={!!busy || (options.mode === "combined" ? !targets.length : !previewAsset || previewBlocked)}>
                  <Download className="h-3.5 w-3.5" /> {L("تنزيل PNG", "Download PNG")}
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-2 sm:p-3">
              {font === undefined ? (
                <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> {L("جارٍ تجهيز المعاينة…", "Preparing preview…")}
                </div>
              ) : null}
              {!assets.length && font !== undefined ? (
                <p className="py-16 text-center text-[13px] text-slate-500">{L("لا توجد أصول في هذا الاختيار.", "No assets in this selection.")}</p>
              ) : null}
              {previewBlocked && font !== undefined ? (
                <div className="mx-auto mt-10 max-w-md rounded-xl border border-amber-200 bg-amber-50 px-5 py-6 text-center" role="note">
                  <p className="text-[14px] font-bold text-amber-900">{L("تقييم هذا الأصل غير مكتمل", "This asset's valuation isn't complete")}</p>
                  <p className="mt-2 text-[12.5px] leading-6 text-amber-800">
                    {L(
                      "صورة حسابات القيمة تُنتج للأصل المكتمل فقط. اضغط «○ التقييم غير مكتمل» في صفحة التقييم ليصبح «✓ التقييم مكتمل»، ثم احفظ وارجع هنا.",
                      "Value-calculation images are made only for completed assets. Mark it “✓ Valuation complete” on the valuation page, save, then come back.",
                    )}
                  </p>
                </div>
              ) : null}
              <div ref={previewRef} />
            </div>
          </div>
        </div>

        {/* الشريط السفلي */}
        <footer className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white px-4 py-2.5">
          <div className="min-w-0 flex-1 text-[12px] leading-5">
            {busy ? (
              <span className="flex items-center gap-2 font-bold text-slate-700">
                <Loader2 className="h-4 w-4 animate-spin" />
                {busy.text} {busy.total > 1 ? `${busy.done}/${busy.total}` : ""}
              </span>
            ) : result ? (
              <span className={cn("flex flex-wrap items-center gap-2 font-bold", result.tone === "ok" ? "text-emerald-700" : "text-red-700")} role="status">
                {result.tone === "ok" ? <Check className="h-4 w-4" /> : null}
                {result.text}
                {result.report ? (
                  <button type="button" onClick={onOpenReport} className="inline-flex items-center gap-1 text-[#0C447C] underline-offset-2 hover:underline">
                    {L("فتح التقرير النهائي", "Open the final report")} <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </span>
            ) : (
              <span className="text-slate-500">
                {incomplete.length > 0 && assets.length === 1
                  ? L("هذا الأصل غير مكتمل — لا يُضاف تقييمه إلى التقرير النهائي حتى تحدّده «✓ التقييم مكتمل» وتحفظ.", "This asset isn't marked complete — its valuation won't be added to the final report until you mark it complete and save.")
                  : incomplete.length > 0
                  ? (() => {
                      const n = incomplete.length;
                      const stale = incomplete.some((a) => (counts.get(a.id) ?? 0) > 0);
                      const [who, pr] = n === 1 ? ["أصل واحد غير مكتمل", "له"] : n === 2 ? ["أصلان غير مكتملين", "لهما"] : [`${n} أصول غير مكتملة`, "لها"];
                      const img = n === 1 ? "صوره" : n === 2 ? "صورهما" : "صورها";
                      return L(
                        `${who} — لا تُنتج ${pr} صور${stale ? `، وتُزال ${img} القديمة من التقرير عند الإضافة` : ""}.${skipped ? ` و${skipped === 1 ? "أصل واحد" : skipped === 2 ? "أصلان" : `${skipped} أصول`} بلا رأي قيمة بعد.` : ""}`,
                        `${n} incomplete asset${n === 1 ? "" : "s"} will be skipped${stale ? " and their old images removed from the report" : ""}.${skipped ? ` ${skipped} more without a value opinion.` : ""}`,
                      );
                    })()
                  : skipped > 0
                  ? L(
                      `${skipped === 1 ? "أصل واحد" : skipped === 2 ? "أصلان" : `${skipped} أصول`} بلا رأي قيمة بعد ${skipped > 2 ? "لن تُضاف" : skipped === 2 ? "لن يُضافا" : "لن يُضاف"} — قيّمها أولًا أو اختر «الأصل الحالي».`,
                      `${skipped} asset${skipped === 1 ? "" : "s"} without a value opinion will be skipped.`,
                    )
                  : dirtyNames.length
                  ? L(
                      `تنبيه: في «${dirtyNames[0]}»${dirtyNames.length > 1 ? ` و${dirtyNames.length - 1} غيره` : ""} تعديلات غير محفوظة — الصورة تعرض القيم الظاهرة الآن.`,
                      `Note: “${dirtyNames[0]}”${dirtyNames.length > 1 ? ` and ${dirtyNames.length - 1} more` : ""} has unsaved changes — the image shows the values on screen.`,
                    )
                  : inReport
                    ? L(
                        `${inReport === 1 && assets.length === 1 ? "لهذا الأصل" : `لـ ${inReport} من هذه الأصول`} صور في التقرير — الإضافة تستبدلها.`,
                        `${inReport} of these assets already have images in the report — adding replaces them.`,
                      )
                    : options.mode === "combined"
                    ? L("يُضاف ملخص جميع الأصول ثم صور تفاصيل الأساليب إلى «حسابات القيمة»؛ يتحدد عدد صور التفاصيل تلقائيًا وفق حجم الجداول.", "The all-assets summary and approach-detail images are added to “Value calculations”; detail image count adapts automatically to table size.")
                    : L("تُضاف صور تفاصيل كل أصل وأسلوب إلى «حسابات القيمة»، وتُقسّم تلقائيًا عند زيادة الصفوف أو الجداول.", "Asset and approach detail images are added to “Value calculations” and split automatically when rows or tables grow.")}
              </span>
            )}
          </div>
          {inReport && !busy ? (
            <Button
              type="button"
              variant="outline"
              className={cn("h-10 gap-1.5 text-[12.5px]", armed && "border-red-300 bg-red-50 text-red-700")}
              onClick={() => void removeFromReport()}
            >
              <Trash2 className="h-4 w-4" />
              {armed ? L("اضغط مرة أخرى للتأكيد", "Press again to confirm") : L("إزالة من التقرير", "Remove from report")}
            </Button>
          ) : null}
          <Button
            type="button"
            disabled={!!busy || !targets.length || font === undefined}
            className="h-10 gap-1.5 bg-[#0C447C] px-5 text-[13px] font-bold hover:bg-[#0a3a66]"
            onClick={() => void addToReport()}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {options.mode === "combined"
              ? L(`إضافة ${pageCount || 1} ${pageCount === 1 ? "صورة" : pageCount === 2 ? "صورتين" : "صور"} إلى التقرير`, `Add ${pageCount || 1} image${pageCount === 1 ? "" : "s"} to report`)
              : targets.length > 1
              ? L(
                  targets.length === 2 ? "إضافة أصلين إلى التقرير" : `إضافة ${targets.length} ${targets.length <= 10 ? "أصول" : "أصلًا"} إلى التقرير`,
                  `Add ${targets.length} assets to the report`,
                )
              : L("إضافة إلى التقرير", "Add to the report")}
          </Button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
