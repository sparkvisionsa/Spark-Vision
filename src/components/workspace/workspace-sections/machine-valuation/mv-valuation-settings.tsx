"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import Link from "@/components/prefetch-link";
import {
  Download,
  Loader2,
  MoreHorizontal,
  Redo2,
  RotateCcw,
  Save,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMvI18n } from "./mv-i18n";
import { useMvInPageNavigation } from "./mv-inpage-navigation";
import { MV_SETTINGS_TABS } from "./mv-settings-nav";
import {
  newValuationType,
  normalizeValuationSettings,
  valuationCatalog,
  valuationCostDefaults,
  valuationCostGroups,
  valuationDefaults,
  valuationTemplates,
  type ValuationCostColumn,
  type ValuationRowHeight,
  type ValuationSettings,
  type ValuationSpecColumn,
  type ValuationTableLook,
  type ValuationType,
} from "./asset-valuation/asset-valuation-defaults";
import {
  COST_DIFF_KEYS,
  SPEC_DIFF_KEYS,
  changesCountText,
  columnLibrary,
  columnsDiff,
  copyColumnsInto,
  moveAmongShown,
  reorderById,
} from "./mv-valuation-columns";
import {
  TABLE_LOOK_KEY,
  fetchValuationSettings,
  lookOf,
  resetValuationSettings,
  saveValuationSettings,
  suggestValuationCategories,
  suggestValuationTypes,
  type ValuationSettingsRecord,
  type ValuationTypeSuggestion,
} from "./mv-valuation-settings-api";
import {
  LOOK_PRESETS,
  LOOK_ROW_H,
  LOOK_SCREENS,
  LOOK_SUPPORT,
  LOOK_TABLES,
  LOOK_ZOOM_MAX,
  LOOK_ZOOM_MIN,
  LOOK_ZOOM_STEP,
  activePreset,
  applyPreset,
  applyToAll,
  colwName,
  lookChanges,
  lookMetrics,
  lookPreview,
  resetTable,
  tableLook,
  withTableLook,
  type LookPreviewCol,
  type LookPreviewRow,
  type LookScreen,
  type LookTable,
  type TableLookValues,
} from "./mv-valuation-look";

/* ألوان الحالات كما في صفحة «تقييم الأصول» */
const COND_COLORS: Array<[string, string]> = [
  ["--c1", "#0b7a53"],
  ["--c2", "#2e9a62"],
  ["--c3", "#5f9e3f"],
  ["--c4", "#a8921a"],
  ["--c5", "#d07f17"],
  ["--c6", "#c84d25"],
  ["--c7", "#7a3b2e"],
  ["--c8", "#4f5a66"],
];
const colorOf = (v: string) => COND_COLORS.find(([k]) => k === v)?.[1] ?? "#4f5a66";

/* كما في المصدر: أعمدة المعرّفات بلا نسبة تعديل، وبعضها لا يظهر في المقارنات افتراضيًا */
const NOK_DEF = ["atype", "serial", "loc", "vin", "plate"];
const MCH_DEF = ["serial", "vin", "plate"];
const newSpecColumn = (id: string, label: string, kind?: string | null): ValuationSpecColumn => ({
  id,
  label,
  kl: null,
  base: false,
  hidden: false,
  cmp: false,
  nok: NOK_DEF.includes(id),
  mch: MCH_DEF.includes(id),
  ...(kind ? { kind } : {}),
});

/** أعمدة القيمة في آخر جدول الأصل (المفتاح نفسه في الصفحة). */
const VALUE_COLS: Array<{ key: string; name: string; xh?: "opr" | "tot"; hint: string }> = [
  { key: "sp:f", name: "التصفية %", hint: "يظهر فقط عند تفعيل نسبة التصفية في الأصل" },
  { key: "sp:opr", name: "رأي قيمة الوحدة", xh: "opr", hint: "قيمة الوحدة الواحدة" },
  { key: "sp:tot", name: "رأي القيمة النهائية", xh: "tot", hint: "قيمة الوحدة × الكمية" },
];
type McoFlag = "hd" | "hp" | "hb" | "hs" | "hu";
/** الأعمدة الثابتة في جدول المقارنات قبل أعمدة المواصفات وبعدها. */
const COMPARE_START: Array<{ key: string; name: string; flag?: McoFlag; hint?: string }> = [
  { key: "mc:n", name: "#", hint: "رقم المقارن" },
  { key: "mc:adopt", name: "معتمد", hint: "لاختيار المقارن الذي يُبنى عليه رأي القيمة" },
  { key: "mc:desc", name: "الوصف", flag: "hd" },
  { key: "mc:price", name: "السعر المطلوب", flag: "hp", hint: "السعر الذي يطلبه البائع" },
  { key: "mc:bid", name: "السوم", flag: "hb", hint: "آخر عرض شراء" },
];
const COMPARE_END: Array<{ key: string; name: string; flag?: McoFlag; hint?: string }> = [
  { key: "mc:sum", name: "مجموع المعاملات", hint: "مجموع نسب التعديل" },
  { key: "mc:after", name: "القيمة بعد التسويات" },
  { key: "mc:src", name: "المصدر", flag: "hs" },
  { key: "mc:url", name: "رابط المصدر", flag: "hu" },
];

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = <T,>(value: T): T => structuredClone(value);

function move<T>(list: T[], index: number, delta: number): T[] {
  const next = list.slice();
  const to = index + delta;
  if (to < 0 || to >= next.length) return next;
  const [item] = next.splice(index, 1);
  next.splice(to, 0, item!);
  return next;
}

/** «عمود واحد / عمودان / 5 أعمدة / 12 عمودًا». */
const colsCount = (n: number) =>
  n === 1 ? "عمود واحد" : n === 2 ? "عمودان" : n >= 3 && n <= 10 ? `${n} أعمدة` : `${n} عمودًا`;

