"use client";

import { formatFinalValueAmount } from "./mv-asset-final-value";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useProductPermissions } from "@/hooks/use-product-permissions";
import { useToast } from "@/hooks/use-toast";
import { systemArabicFont } from "@/lib/system-fonts";
import { cn } from "@/lib/utils";
import { MvApiError, mvErrorMessage, mvFetchJson } from "./mv-api-client";
import { numberToArabicRiyalWords } from "./mv-arabic-number-words";
import { MvDialogContent } from "./mv-dialog";
import { useMvI18n } from "./mv-i18n";
import { forgetMvProjectCopies } from "./mv-taqeem-api";

/**
 * «القيمة النهائية» في بيانات التقرير = مجموع القيم النهائية للأصول.
 * المجموع يحسبه الباك اند من الأصول المحفوظة (‎GET /final-value‎)، وهنا متى يُسأل المستخدم فقط:
 * عند حفظ آخر أصل مكتمل، وعند فتح «تقييم الأصول» لمشروع مكتمل لا تساوي قيمته المجموع.
 */
interface FinalValueSummary {
  assetCount: number;
  pendingCount: number;
  complete: boolean;
  sum: number;
  finalValue: number | null;
  matches: boolean;
  excludedIds: string[];
}
type FinalValuePrompt = FinalValueSummary & { justCompleted: boolean };

interface SyncState {
  /** أصول لم يكتمل تقييمها بعد. */
  pending: Set<string>;
  excluded: Set<string>;
  checked: boolean;
  justCompleted: boolean;
  /** أجّلها المستخدم: لا تُعرض من جديد حتى يتغير المجموع أو القيمة. */
  dismissed: string;
  timer?: ReturnType<typeof setTimeout>;
  request: AbortController | null;
}

const TIMEOUT_MS = 90_000;
/** يجمع عمليات حفظ متتابعة (مثل توحيد أعمدة التكلفة على عدة أصول) في فحص واحد. */
const AFTER_SAVE_MS = 300;
const url = (projectId: string) => `/api/mv/projects/${encodeURIComponent(projectId)}/final-value`;
const promptKey = (summary: FinalValueSummary) => `${summary.sum}|${summary.finalValue ?? ""}`;
const allDone = ({ pending, excluded }: SyncState) => [...pending].every((id) => excluded.has(id));

export function useAssetFinalValueSync(projectId: string) {
  const [prompt, setPrompt] = useState<FinalValuePrompt | null>(null);
  const stateRef = useRef<SyncState>({
    pending: new Set(), excluded: new Set(), checked: false, justCompleted: false, dismissed: "", request: null,
  });

  const check = useCallback(async () => {
    const state = stateRef.current;
    clearTimeout(state.timer);
    state.request?.abort();
    const request = new AbortController();
    state.request = request;
    try {
      const summary = await mvFetchJson<FinalValueSummary>(
        url(projectId), { cache: "no-store", signal: request.signal }, { timeoutMs: TIMEOUT_MS },
      );
      if (request.signal.aborted) return;
      const { justCompleted } = state;
      state.checked = true;
      state.justCompleted = false;
      state.excluded = new Set(summary.excludedIds);
      if (!summary.complete || summary.matches) setPrompt(null);
      else if (promptKey(summary) !== state.dismissed) {
        // فحص ثانٍ لنفس المجموع (تحديث مباشر بعد الحفظ) لا يبدّل رسالة «اكتمل التقييم» المعروضة.
        setPrompt((shown) => ({
          ...summary,
          justCompleted: justCompleted || (shown?.justCompleted === true && promptKey(shown) === promptKey(summary)),
        }));
      }
    } catch (error) {
      // لا يوقف العمل على الأصول؛ يُعاد الفحص مع الحفظ التالي أو عند فتح الصفحة.
      if (!request.signal.aborted) console.warn("final value check failed", error);
    }
  }, [projectId]);

  useEffect(() => {
    const state = stateRef.current;
    state.checked = false;
    state.dismissed = "";
    setPrompt(null);
    return () => {
      clearTimeout(state.timer);
      state.request?.abort();
    };
  }, [projectId]);

  const checkWhenDone = useCallback(() => {
    const state = stateRef.current;
    clearTimeout(state.timer);
    if (allDone(state)) state.timer = setTimeout(() => void check(), AFTER_SAVE_MS);
  }, [check]);

  /** أصول الصفحة عند تحميلها أو إعادة تحميلها. */
  const assetsLoaded = useCallback((assets: Array<{ id: string; done: boolean }>) => {
    const state = stateRef.current;
    state.pending = new Set(assets.filter((asset) => !asset.done).map((asset) => asset.id));
    if (assets.length && (!state.checked || allDone(state))) void check();
  }, [check]);

  const assetSaved = useCallback((id: string, done: boolean) => {
    const state = stateRef.current;
    if (!done) state.pending.add(id);
    else if (state.pending.delete(id) && allDone(state)) state.justCompleted = true;
    checkWhenDone();
  }, [checkWhenDone]);

  const assetAdded = useCallback((id: string) => {
    stateRef.current.pending.add(id);
  }, []);
  const assetRemoved = useCallback((id: string) => {
    stateRef.current.pending.delete(id);
    checkWhenDone();
  }, [checkWhenDone]);

  const close = useCallback((postponed?: FinalValueSummary) => {
    if (postponed) stateRef.current.dismissed = promptKey(postponed);
    setPrompt(null);
  }, []);

  return useMemo(
    () => ({ projectId, prompt, check, close, assetsLoaded, assetSaved, assetAdded, assetRemoved }),
    [assetAdded, assetRemoved, assetSaved, assetsLoaded, check, close, projectId, prompt],
  );
}

