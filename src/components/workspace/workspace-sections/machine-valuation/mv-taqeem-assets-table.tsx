"use client";

import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Ban, ChevronLeft, ChevronRight, RotateCcw, Search, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { MvDialogContent } from "./mv-dialog";
import { useMvI18n } from "./mv-i18n";
import type {
  MvTaqeemAssetDetails,
  MvTaqeemAssetPatch,
  MvTaqeemAssetRow,
  MvTaqeemIssue,
  MvTaqeemScreen,
  MvTaqeemSettingsPatch,
} from "./mv-taqeem-api";

const PAGE_SIZE = 50;
const JUMP_OFFSET = 120;

export type TaqeemAssetFilter = "all" | "missing" | "warnings" | "excluded";

/** طلب انتقال من قائمة النواقص: إلى أصل بعينه، أو إلى كل الأصول التي ينقصها شيء واحد. */
export type TaqeemAssetJump =
  | { key: number; kind: "asset"; assetId: string; field: string }
  | { key: number; kind: "issue"; code: string };

type SaveAssets = (assetIds: string[], set: MvTaqeemAssetPatch) => Promise<boolean>;

const selectClass =
  "h-8 w-full rounded-md border border-slate-200 bg-white px-1.5 text-[11.5px] font-semibold text-slate-800 outline-none transition hover:border-slate-300 focus:border-cyan-600 focus:ring-2 focus:ring-cyan-200 disabled:cursor-not-allowed disabled:opacity-60";

