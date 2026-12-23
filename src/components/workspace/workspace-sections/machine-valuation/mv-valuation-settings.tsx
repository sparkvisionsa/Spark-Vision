"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type ReactNode,
} from "react";
import Link from "@/components/prefetch-link";
import {
  ArrowDown,
  ArrowUp,
  Calculator,
  Check,
  Copy,
  Download,
  Loader2,
  Minus,
  MoreHorizontal,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Scale,
  Table2,
  Trash2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  type ValuationSettings,
  type ValuationSpecColumn,
  type ValuationTableLook,
  type ValuationType,
} from "./asset-valuation/asset-valuation-defaults";
import {
  fetchValuationSettings,
  lookOf,
  resetValuationSettings,
  saveValuationSettings,
  suggestValuationCategories,
  suggestValuationTypes,
  type ValuationSettingsRecord,
  type ValuationTypeSuggestion,
} from "./mv-valuation-settings-api";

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

const ZOOM_MIN = 0.4;
const ZOOM_MAX = 1.4;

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

/** يحرّك عنصرًا فوق/تحت جاره الظاهر في نفس القائمة المعروضة (قد تكون جزءًا من القائمة الكاملة). */
function moveAmong<T extends { id: string }>(list: T[], shownIds: string[], id: string, delta: number): T[] {
  const other = shownIds[shownIds.indexOf(id) + delta];
  if (other === undefined) return list;
  const next = list.slice();
  const a = next.findIndex((x) => x.id === id);
  const b = next.findIndex((x) => x.id === other);
  if (a < 0 || b < 0) return list;
  [next[a], next[b]] = [next[b]!, next[a]!];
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

function MoveBtns({ name, up, down }: { name: string; up?: () => void; down?: () => void }) {
  return (
    <div className="flex shrink-0 flex-col">
      <IconBtn small label={`تحريك ${name} لأعلى`} disabled={!up} onClick={() => up?.()}>
        <ArrowUp className="h-3.5 w-3.5" />
      </IconBtn>
      <IconBtn small label={`تحريك ${name} لأسفل`} disabled={!down} onClick={() => down?.()}>
        <ArrowDown className="h-3.5 w-3.5" />
      </IconBtn>
    </div>
  );
}

function AddInline({ placeholder, button, onAdd, extra }: {
  placeholder: string;
  button: string;
  onAdd: (value: string) => boolean | void;
  extra?: ReactNode;
}) {
  const [value, setValue] = useState("");
  const submit = () => {
    const v = value.trim();
    if (!v) return;
    if (onAdd(v) !== false) setValue("");
  };
  return (
    <div className="mt-3 flex max-w-4xl flex-wrap items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-2">
      <Input
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            submit();
          }
        }}
        className="h-9 min-w-[9rem] flex-1 rounded-lg border-slate-200 bg-white px-2.5 text-[13px]"
      />
      {extra}
      <Button type="button" size="sm" className="h-9 gap-1 bg-emerald-600 text-[12.5px] hover:bg-emerald-700" onClick={submit}>
        <Plus className="h-4 w-4" /> {button}
      </Button>
    </div>
  );
}