export function MvAssetFinalValueDialog({ sync }: { sync: ReturnType<typeof useAssetFinalValueSync> }) {
  const { t, dir } = useMvI18n();
  const { toast } = useToast();
  const { can } = useProductPermissions("machine-valuation");
  const canSave = can("project_workflow.edit");
  const [saving, setSaving] = useState(false);
  const { prompt, projectId } = sync;
  if (!prompt) return null;

  const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const count = formatter.format(prompt.assetCount);
  const kind = prompt.justCompleted ? "completed" : prompt.finalValue === null ? "empty" : "mismatch";

  const save = async () => {
    setSaving(true);
    try {
      await mvFetchJson(
        url(projectId),
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expectedTotal: prompt.sum }),
        },
        { timeoutMs: TIMEOUT_MS },
      );
      forgetMvProjectCopies(projectId);
      sync.close();
      toast({ description: t("finalValueSync.saved") });
    } catch (error) {
      if (error instanceof MvApiError && error.status === 409) {
        // تغيّرت الأصول من مكان آخر: يُعرض المجموع الجديد ليؤكده المستخدم.
        toast({ variant: "destructive", description: t("finalValueSync.changed") });
        await sync.check();
      } else {
        toast({ variant: "destructive", description: mvErrorMessage(error, t("finalValueSync.failed")) });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) sync.close(prompt); }}>
      {/* فوق وضع «تمديد الصفحة» أيضًا (‎z-1000‎) */}
      <MvDialogContent
        dir={dir}
        className={cn(systemArabicFont.className, "z-[1110] gap-4 p-5 sm:max-w-lg")}
        overlayClassName="z-[1100]"
      >
        <DialogHeader className="space-y-3 text-start">
          <DialogTitle className="flex min-h-9 items-center gap-2 pe-12 text-[16px] font-black text-slate-900">
            {kind === "completed"
              ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
              : <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" aria-hidden />}
            {t(`finalValueSync.${kind}Title`)}
          </DialogTitle>
          <DialogDescription
            className={cn(
              "text-[13px] font-semibold leading-6",
              kind === "completed"
                ? "text-slate-600"
                : "rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900",
            )}
          >
            {t(`finalValueSync.${kind}Body`, { count })}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12.5px]">
          <span className="font-bold text-slate-500">{t("finalValueSync.current")}</span>
          <span className={cn("font-black tabular-nums", prompt.finalValue === null ? "text-slate-500" : "text-rose-700")}>
            {prompt.finalValue === null
              ? t("finalValueSync.currentEmpty")
              : `${formatFinalValueAmount(prompt.finalValue)} ${t("finalValueSync.currency")}`}
          </span>
        </div>

        <div>
          <label htmlFor="mv-final-value-sum" className="text-[12.5px] font-black text-slate-800">
            {t("finalValueSync.field")}
          </label>
          <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50/60 px-3">
            <input
              id="mv-final-value-sum"
              readOnly
              dir="ltr"
              value={formatFinalValueAmount(prompt.sum)}
              className="h-12 w-full min-w-0 bg-transparent text-center text-[20px] font-black tabular-nums text-emerald-900 outline-none"
            />
            <span className="shrink-0 text-[12.5px] font-bold text-emerald-900">{t("finalValueSync.currency")}</span>
          </div>
          <p className="mt-1.5 text-[12px] leading-6 text-slate-600" dir="rtl">
            <span className="sr-only">{t("finalValueSync.words")}: </span>
            {numberToArabicRiyalWords(prompt.sum) || t("finalValueSync.wordsOverLimit")}
          </p>
          {prompt.excludedIds.length ? (
            <p className="text-[12px] font-semibold leading-6 text-slate-600">
              {t("finalValueSync.excluded", { count: formatter.format(prompt.excludedIds.length) })}
            </p>
          ) : null}
        </div>

        {!canSave ? (
          <p className="text-[12px] font-bold leading-6 text-rose-700">{t("finalValueSync.noPermission")}</p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={() => sync.close(prompt)}>
            {t("finalValueSync.later")}
          </Button>
          <Button
            type="button"
            className="min-w-28 gap-2 bg-[#0C447C] font-black text-white hover:bg-[#09345f]"
            disabled={saving || !canSave}
            onClick={() => void save()}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
            {t(saving ? "finalValueSync.saving" : "finalValueSync.save")}
          </Button>
        </div>
      </MvDialogContent>
    </Dialog>
  );
}
