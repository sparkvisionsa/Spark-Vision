"use client";

import { startTransition, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  Rocket,
  Undo2,
  Upload,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useProductPermissions } from "@/hooks/use-product-permissions";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { MvApiError, isMvAbortError, mvErrorMessage } from "./mv-api-client";
import { MvDialogContent } from "./mv-dialog";
import { useMvI18n } from "./mv-i18n";
import { MvColorPill } from "./mv-project-workflow-status-select";
import { useMvLiveRefresh } from "./mv-realtime";
import { mvSimpleReportStepHref } from "./mv-simple-report-navigation";
import {
  approveTaqeemReportPdf,
  cachedTaqeemScreen,
  cancelTaqeemReady,
  downloadTaqeemExcel,
  downloadTaqeemReportPdf,
  dropPrefetchedTaqeemScreen,
  fetchTaqeemScreen,
  markTaqeemReady,
  mergeTaqeemAssets,
  prefetchedTaqeemScreen,
  rememberTaqeemScreen,
  saveTaqeemAssets,
  saveTaqeemSettings,
  taqeemPatchReorders,
  type MvTaqeemAssetPatch,
  type MvTaqeemIssue,
  type MvTaqeemScreen,
  type MvTaqeemSettingsPatch,
} from "./mv-taqeem-api";
import { MvTaqeemAssetsTable, type TaqeemAssetJump } from "./mv-taqeem-assets-table";
import { MvTaqeemLoading } from "./mv-taqeem-loading";
import { MvTaqeemParticipants } from "./mv-taqeem-participants";
import { MV_TAQEEM_STATUS_COLORS } from "./mv-taqeem-status";
import { MvErrorState } from "./mv-ui";

type SectionId = "summary" | "report" | "participants" | "assets" | "pdf";
const SECTION_IDS: SectionId[] = ["summary", "report", "participants", "assets", "pdf"];
const CHIPS_STEP = 60;
const CHIPS_FIRST = 8;

const sectionDomId = (id: SectionId) => `taqeem-${id}`;
const tabDomId = (id: SectionId) => `taqeem-tab-${id}`;
const sectionOf = (issue: MvTaqeemIssue): SectionId => {
  if (issue.stage === 4) return "pdf";
  if (issue.stage === 2) return "assets";
  return issue.field === "participants" ? "participants" : "report";
};

type IssueGroup = { code: string; text: string; issues: MvTaqeemIssue[] };

/** نقص واحد يتكرر في أصول كثيرة: عنوان يفلتر الجدول، وأسماء الأصول كل منها ينتقل إلى حقله. */
function AssetIssueGroup({ group, warning, assetLabel, onFilter, onOpen }: {
  group: IssueGroup;
  warning: boolean;
  assetLabel: (issue: MvTaqeemIssue) => string;
  onFilter: () => void;
  onOpen: (issue: MvTaqeemIssue) => void;
}) {
  const { t } = useMvI18n();
  const [limit, setLimit] = useState(CHIPS_FIRST);
  const rest = group.issues.length - limit;
  return (
    <li className="py-1.5">
      <button
        type="button"
        onClick={onFilter}
        className={cn(
          "text-start text-[12px] font-bold hover:underline",
          warning ? "text-amber-900" : "text-rose-800",
        )}
      >
        {group.text}
        <span className="ms-2 text-[11.5px] font-semibold tabular-nums text-slate-500">
          {t("taqeem.summary.assetsCount", { count: group.issues.length.toLocaleString("en-US") })}
        </span>
      </button>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {group.issues.slice(0, limit).map((issue) => (
          <button
            key={issue.assetId}
            type="button"
            onClick={() => onOpen(issue)}
            className="max-w-[16rem] truncate rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-cyan-400 hover:text-cyan-900"
          >
            {assetLabel(issue)}
          </button>
        ))}
        {rest > 0 ? (
          <button
            type="button"
            onClick={() => setLimit(limit + CHIPS_STEP)}
            className="rounded-md px-2 py-0.5 text-[11px] font-bold text-cyan-800 hover:underline"
          >
            {t("taqeem.showMore", { count: rest.toLocaleString("en-US") })}
          </button>
        ) : null}
      </div>
    </li>
  );
}

/**
 * «الرفع على قيمة»: محتوى النافذة (‎mv-taqeem-modal‎). مستقلة عن خطوات التقرير، ولا تدخل في نسبة إنجازه.
 * كل ما تعرضه (المطابقة، القيم، النواقص) يأتي محسوبًا من الباك اند.
 */
