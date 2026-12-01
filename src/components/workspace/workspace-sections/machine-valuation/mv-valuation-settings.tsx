"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
  RotateCcw,
  Save,
  Scale,
  Table2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useMvI18n } from "./mv-i18n";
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
  type ValuationSettingsRecord,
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

function ColorPick({ value, name, onChange }: { value: string; name: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        title="اضغط لتغيير اللون"
        aria-label={`لون ${name}`}
        aria-expanded={open}
        className="block h-7 w-7 rounded-full ring-2 ring-white ring-offset-1 ring-offset-slate-300 transition hover:scale-110"
        style={{ background: colorOf(value) }}
        onClick={() => setOpen((o) => !o)}
      />
      {open ? (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="fixed inset-0 z-30 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute start-0 top-9 z-40 grid w-max grid-cols-4 gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
            {COND_COLORS.map(([key, hex], i) => (
              <button
                key={key}
                type="button"
                aria-label={`اللون ${i + 1}`}
                className="flex h-7 w-7 items-center justify-center rounded-full text-white transition hover:scale-110"
                style={{ background: hex }}
                onClick={() => {
                  onChange(key);
                  setOpen(false);
                }}
              >
                {key === value ? <Check className="h-4 w-4" /> : null}
              </button>
            ))}
          </div>
        </>
      ) : null}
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

export default function MvValuationSettings({ tab }: { tab: string }) {
  const { dir } = useMvI18n();
  const [record, setRecord] = useState<ValuationSettingsRecord | null>(null);
  const [draft, setDraft] = useState<ValuationSettings>(() => valuationDefaults());
  const [baseline, setBaseline] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [typeId, setTypeId] = useState<string>("");
  const [table, setTable] = useState<TableKind>(tab === "cost" ? "cost" : "asset");
  const [armedKey, setArmedKey] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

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
  }, []);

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

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (!draft.TYPES.find((type) => type.id === typeId)) setTypeId(draft.TYPES[0]?.id ?? "");
  }, [draft.TYPES, typeId]);

  const update = useCallback((fn: (next: ValuationSettings) => void) => {
    setStatus((s) => (s?.tone === "error" ? null : s));
    setDraft((current) => {
      const next = clone(current);
      fn(next);
      return next;
    });
  }, []);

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
      setStatus({ tone: "ok", text: "تم الحفظ ✓ — مشاريعك الجديدة ستبدأ بهذه الإعدادات." });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "تعذّر حفظ إعدادات التقييم." });
    } finally {
      setBusy(false);
    }
  };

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
  const showBar = dirty || !!status;

  return (
    <div className="flex flex-col gap-3" dir={dir}>
      {/* الرأس */}
      <section className="rounded-2xl border border-slate-200/80 bg-white px-4 py-4 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[17px] font-bold text-slate-900">إعدادات التقييم</h2>
            <p className="mt-1 text-[13px] leading-6 text-slate-600">
              جهّز هنا القوائم والجداول التي تستخدمها في «تقييم الأصول». كل مشروع جديد يبدأ بها تلقائيًا.
            </p>
          </div>
          <div className="relative shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 gap-1.5 text-[12.5px]"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <MoreHorizontal className="h-4 w-4" /> المزيد
            </Button>
            {menuOpen ? (
              <>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  className="fixed inset-0 z-30 cursor-default"
                  onClick={() => setMenuOpen(false)}
                />
                <div role="menu" className="absolute end-0 top-11 z-40 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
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
        </div>
        <ol className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12.5px] font-semibold text-slate-600">
          {["عدّل ما تريد", "اضغط «حفظ التعديلات»", "مشاريعك الجديدة تبدأ بها"].map((s, i) => (
            <li key={s} className="flex items-center gap-1.5">
              {i ? <span className="text-slate-300">←</span> : null}
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-[11px] font-bold text-emerald-700">
                {i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[12px] text-slate-600">
          {record?.updatedAt ? (
            <>
              <Check className="me-1 inline h-3.5 w-3.5 text-emerald-600" />
              محفوظة في حسابك · آخر حفظ: {formatDate(record.updatedAt)}
              {record.source ? ` · من: ${record.source}` : ""}
            </>
          ) : (
            "لم تحفظ إعداداتك بعد — المعروض الآن هو الإعدادات الأصلية للنظام."
          )}
        </p>
      </section>

      {tab === "look" ? (
        <LookTab draft={draft} update={update} />
      ) : tab === "tables" || tab === "cost" ? (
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
        <ListsTab draft={draft} update={update} type={type} setTypeId={setTypeId} confirmThen={confirmThen} armedKey={armedKey} />
      )}

      <p className="rounded-xl bg-sky-50/70 px-4 py-3 text-[12px] leading-6 text-sky-900">
        <b>داخل أي مشروع:</b> في صفحة «تقييم الأصول» زر «إعدادات التقييم» — منه تحفظ جداول المشروع هنا، أو تطبّق هذه
        الإعدادات على المشروع.
      </p>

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
                  onClick={() => {
                    setDraft(JSON.parse(baseline) as ValuationSettings);
                    setStatus(null);
                  }}
                >
                  إلغاء التعديلات
                </Button>
                <Button
                  type="button"
                  disabled={busy}
                  className="h-9 gap-1.5 bg-[#0C447C] px-5 text-[13px] font-bold hover:bg-[#0a3a66]"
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

function ListsTab({ draft, update, type, setTypeId, confirmThen, armedKey }: TabProps & {
  type: ValuationType;
  setTypeId: (id: string) => void;
}) {
  const templates = useMemo(() => valuationTemplates(), []);
  const [tpl, setTpl] = useState("general");
  const typeIndex = draft.TYPES.findIndex((t) => t.id === type.id);

  return (
    <div className="grid gap-3 xl:grid-cols-2">
      <Section title="قائمة «الحالة»" desc="الخيارات التي تختار منها حالة الأصل. اضغط على الدائرة لتغيير لونها.">
        <ol className="flex flex-col gap-1.5">
          {draft.CONDS.map(([name, color], index) => (
            <li key={index} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5">
              <MoveBtns
                name={name}
                up={index > 0 ? () => update((next) => void (next.CONDS = move(next.CONDS, index, -1))) : undefined}
                down={
                  index < draft.CONDS.length - 1
                    ? () => update((next) => void (next.CONDS = move(next.CONDS, index, 1)))
                    : undefined
                }
              />
              <ColorPick value={color} name={name} onChange={(c) => update((next) => void (next.CONDS[index]![1] = c))} />
              <Input
                value={name}
                aria-label="اسم الحالة"
                onChange={(event) => update((next) => void (next.CONDS[index]![0] = event.target.value))}
                className="h-9 min-w-0 flex-1 rounded-lg border-slate-200 px-2.5 text-[13px] font-semibold"
              />
              <IconBtn
                label={`حذف ${name}`}
                danger
                disabled={draft.CONDS.length < 2}
                onClick={() => update((next) => void next.CONDS.splice(index, 1))}
              >
                <Trash2 className="h-4 w-4" />
              </IconBtn>
            </li>
          ))}
        </ol>
        <AddInline
          placeholder="اكتب حالة جديدة"
          button="إضافة"
          onAdd={(value) => {
            if (draft.CONDS.some(([name]) => name.trim() === value)) return false;
            update((next) => void next.CONDS.push([value, COND_COLORS[next.CONDS.length % COND_COLORS.length]![0]]));
          }}
        />
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11.5px] font-bold text-slate-500">هكذا تظهر:</span>
          {draft.CONDS.map(([name, color], i) => (
            <span
              key={i}
              className="rounded-full px-2.5 py-0.5 text-[11.5px] font-bold text-white"
              style={{ background: colorOf(color) }}
            >
              {name || "—"}
            </span>
          ))}
        </div>
      </Section>

      <Section
        title="الفئات"
        desc="التقسيم الرئيسي للأصول (سيارات، مكائن…). لكل فئة أعمدتها الخاصة وقائمة «نوع الأصل» الخاصة بها."
      >
        <ol className="flex flex-col gap-1.5">
          {draft.TYPES.map((t, index) => (
            <li key={t.id} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5">
              <MoveBtns
                name={t.name}
                up={index > 0 ? () => update((next) => void (next.TYPES = move(next.TYPES, index, -1))) : undefined}
                down={
                  index < draft.TYPES.length - 1
                    ? () => update((next) => void (next.TYPES = move(next.TYPES, index, 1)))
                    : undefined
                }
              />
              <Input
                value={t.name}
                aria-label="اسم الفئة"
                onChange={(event) => update((next) => void (next.TYPES[index]!.name = event.target.value))}
                className="h-9 min-w-0 flex-1 rounded-lg border-slate-200 px-2.5 text-[13px] font-semibold"
              />
              <span className="hidden shrink-0 text-[11.5px] text-slate-400 sm:inline">
                {colsCount(t.cols.filter((c) => !c.mco).length)}
              </span>
              <IconBtn
                label={`حذف ${t.name}`}
                danger
                armed={armedKey === `type:${t.id}`}
                disabled={draft.TYPES.length < 2}
                onClick={() => confirmThen(`type:${t.id}`, () => update((next) => void next.TYPES.splice(index, 1)))}
              >
                <Trash2 className="h-4 w-4" />
              </IconBtn>
            </li>
          ))}
        </ol>
        <AddInline
          placeholder="اكتب اسم فئة جديدة"
          button="إضافة فئة"
          onAdd={(value) => {
            const id = "t" + uid();
            update((next) => void next.TYPES.push(newValuationType(tpl, id, value)));
            setTypeId(id);
          }}
          extra={
            <label className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-600">
              أعمدتها مثل:
              <select
                value={tpl}
                onChange={(event) => setTpl(event.target.value)}
                aria-label="أعمدة الفئة الجديدة مثل"
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-[12.5px]"
              >
                {templates.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
          }
        />
      </Section>

      <Section
        className="xl:col-span-2"
        title="قائمة «نوع الأصل»"
        desc="الخيارات التي تختار منها نوع الأصل. تختلف من فئة لأخرى — اختر الفئة أولًا."
      >
        <CategoryPicker types={draft.TYPES} value={type.id} onChange={setTypeId} label="الفئة:" />
        <div className="flex flex-wrap gap-1.5">
          {type.alist.length ? (
            type.alist.map((item, i) => (
              <span
                key={`${item}-${i}`}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white py-1 pe-1 ps-3 text-[13px] font-semibold text-slate-700"
              >
                {item}
                <button
                  type="button"
                  aria-label={`حذف ${item}`}
                  title="حذف"
                  className="rounded-full p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                  onClick={() => update((next) => void next.TYPES[typeIndex]!.alist.splice(i, 1))}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))
          ) : (
            <p className="text-[12.5px] text-slate-400">لا توجد خيارات بعد — أضف أول نوع.</p>
          )}
        </div>
        <AddInline
          placeholder={`اكتب نوعًا جديدًا لفئة «${type.name || "بدون اسم"}»`}
          button="إضافة"
          onAdd={(value) => {
            if (type.alist.includes(value)) return false;
            update((next) => void next.TYPES[typeIndex]!.alist.push(value));
          }}
        />
      </Section>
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