/** اختيار الفئة بأزرار واضحة. */
function CategoryPicker({ types, value, onChange, label }: {
  types: ValuationType[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <span className="text-[12.5px] font-bold text-slate-600">{label}</span>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={label}>
        {types.map((type) => (
          <button
            key={type.id}
            type="button"
            role="tab"
            aria-selected={type.id === value}
            onClick={() => onChange(type.id)}
            className={cn(
              "h-8 rounded-full border px-3.5 text-[12.5px] font-bold transition",
              type.id === value
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900",
            )}
          >
            {type.name || "بدون اسم"}
          </button>
        ))}
      </div>
    </div>
  );
}

/** صف عمود: الاسم، الظهور، الترتيب، والحذف — نفس الشكل في الجداول الثلاثة. */
function ColumnRow({ name, placeholder, onName, shown, onShown, always, hint, up, down, onDelete, deleteArmed, extra }: {
  name: string;
  placeholder: string;
  onName: (value: string) => void;
  shown: boolean;
  /** بدون مفتاح ظهور: يعرض نص `always` بدلًا منه. */
  onShown?: (value: boolean) => void;
  always?: string;
  hint?: ReactNode;
  up?: () => void;
  down?: () => void;
  onDelete?: () => void;
  deleteArmed?: boolean;
  extra?: ReactNode;
}) {
  const title = name.trim() || placeholder;
  return (
    <li
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-2 py-1.5 sm:flex-nowrap",
        shown ? "border-slate-200 bg-white" : "border-dashed border-slate-300 bg-slate-50",
      )}
    >
      <div className="flex min-w-0 flex-1 basis-48 items-center gap-1.5">
        {up || down ? <MoveBtns name={title} up={up} down={down} /> : <span className="w-6 shrink-0" />}
        <div className="min-w-0 flex-1">
          <Input
            value={name}
            placeholder={placeholder}
            aria-label="اسم العمود"
            onChange={(event) => onName(event.target.value)}
            className={cn(
              "h-9 rounded-lg border-slate-200 px-2.5 text-[13px] font-semibold",
              !shown && "text-slate-400 line-through decoration-slate-300",
            )}
          />
          {hint ? <p className="mt-0.5 px-1 text-[11px] leading-4 text-slate-500">{hint}</p> : null}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3 ps-7 sm:ps-0">
        {onShown ? (
          <Toggle label={`إظهار ${title}`} checked={shown} onChange={onShown} text={shown ? "ظاهر" : "مخفي"} />
        ) : (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11.5px] font-bold text-slate-500">{always}</span>
        )}
        {extra}
        {onDelete ? (
          <IconBtn label={`حذف ${title}`} danger armed={deleteArmed} onClick={onDelete}>
            <Trash2 className="h-4 w-4" />
          </IconBtn>
        ) : (
          <span className="w-8" />
        )}
      </div>
    </li>
  );
}

function GroupLabel({ children }: { children: ReactNode }) {
  return <li className="px-1 pb-0.5 pt-3 text-[12px] font-bold text-slate-500 first:pt-0">{children}</li>;
}