export default function MvTaqeemWorkspace({ projectId, onNavigate, onProjectName, onDirtyChange, onChanged }: {
  projectId: string;
  /** يغلق النافذة ثم يفتح الصفحة. */
  onNavigate: (href: string) => void;
  onProjectName: (name: string) => void;
  /** تعديلات مشاركين لم تُحفظ. */
  onDirtyChange: (dirty: boolean) => void;
  /** حُفظ تغيير في المشروع أو أصوله. */
  onChanged: (projectId: string) => void;
}) {
  const { t, dir, isArabic } = useMvI18n();
  const { toast } = useToast();
  const { can } = useProductPermissions("machine-valuation");
  const canEdit = can("project_workflow.edit");
  const canEditCore = canEdit && can("asset_data.edit");
  const canGenerate = can("reports.generate");
  const canDownload = can("reports.download");

  /** آخر نسخة عُرضت لهذا المشروع تظهر بعد فتح النافذة مباشرة، والتعديل متوقف حتى تصل الحديثة (‎fresh‎). */
  const [data, setData] = useState<MvTaqeemScreen | null>(null);
  const [fresh, setFresh] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const [action, setAction] = useState<null | "ready" | "pdf" | "assets" | "full" | "download">(null);
  const [participantsDirty, setParticipantsDirty] = useState(false);
  const [adoptOpen, setAdoptOpen] = useState(false);
  const [jump, setJump] = useState<TaqeemAssetJump | null>(null);
  const [tab, setTab] = useState<SectionId>("summary");
  const [issueView, setIssueView] = useState<"blocker" | "warning">("blocker");
  /** عنصر يُركَّز بعد فتح قسمه (حقل في بيانات التقرير مثلًا). */
  const [focusTarget, setFocusTarget] = useState<{ key: number; id: SectionId; selector?: string } | null>(null);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const uploadRef = useRef<HTMLInputElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const tRef = useRef(t);
  tRef.current = t;
  const saving = pending > 0;
  const busy = saving || !fresh;

  const formatNumber = useMemo(() => {
    const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
    return (value: number | null) => (value === null ? tRef.current("taqeem.empty") : formatter.format(value));
  }, []);
  const formatDate = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(isArabic ? "ar-u-ca-gregory-nu-latn" : "en-GB", {
      dateStyle: "medium", timeStyle: "short",
    });
    return (value: string) => formatter.format(new Date(value));
  }, [isArabic]);

  const load = useCallback(async (signal?: AbortSignal, request?: Promise<MvTaqeemScreen>) => {
    const next = await (request ?? fetchTaqeemScreen(projectId, signal));
    if (signal?.aborted) return;
    setData(next);
    setFresh(true);
    setError(null);
  }, [projectId]);

  /** أول تحميل يستهلك الطلب الذي بدأ مع فتح النافذة؛ إعادة المحاولة تطلب من جديد. */
  const firstLoad = useCallback((signal?: AbortSignal, retry = false) => {
    setError(null);
    if (retry) dropPrefetchedTaqeemScreen(projectId);
    load(signal, retry ? undefined : prefetchedTaqeemScreen(projectId)).catch((loadError) => {
      if (!signal?.aborted && !isMvAbortError(loadError)) {
        setError(mvErrorMessage(loadError, tRef.current("taqeem.loadFailed")));
      }
    });
  }, [load, projectId]);

  useEffect(() => {
    const controller = new AbortController();
    firstLoad(controller.signal);
    // رسم شاشة مشروع كبير يأخذ وقتًا: النافذة وحالة التحميل تظهران أولًا، ثم النسخة السابقة.
    const cached = cachedTaqeemScreen(projectId);
    if (cached) startTransition(() => setData((current) => current ?? cached));
    return () => controller.abort();
  }, [firstLoad, projectId]);

  useEffect(() => {
    if (data) rememberTaqeemScreen(projectId, data);
  }, [data, projectId]);

  // النسخة السابقة للعرض فقط: لا تعديل عليها، حتى لا يكتب رد قديم فوق حفظ أحدث منه.
  useEffect(() => {
    if (contentRef.current) contentRef.current.inert = !fresh;
  });

  /** عمليات الحفظ بالتتابع: كل رد يحمل فحصًا كاملًا، فالأحدث لا يُستبدل بأقدم منه. */
  const run = useCallback(
    (task: () => Promise<(current: MvTaqeemScreen) => MvTaqeemScreen>): Promise<boolean> => {
      setPending((count) => count + 1);
      const job = queueRef.current.then(async () => {
        try {
          const apply = await task();
          setData((current) => (current ? apply(current) : current));
          return true;
        } catch (saveError) {
          toast({
            variant: "destructive",
            description: mvErrorMessage(saveError, tRef.current("taqeem.saveFailed")),
          });
          // البيانات تغيّرت من مكان آخر: اعرض حالتها الحالية.
          if (saveError instanceof MvApiError && (saveError.status === 409 || saveError.status === 404)) {
            await load().catch(() => undefined);
          }
          return false;
        } finally {
          setPending((count) => count - 1);
        }
      });
      queueRef.current = job;
      return job;
    },
    [load, toast],
  );

  /** حفظ يغيّر المشروع: تُبلَّغ النافذة لتحديث الصفحة التي تحتها. */
  const save = useCallback(
    (task: Parameters<typeof run>[0]) => run(async () => {
      const apply = await task();
      onChanged(projectId);
      return apply;
    }),
    [onChanged, projectId, run],
  );
  const saveAssets = useCallback(
    (assetIds: string[], set: MvTaqeemAssetPatch) =>
      save(async () => {
        const update = await saveTaqeemAssets(projectId, assetIds, set);
        if (!taqeemPatchReorders(set)) return (current) => mergeTaqeemAssets(current, update);
        const latest = await fetchTaqeemScreen(projectId);
        return () => latest;
      }),
    [projectId, save],
  );
  const saveSettings = useCallback(
    (patch: MvTaqeemSettingsPatch) =>
      save(async () => {
        const update = await saveTaqeemSettings(projectId, patch);
        return () => update;
      }),
    [projectId, save],
  );

  useMvLiveRefresh(projectId, () => load(), {
    paused: saving || action !== null || !fresh,
    ignoreScopes: ["attachment-jobs", "valuation-excel-files", "inspectorFiles"],
    minIntervalMs: 2000,
  });

  const issueText = useCallback((issue: Pick<MvTaqeemIssue, "code" | "field" | "params" | "message">) => {
    const key = `taqeem.issues.${issue.code}`;
    const params: Record<string, string | number> = { ...issue.params };
    for (const name of ["finalValue", "sum"]) {
      if (typeof params[name] === "number") params[name] = formatNumber(params[name] as number);
    }
    params.field = t(`taqeem.report.fields.${issue.field}`);
    const text = t(key, params);
    return text === key ? issue.message ?? issue.code : text;
  }, [formatNumber, t]);

  /** رقم الأصل واسمه من صفه (لا يحملهما نقص الأصل في رد الشاشة). */
  const assetRows = useMemo(
    () => new Map([...(data?.assets ?? []), ...(data?.screen.excludedAssets ?? [])].map((row) => [row.assetId, row])),
    [data?.assets, data?.screen.excludedAssets],
  );
  const assetLabel = useCallback((issue: MvTaqeemIssue) => {
    const row = issue.assetId ? assetRows.get(issue.assetId) : undefined;
    return t("taqeem.summary.assetNo", {
      no: row?.no ?? issue.params?.no ?? "",
      name: row?.name || issue.params?.name || t("taqeem.empty"),
    });
  }, [assetRows, t]);

  const { blockers, warnings, sectionBlockers } = useMemo(() => {
    const grouped = { blocker: new Map<string, IssueGroup>(), warning: new Map<string, IssueGroup>() };
    const counts: Record<SectionId, number> = { summary: 0, report: 0, participants: 0, assets: 0, pdf: 0 };
    (data?.issues ?? []).forEach((issue, index) => {
      if (issue.level === "blocker") counts[sectionOf(issue)] += 1;
      const groups = grouped[issue.level];
      const key = issue.assetId ? issue.code : `${issue.code}:${index}`;
      const group = groups.get(key);
      if (group) group.issues.push(issue);
      else groups.set(key, { code: issue.code, text: issueText(issue), issues: [issue] });
    });
    return { blockers: [...grouped.blocker.values()], warnings: [...grouped.warning.values()], sectionBlockers: counts };
  }, [data?.issues, issueText]);

  const assetIssueText = useCallback(
    (code: string) => issueText({ code, field: "", message: code }),
    [issueText],
  );

  const goToSection = useCallback((id: SectionId, selector?: string) => {
    setTab(id);
    setFocusTarget({ key: Date.now(), id, selector });
  }, []);
  useEffect(() => {
    if (!focusTarget) return;
    const frameId = requestAnimationFrame(() => {
      const panel = document.getElementById(sectionDomId(focusTarget.id));
      const target = (focusTarget.selector ? panel?.querySelector<HTMLElement>(focusTarget.selector) : null) ?? panel;
      if (!panel || !target) return;
      // تمرير القسم وحده: ‎scrollIntoView‎ يحرّك إطار النافذة أيضًا.
      if (target !== panel) {
        panel.scrollTo({
          top: panel.scrollTop + target.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientHeight / 3,
          behavior: "smooth",
        });
      }
      target.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frameId);
  }, [focusTarget]);
  const goToIssue = useCallback((issue: MvTaqeemIssue) => {
    const section = sectionOf(issue);
    // نقص أصل: الجدول نفسه ينتقل إلى الصف والحقل ويركّز عليه.
    if (issue.assetId) {
      setJump({ key: Date.now(), kind: "asset", assetId: issue.assetId, field: issue.field });
      setTab(section);
      return;
    }
    goToSection(section, section === "report" ? `[data-report-field="${issue.field}"]` : undefined);
  }, [goToSection]);
  const filterByIssue = useCallback((code: string) => {
    setJump({ key: Date.now(), kind: "issue", code });
    setTab("assets");
  }, []);

  // نفس رقم عمود «الرقم المرجعي» في جدول المشاريع: رقم التقرير الذي يُرفع، ولو فاضي رقم المشروع.
  const projectName = data
    ? [data.project.name, data.report?.reportNumber || data.project.referenceNumber].filter(Boolean).join(" — ")
    : "";
  useEffect(() => onProjectName(projectName), [onProjectName, projectName]);
  useEffect(() => onDirtyChange(participantsDirty), [onDirtyChange, participantsDirty]);

  const title = t("taqeem.title");
  const frame = (content: ReactNode) => (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-slate-50" dir={dir}>{content}</div>
  );
  const pageButton = (href: string, label: string, className: string) => (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={cn("gap-1.5 font-bold", className)}
      onClick={() => onNavigate(href)}
    >
      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
      {label}
    </Button>
  );

  if (!data) {
    return frame(
      error
        ? <MvErrorState title={t("taqeem.loadFailed")} description={error} onRetry={() => firstLoad(undefined, true)} className="flex-1" />
        : <MvTaqeemLoading />,
    );
  }

  const { screen, totals, submission } = data;
  const reportDataHref = mvSimpleReportStepHref(projectId, "report-data");
  const reportHref = mvSimpleReportStepHref(projectId, "final-report");
  const difference = totals.finalValue === null ? null : Math.round((totals.finalValue - totals.sum) * 100) / 100;
  const valueIssue = data.issues.find((issue) => issue.field === "finalValue" && issue.level === "blocker");
  const uploading = data.status === "uploading";
  const amount = (value: number | null) => (value === null ? t("taqeem.empty") : `${formatNumber(value)} ${t("taqeem.currency")}`);

  const withAction = async (name: NonNullable<typeof action>, task: () => Promise<unknown>) => {
    setAction(name);
    try {
      await task();
    } finally {
      setAction(null);
    }
  };
  const downloadWith = (name: "assets" | "full" | "download", task: () => Promise<void>, failed: string) =>
    void withAction(name, () =>
      task().catch((downloadError) => {
        toast({ variant: "destructive", description: mvErrorMessage(downloadError, failed) });
      }));

  const firstBlocker = data.issues.find((issue) => issue.level === "blocker");
  const firstBlockerText = firstBlocker
    ? firstBlocker.assetId
      ? `${assetLabel(firstBlocker)}: ${issueText(firstBlocker)}`
      : issueText(firstBlocker)
    : "";
  const readyCurrent = data.status === "ready";
  const submitted = data.status === "submitted";
  const showReadyButton = !readyCurrent && !uploading && !submitted;
  const disabledReason = !canGenerate
    ? t("taqeem.ready.disabledPermission")
    : screen.blockerCount > 0
      ? t("taqeem.ready.disabledBlockers", { count: formatNumber(screen.blockerCount), first: firstBlockerText })
      : participantsDirty
        ? t("taqeem.ready.disabledParticipants")
        : !fresh
          ? t("taqeem.ready.disabledRefreshing")
          : saving
            ? t("taqeem.ready.disabledSaving")
            : null;

  const setReady = (ready: boolean) =>
    withAction("ready", async () => {
      const done = await save(async () => {
        const update = ready ? await markTaqeemReady(projectId, data.contentHash) : await cancelTaqeemReady(projectId);
        return () => update;
      });
      if (done) toast({ description: t(ready ? "taqeem.ready.done" : "taqeem.ready.cancelled") });
    });

  const uploadPdf = (file: File | undefined) => {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      toast({ variant: "destructive", description: t("taqeem.pdf.notPdf") });
      return;
    }
    void withAction("pdf", async () => {
      const done = await save(async () => {
        // ملف من الجهاز: عمره من آخر تعديل له (إن عُدّل المشروع بعده يرفضه السيرفر كنسخة قديمة)
        const update = await approveTaqeemReportPdf(projectId, file, file.name, file.lastModified || Date.now());
        return () => update;
      });
      if (done) toast({ description: t("taqeem.pdf.approvedToast") });
    });
  };

  const excelButton = (type: "assets" | "full", disabled: string | null) => (
    <div key={type}>
      <Button
        type="button"
        variant="outline"
        title={t(`taqeem.excel.${type}Hint`)}
        className="h-8 w-full justify-start gap-2 border-emerald-200 text-[11.5px] font-black text-emerald-800 hover:bg-emerald-50"
        disabled={Boolean(disabled) || !canDownload || action !== null}
        onClick={() => downloadWith(type, () => downloadTaqeemExcel(projectId, type), t("taqeem.excel.failed"))}
      >
        {action === type
          ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          : <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden />}
        {t(`taqeem.excel.${type}`)}
      </Button>
      {disabled ? <p className="mt-0.5 text-[10.5px] font-semibold leading-4 text-slate-500">{disabled}</p> : null}
    </div>
  );

  const issueGroups = (groups: IssueGroup[], warning: boolean) => (
    <ul className="divide-y divide-slate-100">
      {groups.map((group, index) =>
        group.issues[0]!.assetId ? (
          <AssetIssueGroup
            key={group.code}
            group={group}
            warning={warning}
            assetLabel={assetLabel}
            onFilter={() => filterByIssue(group.code)}
            onOpen={goToIssue}
          />
        ) : (
          <li key={`${group.code}-${index}`} className="py-1.5">
            <button
              type="button"
              onClick={() => goToIssue(group.issues[0]!)}
              className={cn(
                "text-start text-[12px] font-bold hover:underline",
                warning ? "text-amber-900" : "text-rose-800",
              )}
            >
              {group.text}
            </button>
          </li>
        ))}
    </ul>
  );

  const stateCell = (status: "ok" | "missing" | "unmapped" | "invalid" | "mismatch") => (
    <span className={cn("inline-flex items-center gap-1 text-[11.5px] font-black", status === "ok" ? "text-emerald-700" : "text-rose-700")}>
      {status === "ok" ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <XCircle className="h-3.5 w-3.5" aria-hidden />}
      {t(`taqeem.report.states.${status}`)}
    </span>
  );
  const reportRows = [
    ...screen.reportFields.map((row) => ({ ...row, taqeem: row.taqeem ?? "", status: row.status as Parameters<typeof stateCell>[0] })),
    {
      field: "finalValue",
      spark: amount(totals.finalValue),
      taqeem: amount(totals.sum),
      status: !valueIssue ? "ok" as const : totals.finalValue === null ? "missing" as const : "mismatch" as const,
    },
  ];

  const canAdopt = Boolean(canEdit && valueIssue && totals.sum > 0);
  const adoptButton = canAdopt ? (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-8 text-[11.5px] font-black text-[#0C447C]"
      disabled={busy}
      onClick={() => setAdoptOpen(true)}
    >
      {t("taqeem.summary.adoptSum")}
    </Button>
  ) : null;

  const tiles: Array<{ label: string; value: string; tone?: string; note?: ReactNode }> = [
    { label: t("taqeem.summary.blockers"), value: formatNumber(screen.blockerCount), tone: screen.blockerCount ? "text-rose-700" : "text-emerald-700" },
    { label: t("taqeem.summary.warnings"), value: formatNumber(screen.warningCount), tone: screen.warningCount ? "text-amber-700" : undefined },
    {
      label: t("taqeem.summary.assets"),
      value: formatNumber(totals.assetCount),
      note: screen.excludedAssets.length
        ? t("taqeem.summary.excluded", { count: formatNumber(screen.excludedAssets.length) }) : "",
    },
    { label: t("taqeem.summary.sum"), value: amount(totals.sum) },
    {
      label: t("taqeem.summary.finalValue"),
      value: amount(totals.finalValue),
      tone: valueIssue ? "text-rose-700" : undefined,
      note: totals.finalValue === null || difference === null ? null : (
        <span className="inline-flex flex-wrap items-center gap-x-2">
          {valueIssue
            ? t("taqeem.summary.mismatch", { difference: formatNumber(Math.abs(difference)) })
            : t("taqeem.summary.match")}
          {canAdopt ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setAdoptOpen(true)}
              className="font-black text-[#0C447C] hover:underline disabled:opacity-50"
            >
              {t("taqeem.summary.adoptSum")}
            </button>
          ) : null}
        </span>
      ),
    },
  ];

  const status = (
    <div className="flex shrink-0 items-center gap-2" role="status" aria-live="polite">
      {error ? (
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-rose-700">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
          {t("taqeem.refreshFailed")}
          <button type="button" className="text-cyan-800 underline-offset-2 hover:underline" onClick={() => firstLoad(undefined, true)}>
            {t("taqeem.retry")}
          </button>
        </span>
      ) : !fresh || saving ? (
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          {t(!fresh ? "taqeem.refreshing" : "taqeem.saving")}
        </span>
      ) : null}
    </div>
  );

  const panelClass = (id: SectionId, layout = "block") =>
    cn("min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 outline-none sm:p-3", tab === id ? layout : "hidden");
  const panelProps = (id: SectionId) => ({
    id: sectionDomId(id),
    role: "tabpanel" as const,
    tabIndex: -1,
    hidden: tab !== id,
    "aria-labelledby": tabDomId(id),
  });

  return frame(
    <>
      <nav className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-2 py-1.5 sm:px-3">
        <div
          role="tablist"
          aria-label={title}
          className="flex min-w-0 gap-0.5 overflow-x-auto rounded-lg border border-slate-200 bg-slate-100 p-0.5"
          onKeyDown={(event) => {
            const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
            if (!step && event.key !== "Home" && event.key !== "End") return;
            event.preventDefault();
            const index = SECTION_IDS.indexOf(tab);
            const next = event.key === "Home"
              ? 0
              : event.key === "End"
                ? SECTION_IDS.length - 1
                : (index + step * (dir === "rtl" ? -1 : 1) + SECTION_IDS.length) % SECTION_IDS.length;
            const id = SECTION_IDS[next]!;
            setTab(id);
            document.getElementById(tabDomId(id))?.focus();
          }}
        >
          {SECTION_IDS.map((id) => {
            const selected = tab === id;
            return (
              <button
                key={id}
                id={tabDomId(id)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={sectionDomId(id)}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(id)}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-[12px] transition",
                  selected
                    ? "bg-white font-black text-slate-900 shadow-sm"
                    : "font-bold text-slate-500 hover:text-slate-900",
                )}
              >
                {t(`taqeem.sections.${id}`)}
                {id === "summary" ? null : sectionBlockers[id] > 0 ? (
                  <span className="rounded-full bg-rose-100 px-1.5 text-[10.5px] font-black tabular-nums text-rose-700">
                    {formatNumber(sectionBlockers[id])}
                  </span>
                ) : <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden />}
              </button>
            );
          })}
        </div>
        <div className="ms-auto flex shrink-0 items-center gap-2">
          {status}
          {!canEdit ? (
            <span title={t("taqeem.readOnly")} className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-600">
              {t("taqeem.readOnlyBadge")}
            </span>
          ) : null}
          <MvColorPill
            label={t(`taqeem.status.${data.status}`)}
            color={MV_TAQEEM_STATUS_COLORS[data.status]}
            className="text-[11.5px]"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title={t("taqeem.refresh")}
            aria-label={t("taqeem.refresh")}
            disabled={busy || action !== null}
            onClick={() => void run(async () => {
              const latest = await fetchTaqeemScreen(projectId);
              return () => latest;
            })}
          >
            <RefreshCw className={cn("h-4 w-4", saving && "animate-spin")} aria-hidden />
          </Button>
        </div>
      </nav>

      <div
        ref={contentRef}
        aria-busy={!fresh}
        className={cn("flex min-h-0 flex-1 flex-col transition-opacity", !fresh && "opacity-70")}
      >
        <div {...panelProps("summary")} className={panelClass("summary")}>
          <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_19rem]">
            <div className="min-w-0 space-y-2">
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                {tiles.map((item) => (
                  <div key={item.label} className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <dt className="text-[11px] font-bold text-slate-500">{item.label}</dt>
                    <dd className={cn("text-[16px] font-black tabular-nums text-slate-900", item.tone)}>{item.value}</dd>
                    {item.note ? <dd className="text-[10.5px] font-semibold leading-4 text-slate-500">{item.note}</dd> : null}
                  </div>
                ))}
              </dl>

              <div className="rounded-lg border border-slate-200 bg-white">
                <div className="flex items-center gap-2 border-b border-slate-100 px-2 py-1.5">
                  <div className="inline-flex gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                    {(["blocker", "warning"] as const).map((level) => {
                      const active = issueView === level;
                      const count = level === "blocker" ? screen.blockerCount : screen.warningCount;
                      return (
                        <button
                          key={level}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setIssueView(level)}
                          className={cn(
                            "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11.5px] transition",
                            active ? "bg-white font-black text-slate-900 shadow-sm" : "font-bold text-slate-500 hover:text-slate-900",
                          )}
                        >
                          {level === "blocker"
                            ? <XCircle className="h-3.5 w-3.5 text-rose-600" aria-hidden />
                            : <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden />}
                          {t(level === "blocker" ? "taqeem.summary.blockers" : "taqeem.summary.warnings")}
                          <span className="tabular-nums opacity-70">{formatNumber(count)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="px-3 py-0.5">
                  {issueView === "blocker" ? (
                    blockers.length ? issueGroups(blockers, false) : (
                      <p className="flex items-center gap-1.5 py-2 text-[12px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" aria-hidden />
                        {t("taqeem.summary.noBlockers")}
                      </p>
                    )
                  ) : warnings.length ? issueGroups(warnings, true) : (
                    <p className="py-2 text-[12px] font-bold text-slate-500">{t("taqeem.summary.noWarnings")}</p>
                  )}
                </div>
              </div>
            </div>

            <aside className="space-y-2 self-start rounded-lg border border-slate-200 bg-white p-2.5">
              {uploading ? <p className="text-[12px] font-bold text-violet-800">{t("taqeem.ready.uploading")}</p> : null}
              {submitted ? (
                <p className="text-[12px] font-bold text-teal-800">
                  {submission?.taqeemReportId
                    ? t("taqeem.ready.submitted", { id: submission.taqeemReportId })
                    : t("taqeem.ready.submittedNoId")}
                </p>
              ) : null}
              {data.status === "failed" ? (
                <p className="text-[12px] font-bold text-rose-800">
                  {t("taqeem.ready.failed", { error: submission?.error ?? t("taqeem.empty") })}
                </p>
              ) : null}
              {data.status === "outdated" ? (
                <p className="text-[12px] font-bold text-orange-800">{t("taqeem.ready.outdated")}</p>
              ) : null}
              {showReadyButton ? (
                <div>
                  <Button
                    type="button"
                    className="h-10 w-full gap-2 bg-emerald-700 text-[13px] font-black text-white hover:bg-emerald-800"
                    disabled={Boolean(disabledReason) || action !== null}
                    aria-describedby={disabledReason ? "taqeem-ready-reason" : undefined}
                    onClick={() => void setReady(true)}
                  >
                    {action === "ready"
                      ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      : <Rocket className="h-4 w-4" aria-hidden />}
                    {action === "ready" ? t("taqeem.ready.marking") : t("taqeem.ready.mark")}
                  </Button>
                  {disabledReason && action === null ? (
                    <p id="taqeem-ready-reason" className="mt-1 text-[11px] font-semibold leading-5 text-slate-600">
                      {disabledReason}
                    </p>
                  ) : null}
                </div>
              ) : null}
              {screen.ready ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={cn("flex items-start gap-1.5 text-[11.5px] font-bold", screen.ready.current ? "text-emerald-800" : "text-slate-600")}>
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t("taqeem.ready.by", {
                      name: screen.ready.by || t("taqeem.empty"), date: formatDate(screen.ready.at),
                    })}
                  </p>
                  {canGenerate && !uploading ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 text-[11px] font-bold"
                      disabled={busy || action !== null}
                      onClick={() => void setReady(false)}
                    >
                      <Undo2 className="h-3.5 w-3.5" aria-hidden />
                      {t("taqeem.ready.cancel")}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              <div className="space-y-1.5 border-t border-slate-100 pt-2">
                {excelButton("assets", sectionBlockers.assets > 0
                  ? t("taqeem.excel.assetsDisabled", { count: formatNumber(sectionBlockers.assets) }) : null)}
                {excelButton("full", null)}
              </div>
            </aside>
          </div>
        </div>

        <div {...panelProps("report")} className={panelClass("report")}>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-end gap-2">
              {adoptButton}
              {pageButton(reportDataHref, t("taqeem.report.edit"), "h-8 text-[11.5px]")}
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full min-w-[640px] border-collapse text-start text-[12px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-100 text-[11px] font-black text-slate-600">
                    <th scope="col" className="w-60 px-3 py-1.5 text-start">{t("taqeem.report.field")}</th>
                    <th scope="col" className="px-3 py-1.5 text-start">{t("taqeem.report.spark")}</th>
                    <th scope="col" className="px-3 py-1.5 text-start">{t("taqeem.report.taqeem")}</th>
                    <th scope="col" className="w-36 px-3 py-1.5 text-start">{t("taqeem.report.state")}</th>
                  </tr>
                </thead>
                <tbody>
                  {reportRows.map((row) => (
                    <tr
                      key={row.field}
                      data-report-field={row.field}
                      tabIndex={-1}
                      className={cn(
                        "border-b border-slate-100 outline-none last:border-b-0 focus:bg-amber-50",
                        row.status === "ok" ? "bg-white" : "bg-rose-50/50",
                      )}
                    >
                      <th scope="row" className="px-3 py-1.5 text-start font-bold text-slate-600">
                        {row.field === "finalValue"
                          ? `${t("taqeem.report.fields.finalValue")} / ${t("taqeem.summary.sum")}`
                          : t(`taqeem.report.fields.${row.field}`)}
                      </th>
                      <td className="px-3 py-1.5 font-semibold text-slate-800"><bdi>{row.spark || t("taqeem.empty")}</bdi></td>
                      <td className="px-3 py-1.5 font-semibold text-slate-800"><bdi>{row.taqeem || t("taqeem.empty")}</bdi></td>
                      <td className="px-3 py-1.5">{stateCell(row.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div {...panelProps("participants")} className={panelClass("participants")}>
          <MvTaqeemParticipants
            data={data}
            canEdit={canEdit}
            saving={busy}
            reportDataHref={reportDataHref}
            onNavigate={onNavigate}
            onSave={(participants) => saveSettings({ participants })}
            onDirtyChange={setParticipantsDirty}
          />
        </div>

        <div {...panelProps("assets")} className={panelClass("assets", "flex flex-col")}>
          <MvTaqeemAssetsTable
            data={data}
            issueText={assetIssueText}
            jump={jump}
            canEdit={canEdit}
            canEditCore={canEditCore}
            saving={busy}
            formatNumber={formatNumber}
            onSave={saveAssets}
            onSaveSettings={saveSettings}
            toolbarEnd={pageButton(
              mvSimpleReportStepHref(projectId, "asset-valuation"), t("taqeem.openAssetValuation"), "h-8 text-[11.5px]",
            )}
          />
        </div>

        <div {...panelProps("pdf")} className={panelClass("pdf")}>
          <div className="max-w-4xl space-y-2">
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
              <FileText className={cn("h-7 w-7 shrink-0", data.reportPdf.available ? "text-rose-600" : "text-slate-300")} aria-hidden />
              {data.reportPdf.available && screen.reportPdf ? (
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 text-[12.5px] font-black text-slate-900">
                    <bdi className="truncate" title={data.reportPdf.name ?? undefined}>{data.reportPdf.name}</bdi>
                    <span className={cn("text-[11px]", screen.reportPdf.current ? "text-emerald-700" : "text-rose-700")}>
                      {t(screen.reportPdf.current ? "taqeem.pdf.current" : "taqeem.pdf.outdated")}
                    </span>
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {t("taqeem.pdf.meta", {
                      size: `${formatNumber(Math.max(0.01, screen.reportPdf.size / 1024 / 1024))} MB`,
                      name: screen.reportPdf.by || t("taqeem.empty"),
                      date: formatDate(screen.reportPdf.at),
                    })}
                  </p>
                </div>
              ) : (
                <p className="min-w-0 flex-1 text-[12.5px] font-bold text-rose-700">{t("taqeem.pdf.none")}</p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {data.reportPdf.available && canDownload ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 text-[11.5px] font-bold"
                    disabled={action !== null}
                    onClick={() => downloadWith("download", () => downloadTaqeemReportPdf(projectId), t("taqeem.pdf.downloadFailed"))}
                  >
                    {action === "download"
                      ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                      : <Download className="h-3.5 w-3.5" aria-hidden />}
                    {t("taqeem.pdf.download")}
                  </Button>
                ) : null}
                {pageButton(reportHref, t("taqeem.pdf.openReport"), "h-8 text-[11.5px]")}
                {canGenerate ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 gap-1.5 bg-[#0C447C] text-[11.5px] font-black text-white hover:bg-[#09345f]"
                    disabled={screen.reportDraft || uploading || busy || action !== null}
                    onClick={() => uploadRef.current?.click()}
                  >
                    {action === "pdf"
                      ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                      : <Upload className="h-3.5 w-3.5" aria-hidden />}
                    {t(action === "pdf" ? "taqeem.pdf.uploading" : "taqeem.pdf.upload")}
                  </Button>
                ) : null}
                <input
                  ref={uploadRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  aria-label={t("taqeem.pdf.upload")}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    uploadPdf(file);
                  }}
                />
              </div>
            </div>

            {screen.reportDraft ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[12px] font-bold text-amber-900">
                <span className="flex-1">{t("taqeem.pdf.draft")}</span>
                {canEdit ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 bg-white text-[11px] font-black"
                    disabled={busy}
                    onClick={() => void saveSettings({ reportDraft: false })}
                  >
                    {t("taqeem.pdf.draftOff")}
                  </Button>
                ) : null}
              </div>
            ) : null}

            <p className="text-[11.5px] leading-5 text-slate-500">{t("taqeem.pdf.hint")}</p>
          </div>
        </div>
      </div>

      <Dialog open={adoptOpen} onOpenChange={setAdoptOpen}>
        <MvDialogContent className="z-[930] p-5 sm:max-w-md" overlayClassName="z-[920]" dir={dir}>
          <DialogHeader className="pe-10 text-start">
            <DialogTitle className="text-[15px] font-black">{t("taqeem.adopt.title")}</DialogTitle>
            <DialogDescription className="text-[12.5px] leading-6">
              {t(totals.finalValue === null ? "taqeem.adopt.bodyEmpty" : "taqeem.adopt.body", {
                finalValue: amount(totals.finalValue), sum: amount(totals.sum),
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setAdoptOpen(false)}>{t("common.cancel")}</Button>
            <Button
              type="button"
              size="sm"
              className="bg-[#0C447C] font-black text-white hover:bg-[#09345f]"
              onClick={() => {
                setAdoptOpen(false);
                void saveSettings({ adoptAssetsTotal: { expectedTotal: totals.sum } }).then((done) => {
                  if (done) toast({ description: t("taqeem.adopt.done") });
                });
              }}
            >
              {t("taqeem.adopt.confirm")}
            </Button>
          </div>
        </MvDialogContent>
      </Dialog>
    </>,
  );
}