/** حقل يُحفظ عند مغادرته. عند فشل الحفظ يبقى ما كتبه المستخدم حتى يعيد المحاولة. */
function TextCell({
  value,
  display,
  field,
  ariaLabel,
  disabled,
  missing,
  hint,
  inputMode,
  onSave,
}: {
  value: string;
  /** نص العرض خارج التحرير إن اختلف عن القيمة المحفوظة (الوصف الجزئي يضيف المواصفات). */
  display?: string;
  field: string;
  ariaLabel: string;
  disabled: boolean;
  missing: boolean;
  hint?: string;
  inputMode?: "numeric";
  onSave: (value: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [failed, setFailed] = useState(false);
  const draftRef = useRef<string | null>(null);
  const write = (next: string | null) => {
    draftRef.current = next;
    setDraft(next);
  };

  const commit = async () => {
    setFocused(false);
    const typed = draftRef.current;
    if (typed === null) return;
    const next = typed.trim();
    if (next === value) {
      setFailed(false);
      write(null);
      return;
    }
    const saved = await onSave(next);
    setFailed(!saved);
    // قد يكون المستخدم عاد وكتب أثناء الحفظ: لا يُمسح ما كتبه بعده.
    if (saved && draftRef.current === typed) write(null);
  };

  const text = draft ?? (focused ? value : (display ?? value));
  return (
    <input
      data-taqeem-field={field}
      type="text"
      dir="auto"
      inputMode={inputMode}
      aria-label={ariaLabel}
      aria-invalid={missing || failed}
      title={focused ? hint : text || hint}
      disabled={disabled}
      value={text}
      onFocus={() => setFocused(true)}
      onChange={(event) => write(event.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          write(null);
          setFailed(false);
          event.currentTarget.blur();
        }
      }}
      className={cn(
        "h-8 w-full truncate rounded-md border bg-white px-2 text-[11.5px] font-semibold text-slate-800 outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-200 disabled:cursor-not-allowed disabled:opacity-70",
        failed || missing ? "border-rose-300 bg-rose-50/60" : "border-transparent hover:border-slate-200",
      )}
    />
  );
}

/** «غير محدد» خيار يفعّله المستخدم، ويظهر فقط للقيمة الفارغة. */
function UnavailableToggle({
  checked,
  disabled,
  ariaLabel,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  ariaLabel: string;
  onChange: (value: boolean) => void;
}) {
  const { t } = useMvI18n();
  return (
    <label
      title={t("taqeem.assets.unavailableHint")}
      className="mt-1 flex cursor-pointer items-center gap-1.5 px-1 text-[10px] font-bold text-slate-500"
    >
      <Checkbox
        className="h-3.5 w-3.5"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onCheckedChange={(value) => onChange(value === true)}
      />
      {t("taqeem.assets.unavailable")}
    </label>
  );
}

/** سطر صغير تحت الحقل: القيمة مقاربة لا مطابقة، ومن أين جاءت. */
function ApproximationNote({ text, hint }: { text: string; hint: string }) {
  return (
    <p title={hint} className="mt-1 flex items-start gap-1 px-1 text-[10px] font-bold leading-4 text-amber-800">
      <Sparkles className="mt-px h-3 w-3 shrink-0" aria-hidden />
      <span dir="auto">{text}</span>
    </p>
  );
}

type RowProps = {
  row: MvTaqeemAssetRow;
  details: MvTaqeemAssetDetails;
  issues: MvTaqeemIssue[] | undefined;
  options: MvTaqeemScreen["screen"]["options"];
  defaults: MvTaqeemScreen["screen"]["settings"];
  selected: boolean;
  highlighted: boolean;
  canEdit: boolean;
  canEditCore: boolean;
  formatNumber: (value: number | null) => string;
  onToggle: (assetId: string, selected: boolean) => void;
  onSave: SaveAssets;
  onExclude: (assetIds: string[]) => void;
};

const AssetRow = memo(function AssetRow({
  row,
  details,
  issues,
  options,
  defaults,
  selected,
  highlighted,
  canEdit,
  canEditCore,
  formatNumber,
  onToggle,
  onSave,
  onExclude,
}: RowProps) {
  const { t } = useMvI18n();
  const { assetId } = row;
  const name = row.name ?? t("taqeem.empty");
  const blockers = new Set(issues?.filter((issue) => issue.level === "blocker").map((issue) => issue.field));
  const warnings = new Set(issues?.filter((issue) => issue.level === "warning").map((issue) => issue.field));
  const save = (set: MvTaqeemAssetPatch) => onSave([assetId], set);
  const label = (column: string) => `${t(`taqeem.assets.columns.${column}`)} — ${name}`;
  const locked = details.excluded;
  const text = (
    field: string,
    value: string,
    key: keyof MvTaqeemAssetPatch,
    extra: { display?: string; hint?: string; inputMode?: "numeric" } = {},
  ) => (
    <TextCell
      field={field}
      value={value}
      ariaLabel={label(field)}
      disabled={!canEditCore || locked}
      missing={blockers.has(field)}
      onSave={(next) => save({ [key]: next })}
      {...extra}
    />
  );
  const cell = "border-b border-slate-100 px-1.5 py-1.5 align-top";
  const computed = (field: string, value: string) => (
    <td
      data-taqeem-field={field}
      tabIndex={-1}
      className={cn(
        cell,
        "pt-3.5 text-[11.5px] font-bold tabular-nums outline-none",
        blockers.has(field) ? "bg-rose-50 text-rose-700" : warnings.has(field) ? "bg-amber-50 text-amber-800" : "text-slate-700",
      )}
    >
      {value}
    </td>
  );

  return (
    <tr
      data-taqeem-asset={assetId}
      className={cn(
        "bg-white transition-colors",
        details.excluded && "bg-slate-50 opacity-75",
        selected && "bg-cyan-50/60",
        highlighted && "bg-amber-50 ring-2 ring-inset ring-amber-300",
      )}
    >
      <td className={cn(cell, "w-9 pt-3.5 text-center")}>
        {canEdit ? (
          <Checkbox
            checked={selected}
            aria-label={t("taqeem.assets.selectAria", { name })}
            onCheckedChange={(value) => onToggle(assetId, value === true)}
          />
        ) : null}
      </td>
      <td className={cn(cell, "pt-3.5 text-center text-[11px] font-black tabular-nums text-slate-500")}>
        {details.excluded ? t("taqeem.empty") : row.no}
      </td>
      <td className={cell}>
        {text("name", details.spark.name, "name")}
        <div className="flex flex-wrap gap-1 px-1">
          {details.excluded ? (
            <span className="mt-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
              {t("taqeem.assets.excludedBecause", { reason: details.excludeReason ?? "" })}
            </span>
          ) : null}
          {details.isPresent === false ? (
            <span className="mt-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
              {t("taqeem.assets.notPresent")}
            </span>
          ) : null}
          {blockers.has("done") ? (
            <span
              data-taqeem-field="done"
              tabIndex={-1}
              className="mt-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 outline-none"
            >
              {t("taqeem.issues.asset_valuation_incomplete")}
            </span>
          ) : null}
        </div>
      </td>
      <td className={cell}>
        <select
          data-taqeem-field="sector"
          aria-label={label("sector")}
          className={cn(
            selectClass,
            blockers.has("sector") ? "border-rose-300 bg-rose-50/60" : warnings.has("sector") && "border-amber-300 bg-amber-50/60",
          )}
          disabled={!canEdit || locked}
          value={details.sector ?? ""}
          onChange={(event) => void save({ sector: event.target.value || null })}
        >
          <option value="">
            {defaults.defaultSector
              ? t("taqeem.assets.useDefault", { value: defaults.defaultSector })
              : details.sectorGuess
                ? t("taqeem.assets.useGuess", { value: details.sectorGuess.value })
                : t("taqeem.assets.choose")}
          </option>
          {options.sectors.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
        {details.sectorSource === "guess" && details.sectorGuess && !locked ? (
          <ApproximationNote
            text={t("taqeem.assets.sectorGuess", {
              from: details.sectorGuess.from,
              source: t(`taqeem.assets.guessSources.${details.sectorGuess.source}`),
            })}
            hint={t("taqeem.assets.sectorGuessHint")}
          />
        ) : null}
        {details.sectorSource === "project" && details.sectorGuess && details.sectorGuess.value !== defaults.defaultSector && !locked ? (
          <p
            title={t("taqeem.assets.sectorSuggestionHint")}
            className="mt-1 flex items-start gap-1 px-1 text-[10px] font-bold leading-4 text-slate-600"
          >
            <Sparkles className="mt-px h-3 w-3 shrink-0 text-cyan-700" aria-hidden />
            <span dir="auto" className="min-w-0">
              {t("taqeem.assets.sectorSuggestion", { from: details.sectorGuess.from, value: details.sectorGuess.value })}
            </span>
            {canEdit ? (
              <button
                type="button"
                className="shrink-0 rounded px-1 font-black text-cyan-800 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600"
                aria-label={t("taqeem.assets.applySuggestionAria", { value: details.sectorGuess.value, name })}
                onClick={() => void save({ sector: details.sectorGuess!.value })}
              >
                {t("taqeem.assets.applySuggestion")}
              </button>
            ) : null}
          </p>
        ) : null}
      </td>
      <td className={cell}>
        {text("partialDescription", details.spark.description, "description", {
          display: row.partialDescription ?? "",
          hint: t("taqeem.assets.descriptionHint"),
        })}
      </td>
      <td className={cell}>
        <select
          data-taqeem-field="siteScope"
          aria-label={label("siteScope")}
          className={cn(selectClass, warnings.has("siteScope") && "border-amber-300 bg-amber-50/60")}
          disabled={!canEdit || locked}
          value={details.siteScope ?? ""}
          onChange={(event) => void save({ siteScope: event.target.value || null })}
        >
          <option value="">
            {defaults.defaultSiteScope
              ? t("taqeem.assets.useDefault", { value: defaults.defaultSiteScope })
              : t("taqeem.assets.choose")}
          </option>
          {options.siteScopes.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </td>
      <td className={cell}>
        {text("manufacturer", details.spark.brand, "manufacturer")}
        {(!row.manufacturer || details.brandUnavailable) && !locked ? (
          <UnavailableToggle
            checked={details.brandUnavailable}
            disabled={!canEdit}
            ariaLabel={`${t("taqeem.assets.unavailable")} — ${label("manufacturer")}`}
            onChange={(value) => void save({ brandUnavailable: value })}
          />
        ) : null}
      </td>
      <td className={cell}>
        {text("model", details.spark.model, "model")}
        {(!row.model || details.modelUnavailable) && !locked ? (
          <UnavailableToggle
            checked={details.modelUnavailable}
            disabled={!canEdit}
            ariaLabel={`${t("taqeem.assets.unavailable")} — ${label("model")}`}
            onChange={(value) => void save({ modelUnavailable: value })}
          />
        ) : null}
      </td>
      <td className={cell}>{text("year", details.spark.year, "year", { inputMode: "numeric" })}</td>
      <td className={cell}>{text("origin", details.spark.origin, "origin")}</td>
      <td className={cell}>{text("location", details.spark.location, "location")}</td>
      <td className={cell}>
        <select
          data-taqeem-field="condition"
          aria-label={label("condition")}
          className={cn(
            selectClass,
            blockers.has("condition") ? "border-rose-300 bg-rose-50/60" : warnings.has("condition") && "border-amber-300 bg-amber-50/60",
          )}
          disabled={!canEditCore || locked}
          value={row.condition ?? ""}
          onChange={(event) => {
            if (event.target.value) void save({ condition: event.target.value });
          }}
        >
          {row.condition ? null : (
            <option value="">{details.spark.condition || t("taqeem.assets.choose")}</option>
          )}
          {options.conditions.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
        {details.conditionGuess && !locked ? (
          <ApproximationNote
            text={t("taqeem.assets.conditionGuess", { from: details.spark.condition })}
            hint={t("taqeem.assets.conditionGuessHint")}
          />
        ) : null}
      </td>
      {computed("approach", row.approach ?? t("taqeem.empty"))}
      {computed("method", row.method ?? t("taqeem.empty"))}
      {computed("unitValue", formatNumber(row.unitValue))}
      {computed("quantity", formatNumber(row.quantity))}
      {computed("value", formatNumber(row.value))}
      {computed("weight", `${row.weight * 100}%`)}
      {computed("finalOpinion", formatNumber(row.finalOpinion))}
      <td className={cn(cell, "pt-2")}>
        {canEdit ? (
          details.excluded ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-[11px] font-bold text-cyan-800"
              onClick={() => void save({ excluded: false })}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              {t("taqeem.assets.include")}
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-[11px] font-bold text-slate-600 hover:text-rose-700"
              onClick={() => onExclude([assetId])}
            >
              <Ban className="h-3.5 w-3.5" aria-hidden />
              {t("taqeem.assets.exclude")}
            </Button>
          )
        ) : null}
      </td>
    </tr>
  );
});

/** العمود، عرضه، وهل هو إلزامي أم اختياري في نموذج قيمة الرسمي (صفه الأول). */
const COLUMNS: Array<[string, number, "required" | "optional" | null]> = [
  ["no", 56, "required"],
  ["name", 210, "required"],
  ["sector", 190, "required"],
  ["partialDescription", 240, "optional"],
  ["siteScope", 150, "optional"],
  ["manufacturer", 150, "required"],
  ["model", 150, "required"],
  ["year", 84, "required"],
  ["origin", 120, "optional"],
  ["location", 140, "optional"],
  ["condition", 130, "required"],
  ["approach", 110, "required"],
  ["method", 150, "required"],
  // ليسا من أعمدة نموذج قيمة: للعرض فقط، والقيمة = قيمة الوحدة × الكمية.
  ["unitValue", 110, null],
  ["quantity", 64, null],
  ["value", 110, "required"],
  ["weight", 64, "required"],
  ["finalOpinion", 110, "required"],
  ["actions", 110, null],
];

function ExcludeDialog({
  assetIds,
  onClose,
  onConfirm,
}: {
  assetIds: string[] | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const { t, dir } = useMvI18n();
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (assetIds) setReason("");
  }, [assetIds]);
  return (
    <Dialog open={Boolean(assetIds)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <MvDialogContent className="z-[930] p-5 sm:max-w-md" overlayClassName="z-[920]" dir={dir}>
        <DialogHeader className="pe-10 text-start">
          <DialogTitle className="text-[15px] font-black">{t("taqeem.assets.excludeTitle")}</DialogTitle>
          <DialogDescription className="text-[12px] leading-6">
            {t("taqeem.assets.excludeBody", { count: assetIds?.length ?? 0 })}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim()) onConfirm(reason.trim());
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="taqeem-exclude-reason" className="text-[12px] font-bold">
              {t("taqeem.assets.excludeReason")}
            </Label>
            <Input
              id="taqeem-exclude-reason"
              autoFocus
              value={reason}
              maxLength={500}
              placeholder={t("taqeem.assets.excludeReasonPlaceholder")}
              onChange={(event) => setReason(event.target.value)}
              className="h-9 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>{t("common.cancel")}</Button>
            <Button type="submit" size="sm" variant="destructive" disabled={!reason.trim()}>
              {t("taqeem.assets.exclude")}
            </Button>
          </div>
        </form>
      </MvDialogContent>
    </Dialog>
  );
}

export function MvTaqeemAssetsTable({
  data,
  issueText,
  jump,
  canEdit,
  canEditCore,
  saving,
  formatNumber,
  onSave,
  onSaveSettings,
  toolbarEnd,
}: {
  data: MvTaqeemScreen;
  issueText: (code: string) => string;
  jump: TaqeemAssetJump | null;
  canEdit: boolean;
  /** تعديل حقول الأصل نفسها (الاسم، الشركة…) يحتاج أيضًا صلاحية تعديل بيانات الأصول. */
  canEditCore: boolean;
  saving: boolean;
  formatNumber: (value: number | null) => string;
  onSave: SaveAssets;
  onSaveSettings: (patch: MvTaqeemSettingsPatch) => Promise<boolean>;
  /** أزرار تُضاف آخر شريط الأدوات. */
  toolbarEnd?: ReactNode;
}) {
  const { t, isArabic } = useMvI18n();
  const [filter, setFilter] = useState<TaqeemAssetFilter>("all");
  const [issueCode, setIssueCode] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim().toLocaleLowerCase());
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [excluding, setExcluding] = useState<string[] | null>(null);
  const [focus, setFocus] = useState<{ key: number; assetId: string; field: string } | null>(null);
  /** يزيد عند كل اختيار فلتر: الصف الذي اكتمل يبقى مكانه أثناء التعديل حتى يُعاد الفلتر. */
  const [filterRevision, setFilterRevision] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const { screen } = data;

  const rowById = useMemo(
    () => new Map([...data.assets, ...screen.excludedAssets].map((row) => [row.assetId, row])),
    [data.assets, screen.excludedAssets],
  );
  const detailsById = useMemo(
    () => new Map(screen.assetDetails.map((row) => [row.assetId, row])),
    [screen.assetDetails],
  );
  const issuesByAsset = useMemo(() => {
    const map = new Map<string, MvTaqeemIssue[]>();
    for (const issue of data.issues) {
      if (!issue.assetId) continue;
      const list = map.get(issue.assetId);
      if (list) list.push(issue);
      else map.set(issue.assetId, [issue]);
    }
    return map;
  }, [data.issues]);

  const counts = useMemo(() => {
    let missing = 0;
    let warnings = 0;
    for (const list of issuesByAsset.values()) {
      if (list.some((issue) => issue.level === "blocker")) missing += 1;
      if (list.some((issue) => issue.level === "warning")) warnings += 1;
    }
    return {
      all: screen.assetDetails.length, missing, warnings, excluded: screen.excludedAssets.length,
    } satisfies Record<TaqeemAssetFilter, number>;
  }, [issuesByAsset, screen.assetDetails.length, screen.excludedAssets.length]);

  const latest = useRef({ issuesByAsset, details: screen.assetDetails });
  latest.current = { issuesByAsset, details: screen.assetDetails };

  const frozenIds = useMemo(() => {
    if (filter === "all" && !issueCode) return null;
    return new Set(
      latest.current.details
        .filter((row) => {
          if (filter === "excluded") return row.excluded;
          const list = latest.current.issuesByAsset.get(row.assetId) ?? [];
          if (issueCode) return list.some((issue) => issue.code === issueCode);
          return list.some((issue) => issue.level === (filter === "missing" ? "blocker" : "warning"));
        })
        .map((row) => row.assetId),
    );
    // filterRevision: إعادة الفلترة عند الطلب فقط، لا مع كل حفظ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, issueCode, filterRevision]);

  const visible = useMemo(
    () =>
      screen.assetDetails.filter((row) => {
        if (frozenIds && !frozenIds.has(row.assetId)) return false;
        if (!deferredQuery) return true;
        const { name, brand, model, location } = row.spark;
        return [name, brand, model, location].some((text) => text.toLocaleLowerCase().includes(deferredQuery));
      }),
    [deferredQuery, frozenIds, screen.assetDetails],
  );
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const rows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const applyFilter = useCallback((next: TaqeemAssetFilter, code: string | null = null) => {
    setFilter(next);
    setIssueCode(code);
    setFilterRevision((value) => value + 1);
    setPage(1);
    setFocus(null);
  }, []);

  // الانتقال من قائمة النواقص.
  useEffect(() => {
    if (!jump) return;
    setQuery("");
    if (jump.kind === "issue") {
      applyFilter("all", jump.code);
      scrollRef.current?.scrollTo({ top: 0 });
      return;
    }
    const index = latest.current.details.findIndex((row) => row.assetId === jump.assetId);
    if (index < 0) return;
    applyFilter("all");
    setPage(Math.floor(index / PAGE_SIZE) + 1);
    setFocus({ key: jump.key, assetId: jump.assetId, field: jump.field });
  }, [applyFilter, jump]);

  useEffect(() => {
    if (!focus || deferredQuery) return;
    const container = scrollRef.current;
    const row = container?.querySelector<HTMLElement>(`[data-taqeem-asset="${focus.assetId}"]`);
    if (!container || !row) return;
    const target = row.querySelector<HTMLElement>(`[data-taqeem-field="${focus.field}"]`);
    const box = container.getBoundingClientRect();
    container.scrollTop += row.getBoundingClientRect().top - box.top - JUMP_OFFSET;
    if (!target) return;
    const cell = target.getBoundingClientRect();
    container.scrollLeft += cell.left + cell.width / 2 - (box.left + box.width / 2);
    target.focus({ preventScroll: true });
  }, [deferredQuery, focus, currentPage]);

  const toggle = useCallback((assetId: string, on: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(assetId);
      else next.delete(assetId);
      return next;
    });
  }, []);

  // أصل حُذف من مكان آخر لا يبقى ضمن المحدد.
  const selectedIds = useMemo(() => [...selected].filter((id) => detailsById.has(id)), [detailsById, selected]);
  const pageSelected = rows.length > 0 && rows.every((row) => selected.has(row.assetId));
  const bulk = async (set: MvTaqeemAssetPatch, ids = selectedIds) => {
    if (ids.length) await onSave(ids, set);
  };
  const selectedDetails = selectedIds.map((id) => detailsById.get(id)!);
  // المقترح يختلف من أصل لآخر: طلب واحد لكل قطاع مقترح. الأصل الذي له قطاع خاص أو لا مقترح له لا يتغير.
  const suggestedGroups = new Map<string, string[]>();
  for (const row of selectedDetails) {
    const value = row.sectorGuess?.value;
    if (row.excluded || row.sector || !value || value === screen.settings.defaultSector) continue;
    suggestedGroups.set(value, [...(suggestedGroups.get(value) ?? []), row.assetId]);
  }
  const suggestedCount = [...suggestedGroups.values()].reduce((count, ids) => count + ids.length, 0);
  const applySuggested = async () => {
    for (const [sector, ids] of suggestedGroups) {
      if (!(await onSave(ids, { sector }))) return;
    }
  };

  const compactSelect = cn(selectClass, "w-auto min-w-[9rem] max-w-[14rem]");
  const chip = "h-8 gap-1.5 rounded-lg px-3 text-[11.5px] font-bold";

  const segment = (active: boolean) =>
    cn(
      "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11.5px] font-bold transition",
      active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900",
    );
  const defaultSelect = (
    key: "defaultSector" | "defaultSiteScope",
    label: string,
    values: readonly string[],
  ) => (
    <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500" title={t("taqeem.assets.defaultHint")}>
      {label}
      <select
        className={compactSelect}
        disabled={!canEdit || saving}
        value={screen.settings[key] ?? ""}
        onChange={(event) => void onSaveSettings({ [key]: event.target.value || null })}
      >
        <option value="">{t("taqeem.assets.noDefault")}</option>
        {values.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
              setFocus(null);
            }}
            placeholder={t("taqeem.assets.search")}
            aria-label={t("taqeem.assets.search")}
            className="h-8 ps-8 text-[12px]"
          />
        </div>
        <div className="inline-flex shrink-0 gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
          {(["all", "missing", "warnings", "excluded"] as const).map((value) => {
            const active = !issueCode && filter === value;
            return (
              <button key={value} type="button" aria-pressed={active} onClick={() => applyFilter(value)} className={segment(active)}>
                {t(`taqeem.assets.filters.${value}`)}
                <span
                  className={cn(
                    "tabular-nums",
                    value === "missing" && counts.missing ? "text-rose-700" : value === "warnings" && counts.warnings ? "text-amber-700" : "opacity-70",
                  )}
                >
                  {formatNumber(counts[value])}
                </span>
              </button>
            );
          })}
        </div>
        {issueCode ? (
          <span className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 ps-3 pe-1 text-[11.5px] font-bold text-amber-900">
            <span className="truncate">{t("taqeem.assets.issueFilter", { issue: issueText(issueCode) })}</span>
            <button
              type="button"
              aria-label={t("taqeem.assets.clearFilter")}
              title={t("taqeem.assets.clearFilter")}
              onClick={() => applyFilter("all")}
              className="rounded p-1 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </span>
        ) : null}
        {defaultSelect("defaultSector", t("taqeem.assets.defaultSector"), screen.options.sectors)}
        {defaultSelect("defaultSiteScope", t("taqeem.assets.defaultSiteScope"), screen.options.siteScopes)}
        <div className="ms-auto flex shrink-0 flex-wrap items-center gap-2">
          {toolbarEnd}
        </div>
      </div>

      {canEdit && selectedIds.length > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1">
          <span className="text-[12px] font-black text-cyan-950">
            {t("taqeem.assets.selected", { count: formatNumber(selectedIds.length) })}
          </span>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-7 px-1 text-[11.5px] font-bold text-cyan-800"
            onClick={() => setSelected(new Set(visible.map((row) => row.assetId)))}
          >
            {t("taqeem.assets.selectAll", { count: formatNumber(visible.length) })}
          </Button>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-7 px-1 text-[11.5px] font-bold text-slate-600"
            onClick={() => setSelected(new Set())}
          >
            {t("taqeem.assets.clearSelection")}
          </Button>
          <select
            aria-label={t("taqeem.assets.bulkSector")}
            className={compactSelect}
            disabled={saving}
            value=""
            onChange={(event) => void bulk({ sector: event.target.value === "-" ? null : event.target.value })}
          >
            <option value="" disabled>{t("taqeem.assets.bulkSector")}</option>
            {screen.options.sectors.map((option) => <option key={option} value={option}>{option}</option>)}
            <option value="-">{t("taqeem.assets.bulkClear")}</option>
          </select>
          {suggestedCount > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={cn(chip, "bg-white")}
              disabled={saving}
              title={t("taqeem.assets.bulkApplySuggestedHint")}
              onClick={() => void applySuggested()}
            >
              <Sparkles className="h-3.5 w-3.5 text-cyan-700" aria-hidden />
              {t("taqeem.assets.bulkApplySuggested")} ({formatNumber(suggestedCount)})
            </Button>
          ) : null}
          <select
            aria-label={t("taqeem.assets.bulkSiteScope")}
            className={compactSelect}
            disabled={saving}
            value=""
            onChange={(event) => void bulk({ siteScope: event.target.value === "-" ? null : event.target.value })}
          >
            <option value="" disabled>{t("taqeem.assets.bulkSiteScope")}</option>
            {screen.options.siteScopes.map((option) => <option key={option} value={option}>{option}</option>)}
            <option value="-">{t("taqeem.assets.bulkClear")}</option>
          </select>
          {(["brandUnavailable", "modelUnavailable"] as const).map((key) => {
            const column = key === "brandUnavailable" ? "manufacturer" : "model";
            const title = key === "brandUnavailable" ? "bulkBrand" : "bulkModel";
            const empty = selectedDetails.filter((row) => !row[key] && !rowById.get(row.assetId)?.[column]);
            const marked = selectedDetails.filter((row) => row[key]);
            const on = empty.length > 0;
            if (!on && marked.length === 0) return null;
            return (
              <Button
                key={key}
                type="button"
                variant="outline"
                size="sm"
                className={cn(chip, "bg-white")}
                disabled={saving}
                onClick={() => void bulk({ [key]: on }, (on ? empty : marked).map((row) => row.assetId))}
              >
                {t(`taqeem.assets.${title}${on ? "" : "Off"}`)} ({formatNumber((on ? empty : marked).length)})
              </Button>
            );
          })}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(chip, "border-rose-200 bg-white text-rose-700 hover:bg-rose-50")}
            disabled={saving}
            onClick={() => setExcluding(selectedIds)}
          >
            <Ban className="h-3.5 w-3.5" aria-hidden />
            {t("taqeem.assets.exclude")}
          </Button>
          {selectedDetails.some((row) => row.excluded) ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={cn(chip, "bg-white")}
              disabled={saving}
              onClick={() => void bulk(
                { excluded: false },
                selectedDetails.filter((row) => row.excluded).map((row) => row.assetId),
              )}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              {t("taqeem.assets.include")}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div
        ref={scrollRef}
        className="relative min-h-[14rem] flex-1 overflow-auto overscroll-contain rounded-lg border border-slate-200 bg-white"
      >
        <table className="w-full table-fixed border-separate border-spacing-0 text-start" style={{ minWidth: 2560 }}>
          <thead>
            <tr>
              <th style={{ width: 36 }} className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 px-1.5 py-1.5 text-center align-bottom">
                {canEdit ? (
                  <Checkbox
                    checked={pageSelected}
                    aria-label={t("taqeem.assets.selectPage")}
                    onCheckedChange={(value) =>
                      setSelected((current) => {
                        const next = new Set(current);
                        for (const row of rows) {
                          if (value === true) next.add(row.assetId);
                          else next.delete(row.assetId);
                        }
                        return next;
                      })}
                  />
                ) : null}
              </th>
              {COLUMNS.map(([column, width, requirement]) => (
                <th
                  key={column}
                  style={{ width }}
                  scope="col"
                  className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 px-2 py-1.5 text-start align-bottom text-[11px] font-black text-slate-600"
                >
                  {requirement ? (
                    <span
                      className={cn(
                        "mb-1 inline-block rounded px-1.5 py-px text-[9.5px] font-black leading-4",
                        requirement === "required" ? "bg-[#13A59B] text-white" : "bg-slate-200 text-slate-600",
                      )}
                    >
                      {t(`taqeem.assets.requirement.${requirement}`)}
                    </span>
                  ) : null}
                  <span className="block">{t(`taqeem.assets.columns.${column}`)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((details) => {
              const row = rowById.get(details.assetId);
              if (!row) return null;
              return (
                <AssetRow
                  key={details.assetId}
                  row={row}
                  details={details}
                  issues={issuesByAsset.get(details.assetId)}
                  options={screen.options}
                  defaults={screen.settings}
                  selected={selected.has(details.assetId)}
                  highlighted={focus?.assetId === details.assetId}
                  canEdit={canEdit}
                  canEditCore={canEditCore}
                  formatNumber={formatNumber}
                  onToggle={toggle}
                  onSave={onSave}
                  onExclude={setExcluding}
                />
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="sticky start-0 w-full px-4 py-10 text-center text-[12.5px] font-bold text-slate-500">
            {screen.assetDetails.length ? t("taqeem.assets.none") : t("taqeem.assets.noneInProject")}
          </p>
        ) : null}
      </div>

      {pages > 1 ? (
        <div className="flex shrink-0 items-center justify-between gap-2 text-[12px] font-bold text-slate-600">
          <span className="tabular-nums">
            {t("taqeem.assets.range", {
              from: formatNumber((currentPage - 1) * PAGE_SIZE + 1),
              to: formatNumber(Math.min(visible.length, currentPage * PAGE_SIZE)),
              total: formatNumber(visible.length),
            })}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={chip}
              disabled={currentPage <= 1}
              onClick={() => { setPage(currentPage - 1); setFocus(null); scrollRef.current?.scrollTo({ top: 0 }); }}
            >
              {isArabic ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
              {t("taqeem.assets.previous")}
            </Button>
            <span className="tabular-nums">
              {t("taqeem.assets.page", { page: formatNumber(currentPage), pages: formatNumber(pages) })}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={chip}
              disabled={currentPage >= pages}
              onClick={() => { setPage(currentPage + 1); setFocus(null); scrollRef.current?.scrollTo({ top: 0 }); }}
            >
              {t("taqeem.assets.next")}
              {isArabic ? <ChevronLeft className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>
      ) : null}

      <ExcludeDialog
        assetIds={excluding}
        onClose={() => setExcluding(null)}
        onConfirm={(reason) => {
          const ids = excluding ?? [];
          setExcluding(null);
          void onSave(ids, { excluded: true, excludeReason: reason }).then((saved) => {
            if (!saved) return;
            setSelected(new Set());
            setFilterRevision((value) => value + 1);
          });
        }}
      />
    </div>
  );
}