/** معاينة رأس الجدول كما سيظهر في صفحة التقييم. */
function TablePreview({ cols }: { cols: Array<{ label: string; cond?: boolean; small?: boolean }> }) {
  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-max min-w-full border-collapse text-[12px]">
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th
                  key={i}
                  title={c.cond ? "يظهر فقط عند تفعيل خياره في الأصل" : undefined}
                  className={cn(
                    "whitespace-nowrap border-b border-e border-slate-200 px-3 py-2 text-start font-bold last:border-e-0",
                    c.cond ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700",
                    c.small && "px-2 text-slate-500",
                  )}
                >
                  {c.label || "—"}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[0, 1].map((r) => (
              <tr key={r}>
                {cols.map((c, i) => (
                  <td key={i} className="border-e border-t border-slate-100 px-3 py-2.5 last:border-e-0">
                    <span className="block h-2 rounded bg-slate-100" style={{ minWidth: c.small ? 14 : 36 }} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cols.some((c) => c.cond) ? (
        <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-slate-500">
          <span className="inline-block h-3 w-3 rounded bg-amber-100 ring-1 ring-amber-300" /> يظهر فقط عند تفعيل خياره داخل
          الأصل
        </p>
      ) : null}
    </>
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
    if (!same([t.cols, t.cat, t.trash, t.tpl], [o.cols, o.cat, o.trash, o.tpl])) n++;
  }
  const rest = new Set([...Object.keys(now), ...Object.keys(saved)].filter((k) => k !== "CONDS" && k !== "TYPES"));
  rest.forEach((k) => {
    if (!same((now as unknown as Record<string, unknown>)[k], (saved as unknown as Record<string, unknown>)[k])) n++;
  });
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
        <LookTab draft={draft} update={update} />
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

const TABLES: Array<{ id: TableKind; title: string; desc: string; icon: ReactNode }> = [
  { id: "asset", title: "جدول الأصل", desc: "مواصفات الأصل ورأي القيمة", icon: <Table2 className="h-5 w-5" /> },
  { id: "compare", title: "جدول المقارنات", desc: "أصول مشابهة من السوق", icon: <Scale className="h-5 w-5" /> },
  { id: "cost", title: "جدول التكلفة", desc: "القيمة بأسلوب التكلفة", icon: <Calculator className="h-5 w-5" /> },
];

function TablesTab({ draft, update, type, setTypeId, table, setTable, confirmThen, armedKey }: TabProps & {
  type: ValuationType;
  setTypeId: (id: string) => void;
  table: TableKind;
  setTable: (t: TableKind) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2 sm:grid-cols-3" role="tablist" aria-label="الجدول">
        {TABLES.map((t) => {
          const on = t.id === table;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTable(t.id)}
              className={cn(
                "flex items-center gap-3 rounded-2xl border p-3 text-start transition",
                on
                  ? "border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600"
                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
              )}
            >
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                  on ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-500",
                )}
              >
                {t.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-[14px] font-bold text-slate-900">{t.title}</span>
                <span className="block text-[12px] text-slate-500">{t.desc}</span>
              </span>
            </button>
          );
        })}
      </div>

      {table === "cost" ? (
        <CostTable draft={draft} update={update} confirmThen={confirmThen} armedKey={armedKey} />
      ) : (
        <SpecTables
          draft={draft}
          update={update}
          type={type}
          setTypeId={setTypeId}
          compare={table === "compare"}
          confirmThen={confirmThen}
          armedKey={armedKey}
        />
      )}
    </div>
  );
}

function SpecTables({ draft, update, type, setTypeId, compare, confirmThen, armedKey }: TabProps & {
  type: ValuationType;
  setTypeId: (id: string) => void;
  compare: boolean;
}) {
  const ti = draft.TYPES.findIndex((t) => t.id === type.id);
  const catalog = useMemo(() => valuationCatalog(), []);

  const setCol = (id: string, patch: Partial<ValuationSpecColumn>) =>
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
  const moveCol = (ids: string[], id: string, delta: number) =>
    update((next) => void (next.TYPES[ti]!.cols = moveAmong(next.TYPES[ti]!.cols, ids, id, delta)));

  /** العنوان المعروض للأعمدة الثابتة: المعدّل أو الافتراضي. */
  const hlv = (key: string, name: string) => (key in draft.HL ? draft.HL[key]! : name);
  const setHl = (key: string, name: string, value: string) =>
    update((next) => {
      if (value === name) delete next.HL[key];
      else next.HL[key] = value;
    });

  const fixedRow = (h: { key: string; name: string; flag?: McoFlag; hint?: string }) => {
    const shown = h.flag ? !draft.MCO[h.flag] : true;
    const lastPrice = (h.flag === "hp" && draft.MCO.hb) || (h.flag === "hb" && draft.MCO.hp);
    return (
      <ColumnRow
        key={h.key}
        name={hlv(h.key, h.name)}
        placeholder={h.name}
        onName={(v) => setHl(h.key, h.name, v)}
        shown={shown}
        onShown={h.flag && !(shown && lastPrice) ? (v) => update((next) => void (next.MCO[h.flag!] = !v)) : undefined}
        always={h.flag ? "ظاهر" : "يظهر دائمًا"}
        hint={h.flag && shown && lastPrice ? "لا يمكن إخفاؤه: يجب أن يبقى عمود سعر واحد على الأقل" : h.hint}
      />
    );
  };

  if (!compare) {
    const cols = type.cols.filter((c) => !c.mco);
    const ids = cols.map((c) => c.id);
    const inUse = new Set(type.cols.map((c) => c.id));
    const available = [
      ...type.trash.map((c) => ({ id: c.id, label: c.label })),
      ...type.cat.filter((c) => !c.hidden).map((c) => ({ id: c.id, label: c.label })),
      ...catalog.map((c) => ({ id: c.id, label: c.label })),
    ].filter((c, i, list) => !inUse.has(c.id) && list.findIndex((q) => q.id === c.id) === i);

    const preview = [
      ...cols.filter((c) => !c.hidden).map((c) => ({ label: c.label })),
      { label: hlv("sp:f", "التصفية %"), cond: true },
      ...(!draft.XH.opr ? [{ label: hlv("sp:opr", "رأي قيمة الوحدة") }] : []),
      ...(!draft.XH.tot ? [{ label: hlv("sp:tot", "رأي القيمة النهائية") }] : []),
    ];

    return (
      <>
        {draft.TYPES.length > 1 ? (
          <CategoryPicker types={draft.TYPES} value={type.id} onChange={setTypeId} label="أعمدة فئة:" />
        ) : null}
        <Section title="هكذا سيظهر الجدول" desc={`جدول الأصل لفئة «${type.name}» في صفحة التقييم.`}>
          <TablePreview cols={preview} />
        </Section>
        <Section
          title="الأعمدة"
          desc="غيّر اسم أي عمود بالكتابة عليه، أو أخفِه بالمفتاح، أو غيّر ترتيبه بالأسهم. بعض الأعمدة أساسية فلا تُحذف."
        >
          <ul className="flex max-w-4xl flex-col gap-1.5">
            {cols.map((col, i) => {
              const qty = col.kind === "qty";
              const removable = !col.base && !qty;
              return (
                <ColumnRow
                  key={col.id}
                  name={col.label}
                  placeholder="اسم العمود"
                  onName={(v) => setCol(col.id, { label: v })}
                  shown={!col.hidden}
                  onShown={qty ? undefined : (v) => setCol(col.id, { hidden: !v })}
                  always="يظهر دائمًا"
                  hint={
                    col.kind === "cond"
                      ? "يُختار من قائمة «الحالة»"
                      : col.id === "atype"
                        ? "يُختار من قائمة «نوع الأصل»"
                        : undefined
                  }
                  up={i > 0 ? () => moveCol(ids, col.id, -1) : undefined}
                  down={i < cols.length - 1 ? () => moveCol(ids, col.id, 1) : undefined}
                  onDelete={
                    removable
                      ? () =>
                          update((next) => {
                            const t = next.TYPES[ti]!;
                            const at = t.cols.findIndex((c) => c.id === col.id);
                            const [removed] = t.cols.splice(at, 1);
                            if (removed && !t.trash.find((c) => c.id === removed.id)) t.trash.push(removed);
                          })
                      : undefined
                  }
                />
              );
            })}
            <GroupLabel>أعمدة القيمة — دائمًا في آخر الجدول</GroupLabel>
            {VALUE_COLS.map((h) => (
              <ColumnRow
                key={h.key}
                name={hlv(h.key, h.name)}
                placeholder={h.name}
                onName={(v) => setHl(h.key, h.name, v)}
                shown={h.xh ? !draft.XH[h.xh] : true}
                onShown={
                  h.xh
                    ? (v) =>
                        update((next) => {
                          if (v) delete next.XH[h.xh!];
                          else next.XH[h.xh!] = true;
                        })
                    : undefined
                }
                always="تلقائي"
                hint={h.hint}
              />
            ))}
          </ul>

          <div className="mt-3 flex max-w-4xl flex-wrap items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-2">
            <select
              value=""
              onChange={(event) => {
                const id = event.target.value;
                const pick = available.find((c) => c.id === id);
                if (!pick) return;
                update((next) => {
                  const t = next.TYPES[ti]!;
                  const back = t.trash.find((c) => c.id === id);
                  t.trash = t.trash.filter((c) => c.id !== id);
                  const kind = catalog.find((c) => c.id === id)?.kind;
                  t.cols.push(back ? { ...back, hidden: false } : newSpecColumn(pick.id, pick.label, kind));
                  if (!t.cat.find((c) => c.id === id)) t.cat.push({ id: pick.id, label: pick.label, hidden: false });
                });
              }}
              aria-label="إضافة عمود جاهز"
              className="h-9 min-w-[10rem] rounded-lg border border-slate-200 bg-white px-2 text-[13px]"
            >
              <option value="">+ إضافة عمود جاهز…</option>
              {available.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <span className="text-[12px] text-slate-400">أو</span>
            <NewColumn
              onAdd={(value) =>
                update((next) => {
                  const t = next.TYPES[ti]!;
                  const id = uid();
                  t.cat.push({ id, label: value, hidden: false });
                  t.cols.push(newSpecColumn(id, value));
                })
              }
            />
          </div>
          <ResetLink
            armed={armedKey === `tpl:${type.id}`}
            onClick={() =>
              confirmThen(`tpl:${type.id}`, () =>
                update((next) => {
                  const fresh = newValuationType(type.tpl || "general");
                  const t = next.TYPES[ti]!;
                  t.cols = fresh.cols;
                  t.cat = fresh.cat;
                  t.trash = [];
                }),
              )
            }
          >
            إرجاع أعمدة فئة «{type.name}» كما كانت في الأصل
          </ResetLink>
        </Section>
      </>
    );
  }

  /* جدول المقارنات */
  const cols = type.cols.filter((c) => c.kind !== "qty");
  const ids = cols.map((c) => c.id);
  const inCompare = (c: ValuationSpecColumn) => !c.hidden && !c.mch;
  const preview = [
    ...COMPARE_START.filter((h) => !h.flag || !draft.MCO[h.flag]).map((h) => ({ label: hlv(h.key, h.name) })),
    ...cols.filter(inCompare).flatMap((c) => (c.nok ? [{ label: c.label }] : [{ label: c.label }, { label: "%", small: true }])),
    ...COMPARE_END.filter((h) => !h.flag || !draft.MCO[h.flag]).map((h) => ({ label: hlv(h.key, h.name) })),
  ];

  return (
    <>
      {draft.TYPES.length > 1 ? (
        <CategoryPicker types={draft.TYPES} value={type.id} onChange={setTypeId} label="أعمدة فئة:" />
      ) : null}
      <Section title="هكذا سيظهر الجدول" desc={`جدول المقارنات لفئة «${type.name}» في صفحة التقييم.`}>
        <TablePreview cols={preview} />
      </Section>
      <Section
        title="الأعمدة"
        desc={
          <>
            أعمدة المواصفات تأتي من «جدول الأصل» بنفس أسمائها وترتيبها. مفتاح <b>«نسبة تعديل %»</b> يضيف بجانب العمود خانة
            نسبة لتعديل الفرق بين أصلك والأصل المشابه.
          </>
        }
      >
        <ul className="flex max-w-4xl flex-col gap-1.5">
          <GroupLabel>في بداية الجدول</GroupLabel>
          {COMPARE_START.map(fixedRow)}
          <GroupLabel>أعمدة المواصفات</GroupLabel>
          {cols.map((col, i) => {
            const hiddenInAsset = !!col.hidden && !col.mco;
            const shown = inCompare(col);
            return (
              <ColumnRow
                key={col.id}
                name={col.label}
                placeholder="اسم العمود"
                onName={(v) => setCol(col.id, { label: v })}
                shown={shown}
                onShown={hiddenInAsset ? undefined : (v) => setCol(col.id, { mch: !v })}
                always="مخفي"
                hint={
                  hiddenInAsset
                    ? "مخفي في «جدول الأصل» — أظهره هناك أولًا"
                    : col.mco
                      ? "في المقارنات فقط"
                      : undefined
                }
                up={i > 0 ? () => moveCol(ids, col.id, -1) : undefined}
                down={i < cols.length - 1 ? () => moveCol(ids, col.id, 1) : undefined}
                extra={
                  <Toggle
                    label={`نسبة تعديل ${col.label}`}
                    checked={!col.nok}
                    disabled={!shown}
                    onChange={(v) => setCol(col.id, { nok: !v })}
                    text="نسبة تعديل %"
                  />
                }
              />
            );
          })}
          <GroupLabel>في آخر الجدول</GroupLabel>
          {COMPARE_END.map(fixedRow)}
        </ul>
        <p className="mt-3 text-[12px] text-slate-500">لإضافة عمود مواصفات جديد أو حذفه استخدم «جدول الأصل».</p>
      </Section>
    </>
  );
}

function NewColumn({ onAdd }: { onAdd: (value: string) => void }) {
  const [value, setValue] = useState("");
  const submit = () => {
    const v = value.trim();
    if (!v) return;
    onAdd(v);
    setValue("");
  };
  return (
    <>
      <Input
        value={value}
        placeholder="اكتب اسم عمود جديد"
        aria-label="اكتب اسم عمود جديد"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            submit();
          }
        }}
        className="h-9 min-w-[9rem] flex-1 rounded-lg border-slate-200 bg-white px-2.5 text-[13px]"
      />
      <Button type="button" size="sm" className="h-9 gap-1 bg-emerald-600 text-[12.5px] hover:bg-emerald-700" onClick={submit}>
        <Plus className="h-4 w-4" /> إضافة عمود
      </Button>
    </>
  );
}