function formatDate(iso: string | null) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("ar", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/* ───────── عناصر واجهة صغيرة ───────── */

function Section({ title, desc, children, className, aside }: {
  title: string;
  desc?: ReactNode;
  children: ReactNode;
  className?: string;
  aside?: ReactNode;
}) {
  return (
    <section className={cn("rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5", className)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold text-slate-900">{title}</h3>
          {desc ? <p className="mt-1 text-[12.5px] leading-6 text-slate-500">{desc}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** مفتاح تشغيل/إيقاف مع نص واضح بجانبه. */
function Toggle({ checked, onChange, disabled, label, text, title }: {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  label: string;
  text: ReactNode;
  title?: string;
}) {
  return (
    <label
      title={title}
      className={cn(
        "inline-flex select-none items-center gap-2 text-[12.5px] font-semibold",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
      )}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-5 w-9 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40",
          checked ? "bg-emerald-600" : "bg-slate-300",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
            checked ? "start-[18px]" : "start-0.5",
          )}
        />
      </button>
      <span className={checked ? "text-slate-800" : "text-slate-500"}>{text}</span>
    </label>
  );
}

function IconBtn({ label, onClick, disabled, children, danger, armed, small }: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  danger?: boolean;
  armed?: boolean;
  small?: boolean;
}) {
  return (
    <button
      type="button"
      title={armed ? "اضغط مرة أخرى للتأكيد" : label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-md border border-transparent text-slate-400 transition",
        small ? "h-5 w-6" : "h-8 w-8",
        "hover:border-slate-200 hover:bg-slate-50 hover:text-slate-800 disabled:pointer-events-none disabled:opacity-25",
        danger && "hover:border-red-200 hover:bg-red-50 hover:text-red-700",
        armed && "w-auto gap-1 border-red-300 bg-red-50 px-2 text-[11.5px] font-bold text-red-700",
      )}
    >
      {children}
      {armed ? "تأكيد الحذف" : null}
    </button>
  );
}

/* ───────── الصفحة ───────── */

type TableKind = "asset" | "compare" | "cost";

/** عدد التعديلات غير المحفوظة تقريبيًا: كل حالة/فئة/نوع/إعداد تغيّر = تعديل. */
function countChanges(now: ValuationSettings, saved: ValuationSettings): number {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  let n = 0;
  for (let i = 0; i < Math.max(now.CONDS.length, saved.CONDS.length); i++) if (!same(now.CONDS[i], saved.CONDS[i])) n++;
  const before = new Map(saved.TYPES.map((t) => [t.id, t]));
  const kept = now.TYPES.filter((t) => before.has(t.id)).map((t) => t.id);
  n += now.TYPES.length - kept.length + saved.TYPES.length - kept.length;
  if (!same(kept, saved.TYPES.map((t) => t.id).filter((id) => kept.includes(id)))) n++;
  for (const t of now.TYPES) {
    const o = before.get(t.id);
    if (!o) continue;
    if (t.name !== o.name) n++;
    const added = t.alist.filter((x) => !o.alist.includes(x)).length;
    const removed = o.alist.filter((x) => !t.alist.includes(x)).length;
    n += added + removed;
    if (!added && !removed && !same(t.alist, o.alist)) n++;
    // أعمدة الفئة: كل عمود أُضيف أو حُذف أو تغيّر اسمه/ظهوره/مكانه = تعديل (نفس عدّاد «الرجوع للافتراضي»)
    const cols = columnsDiff(t.cols, o.cols, SPEC_DIFF_KEYS);
    n += cols || (same([t.cols, t.cat, t.trash, t.tpl], [o.cols, o.cat, o.trash, o.tpl]) ? 0 : 1);
  }
  const cost = columnsDiff(now.CCOLS, saved.CCOLS, COST_DIFF_KEYS);
  n += cost || (same(now.CCOLS, saved.CCOLS) ? 0 : 1);
  const rest = new Set([...Object.keys(now), ...Object.keys(saved)].filter((k) => k !== "CONDS" && k !== "TYPES" && k !== "CCOLS" && k !== "UI"));
  rest.forEach((k) => {
    if (!same((now as unknown as Record<string, unknown>)[k], (saved as unknown as Record<string, unknown>)[k])) n++;
  });
  // حجم الجداول وشكلها: كل قيمة تغيّرت (حجم جدول، مفتاح، ارتفاع صفوف، عرض عمود) = تعديل
  n += lookChanges(now.UI, saved.UI);
  return Math.max(n, 1);
}

const changesText = (n: number) =>
  n === 1
    ? "تعديل واحد غير محفوظ"
    : n === 2
      ? "تعديلان غير محفوظين"
      : n <= 10
        ? `${n} تعديلات غير محفوظة`
        : `${n} تعديلًا غير محفوظ`;

export default function MvValuationSettings({ tab }: { tab: string }) {
  const { dir, t } = useMvI18n();
  const headRef = useRef<HTMLElement | null>(null);
  /** رأس الصفحة ظاهر؟ إن اختفى بالتمرير يظهر شريط الحفظ في الأسفل. */
  const [headVisible, setHeadVisible] = useState(true);
  const [record, setRecord] = useState<ValuationSettingsRecord | null>(null);
  const [draft, setDraft] = useState<ValuationSettings>(() => valuationDefaults());
  const [baseline, setBaseline] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  /** اقتراح فئات كاملة بأنواعها (زر أعلى الصفحة). */
  const [aiBusy, setAiBusy] = useState(false);
  const [aiCats, setAiCats] = useState<Set<string>>(() => new Set());
  const [typeId, setTypeId] = useState<string>("");
  const [table, setTable] = useState<TableKind>(tab === "cost" ? "cost" : "asset");
  const [armedKey, setArmedKey] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  /* سجل التعديلات غير المحفوظة: تراجع/إعادة (Ctrl+Z / Ctrl+Y) — الكتابة المتتالية في حقل خطوة واحدة. */
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const pastRef = useRef<string[]>([]);
  const futureRef = useRef<string[]>([]);
  const lastPushRef = useRef(0);
  const [, setHistoryTick] = useState(0);
  const remember = useCallback((coalesce: boolean) => {
    const now = Date.now();
    futureRef.current = [];
    if (!(coalesce && now - lastPushRef.current < 800 && pastRef.current.length)) {
      pastRef.current.push(JSON.stringify(draftRef.current));
      if (pastRef.current.length > 100) pastRef.current.shift();
    }
    lastPushRef.current = now;
    setHistoryTick((n) => n + 1);
  }, []);
  const clearHistory = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    lastPushRef.current = 0;
    setHistoryTick((n) => n + 1);
  }, []);
  const stepHistory = useCallback((back: boolean) => {
    const from = back ? pastRef.current : futureRef.current;
    const to = back ? futureRef.current : pastRef.current;
    const snapshot = from.pop();
    if (snapshot === undefined) return;
    to.push(JSON.stringify(draftRef.current));
    lastPushRef.current = 0;
    setDraft(JSON.parse(snapshot) as ValuationSettings);
    setHistoryTick((n) => n + 1);
  }, []);
  const canUndo = pastRef.current.length > 0;
  const canRedo = futureRef.current.length > 0;
  /** أحدث نسخة من «حفظ» لاختصار Ctrl+S. */
  const saveRef = useRef<() => Promise<void>>(async () => undefined);
  const busyRef = useRef(false);
  busyRef.current = busy;

  /** الحذف والاستبدال يحتاجان ضغطة ثانية خلال 3 ثوانٍ. */
  const confirmThen = useCallback(
    (key: string, action: () => void) => {
      if (armedKey === key) {
        setArmedKey(null);
        action();
      } else setArmedKey(key);
    },
    [armedKey],
  );
  useEffect(() => {
    if (!armedKey) return;
    const timer = setTimeout(() => setArmedKey(null), 3000);
    return () => clearTimeout(timer);
  }, [armedKey]);

  useEffect(() => {
    if (status?.tone !== "ok") return;
    const timer = setTimeout(() => setStatus(null), 6000);
    return () => clearTimeout(timer);
  }, [status]);

  const applyRecord = useCallback((next: ValuationSettingsRecord) => {
    const settings = next.settings ?? valuationDefaults();
    const full: ValuationSettings = { ...settings, UI: lookOf(settings.UI) };
    setRecord(next);
    setDraft(full);
    setBaseline(JSON.stringify(full));
    clearHistory();
  }, [clearHistory]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchValuationSettings()
      .then((next) => {
        if (alive) applyRecord(next);
      })
      .catch((error) => {
        if (alive) setLoadError(error instanceof Error ? error.message : "تعذّر تحميل إعدادات التقييم.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [applyRecord]);

  const dirty = useMemo(() => baseline !== "" && JSON.stringify(draft) !== baseline, [draft, baseline]);
  const changes = useMemo(
    () => (dirty ? countChanges(draft, JSON.parse(baseline) as ValuationSettings) : 0),
    [dirty, draft, baseline],
  );

  useEffect(() => {
    const el = headRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setHeadVisible(!!entry?.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [loading, loadError]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // التنقل داخل النظام (القائمة الجانبية…) لا يمر بـ ‎beforeunload‎: اسأل قبل ترك تعديلات غير محفوظة.
  // أقسام إعدادات التقييم نفسها لا تُفقد المسودة، فلا سؤال عندها.
  const { registerNavigationBlocker } = useMvInPageNavigation();
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(
    () =>
      registerNavigationBlocker(({ nextPath }) => {
        if (!dirtyRef.current) return true;
        if (nextPath.split(/[?#]/)[0]?.startsWith("/machine-valuation/settings/valuation")) return true;
        return window.confirm("لديك تعديلات لم تُحفظ بعد. هل تريد مغادرة الصفحة دون حفظ؟");
      }),
    [registerNavigationBlocker],
  );

  useEffect(() => {
    if (!draft.TYPES.find((type) => type.id === typeId)) setTypeId(draft.TYPES[0]?.id ?? "");
  }, [draft.TYPES, typeId]);

  const update = useCallback((fn: (next: ValuationSettings) => void) => {
    setStatus((s) => (s?.tone === "error" ? null : s));
    remember(true);
    setDraft((current) => {
      const next = clone(current);
      fn(next);
      return next;
    });
  }, [remember]);

  // Ctrl+S للحفظ من أي مكان، وCtrl+Z / Ctrl+Y (أو Ctrl+Shift+Z) للتراجع والإعادة خارج حقول الكتابة
  // (داخل الحقل يبقى تراجع المتصفح للنص نفسه).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "s" || event.code === "KeyS") {
        event.preventDefault();
        if (!busyRef.current) void saveRef.current();
        return;
      }
      const target = event.target as HTMLElement | null;
      const field = target?.closest?.("input,textarea,select,[contenteditable='true']") as HTMLInputElement | null;
      if (field && !["checkbox", "radio", "button", "color", "range"].includes(field.type)) return;
      if (key === "z" && !event.shiftKey && pastRef.current.length) {
        event.preventDefault();
        stepHistory(true);
      } else if ((key === "y" || (key === "z" && event.shiftKey)) && futureRef.current.length) {
        event.preventDefault();
        stepHistory(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stepHistory]);

  const validate = (settings: ValuationSettings): string | null => {
    if (!settings.CONDS.length) return "أضف حالة واحدة على الأقل في قائمة «الحالة».";
    if (settings.CONDS.some(([name]) => !name.trim())) return "يوجد اسم حالة فارغ في قائمة «الحالة».";
    const names = settings.CONDS.map(([name]) => name.trim());
    if (new Set(names).size !== names.length) return "يوجد اسم حالة مكرر في قائمة «الحالة».";
    if (!settings.TYPES.length) return "أضف فئة واحدة على الأقل.";
    if (settings.TYPES.some((type) => !type.name.trim())) return "يوجد اسم فئة فارغ.";
    for (const type of settings.TYPES) {
      if (type.cols.some((col) => !col.label.trim())) return `يوجد عمود بدون اسم في فئة «${type.name}».`;
    }
    if (settings.CCOLS.some((col) => !col.label.trim())) return "يوجد عمود بدون اسم في جدول التكلفة.";
    return null;
  };

  const save = async () => {
    const problem = validate(draft);
    if (problem) {
      setStatus({ tone: "error", text: problem });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const clean = clone(draft);
      clean.CONDS = clean.CONDS.map(([name, color]) => [name.trim(), color]);
      clean.TYPES.forEach((type) => {
        type.name = type.name.trim();
        type.alist = Array.from(new Set(type.alist.map((v) => v.trim()).filter(Boolean)));
      });
      clean.HL = Object.fromEntries(Object.entries(clean.HL).filter(([, v]) => v.trim()));
      const next = await saveValuationSettings(clean, "صفحة الإعدادات");
      applyRecord(next);
      setStatus({ tone: "ok", text: "تم الحفظ · المشاريع الجديدة تبدأ بها" });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "تعذّر حفظ إعدادات التقييم." });
    } finally {
      setBusy(false);
    }
  };
  saveRef.current = save;

  const restoreSystem = async () => {
    setBusy(true);
    setStatus(null);
    setMenuOpen(false);
    try {
      const next = await resetValuationSettings();
      applyRecord(next);
      setStatus({ tone: "ok", text: "تم الرجوع للإعدادات الأصلية للنظام." });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "تعذّر الرجوع للإعدادات الأصلية." });
    } finally {
      setBusy(false);
    }
  };

  const exportFile = () => {
    setMenuOpen(false);
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "valuation-settings.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importFile = async (file: File) => {
    try {
      const raw = JSON.parse(await file.text()) as Record<string, unknown>;
      if (!raw || raw.v !== 1) throw new Error("هذا الملف ليس نسخة من إعدادات التقييم.");
      const next = normalizeValuationSettings(raw);
      remember(false);
      setDraft({ ...next, UI: lookOf(raw.UI) });
      setStatus({ tone: "ok", text: "تم فتح النسخة — راجعها ثم اضغط «حفظ التعديلات»." });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "تعذّر قراءة الملف." });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-slate-500" dir={dir}>
        <Loader2 className="h-4 w-4 animate-spin" /> جارٍ تحميل إعدادات التقييم…
      </div>
    );
  }
  if (loadError) {
    return (
      <div className="m-1 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-bold text-red-800" dir={dir}>
        {loadError}
      </div>
    );
  }

  const type = draft.TYPES.find((t) => t.id === typeId) ?? draft.TYPES[0]!;
  /** شريط الحفظ السفلي يظهر فقط إن اختفى الرأس (وفيه زر الحفظ) بالتمرير. */
  const showBar = (dirty || !!status) && !headVisible;
  const activeTab = tab === "cost" ? "tables" : tab;
  /** يضيف أشهر 5 فئات غير موجودة (وفي كل منها 5 أنواع) إلى آخر القائمة — تُعدَّل وتُحذف كأي فئة، ولا تُحفظ إلا بـ«حفظ التعديلات». */
  const suggestCategories = async () => {
    if (aiBusy) return;
    setAiBusy(true);
    setStatus(null);
    try {
      const res = await suggestValuationCategories(
        draft.TYPES.map((t) => ({ name: t.name, types: t.alist })),
        valuationTemplates(),
      );
      const taken = new Set(draft.TYPES.map((t) => t.name.trim()));
      const fresh = res.categories
        .filter((c) => !taken.has(c.name))
        .map((c) => {
          const type = newValuationType(c.template ?? "general", "t" + uid(), c.name);
          type.alist = c.types;
          return type;
        });
      if (!fresh.length) throw new Error("لم يصل اقتراح الآن — حاول مرة أخرى.");
      update((next) => void next.TYPES.push(...fresh.map((t) => clone(t))));
      setAiCats((s) => new Set([...s, ...fresh.map((t) => t.id)]));
      setStatus({
        tone: "ok",
        text: `أُضيفت ${fresh.length === 5 ? "5 فئات" : fresh.length === 1 ? "فئة واحدة" : `${fresh.length} فئات`} مقترحة في آخر القائمة — عدّلها كما تريد ثم احفظ.`,
      });
      requestAnimationFrame(() =>
        document.querySelector(`[data-cat-id="${fresh[0]!.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }),
      );
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "تعذّر اقتراح الفئات الآن." });
    } finally {
      setAiBusy(false);
    }
  };
  const discard = () => {
    remember(false);
    setDraft(JSON.parse(baseline) as ValuationSettings);
    setStatus(null);
    setMenuOpen(false);
  };

  return (
    <div className="flex flex-col gap-3 text-slate-900" dir={dir}>
      <style>{`.mv-ai-shine{left:-40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-20deg);animation:mvAiShine 3.2s ease-in-out infinite}.mv-ai-btn:hover .mv-ai-shine{animation-duration:1.4s}@keyframes mvAiShine{0%{left:-40%}55%,100%{left:130%}}`}</style>
      {/* سطر واحد: العنوان، الأقسام، الحفظ */}
      <header ref={headRef} className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="m-0 text-[20px] font-extrabold leading-tight">إعدادات التقييم</h1>
        <nav
          aria-label="أقسام إعدادات التقييم"
          className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl bg-[#e9edf2] p-[3px]"
        >
          {MV_SETTINGS_TABS.valuation.map((item) => {
            const active = item.key === activeTab;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center rounded-lg px-3.5 text-[13px] transition",
                  active
                    ? "bg-white font-bold text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,.08)]"
                    : "font-medium text-slate-600 hover:text-slate-900",
                )}
              >
                {t(item.labelKey)}
              </Link>
            );
          })}
        </nav>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {activeTab === "lists" ? (
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => void suggestCategories()}
              title="يضيف أشهر 5 فئات غير موجودة لديك، وفي كل فئة أشهر 5 أنواع — تعدّلها بعدها كما تريد"
              className="mv-ai-btn relative inline-flex h-9 items-center gap-1.5 overflow-hidden rounded-lg border-0 bg-[linear-gradient(115deg,#2563eb_0%,#4f46e5_45%,#7c3aed_100%)] px-3.5 text-[13.5px] font-bold text-white shadow-[0_2px_10px_rgba(79,70,229,.35)] transition hover:shadow-[0_4px_16px_rgba(124,58,237,.45)] hover:brightness-110 disabled:cursor-wait"
            >
              <span aria-hidden="true" className="mv-ai-shine pointer-events-none absolute inset-y-0 w-10 motion-reduce:hidden" />
              {aiBusy ? <Loader2 className="relative h-4 w-4 animate-spin" /> : <span className="relative"><Sparkle size={15} /></span>}
              <span className="relative">{aiBusy ? "يقترح الفئات…" : "اقتراح فئات بالذكاء الاصطناعي"}</span>
            </button>
          ) : null}
          {canUndo || canRedo ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!canUndo}
                onClick={() => stepHistory(true)}
                title="تراجع (Ctrl+Z)"
                aria-label="تراجع"
                className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                <Undo2 className="h-4 w-4 rtl:-scale-x-100" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={() => stepHistory(false)}
                title="إعادة (Ctrl+Y)"
                aria-label="إعادة"
                className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                <Redo2 className="h-4 w-4 rtl:-scale-x-100" />
              </button>
            </div>
          ) : null}
          {dirty ? (
            <span className="rounded-full border border-amber-200 bg-yellow-100 px-2.5 py-1 text-[12px] font-bold text-yellow-700">
              {changesText(changes)}
            </span>
          ) : null}
          {status ? (
            <span
              role="status"
              className={cn(
                "max-w-[420px] rounded-full border px-2.5 py-1 text-[12px] font-bold",
                status.tone === "error"
                  ? "border-red-200 bg-red-50 text-red-800"
                  : "border-green-200 bg-green-100 text-[#065f40]",
              )}
            >
              {status.text}
            </span>
          ) : null}
          <div className="relative">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((o) => !o)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <MoreHorizontal className="h-4 w-4" /> المزيد
            </button>
            {menuOpen ? (
              <>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  className="fixed inset-0 z-30 cursor-default"
                  onClick={() => setMenuOpen(false)}
                />
                <div role="menu" className="absolute end-0 top-10 z-40 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                  <MenuItem icon={<Download className="h-4 w-4" />} onClick={exportFile}>
                    حفظ نسخة في ملف
                  </MenuItem>
                  <MenuItem
                    icon={<Upload className="h-4 w-4" />}
                    onClick={() => {
                      setMenuOpen(false);
                      fileRef.current?.click();
                    }}
                  >
                    فتح نسخة من ملف
                  </MenuItem>
                  <div className="my-1 border-t border-slate-100" />
                  <MenuItem disabled={!dirty} icon={<X className="h-4 w-4" />} onClick={discard}>
                    إلغاء التعديلات غير المحفوظة
                  </MenuItem>
                  <MenuItem
                    danger
                    disabled={busy || (!record?.settings && !dirty)}
                    icon={<RotateCcw className="h-4 w-4" />}
                    onClick={() => confirmThen("system", () => void restoreSystem())}
                  >
                    {armedKey === "system" ? "اضغط مرة أخرى للتأكيد" : "الرجوع للإعدادات الأصلية"}
                  </MenuItem>
                </div>
              </>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void importFile(file);
              }}
            />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void save()}
            title={record?.updatedAt ? `آخر حفظ: ${formatDate(record.updatedAt)}` : "لم تحفظ إعداداتك بعد"}
            className="inline-flex h-9 items-center gap-2 rounded-lg border-0 bg-[#0b7a53] px-4 text-[13.5px] font-bold text-white transition hover:bg-[#065f40] disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            حفظ التعديلات
          </button>
        </div>
      </header>

      {activeTab === "look" ? (
        <LookTab draft={draft} update={update} type={type} />
      ) : activeTab === "tables" ? (
        <TablesTab
          draft={draft}
          update={update}
          type={type}
          setTypeId={setTypeId}
          table={table}
          setTable={setTable}
          confirmThen={confirmThen}
          armedKey={armedKey}
        />
      ) : (
        <ListsTab
          draft={draft}
          update={update}
          setTypeId={setTypeId}
          confirmThen={confirmThen}
          armedKey={armedKey}
          aiCats={aiCats}
        />
      )}


      {/* شريط الحفظ */}
      {showBar ? (
        <div className="sticky bottom-0 z-20 pb-1">
          <div
            className={cn(
              "flex flex-wrap items-center gap-2 rounded-2xl border px-4 py-3 shadow-lg",
              status?.tone === "error"
                ? "border-red-200 bg-red-50"
                : !dirty && status?.tone === "ok"
                  ? "border-emerald-200 bg-emerald-50"
                  : "border-slate-300 bg-white",
            )}
          >
            <p
              role="status"
              className={cn(
                "min-w-0 flex-1 text-[13px] font-bold",
                status?.tone === "error" ? "text-red-800" : status?.tone === "ok" ? "text-emerald-800" : "text-slate-800",
              )}
            >
              {status?.text ?? "لديك تعديلات لم تُحفظ بعد."}
            </p>
            {dirty ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 text-[12.5px]"
                  onClick={discard}
                >
                  إلغاء التعديلات
                </Button>
                <Button
                  type="button"
                  disabled={busy}
                  className="h-9 gap-1.5 bg-[#0b7a53] px-5 text-[13px] font-bold hover:bg-[#065f40]"
                  onClick={() => void save()}
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} حفظ التعديلات
                </Button>
              </>
            ) : (
              <IconBtn label="إغلاق" onClick={() => setStatus(null)}>
                <X className="h-4 w-4" />
              </IconBtn>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MenuItem({ icon, children, onClick, danger, disabled }: {
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-[13px] font-semibold transition disabled:pointer-events-none disabled:opacity-40",
        danger ? "text-red-700 hover:bg-red-50" : "text-slate-700 hover:bg-slate-100",
      )}
    >
      {icon}
      {children}
    </button>
  );
}

type TabProps = {
  draft: ValuationSettings;
  update: (fn: (next: ValuationSettings) => void) => void;
  confirmThen: (key: string, action: () => void) => void;
  armedKey: string | null;
};

/* ───────── القوائم المنسدلة ───────── */

/** مثال يظهر في حقل «نوع جديد» حسب قالب الفئة. */
const TYPE_EXAMPLE: Record<string, string> = {
  general: "ضاغط هواء",
  car: "حافلة",
  machine: "خط تعبئة",
  computer: "خادم",
  furniture: "خزانة",
  appliance: "مجفف",
};

/** «بلا أنواع / نوع واحد / نوعان / 5 أنواع / 12 نوعًا». */
const typesCount = (n: number) =>
  n === 0 ? "بلا أنواع" : n === 1 ? "نوع واحد" : n === 2 ? "نوعان" : n <= 10 ? `${n} أنواع` : `${n} نوعًا`;

/** مقبض السحب: ست نقاط. */
function GripDots({ size, r }: { size: number; r: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {[6, 12, 18].flatMap((y) => [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />))}
    </svg>
  );
}

function TrashIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
    </svg>
  );
}

type DropPos = "before" | "after";
type DragItem = { kind: "cat"; id: string } | { kind: "cond"; index: number } | { kind: "type"; cat: string; index: number };
type DropAt =
  | { kind: "cat"; id: string; pos: DropPos }
  | { kind: "cond"; index: number; pos: DropPos }
  | { kind: "type"; cat: string; index: number; pos: DropPos }
  | { kind: "into"; cat: string };

/** ينقل عنصرًا إلى قبل/بعد عنصر آخر في نفس القائمة. */
function moveBeside<T>(list: T[], from: number, target: number, pos: DropPos): T[] {
  if (from < 0 || target < 0 || from === target) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  const to = target > from ? target - 1 : target;
  next.splice(pos === "after" ? to + 1 : to, 0, item!);
  return next;
}

/** خط أخضر يبيّن مكان الإفلات فوق/تحت صف. */
function RowLine({ at, inset, offset }: { at: "top" | "bottom"; inset: number; offset: number }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute h-[3px] rounded-[3px] bg-[#0b7a53]"
      style={{ [at]: -offset, insetInline: inset }}
    />
  );
}

const GHOST_INPUT =
  "min-w-0 rounded-lg border border-transparent bg-transparent px-2 font-[inherit] text-slate-900 outline-none transition hover:border-slate-200 focus:border-[#0b7a53] focus:bg-white focus:shadow-[0_0_0_3px_rgba(11,122,83,.15)]";
const FIELD =
  "w-full rounded-lg border border-slate-300 bg-white px-2.5 font-[inherit] text-[13px] text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#0b7a53] focus:shadow-[0_0_0_3px_rgba(11,122,83,.15)]";
const GRIP =
  "grid shrink-0 cursor-grab place-items-center border-0 bg-transparent p-0 text-slate-400 transition-colors active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b7a53]";
const SOFT_BTN =
  "h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] font-semibold text-slate-700 transition hover:bg-slate-50";
const ICON_BTN = "grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition";

/** حالة اقتراح الأنواع بالذكاء الاصطناعي لكل فئة جديدة. */
type SuggestState = "busy" | "ai" | "fail";

function Sparkle({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z" />
    </svg>
  );
}

function ListsTab({ draft, update, setTypeId, aiCats }: TabProps & {
  setTypeId: (id: string) => void;
  /** فئات أضافها زر «اقتراح فئات بالذكاء الاصطناعي». */
  aiCats: Set<string>;
}) {
  const { dir } = useMvI18n();
  const rtl = dir !== "ltr";
  /** قوالب الأعمدة: يختار الذكاء الاصطناعي أقربها للفئة الجديدة. */
  const templates = useMemo(() => valuationTemplates(), []);
  const [catDraft, setCatDraft] = useState("");
  const [condDraft, setCondDraft] = useState("");
  const [typeDrafts, setTypeDrafts] = useState<Record<string, string>>({});
  const [suggest, setSuggest] = useState<Record<string, SuggestState>>({});
  /** أعمدة الفئة لحظة إنشائها: نستبدلها بأعمدة القالب المقترح فقط إن لم تُعدَّل بعد. */
  const createdCols = useRef<Record<string, string>>({});
  /** اقتراحات بدأ طلبها أثناء كتابة اسم الفئة — فتظهر الأنواع فور الضغط على «إضافة فئة». */
  const prefetched = useRef(new Map<string, Promise<ValuationTypeSuggestion>>());
  const askAi = useCallback(
    (name: string) => {
      const key = name.trim();
      let task = prefetched.current.get(key);
      if (!task) {
        task = suggestValuationTypes(key, templates);
        prefetched.current.set(key, task);
        // الفشل لا يُحفظ: المحاولة التالية تطلب من جديد
        task.then(
          (r) => void (r.types.length || prefetched.current.delete(key)),
          () => void prefetched.current.delete(key),
        );
      }
      return task;
    },
    [templates],
  );
  useEffect(() => {
    const name = catDraft.trim();
    if (name.length < 3) return;
    const timer = setTimeout(() => void askAi(name).catch(() => undefined), 450);
    return () => clearTimeout(timer);
  }, [catDraft, askAi]);
  /** الفئة التي يُسأل عن تأكيد حذفها الآن (يظهر السؤال في سطرها نفسه). */
  const [askDel, setAskDel] = useState<string | null>(null);
  /** النوع الذي يُعدَّل اسمه الآن. */
  const [editing, setEditing] = useState<{ cat: string; index: number; value: string } | null>(null);
  /** الفئات مفتوحة تلقائيًا حتى تظهر أنواعها — نحفظ المطويّة فقط. */
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const [drag, setDragState] = useState<DragItem | null>(null);
  const [drop, setDropState] = useState<DropAt | null>(null);
  /** أثناء سحب فئة تُطوى الأنواع مؤقتًا لتصبح القائمة قصيرة. */
  const [catMoving, setCatMoving] = useState(false);
  /* نسخة فورية: الإفلات قد يصل قبل أن تُرسم آخر حالة */
  const dragRef = useRef<DragItem | null>(null);
  const dropRef = useRef<DropAt | null>(null);
  const setDrag = (v: DragItem | null) => {
    dragRef.current = v;
    setDragState(v);
  };
  const setDrop = (v: DropAt | null) => {
    if (JSON.stringify(dropRef.current) === JSON.stringify(v)) return;
    dropRef.current = v;
    setDropState(v);
  };
  /** نوع مكرر: يُبرز للحظة بدل إضافته مرة ثانية. */
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 1600);
    return () => clearTimeout(timer);
  }, [flash]);

  const openCat = (id: string) =>
    setClosed((s) => {
      if (!s.has(id)) return s;
      const n = new Set(s);
      n.delete(id);
      return n;
    });
  const toggleCat = (id: string) =>
    setClosed((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  /* ── السحب والإفلات ── */
  const start = (event: ReactDragEvent<HTMLElement>, item: DragItem) => {
    event.stopPropagation();
    try {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", item.kind);
      // الفئة: صورة السحب سطرها فقط (بدون أنواعها)
      const row = (item.kind === "cat" && event.currentTarget.closest("[data-drag-row]")) || event.currentTarget.closest("li");
      if (row) event.dataTransfer.setDragImage(row, 20, 16);
    } catch {
      /* بعض المتصفحات تمنع صورة السحب */
    }
    setDrag(item);
    setDrop(null);
  };
  const allow = (event: ReactDragEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      event.dataTransfer.dropEffect = "move";
    } catch {
      /* لا شيء */
    }
  };
  const mark = (at: DropAt) => setDrop(at);
  const vSide = (event: ReactDragEvent<HTMLElement>): DropPos => {
    const r = event.currentTarget.getBoundingClientRect();
    return event.clientY < r.top + r.height / 2 ? "before" : "after";
  };
  /** في الاتجاه العربي «قبل» هو النصف الأيمن. */
  const hSide = (event: ReactDragEvent<HTMLElement>): DropPos => {
    const r = event.currentTarget.getBoundingClientRect();
    return event.clientX > r.left + r.width / 2 === rtl ? "before" : "after";
  };
  const endDrag = () => {
    setDrag(null);
    setDrop(null);
    setCatMoving(false);
  };
  const finish = (event: ReactDragEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const d = dragRef.current;
    const p = dropRef.current;
    endDrag();
    if (!d || !p) return;
    if (d.kind === "cat" && p.kind === "cat") {
      update((next) => {
        const ids = next.TYPES.map((t) => t.id);
        next.TYPES = moveBeside(next.TYPES, ids.indexOf(d.id), ids.indexOf(p.id), p.pos);
      });
    } else if (d.kind === "cond" && p.kind === "cond") {
      update((next) => void (next.CONDS = moveBeside(next.CONDS, d.index, p.index, p.pos)));
    } else if (d.kind === "type" && (p.kind === "type" || p.kind === "into")) {
      update((next) => {
        const src = next.TYPES.find((t) => t.id === d.cat);
        const dst = next.TYPES.find((t) => t.id === p.cat);
        const name = src?.alist[d.index];
        if (!src || !dst || name === undefined) return;
        if (src === dst && p.kind === "type") {
          src.alist = moveBeside(src.alist, d.index, p.index, p.pos);
          return;
        }
        src.alist.splice(d.index, 1);
        // موجود في الفئة الأخرى: النقل يعني إزالته من الأولى فقط
        if (src !== dst && dst.alist.includes(name)) return;
        if (p.kind === "into") dst.alist.push(name);
        else dst.alist.splice(p.pos === "after" ? p.index + 1 : p.index, 0, name);
      });
      openCat(p.cat);
    }
  };

  /* ── الإضافة والتعديل ── */
  const editType = (id: string, fn: (t: ValuationType) => void) =>
    update((next) => {
      const x = next.TYPES.find((t) => t.id === id);
      if (x) fn(x);
    });
  const addTypes = (cat: ValuationType) => {
    // يقبل عدة أنواع مفصولة بفاصلة
    const names = (typeDrafts[cat.id] ?? "").split(/[,،]/).map((s) => s.trim()).filter(Boolean);
    if (!names.length) return;
    const fresh = names.filter((v, i) => !cat.alist.includes(v) && names.indexOf(v) === i);
    const dupe = names.find((v) => cat.alist.includes(v));
    if (dupe) setFlash(`${cat.id}:${dupe}`);
    if (!fresh.length) return;
    editType(cat.id, (x) => void x.alist.push(...fresh));
    setTypeDrafts((s) => ({ ...s, [cat.id]: "" }));
  };
  const renameType = () => {
    const e = editing;
    setEditing(null);
    if (!e) return;
    const cat = draft.TYPES.find((t) => t.id === e.cat);
    const value = e.value.trim();
    if (!cat || !value || cat.alist[e.index] === value) return;
    const dupe = cat.alist.findIndex((v, i) => v === value && i !== e.index);
    if (dupe >= 0) {
      setFlash(`${cat.id}:${value}`);
      return;
    }
    editType(cat.id, (x) => void (x.alist[e.index] = value));
  };
  /** يطلب من الذكاء الاصطناعي أشهر 5 أنواع للفئة، ويضعها فيها (قابلة للتعديل والحذف). */
  const runSuggest = (id: string, name: string) => {
    setSuggest((s) => ({ ...s, [id]: "busy" }));
    askAi(name)
      .then((res) => {
        if (!res.types.length) throw new Error("no suggestion");
        update((next) => {
          const x = next.TYPES.find((t) => t.id === id);
          if (!x) return;
          x.alist.push(...res.types.filter((v) => !x.alist.includes(v)));
          // أعمدة أقرب قالب — فقط إن بقيت أعمدة الفئة كما أُنشئت
          const snap = createdCols.current[id];
          if (res.template && res.template !== x.tpl && snap && snap === JSON.stringify([x.cols, x.cat])) {
            const t = newValuationType(res.template, id, x.name);
            x.tpl = t.tpl;
            x.cols = t.cols;
            x.cat = t.cat;
          }
        });
        setSuggest((s) => ({ ...s, [id]: "ai" }));
      })
      .catch(() => setSuggest((s) => ({ ...s, [id]: "fail" })));
  };
  const addCat = () => {
    const name = catDraft.trim();
    if (!name) return;
    const id = "t" + uid();
    const fresh = newValuationType("general", id, name);
    fresh.alist = [];
    createdCols.current[id] = JSON.stringify([fresh.cols, fresh.cat]);
    update((next) => void next.TYPES.push(fresh));
    setTypeId(id);
    openCat(id);
    setCatDraft("");
    runSuggest(id, name);
  };
  const addCond = () => {
    const name = condDraft.trim();
    if (!name || draft.CONDS.some(([n]) => n.trim() === name)) return;
    update((next) => void next.CONDS.push([name, COND_COLORS[next.CONDS.length % COND_COLORS.length]![0]]));
    setCondDraft("");
  };
  const cycleColor = (index: number) =>
    update((next) => {
      const cur = COND_COLORS.findIndex(([k]) => k === next.CONDS[index]![1]);
      next.CONDS[index]![1] = COND_COLORS[(cur + 1) % COND_COLORS.length]![0];
    });

  return (
    <div className="flex flex-wrap items-start gap-3">
      {/* الفئات وأنواعها */}
      <section
        aria-labelledby="cats-h"
        className="flex min-w-0 flex-[999_1_600px] flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="cats-h" className="m-0 text-[15px] font-extrabold text-slate-900">
            الفئات وأنواع الأصول
          </h2>
          <div className="flex gap-1.5">
            <button type="button" className={SOFT_BTN} onClick={() => setClosed(new Set())}>
              فتح الكل
            </button>
            <button type="button" className={SOFT_BTN} onClick={() => setClosed(new Set(draft.TYPES.map((t) => t.id)))}>
              طي الكل
            </button>
          </div>
        </div>

        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {draft.TYPES.map((cat, index) => {
            const open = !closed.has(cat.id) && !catMoving;
            const into = drag?.kind === "type" && drop?.kind === "into" && drop.cat === cat.id;
            const lineAt = drop?.kind === "cat" && drop.id === cat.id ? drop.pos : null;
            const dragging = drag?.kind === "cat" && drag.id === cat.id;
            const asking = askDel === cat.id;
            const lastOne = draft.TYPES.length < 2;
            const title = cat.name.trim() || "بدون اسم";
            const ai = suggest[cat.id] ?? (aiCats.has(cat.id) ? "ai" : undefined);
            return (
              <li
                key={cat.id}
                data-cat-id={cat.id}
                onDragOver={(e) => {
                  if (dragRef.current?.kind === "cat") {
                    allow(e);
                    // تُطوى الأنواع بعد أن يبدأ السحب فعلًا (تغيير الصفحة داخل dragstart قد يلغيه)
                    if (!catMoving) setCatMoving(true);
                    mark({ kind: "cat", id: cat.id, pos: vSide(e) });
                  } else if (dragRef.current?.kind === "type") {
                    allow(e);
                    mark({ kind: "into", cat: cat.id });
                  }
                }}
                onDrop={finish}
                className={cn(
                  "relative rounded-xl border transition-[background-color,border-color] duration-150",
                  into ? "border-[#0b7a53] bg-[#ecfdf5]" : "border-slate-200 bg-white",
                  dragging && "opacity-45",
                )}
              >
                {lineAt ? <RowLine at={lineAt === "before" ? "top" : "bottom"} inset={8} offset={4} /> : null}
                <div data-drag-row className="group flex items-center gap-1.5 bg-inherit py-1 pe-1.5 ps-1">
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => start(e, { kind: "cat", id: cat.id })}
                    onDragEnd={endDrag}
                    onKeyDown={(e) => {
                      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                      e.preventDefault();
                      const delta = e.key === "ArrowUp" ? -1 : 1;
                      update((next) => void (next.TYPES = move(next.TYPES, index, delta)));
                    }}
                    aria-label={`اسحب لإعادة ترتيب ${title}`}
                    title="اسحب لإعادة الترتيب"
                    className={cn(GRIP, "h-8 w-6 group-hover:text-[#0b7a53]")}
                  >
                    <GripDots size={16} r={1.7} />
                  </button>
                  <span
                    aria-hidden="true"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#ecfdf5] text-[13px] font-extrabold text-[#0b7a53]"
                  >
                    {cat.name.trim().charAt(0) || "؟"}
                  </span>
                  <input
                    value={cat.name}
                    onChange={(e) => {
                      const v = e.target.value;
                      editType(cat.id, (x) => void (x.name = v));
                    }}
                    aria-label="اسم الفئة"
                    placeholder="اسم الفئة"
                    className={cn(GHOST_INPUT, "h-8 flex-[1_1_140px] text-[14.5px] font-bold")}
                  />
                  {asking ? (
                    <div
                      role="alertdialog"
                      aria-label={`تأكيد حذف ${title}`}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.preventDefault();
                          setAskDel(null);
                        }
                      }}
                      onBlur={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAskDel(null);
                      }}
                      className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 pe-1 ps-2.5 duration-100 animate-in fade-in-0 zoom-in-95"
                    >
                      <span className="text-[12.5px] font-bold text-red-800">
                        {cat.alist.length ? `حذف الفئة مع ${typesCount(cat.alist.length)}؟` : "حذف الفئة؟"}
                      </span>
                      <button
                        type="button"
                        autoFocus
                        onClick={() => {
                          setAskDel(null);
                          update((next) => void (next.TYPES = next.TYPES.filter((t) => t.id !== cat.id)));
                        }}
                        className="h-6 rounded-md border-0 bg-red-600 px-2.5 text-[12px] font-bold text-white transition hover:bg-red-700"
                      >
                        حذف
                      </button>
                      <button
                        type="button"
                        onClick={() => setAskDel(null)}
                        className="h-6 rounded-md border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[12px] font-semibold text-slate-600">
                      {typesCount(cat.alist.length)}
                    </span>
                    <span className="hidden shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[12px] font-semibold text-slate-600 sm:inline">
                      {colsCount(cat.cols.filter((c) => !c.mco).length)}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleCat(cat.id)}
                      aria-expanded={!closed.has(cat.id)}
                      aria-label={`إظهار أنواع ${title}`}
                      className={cn(ICON_BTN, "border-slate-200 bg-white text-slate-700 hover:bg-slate-50")}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className="transition-transform duration-200"
                        style={{ transform: `rotate(${open ? 180 : 0}deg)` }}
                      >
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      disabled={lastOne}
                      onClick={() => setAskDel(cat.id)}
                      aria-label={`حذف فئة ${title}`}
                      title={lastOne ? "يجب أن تبقى فئة واحدة على الأقل" : "حذف الفئة"}
                      className={cn(
                        ICON_BTN,
                        "border-slate-200 bg-white text-slate-400 hover:border-red-200 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40",
                      )}
                    >
                      <TrashIcon size={14} />
                    </button>
                    </>
                  )}
                </div>

                {open ? (
                  <div
                    onDragOver={(e) => {
                      if (dragRef.current?.kind !== "type") return;
                      allow(e);
                      mark({ kind: "into", cat: cat.id });
                    }}
                    onDrop={finish}
                    className="mb-1.5 me-1.5 ms-[38px] flex flex-col gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-2 py-1.5"
                  >
                    {ai || !cat.alist.length ? (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] font-bold text-slate-500">
                      {ai === "busy" ? (
                        <span role="status" className="inline-flex items-center gap-1 font-semibold text-violet-700">
                          <Loader2 className="h-3 w-3 animate-spin" /> يقترح الذكاء الاصطناعي أشهر 5 أنواع…
                        </span>
                      ) : ai === "ai" ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-violet-700">
                          <Sparkle size={11} /> مقترحة بالذكاء الاصطناعي — اضغط أي نوع لتعديله
                        </span>
                      ) : ai === "fail" ? (
                        <span role="status" className="font-semibold text-amber-700">تعذّر الاقتراح الآن — أضفها بنفسك أو أعد المحاولة.</span>
                      ) : null}
                      {ai !== "busy" && (ai === "fail" || !cat.alist.length) ? (
                        <button
                          type="button"
                          onClick={() => runSuggest(cat.id, title)}
                          className="inline-flex h-6 items-center gap-1 rounded-md border border-violet-200 bg-white px-2 text-[11.5px] font-bold text-violet-700 transition hover:bg-violet-50"
                        >
                          <Sparkle size={11} /> اقترح 5 أنواع
                        </button>
                      ) : null}
                    </div>
                    ) : null}
                    <ul className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0">
                      {cat.alist.map((name, ti) => {
                        const at = drop?.kind === "type" && drop.cat === cat.id && drop.index === ti ? drop.pos : null;
                        const moving = drag?.kind === "type" && drag.cat === cat.id && drag.index === ti;
                        const flashing = flash === `${cat.id}:${name}`;
                        const renaming = editing?.cat === cat.id && editing.index === ti;
                        return (
                          <li
                            key={`${name}-${ti}`}
                            onDragOver={(e) => {
                              if (dragRef.current?.kind !== "type") return;
                              allow(e);
                              mark({ kind: "type", cat: cat.id, index: ti, pos: hSide(e) });
                            }}
                            onDrop={finish}
                            title={flashing ? "هذا النوع موجود بالفعل في الفئة" : undefined}
                            className={cn(
                              "group relative inline-flex h-7 items-center rounded-lg border bg-white shadow-[0_1px_1px_rgba(15,23,42,.04)] transition",
                              flashing ? "border-amber-400 ring-2 ring-amber-300" : "border-slate-200",
                              moving && "opacity-40",
                            )}
                          >
                            {at ? (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute bottom-0.5 top-0.5 w-[3px] rounded-[3px] bg-[#0b7a53]"
                                style={at === "before" ? { insetInlineStart: -5 } : { insetInlineEnd: -5 }}
                              />
                            ) : null}
                            <button
                              type="button"
                              draggable
                              onDragStart={(e) => start(e, { kind: "type", cat: cat.id, index: ti })}
                              onDragEnd={endDrag}
                              onKeyDown={(e) => {
                                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                                e.preventDefault();
                                const delta = (e.key === "ArrowLeft") === rtl ? 1 : -1;
                                editType(cat.id, (x) => void (x.alist = move(x.alist, ti, delta)));
                              }}
                              aria-label={`اسحب لنقل ${name}`}
                              title="اسحب للترتيب أو النقل لفئة أخرى"
                              className={cn(GRIP, "h-full w-5 group-hover:text-[#0b7a53]")}
                            >
                              <GripDots size={12} r={1.9} />
                            </button>
                            {renaming ? (
                              <input
                                autoFocus
                                value={editing.value}
                                size={Math.max(4, editing.value.length + 1)}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setEditing((s) => (s ? { ...s, value: v } : s));
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    renameType();
                                  } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    setEditing(null);
                                  }
                                }}
                                onBlur={renameType}
                                aria-label={`اسم النوع ${name}`}
                                className="h-6 rounded-md border border-[#0b7a53] bg-white px-1.5 font-[inherit] text-[13px] font-semibold text-slate-900 outline-none shadow-[0_0_0_2px_rgba(11,122,83,.15)]"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => setEditing({ cat: cat.id, index: ti, value: name })}
                                aria-label={`تعديل ${name}`}
                                title="اضغط لتعديل الاسم"
                                className="h-full cursor-text rounded-md border-0 bg-transparent px-0.5 font-[inherit] text-[13px] font-semibold text-slate-800 hover:text-[#0b7a53]"
                              >
                                {name}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => editType(cat.id, (x) => void x.alist.splice(ti, 1))}
                              aria-label={`حذف ${name}`}
                              title="حذف"
                              className="grid h-6 w-6 place-items-center rounded-md border-0 bg-transparent text-slate-400 opacity-70 transition hover:bg-red-50 hover:text-red-700 group-hover:opacity-100"
                            >
                              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true">
                                <path d="M6 6l12 12M18 6L6 18" />
                              </svg>
                            </button>
                          </li>
                        );
                      })}
                      <li className="flex min-w-0 flex-[1_1_220px]">
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            addTypes(cat);
                          }}
                          className="flex min-w-0 flex-1 gap-1"
                        >
                          <label className="flex min-w-0 flex-1">
                            <span className="sr-only">نوع جديد في {title}</span>
                            <input
                              value={typeDrafts[cat.id] ?? ""}
                              onChange={(e) => {
                                const v = e.target.value;
                                setTypeDrafts((s) => ({ ...s, [cat.id]: v }));
                              }}
                              placeholder={`نوع جديد — مثال: ${TYPE_EXAMPLE[cat.tpl] ?? "…"}`}
                              className={cn(FIELD, "h-7 bg-white")}
                            />
                          </label>
                          <button
                            type="submit"
                            className="h-7 shrink-0 rounded-lg border border-[#0b7a53] bg-white px-2.5 text-[12.5px] font-bold text-[#0b7a53] transition hover:bg-[#ecfdf5]"
                          >
                            + إضافة نوع
                          </button>
                        </form>
                      </li>
                    </ul>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addCat();
          }}
          className="rounded-xl border border-dashed border-slate-400 p-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="flex min-w-0 flex-[1_1_220px]">
              <span className="sr-only">اسم فئة جديدة</span>
              <input
                value={catDraft}
                onChange={(e) => setCatDraft(e.target.value)}
                placeholder="اسم فئة جديدة — يقترح الذكاء الاصطناعي أشهر 5 أنواع لها"
                className={cn(FIELD, "h-9 text-[13.5px]")}
              />
            </label>
            <button
              type="submit"
              className="h-9 rounded-lg border-0 bg-[#0b7a53] px-4 text-[13.5px] font-bold text-white transition hover:bg-[#065f40]"
            >
              + إضافة فئة
            </button>
          </div>
        </form>
      </section>

      <aside aria-labelledby="cond-h" className="flex min-w-0 flex-[1_1_300px] flex-col gap-3">
        {/* قائمة «الحالة» */}
        <section className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3.5">
          <h2 id="cond-h" className="m-0 text-[15px] font-extrabold text-slate-900">
            قائمة «الحالة»
          </h2>
          <ol className="m-0 flex list-none flex-col gap-1 p-0">
            {draft.CONDS.map(([name, color], index) => {
              const lineAt = drop?.kind === "cond" && drop.index === index ? drop.pos : null;
              const title = name.trim() || "بدون اسم";
              return (
                <li
                  key={index}
                  onDragOver={(e) => {
                    if (dragRef.current?.kind !== "cond") return;
                    allow(e);
                    mark({ kind: "cond", index, pos: vSide(e) });
                  }}
                  onDrop={finish}
                  className={cn(
                    "group relative flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white pe-1 ps-0.5",
                    drag?.kind === "cond" && drag.index === index && "opacity-45",
                  )}
                >
                  {lineAt ? <RowLine at={lineAt === "before" ? "top" : "bottom"} inset={6} offset={3} /> : null}
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => start(e, { kind: "cond", index })}
                    onDragEnd={endDrag}
                    onKeyDown={(e) => {
                      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                      e.preventDefault();
                      const delta = e.key === "ArrowUp" ? -1 : 1;
                      update((next) => void (next.CONDS = move(next.CONDS, index, delta)));
                    }}
                    aria-label={`اسحب لإعادة ترتيب ${title}`}
                    title="اسحب لإعادة الترتيب"
                    className={cn(GRIP, "h-7 w-5 group-hover:text-[#0b7a53]")}
                  >
                    <GripDots size={14} r={1.8} />
                  </button>
                  <span className="w-4 text-center text-[11.5px] tabular-nums text-slate-400">{index + 1}</span>
                  <button
                    type="button"
                    onClick={() => cycleColor(index)}
                    aria-label={`تغيير لون ${title}`}
                    title="اضغط لتغيير اللون"
                    className="h-5 w-5 shrink-0 cursor-pointer rounded-full border-2 border-white p-0 shadow-[0_0_0_1px_#cbd5e1] transition hover:scale-110"
                    style={{ background: colorOf(color) }}
                  />
                  <input
                    value={name}
                    onChange={(e) => {
                      const v = e.target.value;
                      update((next) => void (next.CONDS[index]![0] = v));
                    }}
                    aria-label="اسم الحالة"
                    placeholder="اسم الحالة"
                    className={cn(GHOST_INPUT, "h-7 flex-1 px-1.5 text-[13.5px] font-semibold")}
                  />
                  <button
                    type="button"
                    disabled={draft.CONDS.length < 2}
                    onClick={() => update((next) => void next.CONDS.splice(index, 1))}
                    aria-label={`حذف ${title}`}
                    title={draft.CONDS.length < 2 ? "يجب أن تبقى حالة واحدة على الأقل" : "حذف"}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-md border-0 bg-transparent text-slate-400 transition hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <TrashIcon size={13} />
                  </button>
                </li>
              );
            })}
          </ol>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addCond();
            }}
            className="flex gap-1.5"
          >
            <label className="flex min-w-0 flex-1">
              <span className="sr-only">حالة جديدة</span>
              <input
                value={condDraft}
                onChange={(e) => setCondDraft(e.target.value)}
                placeholder="حالة جديدة"
                className={cn(FIELD, "h-8")}
              />
            </label>
            <button
              type="submit"
              className="h-8 shrink-0 rounded-lg border-0 bg-[#0b7a53] px-3 text-[13px] font-bold text-white transition hover:bg-[#065f40]"
            >
              + إضافة
            </button>
          </form>
          <div className="flex flex-wrap items-center gap-1 border-t border-slate-100 pt-2">
            <span className="text-[11.5px] font-bold text-slate-500">تظهر هكذا:</span>
            {draft.CONDS.map(([name, color], i) => (
              <span
                key={i}
                className="rounded-full px-2 py-px text-[11.5px] font-bold text-white"
                style={{ background: colorOf(color) }}
              >
                {name || "—"}
              </span>
            ))}
          </div>
        </section>

      </aside>
    </div>
  );
}

/* ───────── أعمدة الجداول ───────── */

const TABLES: Array<{ id: TableKind; title: string; desc: string }> = [
  { id: "asset", title: "جدول الأصل", desc: "مواصفات الأصل ورأي القيمة" },
  { id: "compare", title: "جدول المقارنات", desc: "أصول مشابهة من السوق" },
  { id: "cost", title: "جدول التكلفة", desc: "القيمة بأسلوب التكلفة" },
];

/** نص بلا شكل مرئي لقارئ الشاشة. */
const SR_ONLY = "absolute h-px w-px overflow-hidden whitespace-nowrap [clip:rect(0_0_0_0)]";

type ColTag = { text: string; tone?: "calc" | "step" | "plain" };
type ColSwitch = { on: boolean; text: string; aria: string; onToggle: () => void; disabled?: boolean; title?: string };

function RowSwitch({ on, text, aria, onToggle, disabled, title }: ColSwitch) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={aria}
      title={title}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        "inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-lg border-0 bg-transparent px-2 text-[12.5px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0b7a53]",
        on ? "text-[#065f40]" : "text-slate-500",
        disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer",
      )}
    >
      <span className={cn("relative inline-block h-5 w-[34px] rounded-full transition-colors", on ? "bg-[#0b7a53]" : "bg-slate-300")}>
        <span
          className={cn(
            "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.25)] transition-all",
            on ? "start-4" : "start-0.5",
          )}
        />
      </span>
      <span>{text}</span>
    </button>
  );
}

function TagPill({ text, tone }: ColTag) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2.5 py-[3px] text-[11.5px] font-bold",
        tone === "calc" ? "bg-blue-50 text-blue-700" : tone === "step" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600",
      )}
    >
      {text}
    </span>
  );
}

function LockMark() {
  return (
    <span title="عمود أساسي لا يُحذف" className="grid h-[34px] w-[34px] shrink-0 place-items-center text-slate-400">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" role="img" aria-label="أساسي">
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
    </span>
  );
}

/** سطر عمود في القائمة: مقبض السحب، والاسم، والعلامات، والمفاتيح، والحذف. الأعمدة الثابتة بلا مقبض. */
function ColRow({ id, label, placeholder, onRename, dim, tags, switches, onDelete, locked, grip, lineAt, dragging, onDragOver, onDrop }: {
  id: string;
  label: string;
  placeholder: string;
  onRename: (value: string) => void;
  dim?: boolean;
  tags?: ColTag[];
  switches?: ColSwitch[];
  onDelete?: () => void;
  locked?: boolean;
  grip?: {
    onDragStart: (event: ReactDragEvent<HTMLElement>) => void;
    onDragEnd: () => void;
    onKey: (delta: number) => void;
  };
  lineAt?: DropPos | null;
  dragging?: boolean;
  onDragOver?: (event: ReactDragEvent<HTMLElement>) => void;
  onDrop?: (event: ReactDragEvent<HTMLElement>) => void;
}) {
  const title = label.trim() || placeholder;
  return (
    <li
      data-col-id={id}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={cn(
        "group relative flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 px-1.5 py-1 transition-colors hover:border-slate-300",
        dim ? "bg-slate-50" : "bg-white",
        dragging && "opacity-40",
      )}
    >
      {lineAt ? <RowLine at={lineAt === "before" ? "top" : "bottom"} inset={8} offset={5} /> : null}
      {grip ? (
        <button
          type="button"
          draggable
          onDragStart={grip.onDragStart}
          onDragEnd={grip.onDragEnd}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            grip.onKey(e.key === "ArrowUp" ? -1 : 1);
          }}
          aria-label={`اسحب لإعادة ترتيب ${title}`}
          title="اسحب لإعادة الترتيب، أو استخدم السهمين"
          className={cn(GRIP, "h-[38px] w-7 group-hover:text-[#0b7a53]")}
        >
          <GripDots size={16} r={1.7} />
        </button>
      ) : (
        <span aria-hidden="true" className="w-7 shrink-0" />
      )}
      <input
        value={label}
        placeholder={placeholder}
        onChange={(e) => onRename(e.target.value)}
        aria-label="اسم العمود"
        className={cn(GHOST_INPUT, "h-[38px] flex-[1_1_150px] text-[14px] font-bold", dim && "text-slate-400")}
      />
      {tags?.map((tag) => <TagPill key={tag.text} {...tag} />)}
      {switches?.map((s) => <RowSwitch key={s.aria} {...s} />)}
      {onDelete ? (
        <button
          type="button"
          onClick={onDelete}
          aria-label={`حذف عمود ${title}`}
          title="حذف"
          className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-lg border-0 bg-transparent text-slate-400 transition hover:bg-red-50 hover:text-red-700"
        >
          <TrashIcon size={15} />
        </button>
      ) : locked ? (
        <LockMark />
      ) : (
        <span aria-hidden="true" className="w-[34px] shrink-0" />
      )}
    </li>
  );
}

type PreviewCol = { key: string; label: string; live: boolean; tint?: "calc"; small?: boolean; title?: string };

/** معاينة مباشرة: رأس الجدول وصفّان. رأس العمود الحي يُسحب لتغيير مكانه؛ الثابت رمادي. */
function LivePreview({ cols, rtl, drag, drop, onStart, onOver, onDrop, onEnd }: {
  cols: PreviewCol[];
  rtl: boolean;
  drag: string | null;
  drop: { id: string; pos: DropPos } | null;
  onStart: (event: ReactDragEvent<HTMLElement>, id: string) => void;
  onOver: (event: ReactDragEvent<HTMLElement>, id: string) => void;
  onDrop: (event: ReactDragEvent<HTMLElement>) => void;
  onEnd: () => void;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <div className="flex min-w-max">
        {cols.map((c) => {
          const on = c.live && drop?.id === c.key;
          // في الاتجاه العربي «قبل» هو الحافة اليمنى
          const right = on && (drop!.pos === "before") === rtl;
          return (
            <div
              key={c.key}
              data-pv-col={c.live ? c.key : undefined}
              title={c.title}
              draggable={c.live}
              onDragStart={c.live ? (e) => onStart(e, c.key) : undefined}
              onDragEnd={c.live ? onEnd : undefined}
              onDragOver={c.live ? (e) => onOver(e, c.key) : undefined}
              onDrop={c.live ? onDrop : undefined}
              className={cn(
                "flex-none border-e border-slate-200 last:border-e-0",
                c.live ? "cursor-grab hover:!bg-green-100 active:cursor-grabbing" : "bg-slate-100 text-slate-500",
                c.live && (c.tint === "calc" ? "bg-[#f8fbff]" : "bg-white"),
                drag === c.key && "opacity-40",
              )}
              style={on ? { boxShadow: right ? "inset -3px 0 0 #0b7a53" : "inset 3px 0 0 #0b7a53" } : undefined}
            >
              <div className={cn("whitespace-nowrap border-b border-slate-200 py-2.5 text-[12.5px] font-bold", c.small ? "px-2" : "px-3")}>
                {c.label || "—"}
              </div>
              {[0, 1].map((r) => (
                <div key={r} className={cn("py-[11px]", c.small ? "px-2" : "px-3", r === 0 && "border-b border-slate-100")}>
                  <span className="block h-2 rounded bg-slate-200/70" style={{ minWidth: c.small ? 14 : 36 }} />
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** أنواع أعمدة التكلفة التي تُحسب تلقائيًا؛ الباقي يُدخله المقيّم. */
const COST_AUTO_TYPES = new Set(["calc", "op", "opr"]);

function TablesTab({ draft, update, type, setTypeId, table, setTable, confirmThen, armedKey }: TabProps & {
  type: ValuationType;
  setTypeId: (id: string) => void;
  table: TableKind;
  setTable: (t: TableKind) => void;
}) {
  const { dir } = useMvI18n();
  const rtl = dir !== "ltr";
  const catalog = useMemo(() => valuationCatalog(), []);
  const costGroups = useMemo(() => valuationCostGroups(), []);
  const isCost = table === "cost";
  const compare = table === "compare";
  const ti = draft.TYPES.findIndex((t) => t.id === type.id);

  const [q, setQ] = useState("");
  const [custom, setCustom] = useState("");
  const [copyFrom, setCopyFrom] = useState("");
  /** خطوات الحساب الظاهرة (فلتر عرض في هذه الصفحة فقط، لا يُحفظ): كأصل جديد، كلها مطفأة. */
  const [steps, setSteps] = useState<Set<string>>(() => new Set());
  useEffect(() => setQ(""), [table, type.id]);

  /* ── السحب: من القائمة أو من رأس المعاينة، على نفس الترتيب ── */
  const [drag, setDragState] = useState<string | null>(null);
  const [drop, setDropState] = useState<{ id: string; pos: DropPos } | null>(null);
  const dragRef = useRef<string | null>(null);
  const dropRef = useRef<{ id: string; pos: DropPos } | null>(null);
  const setDrag = (v: string | null) => {
    dragRef.current = v;
    setDragState(v);
  };
  const setDrop = (v: { id: string; pos: DropPos } | null) => {
    if (dropRef.current?.id === v?.id && dropRef.current?.pos === v?.pos) return;
    dropRef.current = v;
    setDropState(v);
  };
  const startDrag = (event: ReactDragEvent<HTMLElement>, id: string) => {
    event.stopPropagation();
    try {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", id);
      const row = event.currentTarget.closest("li");
      if (row) event.dataTransfer.setDragImage(row, 20, 20);
    } catch {
      /* بعض المتصفحات تمنع صورة السحب */
    }
    setDrag(id);
    setDrop(null);
  };
  const overAt = (event: ReactDragEvent<HTMLElement>, id: string, horizontal: boolean) => {
    if (!dragRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const r = event.currentTarget.getBoundingClientRect();
    const pos: DropPos = horizontal
      ? event.clientX > r.left + r.width / 2 === rtl
        ? "before"
        : "after"
      : event.clientY < r.top + r.height / 2
        ? "before"
        : "after";
    setDrop({ id, pos });
  };
  const endDrag = () => {
    setDrag(null);
    setDrop(null);
  };
  const reorder = (dragId: string, targetId: string, pos: DropPos) =>
    update((next) => {
      if (isCost) next.CCOLS = reorderById(next.CCOLS, dragId, targetId, pos);
      else next.TYPES[ti]!.cols = reorderById(next.TYPES[ti]!.cols, dragId, targetId, pos);
    });
  const finish = (event: ReactDragEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const d = dragRef.current;
    const p = dropRef.current;
    endDrag();
    if (d && p && d !== p.id) reorder(d, p.id, p.pos);
  };

  /* ── التعديل ── */
  const setSpec = (id: string, patch: Partial<ValuationSpecColumn>) =>
    update((next) => {
      const t = next.TYPES[ti]!;
      const col = t.cols.find((c) => c.id === id);
      if (!col) return;
      Object.assign(col, patch);
      if (patch.label !== undefined) {
        const cat = t.cat.find((c) => c.id === id);
        if (cat) cat.label = patch.label;
      }
    });
  const setCost = (id: string, patch: Partial<ValuationCostColumn>) =>
    update((next) => {
      const col = next.CCOLS.find((c) => c.id === id);
      if (col) Object.assign(col, patch);
    });
  const removeSpec = (id: string) =>
    update((next) => {
      const t = next.TYPES[ti]!;
      const at = t.cols.findIndex((c) => c.id === id);
      const [removed] = t.cols.splice(at, 1);
      if (removed && !t.trash.find((c) => c.id === removed.id)) t.trash.push(removed);
    });
  /** نفس «إضافة عمود جاهز»: يرجع من المحذوفات بإعداداته، أو عمود جديد من الكتالوج/قائمة الفئة. */
  const addReady = (pick: { id: string; label: string }) =>
    update((next) => {
      const t = next.TYPES[ti]!;
      const back = t.trash.find((c) => c.id === pick.id);
      t.trash = t.trash.filter((c) => c.id !== pick.id);
      const kind = catalog.find((c) => c.id === pick.id)?.kind;
      t.cols.push(back ? { ...back, hidden: false } : newSpecColumn(pick.id, pick.label, kind));
      if (!t.cat.find((c) => c.id === pick.id)) t.cat.push({ id: pick.id, label: pick.label, hidden: false });
    });
  const addCustom = () => {
    const value = custom.trim();
    if (!value) return;
    update((next) => {
      if (isCost) {
        const at = next.CCOLS.findIndex((c) => c.id === "op");
        next.CCOLS.splice(at < 0 ? next.CCOLS.length : at, 0, { id: "u" + uid(), label: value, t: "txt", custom: true, hidden: false });
        return;
      }
      const t = next.TYPES[ti]!;
      const id = uid();
      t.cat.push({ id, label: value, hidden: false });
      t.cols.push(newSpecColumn(id, value));
    });
    setCustom("");
  };

  /** العنوان المعروض للأعمدة الثابتة: المعدّل أو الافتراضي. */
  const hlv = (key: string, name: string) => (key in draft.HL ? draft.HL[key]! : name);
  const setHl = (key: string, name: string, value: string) =>
    update((next) => {
      if (value === name) delete next.HL[key];
      else next.HL[key] = value;
    });

  const query = q.trim();
  const matches = (label: string) => !query || label.includes(query);

  /* ── الأعمدة المعروضة ── */
  const specCols = compare ? type.cols.filter((c) => c.kind !== "qty") : type.cols.filter((c) => !c.mco);
  const costCols = draft.CCOLS.filter((c) => !c.g || steps.has(c.g));
  const inCompare = (c: ValuationSpecColumn) => !c.hidden && !c.mch;
  const listIds = (isCost ? costCols : specCols).filter((c) => matches(c.label)).map((c) => c.id);
  const moveBy = (id: string, delta: number) =>
    update((next) => {
      if (isCost) next.CCOLS = moveAmongShown(next.CCOLS, listIds, id, delta);
      else next.TYPES[ti]!.cols = moveAmongShown(next.TYPES[ti]!.cols, listIds, id, delta);
    });
  const rowDrag = (id: string) => ({
    grip: { onDragStart: (e: ReactDragEvent<HTMLElement>) => startDrag(e, id), onDragEnd: endDrag, onKey: (delta: number) => moveBy(id, delta) },
    lineAt: drop?.id === id ? drop.pos : null,
    dragging: drag === id,
    onDragOver: (e: ReactDragEvent<HTMLElement>) => overAt(e, id, false),
    onDrop: finish,
  });

  const specRow = (col: ValuationSpecColumn) => {
    const qty = col.kind === "qty";
    const hiddenInAsset = compare && !!col.hidden && !col.mco;
    const hint = hiddenInAsset
      ? "مخفي في «جدول الأصل» — أظهره هناك أولًا"
      : col.kind === "cond"
        ? "من قائمة «الحالة»"
        : col.id === "atype"
          ? "من قائمة «نوع الأصل»"
          : compare && col.mco
            ? "في المقارنات فقط"
            : null;
    const tags: ColTag[] = [...(col.base ? [{ text: "أساسي" }] : []), ...(hint ? [{ text: hint }] : [])];
    let switches: ColSwitch[];
    if (!compare) {
      switches = [
        {
          on: !col.hidden,
          text: col.hidden ? "مخفي" : "ظاهر",
          aria: `إظهار ${col.label}`,
          onToggle: () => setSpec(col.id, { hidden: !col.hidden }),
          disabled: qty,
          title: qty ? "يظهر دائمًا" : undefined,
        },
      ];
    } else {
      const shown = inCompare(col);
      switches = [
        {
          on: shown,
          text: "في المقارنات",
          aria: `إظهار ${col.label} في المقارنات`,
          onToggle: () => setSpec(col.id, { mch: shown }),
          disabled: hiddenInAsset,
        },
        {
          on: !col.nok,
          text: "نسبة تعديل %",
          aria: `نسبة تعديل لعمود ${col.label}`,
          onToggle: () => setSpec(col.id, { nok: !col.nok }),
          disabled: !shown,
        },
      ];
    }
    return (
      <ColRow
        key={col.id}
        id={col.id}
        label={col.label}
        placeholder="اسم العمود"
        onRename={(v) => setSpec(col.id, { label: v })}
        dim={compare ? !inCompare(col) : !!col.hidden}
        tags={tags}
        switches={switches}
        onDelete={!col.base && !qty ? () => removeSpec(col.id) : undefined}
        locked={col.base || qty}
        {...rowDrag(col.id)}
      />
    );
  };

  const costRow = (col: ValuationCostColumn) => {
    const group = col.g ? costGroups.find((g) => g.id === col.g)?.label ?? col.g : null;
    return (
      <ColRow
        key={col.id}
        id={col.id}
        label={col.label}
        placeholder="اسم العمود"
        onRename={(v) => setCost(col.id, { label: v })}
        dim={col.hidden}
        tags={[
          COST_AUTO_TYPES.has(col.t) ? { text: "يُحسب تلقائيًا", tone: "calc" } : { text: "يُدخله المقيّم" },
          ...(group ? [{ text: group, tone: "step" as const }] : []),
        ]}
        switches={[
          {
            on: !col.hidden,
            text: col.hidden ? "مخفي" : "ظاهر",
            aria: `إظهار ${col.label}`,
            onToggle: () => setCost(col.id, { hidden: !col.hidden }),
            disabled: !!col.lock,
            title: col.lock ? "عمود أساسي يظهر دائمًا" : undefined,
          },
        ]}
        onDelete={col.custom ? () => update((next) => void (next.CCOLS = next.CCOLS.filter((c) => c.id !== col.id))) : undefined}
        locked={!!col.lock}
        {...rowDrag(col.id)}
      />
    );
  };

  /** الأعمدة الثابتة (بداية/آخر الجدول): الاسم وإخفاء ما يُخفى — كما كانت، بلا سحب. */
  const fixedRow = (h: { key: string; name: string; flag?: McoFlag; xh?: "opr" | "tot"; hint?: string }) => {
    let sw: ColSwitch | null = null;
    let shown = true;
    if (h.flag) {
      const flag = h.flag;
      shown = !draft.MCO[flag];
      const lastPrice = shown && ((flag === "hp" && draft.MCO.hb) || (flag === "hb" && draft.MCO.hp));
      sw = {
        on: shown,
        text: shown ? "ظاهر" : "مخفي",
        aria: `إظهار ${hlv(h.key, h.name)}`,
        onToggle: () => update((next) => void (next.MCO[flag] = shown)),
        disabled: !!lastPrice,
        title: lastPrice ? "لا يمكن إخفاؤه: يجب أن يبقى عمود سعر واحد على الأقل" : undefined,
      };
    } else if (h.xh) {
      const xh = h.xh;
      shown = !draft.XH[xh];
      sw = {
        on: shown,
        text: shown ? "ظاهر" : "مخفي",
        aria: `إظهار ${hlv(h.key, h.name)}`,
        onToggle: () =>
          update((next) => {
            if (shown) next.XH[xh] = true;
            else delete next.XH[xh];
          }),
      };
    }
    return (
      <ColRow
        key={h.key}
        id={h.key}
        label={hlv(h.key, h.name)}
        placeholder={h.name}
        onRename={(v) => setHl(h.key, h.name, v)}
        dim={!shown}
        tags={[...(h.hint ? [{ text: h.hint }] : []), ...(sw ? [] : [{ text: "يظهر دائمًا" }])]}
        switches={sw ? [sw] : []}
      />
    );
  };
  const fixedGroup = (title: string, items: Array<{ key: string; name: string; flag?: McoFlag; xh?: "opr" | "tot"; hint?: string }>) => {
    const shown = items.filter((h) => matches(hlv(h.key, h.name)));
    if (!shown.length) return null;
    return (
      <>
        <li className="px-1 pb-0.5 pt-2 text-[12px] font-bold text-slate-500">{title}</li>
        {shown.map(fixedRow)}
      </>
    );
  };

  /* ── المعاينة ── */
  const preview: PreviewCol[] = isCost
    ? costCols
        .filter((c) => !c.hidden)
        .map((c) => ({ key: c.id, label: c.label, live: true, tint: COST_AUTO_TYPES.has(c.t) ? "calc" : undefined }))
    : compare
      ? [
          ...COMPARE_START.filter((h) => !h.flag || !draft.MCO[h.flag]).map((h) => ({ key: h.key, label: hlv(h.key, h.name), live: false })),
          ...specCols.filter(inCompare).flatMap((c) => [
            { key: c.id, label: c.label, live: true },
            ...(c.nok ? [] : [{ key: `${c.id}:%`, label: "%", live: false, small: true }]),
          ]),
          ...COMPARE_END.filter((h) => !h.flag || !draft.MCO[h.flag]).map((h) => ({ key: h.key, label: hlv(h.key, h.name), live: false })),
        ]
      : [
          ...specCols.filter((c) => !c.hidden).map((c) => ({ key: c.id, label: c.label, live: true })),
          { key: "sp:f", label: hlv("sp:f", "التصفية %"), live: false, title: "يظهر فقط عند تفعيل نسبة التصفية في الأصل" },
          ...(!draft.XH.opr ? [{ key: "sp:opr", label: hlv("sp:opr", "رأي قيمة الوحدة"), live: false }] : []),
          ...(!draft.XH.tot ? [{ key: "sp:tot", label: hlv("sp:tot", "رأي القيمة النهائية"), live: false }] : []),
        ];

  /* ── الرجوع للافتراضي: نفس المنطق والافتراضيات الحالية ── */
  const defaults = useMemo(
    () => (isCost ? null : newValuationType(type.tpl || "general")),
    [isCost, type.tpl],
  );
  const costDefaults = useMemo(() => valuationCostDefaults(), []);
  const diff = isCost ? columnsDiff(draft.CCOLS, costDefaults, COST_DIFF_KEYS) : columnsDiff(type.cols, defaults!.cols, SPEC_DIFF_KEYS);
  const resetKey = isCost ? "cost" : `tpl:${type.id}`;
  const armed = armedKey === resetKey;
  const reset = () =>
    confirmThen(resetKey, () =>
      update((next) => {
        if (isCost) {
          next.CCOLS = valuationCostDefaults();
          return;
        }
        const fresh = newValuationType(type.tpl || "general");
        const t = next.TYPES[ti]!;
        t.cols = fresh.cols;
        t.cat = fresh.cat;
        t.trash = [];
      }),
    );

  const anyHidden = isCost
    ? draft.CCOLS.some((c) => c.hidden && !c.lock)
    : compare
      ? specCols.some((c) => !c.hidden && c.mch)
      : specCols.some((c) => c.hidden && c.kind !== "qty");
  const showAll = () =>
    update((next) => {
      if (isCost) next.CCOLS.forEach((c) => void (c.lock || (c.hidden = false)));
      else
        next.TYPES[ti]!.cols.forEach((c) => {
          if (compare) {
            if (!c.hidden && c.kind !== "qty") c.mch = false;
          } else if (!c.mco && c.kind !== "qty") c.hidden = false;
        });
    });

  const library = isCost ? [] : columnLibrary(type, catalog);
  const others = draft.TYPES.filter((t) => t.id !== type.id);
  const source = others.find((t) => t.id === copyFrom) ?? others[0];

  const rows = isCost ? costCols.filter((c) => matches(c.label)) : specCols.filter((c) => matches(c.label));
  const startGroup = compare ? fixedGroup("في بداية الجدول", COMPARE_START) : null;
  const endGroup = isCost
    ? null
    : compare
      ? fixedGroup("في آخر الجدول", COMPARE_END)
      : fixedGroup("أعمدة القيمة — دائمًا في آخر الجدول", VALUE_COLS);
  const nothing = !rows.length && !startGroup && !endGroup;

  return (
    <div className="flex flex-col gap-3">
      {/* الجدول والفئة في شريط واحد */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <div role="group" aria-label="الجدول" className="flex flex-wrap gap-1.5">
          {TABLES.map((t) => {
            const on = t.id === table;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => setTable(t.id)}
                className={cn(
                  "flex min-h-[52px] flex-col items-start gap-px rounded-xl border px-4 py-1.5 text-start transition",
                  on ? "border-[#0b7a53] bg-[#ecfdf5] text-[#065f40]" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
                )}
              >
                <span className="text-[14.5px] font-bold">{t.title}</span>
                <span className="text-[12px] opacity-80">{t.desc}</span>
              </button>
            );
          })}
        </div>
        {!isCost ? (
          <label className="flex items-center gap-2 text-[13px] font-bold text-slate-600">
            الفئة
            <select
              value={type.id}
              onChange={(e) => setTypeId(e.target.value)}
              className="h-[42px] min-w-[170px] rounded-[10px] border border-slate-300 bg-white px-2.5 text-[14px] font-bold text-slate-900 outline-none focus:border-[#0b7a53] focus:shadow-[0_0_0_3px_rgba(11,122,83,.15)]"
            >
              {draft.TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name || "بدون اسم"}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {/* معاينة مباشرة */}
      <section aria-labelledby="pv-h" className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="pv-h" className="m-0 text-[16px] font-extrabold">
            معاينة مباشرة — {isCost ? "جدول التكلفة" : `${compare ? "جدول المقارنات" : "جدول الأصل"} لفئة «${type.name}»`}
          </h2>
          <span className="text-[12.5px] text-slate-500">اسحب رأس أي عمود لتغيير مكانه · الأعمدة الرمادية ثابتة</span>
        </div>
        <LivePreview
          cols={preview}
          rtl={rtl}
          drag={drag}
          drop={drop}
          onStart={startDrag}
          onOver={(e, id) => overAt(e, id, true)}
          onDrop={finish}
          onEnd={endDrag}
        />
      </section>

      <div className="flex flex-wrap items-start gap-3">
        {/* قائمة الأعمدة */}
        <section
          aria-labelledby="cols-h"
          className="flex min-w-0 flex-[999_1_560px] flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 id="cols-h" className="m-0 text-[18px] font-extrabold">
                {isCost ? "أعمدة جدول التكلفة" : `أعمدة «${type.name}»`}
              </h2>
              <p className="m-0 text-[13px] text-slate-500">
                {isCost
                  ? "الأعمدة الأساسية ثابتة الظهور، والباقي تظهره أو تخفيه."
                  : compare
                    ? "اختر ما يظهر في المقارنات وأي عمود له نسبة تعديل."
                    : "رتّب، أعد التسمية، أظهر أو أخفِ. الأعمدة الأساسية لا تُحذف."}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" disabled={!anyHidden} onClick={showAll} className={cn(SOFT_BTN, "h-9 disabled:opacity-50")}>
                إظهار الكل
              </button>
              <button
                type="button"
                disabled={!diff && !armed}
                onClick={reset}
                className={cn(
                  "h-9 rounded-[10px] border px-3 text-[13px] font-bold transition",
                  armed
                    ? "border-red-200 bg-red-50 text-red-700"
                    : diff
                      ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                      : "cursor-default border-slate-200 bg-white text-slate-500",
                )}
              >
                {armed ? "اضغط للتأكيد" : diff ? `الرجوع للافتراضي · ${changesCountText(diff)}` : "مطابق للافتراضي"}
              </button>
            </div>
          </div>

          <label className="flex h-[42px] items-center gap-2 rounded-[10px] border border-slate-300 bg-slate-50 px-3 focus-within:border-[#0b7a53] focus-within:shadow-[0_0_0_3px_rgba(11,122,83,.15)]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <span className={SR_ONLY}>ابحث في الأعمدة</span>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث عن عمود…"
              className="h-[38px] min-w-0 flex-1 border-0 bg-transparent text-[14px] outline-none focus-visible:outline-none"
            />
          </label>

          {isCost ? (
            <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[13px] font-bold text-slate-700">خطوات الحساب — شغّل الخطوة فتظهر أعمدتها</div>
              <div className="flex flex-wrap gap-2">
                {costGroups
                  .map((g) => ({ ...g, count: draft.CCOLS.filter((c) => c.g === g.id).length }))
                  .filter((g) => g.count > 0)
                  .map((g) => {
                    const on = steps.has(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setSteps((s) => {
                            const n = new Set(s);
                            if (n.has(g.id)) n.delete(g.id);
                            else n.add(g.id);
                            return n;
                          })
                        }
                        className={cn(
                          "inline-flex h-9 items-center gap-[7px] rounded-full border px-3 text-[13px] font-bold transition",
                          on ? "border-[#0b7a53] bg-[#ecfdf5] text-[#065f40]" : "border-slate-300 bg-white text-slate-600",
                        )}
                      >
                        <span aria-hidden="true" className={cn("h-[9px] w-[9px] rounded-full", on ? "bg-[#0b7a53]" : "bg-slate-300")} />
                        {g.label}
                        <span className="text-[11.5px] opacity-75">{colsCount(g.count)}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ) : null}

          <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
            {startGroup}
            {startGroup && rows.length ? <li className="px-1 pb-0.5 pt-2 text-[12px] font-bold text-slate-500">أعمدة المواصفات</li> : null}
            {isCost ? (rows as ValuationCostColumn[]).map(costRow) : (rows as ValuationSpecColumn[]).map(specRow)}
            {endGroup}
            {nothing ? <li className="p-4 text-center text-[13.5px] text-slate-500">لا يوجد عمود بهذا الاسم.</li> : null}
          </ol>
        </section>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-3">
          <section aria-labelledby="lib-h" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-col gap-0.5">
              <h2 id="lib-h" className="m-0 text-[16px] font-extrabold">
                {isCost ? "عمود جديد" : "مكتبة الأعمدة"}
              </h2>
              <p className="m-0 text-[13px] text-slate-500">
                {isCost ? "عمود نصي يُدخله المقيّم، قبل «رأي القيمة»." : `أعمدة جاهزة غير موجودة في «${type.name}». اضغط لإضافتها.`}
              </p>
            </div>
            {!isCost && library.length ? (
              <div className="flex flex-wrap gap-1.5">
                {library.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    data-lib-col={c.id}
                    onClick={() => addReady(c)}
                    className="h-[34px] rounded-full border border-dashed border-slate-400 bg-white px-3 text-[13px] font-semibold text-slate-900 transition hover:border-[#0b7a53] hover:text-[#065f40]"
                  >
                    + {c.label}
                  </button>
                ))}
              </div>
            ) : null}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCustom();
              }}
              className="flex gap-2"
            >
              <label className="flex min-w-0 flex-1">
                <span className={SR_ONLY}>اسم عمود جديد</span>
                <input
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  placeholder={isCost || !library.length ? "اسم عمود جديد" : "أو اكتب عمودًا خاصًا"}
                  className={cn(FIELD, "h-10 text-[13.5px]")}
                />
              </label>
              <button
                type="submit"
                className="h-10 shrink-0 rounded-[10px] border-0 bg-[#0b7a53] px-3.5 text-[13.5px] font-bold text-white transition hover:bg-[#065f40]"
              >
                إضافة
              </button>
            </form>
          </section>

          {!isCost && source ? (
            <section aria-labelledby="copy-h" className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-4">
              <h2 id="copy-h" className="m-0 text-[16px] font-extrabold">
                نسخ الأعمدة من فئة أخرى
              </h2>
              <p className="m-0 text-[13px] text-slate-500">ابدأ من إعداد جاهز بدل ترتيب كل عمود من جديد.</p>
              <div className="flex flex-wrap gap-2">
                <label className="flex min-w-[9rem] flex-1">
                  <span className={SR_ONLY}>الفئة المصدر</span>
                  <select
                    value={source.id}
                    onChange={(e) => setCopyFrom(e.target.value)}
                    className={cn(FIELD, "h-10 px-2 text-[13.5px]")}
                  >
                    {others.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name || "بدون اسم"}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => update((next) => void (next.TYPES[ti] = copyColumnsInto(next.TYPES[ti]!, source)))}
                  className="h-10 shrink-0 rounded-[10px] border border-[#0b7a53] bg-white px-3.5 text-[13.5px] font-bold text-[#0b7a53] transition hover:bg-[#ecfdf5]"
                >
                  نسخ إلى «{type.name}»
                </button>
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

/* ───────── حجم الجداول وشكلها ───────── */

function readBrowserLook(): ValuationTableLook {
  const get = (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const json = (key: string) => {
    try {
      return JSON.parse(get(key) || "null");
    } catch {
      return null;
    }
  };
  const tl = json(TABLE_LOOK_KEY) as { rows?: unknown; mct?: unknown } | null;
  return lookOf({
    spt: json("assetReview.specTable") ?? undefined,
    mcz: Number(get("assetReview.mcZ")) || 1,
    csz: Number(get("assetReview.csZ")) || 1,
    fits: json("assetReview.fits") ?? undefined,
    colw: json("assetReview.colw") ?? undefined,
    rows: tl?.rows,
    mct: tl?.mct,
  });
}

const LOOK_NAMES: Record<LookTable, { short: string; full: string }> = {
  sp: { short: "الأصل", full: "جدول الأصل" },
  mc: { short: "المقارنات", full: "جدول المقارنات" },
  cs: { short: "التكلفة", full: "جدول التكلفة" },
};
const ROW_NAMES: Array<[ValuationRowHeight, string]> = [
  ["c", "مضغوط"],
  ["n", "عادي"],
  ["r", "مريح"],
];

/** مفتاح بشكل التصميم (46×28) مع اسم ومساعدة في سطر. */
function LookSwitch({ name, help, on, onToggle, disabled }: { name: string; help: string; on: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <div className="flex items-center gap-3 border-b border-slate-100 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[14px] font-bold">{name}</span>
        <span className="text-[12.5px] leading-relaxed text-slate-500">{help}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={name}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          "relative h-7 w-[46px] flex-none rounded-full border-0 p-0 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b7a53]",
          on ? "bg-[#0b7a53]" : "bg-slate-300",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.25)] transition-all",
            on ? "start-[21px]" : "start-[3px]",
          )}
        />
      </button>
    </div>
  );
}

function LookStat({ label, value, tone }: { label: string; value: string; tone?: "ok" | "warn" }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 rounded-xl px-3 py-2.5",
        tone === "ok" ? "bg-green-100" : tone === "warn" ? "bg-amber-100" : "bg-slate-50",
      )}
    >
      <span className="text-[12px] font-semibold text-slate-600">{label}</span>
      <span className="text-[20px] font-extrabold tabular-nums">{value}</span>
    </div>
  );
}

/** معاينة الجدول بقيم مثال ثابتة، بالحجم الفعلي على الشاشة المختارة ومع كل خيارات الشكل. */
function LookPreview({ t, cols, rows, widths, zoom, v, pinOk, onResize, onAuto }: {
  t: LookTable;
  cols: LookPreviewCol[];
  rows: LookPreviewRow[];
  widths: number[];
  zoom: number;
  v: TableLookValues;
  pinOk: boolean;
  onResize: (event: ReactPointerEvent<HTMLSpanElement>, key: string, width: number) => void;
  onAuto: (key: string) => void;
}) {
  const rowH = LOOK_ROW_H[t][v.rows] * zoom;
  const pinOn = t === "mc" && v.pin && pinOk;
  const two = t === "mc" && v.two;
  const total = widths.reduce((a, w) => a + Math.round(w * zoom), 0);
  const fs = (t === "mc" ? 10.63 : 11.48) * zoom;
  const sticky = (c: LookPreviewCol): CSSProperties => (pinOn && c.pin ? { position: "sticky", insetInlineStart: 0, zIndex: 2 } : {});
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table
          className="border-separate border-spacing-0 [--lk-edge:inset_1px_0_0_#cbd5e1] ltr:[--lk-edge:inset_-1px_0_0_#cbd5e1]"
          style={{ tableLayout: "fixed", width: total, fontSize: fs }}>
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    "relative border-b border-e border-slate-200 bg-slate-100 text-start align-bottom font-bold leading-[1.3] text-slate-700",
                    two ? "whitespace-normal" : "overflow-hidden text-ellipsis whitespace-nowrap",
                  )}
                  style={{
                    width: Math.round(widths[i]! * zoom),
                    fontSize: 10 * zoom,
                    padding: `${3 * zoom}px ${5 * zoom}px`,
                    boxShadow: [c.custom && "inset 0 -3px 0 #0b7a53", pinOn && c.pin && "var(--lk-edge)"].filter(Boolean).join(",") || undefined,
                    ...sticky(c),
                  }}
                >
                  {c.label || "—"}
                  <span
                    aria-hidden="true"
                    title="اسحب لتغيير عرض العمود · نقرتان للإرجاع"
                    onPointerDown={(e) => onResize(e, c.key, widths[i]!)}
                    onDoubleClick={() => onAuto(c.key)}
                    className="absolute inset-y-0 end-0 z-[1] w-2 cursor-col-resize touch-none hover:bg-[#0b7a53]/30"
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => {
              // كالصفحة: صف الأصل رمادي، والمعتمد أخضر، والتلوين بالتناوب (المقارن الثاني والرابع) لا يغطيهما
              const bg =
                r.kind === "subj" ? "#f1f5f9" : r.kind === "adopted" ? "#e3f4ec" : t === "mc" && v.zebra && ri >= 2 && ri % 2 === 0 ? "#f3f6f9" : "#fff";
              return (
                <tr key={ri}>
                  {r.cells.map((cell, ci) => {
                    const c = cols[ci]!;
                    return (
                      <td
                        key={c.key}
                        className={cn(
                          "overflow-hidden text-ellipsis whitespace-nowrap border-b border-e border-slate-100 tabular-nums",
                          r.kind === "subj" && (c.key === "desc" || (c.key === "adp" && cell)) && "font-bold",
                          cell === "✓" && "font-extrabold text-[#0b7a53]",
                          cell === "—" && "text-slate-400",
                        )}
                        style={{ height: rowH, padding: `0 ${6 * zoom}px`, background: bg, boxShadow: pinOn && c.pin ? "var(--lk-edge)" : undefined, ...sticky(c) }}
                      >
                        {cell}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LookTab({ draft, update, type }: Pick<TabProps, "draft" | "update"> & { type: ValuationType }) {
  const [t, setT] = useState<LookTable>("sp");
  const [screen, setScreen] = useState<LookScreen>("1440");
  const [flash, setFlash] = useState<"copied" | "all" | null>(null);
  const [drag, setDrag] = useState<{ key: string; w: number } | null>(null);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 4000);
    return () => clearTimeout(timer);
  }, [flash]);

  const v = tableLook(draft.UI, t);
  const support = LOOK_SUPPORT[t];
  const setUI = (fn: (l: ValuationTableLook | undefined) => ValuationTableLook) =>
    update((next) => {
      next.UI = fn(next.UI);
    });
  const setV = (patch: Partial<TableLookValues>) => {
    setUI((l) => withTableLook(l, t, patch));
    setFlash(null);
  };
  const preset = activePreset(draft.UI);
  const { cols, rows } = lookPreview(draft, type, t);
  const widths = cols.map((c) => (drag?.key === c.key ? drag.w : c.width));
  const m = lookMetrics(widths, v, t, screen);
  const allFit = m.visible === m.total;
  const pinOk = !draft.MCO.hd;
  const zoomSet = (z: number) => setV({ zoom: Math.min(LOOK_ZOOM_MAX, Math.max(LOOK_ZOOM_MIN, Math.round(z * 100) / 100)) });
  const pct = Math.round(v.zoom * 100);
  const custom = Object.entries(v.colw);

  /** سحب حافة رأس العمود في المعاينة: العرض عند 100% كما يحفظه سحب الحافة في صفحة «تقييم الأصول». */
  const onResize = (event: ReactPointerEvent<HTMLSpanElement>, key: string, width: number) => {
    event.preventDefault();
    event.stopPropagation();
    const el = event.currentTarget;
    el.setPointerCapture(event.pointerId);
    const x0 = event.clientX;
    const z = m.zoom;
    const rtl = getComputedStyle(el).direction === "rtl";
    let w = width;
    const move = (e: PointerEvent) => {
      const dx = (e.clientX - x0) * (rtl ? -1 : 1);
      w = Math.round(Math.min(600, Math.max(30, width + dx / z)));
      setDrag({ key, w });
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      setDrag(null);
      if (w !== Math.round(width)) setV({ colw: { ...v.colw, [key]: w } });
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  const onAuto = (key: string) => {
    if (!(key in v.colw)) return;
    const next = { ...v.colw };
    delete next[key];
    setV({ colw: next });
  };

  const hint = allFit
    ? v.fit && m.zoom < 1
      ? `صغُر الجدول تلقائيًا إلى ${Math.round(m.zoom * 100)}% ليظهر كاملًا على هذه الشاشة.`
      : "الجدول كامل يظهر بدون تمرير على هذه الشاشة."
    : v.fit && m.fitFloor
      ? `صغُر لأقل حجم (40%) وبقي ${m.total - m.visible} من الأعمدة يحتاج تمرير.`
      : `ستحتاج للتمرير لرؤية ${m.total - m.visible} من الأعمدة — صغّر الحجم أو فعّل «ملاءمة عرض الشاشة».`;

  return (
    <div className="flex flex-col gap-3">
      {/* شكل جاهز بضغطة */}
      <section
        aria-labelledby="look-pre-h"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5"
      >
        <div className="flex flex-col gap-0.5">
          <h2 id="look-pre-h" className="m-0 text-[15px] font-extrabold">
            شكل جاهز بضغطة
          </h2>
          <span className="text-[12.5px] text-slate-500">يطبَّق على الجداول الثلاثة، ثم عدّل ما تريد.</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {LOOK_PRESETS.map((p) => {
            const on = preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setUI((l) => applyPreset(l, p.id));
                  setFlash(null);
                }}
                className={cn(
                  "flex min-h-[52px] flex-col items-start gap-px rounded-xl border px-4 py-1.5 text-start transition",
                  on ? "border-[#0b7a53] bg-[#ecfdf5] text-[#065f40]" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
                )}
              >
                <span className="text-[14px] font-bold">{p.name}</span>
                <span className="text-[12px] opacity-80">{p.desc}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              update((next) => void (next.UI = readBrowserLook()));
              setFlash("copied");
            }}
            className="min-h-[52px] rounded-xl border border-dashed border-[#0b7a53] bg-white px-3.5 text-[13.5px] font-bold text-[#0b7a53] transition hover:bg-[#ecfdf5]"
          >
            {flash === "copied" ? "تم نسخ الشكل ✓" : "نسخ الشكل من صفحة التقييم"}
          </button>
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-3">
        {/* إعدادات الجدول المختار */}
        <section
          aria-labelledby="look-set-h"
          className="flex min-w-0 flex-[1_1_340px] flex-col gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-[18px]"
        >
          <h2 id="look-set-h" className="m-0 text-[17px] font-extrabold">
            إعدادات الجدول
          </h2>
          <div role="group" aria-label="الجدول" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            {LOOK_TABLES.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={t === id}
                onClick={() => {
                  setT(id);
                  setFlash(null);
                }}
                className={cn(
                  "h-[38px] rounded-[9px] border-0 text-[13.5px] transition",
                  t === id ? "bg-white font-bold text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,.1)]" : "bg-transparent font-medium text-slate-600",
                )}
              >
                {LOOK_NAMES[id].short}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <label htmlFor="look-zoom" className="text-[14px] font-bold">
                الحجم
              </label>
              <span className="text-[15px] font-extrabold tabular-nums text-[#065f40]">{pct}%</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="تصغير"
                disabled={v.zoom <= LOOK_ZOOM_MIN}
                onClick={() => zoomSet(v.zoom - LOOK_ZOOM_STEP)}
                className="h-9 w-9 shrink-0 rounded-[10px] border border-slate-200 bg-white text-[18px] font-bold disabled:opacity-40"
              >
                −
              </button>
              <input
                id="look-zoom"
                type="range"
                min={LOOK_ZOOM_MIN * 100}
                max={LOOK_ZOOM_MAX * 100}
                step={LOOK_ZOOM_STEP * 100}
                value={pct}
                onChange={(e) => zoomSet(Number(e.target.value) / 100)}
                className="min-w-0 flex-1 accent-[#0b7a53]"
              />
              <button
                type="button"
                aria-label="تكبير"
                disabled={v.zoom >= LOOK_ZOOM_MAX}
                onClick={() => zoomSet(v.zoom + LOOK_ZOOM_STEP)}
                className="h-9 w-9 shrink-0 rounded-[10px] border border-slate-200 bg-white text-[18px] font-bold disabled:opacity-40"
              >
                +
              </button>
            </div>
            <span className="text-[12.5px] text-slate-500">
              {v.fit ? "مع «ملاءمة عرض الشاشة» يُضبط الحجم تلقائيًا (حتى 100%)." : "أصغر = أعمدة أكثر في الشاشة"}
            </span>
          </div>

          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 p-0 text-[14px] font-bold">ارتفاع الصفوف</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {ROW_NAMES.map(([id, name]) => (
                <label
                  key={id}
                  className={cn(
                    "flex h-[38px] cursor-pointer items-center justify-center rounded-[10px] border text-[13.5px] font-bold transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#0b7a53]",
                    v.rows === id ? "border-[#0b7a53] bg-[#ecfdf5] text-[#065f40]" : "border-slate-200 bg-white text-slate-600",
                  )}
                >
                  <input
                    type="radio"
                    name="look-rows"
                    value={id}
                    checked={v.rows === id}
                    onChange={() => setV({ rows: id })}
                    className={SR_ONLY}
                  />
                  {name}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col border-t border-slate-100">
            <LookSwitch
              name="ملاءمة عرض الشاشة"
              help="يصغر الجدول تلقائيًا ليظهر كاملًا بدون تمرير جانبي."
              on={v.fit}
              onToggle={() => setV({ fit: !v.fit })}
            />
            {support.two ? (
              <LookSwitch
                name="العناوين على سطرين"
                help="تلتف العناوين الطويلة بدل قصّها، فتضيق الأعمدة."
                on={v.two}
                onToggle={() => setV({ two: !v.two })}
              />
            ) : null}
            {support.zebra ? (
              <LookSwitch
                name="تلوين الصفوف بالتناوب"
                help="يسهّل تتبّع الصف في الجداول العريضة."
                on={v.zebra}
                onToggle={() => setV({ zebra: !v.zebra })}
              />
            ) : null}
            {support.pin ? (
              <LookSwitch
                name="تثبيت عمود اسم الأصل"
                help={
                  pinOk
                    ? "عمود «الوصف» (اسم المقارن) يبقى ظاهرًا عند التمرير يمينًا ويسارًا."
                    : "عمود «الوصف» مخفي في «أعمدة الجداول» — أظهره ليُثبَّت."
                }
                on={v.pin}
                onToggle={() => setV({ pin: !v.pin })}
              />
            ) : null}
            {t !== "mc" ? (
              <p className="m-0 pt-2.5 text-[12px] leading-relaxed text-slate-500">
                {t === "sp"
                  ? "جدول الأصل صف واحد (الأصل الحالي) في صفحة التقييم، فلا تلوين للصفوف ولا عمود اسم يُثبَّت."
                  : "جدول التكلفة صف واحد في صفحة التقييم وعناوينه على سطرين دائمًا، فلا تلوين ولا تثبيت."}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[14px] font-bold">عرض الأعمدة</span>
              <span className="text-[12.5px] text-slate-500">
                {custom.length
                  ? custom.length === 1
                    ? "عمود واحد بعرض مخصص"
                    : custom.length === 2
                      ? "عمودان بعرض مخصص"
                      : `${custom.length} أعمدة بعرض مخصص`
                  : "كل الأعمدة تلقائية"}
              </span>
            </div>
            {custom.length ? (
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {custom.map(([key, px]) => {
                  const name = colwName(draft, cols, t, key);
                  return (
                    <li key={key} data-colw={key} className="flex items-center gap-2 rounded-[10px] border border-slate-200 px-2.5 py-1.5">
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{name}</span>
                      <span className="text-[13px] tabular-nums text-slate-600">{px} px</span>
                      <button
                        type="button"
                        aria-label={`إرجاع عرض ${name} للتلقائي`}
                        onClick={() => onAuto(key)}
                        className="h-[30px] rounded-lg border-0 bg-slate-100 px-2.5 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-200"
                      >
                        تلقائي
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <span className="text-[12px] leading-relaxed text-slate-500">
              لتغيير العرض: اسحب حافة رأس العمود في المعاينة أو في صفحة «تقييم الأصول».
            </span>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setUI((l) => applyToAll(l, t));
                setFlash("all");
              }}
              className="h-10 flex-[1_1_160px] rounded-[10px] border border-[#0b7a53] bg-white text-[13.5px] font-bold text-[#0b7a53] transition hover:bg-[#ecfdf5]"
            >
              {flash === "all" ? "طُبّق على الجداول الثلاثة ✓" : "طبّق هذا الشكل على كل الجداول"}
            </button>
            <button
              type="button"
              onClick={() => setUI((l) => resetTable(l, t))}
              className="h-10 flex-[1_1_120px] rounded-[10px] border border-slate-200 bg-white text-[13.5px] font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              الشكل الافتراضي
            </button>
          </div>
        </section>

        {/* المعاينة */}
        <section
          aria-labelledby="look-pv-h"
          className="flex min-w-0 flex-[999_1_560px] flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-4 sm:px-[18px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 id="look-pv-h" className="m-0 text-[16px] font-extrabold">
              معاينة — {LOOK_NAMES[t].full}
              {t === "sp" ? <span className="font-bold text-slate-500"> لفئة «{type.name}»</span> : null}
            </h2>
            <label className="flex items-center gap-2 text-[13px] font-bold text-slate-600">
              شاشة العرض
              <select
                value={screen}
                onChange={(e) => setScreen(e.target.value as LookScreen)}
                className="h-[38px] rounded-[10px] border border-slate-300 bg-white px-2 text-[13.5px] outline-none focus:border-[#0b7a53]"
              >
                {(Object.keys(LOOK_SCREENS) as LookScreen[]).map((s) => (
                  <option key={s} value={s}>
                    {LOOK_SCREENS[s].name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2">
            <LookStat label="يظهر بدون تمرير" value={`${m.visible} من ${m.total}`} tone={allFit ? "ok" : "warn"} />
            <LookStat label="حجم الخط الفعلي" value={`${m.fontPx} px`} />
            {t === "mc" ? <LookStat label="صفوف في الشاشة" value={`≈ ${m.rowsOnScreen}`} /> : <LookStat label="ارتفاع الصف" value={`${m.rowPx} px`} />}
          </div>
          <p className={cn("m-0 text-[13px] font-semibold", allFit ? "text-[#065f40]" : "text-amber-800")} role="status">
            {hint}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[12px] font-bold text-blue-700">مثال</span>
            <span className="text-[12px] text-slate-500">
              قيم توضيحية ثابتة بأعمدتك الظاهرة. الأرقام فوق تقريبية: محسوبة على التخطيط الافتراضي للوحات في صفحة «تقييم الأصول».
            </span>
          </div>
          <LookPreview t={t} cols={cols} rows={rows} widths={widths} zoom={m.zoom} v={v} pinOk={pinOk} onResize={onResize} onAuto={onAuto} />
        </section>
      </div>
    </div>
  );
}