function ResetLink({ armed, onClick, children }: { armed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "mt-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-semibold transition",
        armed ? "bg-red-50 text-red-700 ring-1 ring-red-200" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
      )}
    >
      <RotateCcw className="h-3.5 w-3.5" />
      {armed ? "اضغط مرة أخرى للتأكيد" : children}
    </button>
  );
}

function CostTable({ draft, update, confirmThen, armedKey }: TabProps) {
  const groups = useMemo(() => valuationCostGroups(), []);
  const ids = draft.CCOLS.map((c) => c.id);
  const setCol = (id: string, patch: Partial<ValuationCostColumn>) =>
    update((next) => {
      const col = next.CCOLS.find((c) => c.id === id);
      if (col) Object.assign(col, patch);
    });
  const groupName = (g: string) => groups.find((x) => x.id === g)?.label ?? g;

  return (
    <>
      <Section title="هكذا سيظهر الجدول" desc="جدول أسلوب التكلفة في صفحة التقييم.">
        <TablePreview cols={draft.CCOLS.filter((c) => !c.hidden).map((c) => ({ label: c.label, cond: !!c.g }))} />
      </Section>
      <Section
        title="الأعمدة"
        desc="غيّر اسم أي عمود، أو أخفِه، أو غيّر ترتيبه. بعض الأعمدة تظهر فقط عند تفعيل خيارها داخل الأصل (مثل الخردة)."
      >
        <ul className="flex max-w-4xl flex-col gap-1.5">
          {draft.CCOLS.map((col, i) => (
            <ColumnRow
              key={col.id}
              name={col.label}
              placeholder="اسم العمود"
              onName={(v) => setCol(col.id, { label: v })}
              shown={!col.hidden}
              onShown={col.lock ? undefined : (v) => setCol(col.id, { hidden: !v })}
              always="يظهر دائمًا"
              hint={
                col.g
                  ? `يظهر فقط عند تفعيل «${groupName(col.g)}» في الأصل`
                  : col.custom
                    ? "عمود أضفته أنت (نص)"
                    : undefined
              }
              up={i > 0 ? () => update((next) => void (next.CCOLS = moveAmong(next.CCOLS, ids, col.id, -1))) : undefined}
              down={
                i < draft.CCOLS.length - 1
                  ? () => update((next) => void (next.CCOLS = moveAmong(next.CCOLS, ids, col.id, 1)))
                  : undefined
              }
              onDelete={
                col.custom ? () => update((next) => void (next.CCOLS = next.CCOLS.filter((c) => c.id !== col.id))) : undefined
              }
            />
          ))}
        </ul>
        <AddInline
          placeholder="اكتب اسم عمود جديد"
          button="إضافة عمود"
          onAdd={(value) =>
            update((next) => {
              const at = next.CCOLS.findIndex((c) => c.id === "op");
              next.CCOLS.splice(at < 0 ? next.CCOLS.length : at, 0, {
                id: "u" + uid(),
                label: value,
                t: "txt",
                custom: true,
                hidden: false,
              });
            })
          }
        />
        <ResetLink
          armed={armedKey === "cost"}
          onClick={() => confirmThen("cost", () => update((next) => void (next.CCOLS = valuationCostDefaults())))}
        >
          إرجاع أعمدة جدول التكلفة كما كانت في الأصل
        </ResetLink>
      </Section>
    </>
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
  return lookOf({
    spt: json("assetReview.specTable") ?? undefined,
    mcz: Number(get("assetReview.mcZ")) || 1,
    csz: Number(get("assetReview.csZ")) || 1,
    fits: json("assetReview.fits") ?? undefined,
    colw: json("assetReview.colw") ?? undefined,
  });
}

function ZoomStepper({ value, onChange, title }: { value: number; onChange: (v: number) => void; title: string }) {
  const step = (d: number) => onChange(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round((value + d) * 10) / 10)));
  return (
    <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        aria-label={`تصغير ${title}`}
        disabled={value <= ZOOM_MIN}
        onClick={() => step(-0.1)}
        className="flex h-9 w-9 items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-30"
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="min-w-[3.5rem] text-center text-[13.5px] font-bold tabular-nums text-slate-800" aria-label={`حجم ${title}`}>
        {Math.round(value * 100)}%
      </span>
      <button
        type="button"
        aria-label={`تكبير ${title}`}
        disabled={value >= ZOOM_MAX}
        onClick={() => step(0.1)}
        className="flex h-9 w-9 items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-30"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function LookLine({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 py-3 first:border-t-0 first:pt-0">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-slate-800">{title}</p>
        {help ? <p className="text-[11.5px] leading-5 text-slate-500">{help}</p> : null}
      </div>
      {children}
    </div>
  );
}

function LookTab({ draft, update }: Pick<TabProps, "draft" | "update">) {
  const look = lookOf(draft.UI);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 4000);
    return () => clearTimeout(timer);
  }, [copied]);
  const setLook = (fn: (l: ValuationTableLook) => void) =>
    update((next) => {
      const l = lookOf(next.UI);
      fn(l);
      next.UI = l;
    });
  const widths = (k: "sp" | "mc" | "cs") => Object.keys(look.colw?.[k] ?? {}).length;

  const tables: Array<{ key: "sp" | "mc" | "cs"; title: string }> = [
    { key: "sp", title: "جدول الأصل" },
    { key: "mc", title: "جدول المقارنات" },
    { key: "cs", title: "جدول التكلفة" },
  ];

  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5">
        <div className="min-w-0 flex-1 basis-72">
          <h3 className="text-[15px] font-bold text-emerald-900">أسهل طريقة</h3>
          <p className="mt-1 text-[12.5px] leading-6 text-emerald-900/80">
            اضبط الجداول في صفحة «تقييم الأصول» كما تحب (التكبير والتصغير وعرض الأعمدة)، ثم اضغط الزر لنسخ نفس الشكل
            هنا.
          </p>
        </div>
        <Button
          type="button"
          className="h-10 gap-1.5 bg-emerald-600 px-4 text-[13px] font-bold hover:bg-emerald-700"
          onClick={() => {
            update((next) => void (next.UI = readBrowserLook()));
            setCopied(true);
          }}
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? "تم النسخ" : "نسخ الشكل من صفحة التقييم"}
        </Button>
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        {tables.map(({ key, title }) => {
          const z = key === "sp" ? look.spt?.z ?? 1 : key === "mc" ? look.mcz ?? 1 : look.csz ?? 1;
          const w = widths(key);
          return (
            <Section key={key} title={title}>
              <LookLine title="الحجم" help="أصغر = يظهر أعمدة أكثر">
                <ZoomStepper
                  title={title}
                  value={z}
                  onChange={(v) =>
                    setLook((l) => {
                      if (key === "sp") l.spt = { ...l.spt, z: v };
                      else if (key === "mc") l.mcz = v;
                      else l.csz = v;
                    })
                  }
                />
              </LookLine>
              <LookLine title="ملاءمة عرض الشاشة" help="يصغر تلقائيًا ليظهر كاملًا بدون تمرير جانبي">
                <Toggle
                  label={`ملاءمة عرض الشاشة — ${title}`}
                  checked={!!look.fits?.[key]}
                  onChange={(v) => setLook((l) => void (l.fits = { ...l.fits, [key]: v }))}
                  text={look.fits?.[key] ? "مفعّل" : "متوقف"}
                />
              </LookLine>
              {key === "sp" ? (
                <LookLine title="العناوين على سطرين" help="للعناوين الطويلة بدل قصّها">
                  <Toggle
                    label="العناوين على سطرين"
                    checked={!!look.spt?.two}
                    onChange={(v) => setLook((l) => void (l.spt = { ...l.spt, two: v }))}
                    text={look.spt?.two ? "مفعّل" : "متوقف"}
                  />
                </LookLine>
              ) : null}
              <LookLine title="عرض الأعمدة" help={w ? `عرض مخصص لعدد ${w} من الأعمدة` : "تلقائي"}>
                {w ? (
                  <button
                    type="button"
                    aria-label={`إرجاع عرض أعمدة ${title} للتلقائي`}
                    className="rounded-lg px-2 py-1 text-[12px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    onClick={() => setLook((l) => void (l.colw = { ...l.colw, [key]: {} }))}
                  >
                    إرجاع للتلقائي
                  </button>
                ) : null}
              </LookLine>
            </Section>
          );
        })}
      </div>
      <p className="px-1 text-[12px] leading-6 text-slate-500">
        يُطبَّق هذا الشكل عند فتح مشروع جديد، أو عند تطبيق إعداداتك على مشروع من صفحة «تقييم الأصول».
        <button
          type="button"
          className="ms-2 font-semibold text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline"
          onClick={() => update((next) => void (next.UI = lookOf({})))}
        >
          إرجاع الشكل الافتراضي
        </button>
      </p>
    </div>
  );
}
