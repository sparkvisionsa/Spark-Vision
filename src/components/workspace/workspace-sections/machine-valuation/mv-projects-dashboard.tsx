"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheckBig,
  ClipboardCheck,
  Calculator,
  Copy,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FilterX,
  FolderPlus,
  FolderSymlink,
  Layers3,
  LayoutGrid,
  Loader2,
  MapPinned,
  FileDown,
  MoreHorizontal,
  Package,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "@/components/prefetch-link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { writeProjectSummaryCache } from "./mv-project-summary-loader";
import { mvProjectReportNumber } from "./mv-project-report-number";
import { useMvLiveRefresh } from "./mv-realtime";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { MvDialogContent } from "./mv-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { toApiUrl } from "@/lib/api-url";
import { useAuthTracking } from "@/components/auth-tracking-provider";
import type {
  MvProject,
  MvProjectContact,
  MvInspectionAssignment,
  MvProjectLocation,
  MvProjectReportData,
  MvProjectReportType,
  MvProjectStage,
  MvProjectWorkflowStatus,
} from "./types"
import CreateDialog from "./create-dialog";
import { MvHandbookLauncher } from "./mv-handbook-launcher";
import { MvProjectNameIcon } from "./mv-project-name-icon";
import {
  MvProjectSitesEditor,
  type MvProjectSitesEditorHandle,
  type MvProjectSitesEditorState,
} from "./mv-project-sites-editor";
import { prefetchMvLocationCatalog } from "./use-mv-location-catalog";
import { MvAssetImageFoldersModal } from "./mv-asset-image-folders-modal";
import { MvAssetImagesDownloadButton } from "./mv-asset-images-download-button";
import {
  MV_ALL_LOCATIONS_VALUE,
  MvLocationMultiSelect,
  mvLocationSelectionSummary,
} from "./mv-location-multi-select";
import { MvEmptyState, MvErrorState, MvTopBar } from "./mv-ui";
import { MvApiError, invalidateMvApiCache, mvErrorMessage, mvFetchJson, newIdempotencyKey } from "./mv-api-client";
import { loadMvCompanyReportDefaults, loadMvReportDataModelsOnly } from "./mv-company-report-defaults";
import { duplicateMvProject } from "./mv-report-data-clone";
import { MvBusyPercentOverlay } from "./mv-busy-percent-overlay";
import { normalizeArabicSearch } from "@/lib/normalize-arabic-search";
import { useMvBusyPercent } from "./use-mv-busy-percent";
import {
  MvColorPill,
  MvColorPillSelect,
  MvProjectWorkflowStatusSelect,
  type MvColorPillOption,
  type MvProjectWorkflowStatusOption,
} from "./mv-project-workflow-status-select";
import {
  MV_PROJECT_QUICK_STEPS,
  MV_PROJECT_STAGES,
  MV_WORKFLOW_STATUS_COLORS,
  isMvStageCardKey,
  mvCompletedQuickSteps,
  mvProjectMatchesStageCard,
  mvProjectStage,
  mvProjectTypeColor,
  mvProjectTypeId,
  mvQuickStepHref,
  mvStageForStatus,
  mvStatusForStage,
  normalizeMvWorkflowStatus,
  type MvProjectQuickStepId,
  type MvStageCardKey,
} from "./mv-project-stage";
import {
  createReportDataModelSnapshot,
  normalizeReportDataModels,
  type MvReportDataModel,
} from "./mv-report-data-models";
import { applyReportDataModel } from "./mv-report-data-model-apply";
import styles from "./mv-projects-dashboard.module.css";
import { projectAssetFolderCount, projectProgressPctFromProject } from "./mv-simple-project-progress";
import { useOpenMvTaqeem } from "./mv-taqeem-modal";
import { MV_TAQEEM_STATUS_COLORS, MV_TAQEEM_STATUSES } from "./mv-taqeem-status";
import { useMvInPageNavigation } from "./mv-inpage-navigation";
import { MvProjectPresenceBadge } from "./mv-project-presence-live";
import {
  clearMvProjectsViewState,
  MV_PROJECTS_PAGE_SIZES,
  readMvProjectsViewState,
  writeMvProjectsViewState,
  type MvProjectsTaqeemFilter,
  type MvProjectsPageSize,
} from "./mv-projects-view-state";
import { downloadMergedReportFiles } from "@/lib/mv-word-template";
import { getWorkflowStatusOptions, useMvI18n, type MvT } from "./mv-i18n";
import { systemArabicFont as tajawal } from "@/lib/system-fonts";
import { useProductPermissions } from "@/hooks/use-product-permissions";

type PaginationToken = number | "ellipsis-start" | "ellipsis-end";
type ProjectStatusFilter = "all" | MvProjectWorkflowStatus;
type ContactDialogTab = "locations" | "inspectors";

function createNumberFormatter(isArabic: boolean) {
  return new Intl.NumberFormat(isArabic ? "ar-SA" : "en-US");
}

/** النسبة بلغة الواجهة (نفس نظام الأرقام): علامة النسبة في موضعها الصحيح بالعربية والإنجليزية. */
function createPercentFormatter(isArabic: boolean) {
  return new Intl.NumberFormat(isArabic ? "ar-SA" : "en-US", { style: "percent", maximumFractionDigits: 0 });
}

const normalizeWorkflowStatus = normalizeMvWorkflowStatus;

function formatDateLabel(value: string | undefined, isArabic: boolean, notAvailable: string) {
  if (!value) return notAvailable;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return notAvailable;
  return new Intl.DateTimeFormat(isArabic ? "ar-SA" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function workflowStatusLabel(
  status: MvProjectWorkflowStatusOption,
  isArabic: boolean,
) {
  return isArabic ? status.labelAr : status.labelEn;
}

function projectWorkspaceHref(projectId: string) {
  return `/machine-valuation/${projectId}/workflow/report-data`;
}

function projectRecentTimestamp(project: MvProject): number {
  const updated = Date.parse(project.updatedAt);
  if (!Number.isNaN(updated)) return updated;
  const created = Date.parse(project.createdAt);
  return Number.isNaN(created) ? 0 : created;
}

function projectCreatedTimestamp(project: MvProject): number {
  const created = Date.parse(project.createdAt);
  if (!Number.isNaN(created)) return created;
  const updated = Date.parse(project.updatedAt);
  return Number.isNaN(updated) ? 0 : updated;
}

function ProjectWorkspaceLink({
  project,
  title,
  nameClassName,
  compact,
}: {
  project: MvProject;
  title: string;
  nameClassName?: string;
  compact?: boolean;
}) {
  const projectId = project._id;
  return (
    <Link
      href={projectWorkspaceHref(projectId)}
      onClick={() => {
        try {
          writeProjectSummaryCache(
            projectId,
            { project, subProjects: [] },
            "summary",
          );
        } catch {
          // best effort seed before navigation
        }
      }}
      className={cn(
        "group inline-flex max-w-full items-center gap-2 rounded-lg text-start outline-none transition-colors",
        "text-slate-950 hover:text-cyan-700",
        "focus-visible:ring-2 focus-visible:ring-cyan-500/35 focus-visible:ring-offset-2 focus-visible:ring-offset-white",
        compact ? "py-0.5" : "py-1",
      )}
    >
      <MvProjectNameIcon name={project.name || title} />
      <span
        className={cn(
          "min-w-0 flex-1 break-words font-semibold leading-snug underline decoration-transparent decoration-2 underline-offset-4 transition group-hover:decoration-cyan-300/90",
          compact ? "text-[13px]" : "text-sm sm:text-[15px]",
          nameClassName,
        )}
      >
        {title}
      </span>
      <ChevronLeft
        className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-cyan-500"
        aria-hidden
      />
    </Link>
  );
}

const QUICK_STEP_ICONS: Record<MvProjectQuickStepId, typeof FileText> = {
  "report-data": FileText,
  "asset-images": Package,
  "asset-valuation": Calculator,
  "report-files": Paperclip,
  "final-report": FileCheck2,
};

/** أيقونات الوصول السريع لخطوات المشروع؛ الخطوة المكتملة خضراء. */
function ProjectQuickSteps({ project }: { project: MvProject }) {
  const { t } = useMvI18n();
  const done = mvCompletedQuickSteps(project);
  return (
    <div className={styles.quickSteps} role="group" aria-label={t("projects.steps.groupAria")}>
      {MV_PROJECT_QUICK_STEPS.map((step, index) => {
        const complete = done.has(step.id);
        const Icon = QUICK_STEP_ICONS[step.id];
        const label = `${index + 1}. ${t(step.labelKey)}${complete ? ` — ${t("projects.steps.done")}` : ""}`;
        return (
          <Link
            key={step.id}
            href={mvQuickStepHref(project._id, step.id)}
            onClick={() => {
              try {
                writeProjectSummaryCache(project._id, { project, subProjects: [] }, "summary");
              } catch {
                // best effort seed before navigation
              }
            }}
            className={cn(styles.quickStep, complete && styles.done)}
            title={label}
            aria-label={label}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          </Link>
        );
      })}
    </div>
  );
}

/** صف قابل للتمرير أفقياً بأسهم تظهر فقط عند وجود محتوى مخفي. */
function StageScrollRow({
  ariaLabel,
  children,
}: {
  ariaLabel: string;
  children: React.ReactNode;
}) {
  const { t, dir } = useMvI18n();
  const rowRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState<{ start: boolean; end: boolean }>({ start: false, end: false });

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const measure = () => {
      const max = el.scrollWidth - el.clientWidth;
      const offset = Math.abs(el.scrollLeft);
      const next = { start: max > 2 && offset > 2, end: max > 2 && offset < max - 2 };
      setOverflow((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
    };
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (observer) {
      observer.observe(el);
      Array.from(el.children).forEach((child) => observer.observe(child));
    }
    return () => {
      el.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, []);

  /** towardStart: نحو بداية الصف (يمين في العربية، يسار في الإنجليزية). */
  const scrollByPage = (towardStart: boolean) => {
    const el = rowRef.current;
    if (!el) return;
    const distance = Math.max(120, el.clientWidth * 0.7);
    const startSign = dir === "rtl" ? 1 : -1;
    el.scrollBy({ left: (towardStart ? startSign : -startSign) * distance, behavior: "smooth" });
  };

  const StartIcon = dir === "rtl" ? ChevronRight : ChevronLeft;
  const EndIcon = dir === "rtl" ? ChevronLeft : ChevronRight;

  return (
    <div className={styles.scrollWrap}>
      {overflow.start ? (
        <button
          type="button"
          className={cn(styles.scrollArrow, styles.scrollArrowStart)}
          aria-label={t("projects.stage.scrollPrev")}
          onClick={() => scrollByPage(true)}
        >
          <StartIcon className="h-4 w-4" strokeWidth={2.2} aria-hidden />
        </button>
      ) : null}
      <div ref={rowRef} className={styles.stageRow} role="group" aria-label={ariaLabel}>
        {children}
      </div>
      {overflow.end ? (
        <button
          type="button"
          className={cn(styles.scrollArrow, styles.scrollArrowEnd)}
          aria-label={t("projects.stage.scrollNext")}
          onClick={() => scrollByPage(false)}
        >
          <EndIcon className="h-4 w-4" strokeWidth={2.2} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

type ProjectTypeChip = { id: string; name: string; color: string };

/**
 * شارات أنواع المشاريع. ما يتسع يظهر كشارات، والباقي ينتقل إلى قائمة «المزيد».
 * يُقاس عرض كل شارة من نسخة مخفية حتى لا يقفز التخطيط.
 */
function ProjectTypeRow({
  types,
  countFor,
  value,
  onPick,
  format,
}: {
  types: ProjectTypeChip[];
  countFor: (id: string) => number;
  value: string;
  onPick: (id: string) => void;
  format: (value: number) => string;
}) {
  const { t } = useMvI18n();
  const chipsRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState(types.length);

  useLayoutEffect(() => {
    const container = chipsRef.current;
    const measurer = measureRef.current;
    if (!container || !measurer) return;
    const measure = () => {
      const widths = Array.from(measurer.children).map((child) => (child as HTMLElement).offsetWidth);
      const moreWidth = widths.pop() || 110;
      const available = container.clientWidth;
      const gap = 6;
      let total = 0;
      let fit = 0;
      for (let index = 0; index < widths.length; index += 1) {
        total += widths[index]! + (index ? gap : 0);
        if (total <= available) fit = index + 1;
        else break;
      }
      if (fit < widths.length) {
        fit = 0;
        total = moreWidth;
        for (let index = 0; index < widths.length; index += 1) {
          if (total + gap + widths[index]! <= available) {
            total += gap + widths[index]!;
            fit = index + 1;
          } else break;
        }
      }
      setVisibleCount((prev) => (prev === fit ? prev : fit));
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(container);
    return () => observer?.disconnect();
  }, [types, format, countFor]);

  if (types.length === 0) return null;

  const chip = (type: ProjectTypeChip, measuring = false) => (
    <button
      key={type.id}
      type="button"
      className={cn(styles.typeChip, value === type.id && styles.on)}
      style={{ "--c": type.color } as React.CSSProperties}
      aria-pressed={value === type.id}
      title={type.name}
      tabIndex={measuring ? -1 : undefined}
      onClick={measuring ? undefined : () => onPick(value === type.id ? "all" : type.id)}
    >
      <span>{type.name}</span>
      <b>{format(countFor(type.id))}</b>
    </button>
  );

  const visible = types.slice(0, visibleCount);
  const hidden = types.slice(visibleCount);
  const selectedHidden = hidden.find((type) => type.id === value);

  return (
    <div className={styles.typeRow} role="group" aria-label={t("projects.projectType.groupAria")}>
      <span className={styles.typeLabel}>
        <Layers3 className="h-3.5 w-3.5" aria-hidden />
        {t("projects.projectType.label")}
      </span>
      <div ref={chipsRef} className={styles.typeChips}>
        {visible.map((type) => chip(type))}
        {hidden.length ? (
          <Select value={selectedHidden ? selectedHidden.id : ""} onValueChange={(next) => onPick(next)}>
            <SelectTrigger
              className={cn(styles.typeChip, styles.typeMore, selectedHidden && styles.on)}
              style={{ "--c": selectedHidden ? selectedHidden.color : "#475569" } as React.CSSProperties}
              aria-label={t("projects.projectType.moreAria")}
            >
              <span>
                {selectedHidden ? selectedHidden.name : t("projects.projectType.more")}
                {selectedHidden ? null : <b>{format(hidden.length)}</b>}
              </span>
            </SelectTrigger>
            <SelectContent align="end">
              {hidden.map((type) => (
                <SelectItem key={type.id} value={type.id}>
                  {type.name} ({format(countFor(type.id))})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>
      <div ref={measureRef} className={styles.typeMeasure} aria-hidden>
        {types.map((type) => chip(type, true))}
        <span className={cn(styles.typeChip, styles.typeMore)}>
          <span>
            {t("projects.projectType.more")}
            <b>00</b>
          </span>
        </span>
      </div>
    </div>
  );
}

function buildPaginationTokens(currentPage: number, totalPages: number): PaginationToken[] {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  if (currentPage <= 3) {
    return [1, 2, 3, 4, "ellipsis-end", totalPages];
  }
  if (currentPage >= totalPages - 2) {
    return [1, "ellipsis-start", totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, "ellipsis-start", currentPage - 1, currentPage, currentPage + 1, "ellipsis-end", totalPages];
}

function ProjectActionsMenu({
  project,
  onOpenAssetFolders,
  onOpenLocations,
  onDownloadFinalReport,
  downloadingFinalReport,
  onDuplicate,
  duplicating,
  onDelete,
  triggerClassName,
}: {
  project: MvProject;
  onOpenAssetFolders: (project: MvProject) => void;
  onOpenLocations: (project: MvProject) => void;
  onDownloadFinalReport: (project: MvProject) => void;
  downloadingFinalReport?: boolean;
  onDuplicate: (project: MvProject) => void;
  duplicating?: boolean;
  onDelete: (projectId: string) => void;
  triggerClassName?: string;
}) {
  const { t, isArabic } = useMvI18n();
  const { can } = useProductPermissions("machine-valuation");
  const { toast } = useToast();
  const assetDownloadButtonRef = useRef<HTMLButtonElement>(null);
  const projectName = project.name || t("projects.table.project");
  const [exportingAssetsExcel, setExportingAssetsExcel] = useState(false);
  const hasAnyAction = can("project_workflow.assign") || can("asset_data.import") ||
    can("asset_media.download") || can("asset_data.access") || can("reports.download") ||
    can("projects.duplicate") || can("projects.delete");

  const handleExportAssetsExcel = async () => {
    if (exportingAssetsExcel) return;
    setExportingAssetsExcel(true);
    try {
      const { exportProjectAssetsExcel } = await import("./mv-asset-data-table-modal");
      const { count } = await exportProjectAssetsExcel({
        projectId: project._id,
        projectName,
        t,
        isArabic,
      });
      toast({
        description: t("projects.assetTable.exportSuccess", {
          count: createNumberFormatter(isArabic).format(count),
        }),
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: t("projects.assetTable.exportFailedTitle"),
        description: error instanceof Error ? error.message : t("projects.assetTable.exportUnexpected"),
      });
    } finally {
      setExportingAssetsExcel(false);
    }
  };

  if (!hasAnyAction) return null;

  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-800",
            triggerClassName,
          )}
          aria-label={t("projects.actions.menu", { name: projectName })}
        >
          <MoreHorizontal className="h-3.5 w-3.5" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 text-start">
        {can("project_workflow.assign") ? <DropdownMenuItem className="cursor-pointer gap-2 text-[13px]" onSelect={() => onOpenLocations(project)}>
          <MapPinned className="h-4 w-4 shrink-0 text-emerald-600" />
          {t("projects.actions.locationsInspectors")}
        </DropdownMenuItem> : null}
        {can("asset_data.import") ? <DropdownMenuItem className="cursor-pointer gap-2 text-[13px]" onSelect={() => onOpenAssetFolders(project)}>
          <FolderPlus className="h-4 w-4 shrink-0 text-[#378ADD]" />
          {t("projects.actions.createAssetFolders")}
        </DropdownMenuItem> : null}
        <DropdownMenuSeparator />
        {can("asset_media.download") ? <DropdownMenuItem
          className="cursor-pointer gap-2 text-[13px]"
          onSelect={() => assetDownloadButtonRef.current?.click()}
        >
          <FileDown className="h-4 w-4 shrink-0 text-emerald-700" />
          {t("projects.actions.downloadAssetImages")}
        </DropdownMenuItem> : null}
        {can("asset_data.access") ? <DropdownMenuItem
          className="cursor-pointer gap-2 text-[13px] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={exportingAssetsExcel}
          onSelect={() => void handleExportAssetsExcel()}
        >
          {exportingAssetsExcel ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-teal-700" />
          ) : (
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-teal-700" />
          )}
          {t("projects.actions.exportAssetsExcel")}
        </DropdownMenuItem> : null}
        {can("reports.download") ? <DropdownMenuItem
          className="cursor-pointer gap-2 text-[13px] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={downloadingFinalReport}
          onSelect={() => onDownloadFinalReport(project)}
        >
          {downloadingFinalReport ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#0C447C]" />
          ) : (
            <FileDown className="h-4 w-4 shrink-0 text-[#0C447C]" />
          )}
          {t("projects.actions.downloadFinalReport")}
        </DropdownMenuItem> : null}
        {can("projects.duplicate") ? <DropdownMenuItem
          className="cursor-pointer gap-2 text-[13px] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={duplicating}
          onSelect={() => onDuplicate(project)}
        >
          {duplicating ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-700" />
          ) : (
            <Copy className="h-4 w-4 shrink-0 text-sky-700" />
          )}
          {t("projects.actions.duplicateProject")}
        </DropdownMenuItem> : null}
        {can("projects.delete") ? <DropdownMenuItem
          className="cursor-pointer gap-2 text-[13px] text-red-600 focus:text-red-600"
          onSelect={() => onDelete(project._id)}
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          {t("projects.actions.deleteProject")}
        </DropdownMenuItem> : null}
      </DropdownMenuContent>
    </DropdownMenu>
    {can("asset_media.download") ? <MvAssetImagesDownloadButton
      projectId={project._id}
      buttonRef={assetDownloadButtonRef}
      className="hidden"
    >
      <span>{t("projects.actions.downloadAssetImages")}</span>
    </MvAssetImagesDownloadButton> : null}
    </>
  );
}

function ProjectsPagination({
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
}: {
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const { t, isArabic } = useMvI18n();
  const numberFormatter = useMemo(() => createNumberFormatter(isArabic), [isArabic]);

  if (totalItems === 0) return null;

  const start = (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalItems);
  const tokens = buildPaginationTokens(currentPage, totalPages);

  return (
    <div className="flex min-h-10 flex-col border-t border-slate-200 bg-white sm:flex-row sm:items-stretch sm:justify-between">
      <div className="flex items-center gap-2 px-3">
        <p className="text-[11px] tabular-nums text-slate-500">
          {numberFormatter.format(start)}–{numberFormatter.format(end)} / {numberFormatter.format(totalItems)}
        </p>
        <div className="flex items-center gap-1.5">
          <Select value={String(pageSize)} onValueChange={(value) => onPageSizeChange(Number(value))}>
            <SelectTrigger className="h-8 w-[92px] rounded-lg border-slate-200 bg-slate-50 text-[11px] shadow-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MV_PROJECTS_PAGE_SIZES.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {t("projects.pagination.perPage", { size: numberFormatter.format(size) })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-stretch justify-end">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 1}
          className="inline-flex h-10 w-10 items-center justify-center border-s border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={t("projects.pagination.prev")}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>

        {tokens.map((token, index) =>
          typeof token === "number" ? (
            <button
              key={`${token}-${index}`}
              type="button"
              onClick={() => onPageChange(token)}
              className={cn(
                "inline-flex h-10 min-w-10 items-center justify-center border-s border-slate-200 px-2 text-[11px] font-semibold transition",
                token === currentPage
                  ? "bg-slate-950 text-white"
                  : "bg-white text-slate-600 hover:bg-slate-100",
              )}
            >
              {numberFormatter.format(token)}
            </button>
          ) : (
            <span
              key={`${token}-${index}`}
              className="inline-flex h-10 min-w-6 items-center justify-center border-s border-slate-200 px-0.5 text-[11px] text-slate-400"
            >
              …
            </span>
          ),
        )}

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          className="inline-flex h-10 w-10 items-center justify-center border-s border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={t("projects.pagination.next")}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function ProjectMetricGrid({
  items,
}: {
  items: { hint: string; value: string; icon: React.ReactNode }[];
}) {
  return (
    <div className="flex min-w-0 flex-1 items-stretch overflow-x-auto">
      {items.map((item, index) => (
        <div
          key={item.hint}
          className={cn(
            "flex min-w-[8.5rem] items-center gap-2 px-3 text-white",
            index > 0 && "border-s border-white/10",
          )}
        >
          <span className="shrink-0 text-cyan-200 [&>svg]:h-3.5 [&>svg]:w-3.5">{item.icon}</span>
          <span className="text-[18px] font-black leading-none tabular-nums">{item.value}</span>
          <span className="truncate text-[11px] font-bold text-slate-300">{item.hint}</span>
        </div>
      ))}
    </div>
  );
}

type CompanyOptionRow = { id: string; name: string };
type ProjectInspectorOption = {
  id: string;
  username: string;
  displayName?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  region?: string | null;
  serviceCities?: string[];
  lastLoginAt?: string | null;
  isPhoneVerified?: boolean;
};

function inspectorOptionLabel(inspector: ProjectInspectorOption, fallback: string): string {
  return inspector.displayName || inspector.phone || inspector.username || inspector.email || fallback;
}

function normalizeInspectorSelection(value: readonly string[], inspectors: readonly ProjectInspectorOption[]): string[] {
  const allowed = new Set(inspectors.map((inspector) => inspector.id));
  return Array.from(new Set(value.filter((id) => allowed.has(id))));
}

function inspectorSelectionSummary(
  value: readonly string[],
  inspectors: readonly ProjectInspectorOption[],
  t: MvT,
): string {
  const normalized = normalizeInspectorSelection(value, inspectors);
  const fallbackName = t("projects.inspector.fallbackName");
  if (normalized.length === 0) return t("projects.inspector.select");
  if (normalized.length === 1) {
    const inspector = inspectors.find((item) => item.id === normalized[0]);
    return inspector ? inspectorOptionLabel(inspector, fallbackName) : t("projects.inspector.oneSelected");
  }
  return t("projects.inspector.countSelected", { count: String(normalized.length) });
}

function MultiSelectOptionCheck({ checked }: { checked: boolean }) {
  return (
    <span
      className={cn(
        "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
        checked ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 bg-white text-transparent",
      )}
      aria-hidden
    >
      <Check className="h-3 w-3" />
    </span>
  );
}

function normalizeAssignmentLocationIds(value: readonly string[]): string[] {
  if (value.includes(MV_ALL_LOCATIONS_VALUE)) return [];
  return Array.from(new Set(value.filter(Boolean))).sort();
}

function inspectionAssignmentKey(inspectorUserId: string, locationIds: readonly string[]): string {
  const normalizedLocations = normalizeAssignmentLocationIds(locationIds);
  return `${inspectorUserId}:${normalizedLocations.length > 0 ? normalizedLocations.join("|") : "all"}`;
}

function systemInspectorCoverageCities(inspector: ProjectInspectorOption): string[] {
  const fromServiceCities = Array.isArray(inspector.serviceCities)
    ? inspector.serviceCities
        .map((item) => item?.trim())
        .filter((item): item is string => Boolean(item))
    : [];
  const fallback = [inspector.region, inspector.city]
    .map((item) => item?.trim())
    .filter((item): item is string => Boolean(item));
  return Array.from(new Set(fromServiceCities.length > 0 ? fromServiceCities : fallback));
}

function systemInspectorLocationLabel(inspector: ProjectInspectorOption, isArabic: boolean, t: MvT): string {
  const cities = systemInspectorCoverageCities(inspector);
  return cities.length > 0 ? cities.join(isArabic ? "، " : ", ") : t("projects.inspector.freelance.noCities");
}

function systemInspectorLastLoginLabel(
  value: string | null | undefined,
  isArabic: boolean,
  t: MvT,
): string {
  if (!value) return t("projects.inspector.freelance.neverLoggedIn");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t("projects.inspector.freelance.unavailable");
  return new Intl.DateTimeFormat(isArabic ? "ar-SA" : "en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function systemInspectorIsRecentlyActive(value: string | null | undefined): boolean {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  return Date.now() - date.getTime() <= 15 * 60 * 1000;
}

function systemInspectorSearchText(inspector: ProjectInspectorOption): string {
  return [
    inspector.displayName,
    inspector.username,
    inspector.email,
    inspector.phone,
    inspector.city,
    inspector.region,
    ...(inspector.serviceCities ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function ProjectInspectorMultiSelect({
  inspectors,
  value,
  onChange,
  disabled,
  loading,
}: {
  inspectors: ProjectInspectorOption[];
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const { t } = useMvI18n();
  const normalized = normalizeInspectorSelection(value, inspectors);
  const allSelected = inspectors.length > 0 && normalized.length === inspectors.length;
  const fallbackName = t("projects.inspector.fallbackName");

  const toggleInspector = (id: string, checked: boolean) => {
    if (checked) {
      onChange(normalizeInspectorSelection([...normalized, id], inspectors));
      return;
    }
    onChange(normalizeInspectorSelection(normalized.filter((item) => item !== id), inspectors));
  };

  const toggleAll = (checked: boolean) => {
    onChange(checked ? inspectors.map((inspector) => inspector.id) : []);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className="h-10 min-w-[190px] justify-between gap-2 rounded-lg border-slate-200 bg-white px-3 text-[12px] font-bold text-slate-700 shadow-none hover:bg-slate-50"
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
            <span className="truncate">
              {loading ? t("projects.inspector.loading") : inspectorSelectionSummary(normalized, inspectors, t)}
            </span>
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="z-[980] w-72 text-start">
        <DropdownMenuLabel className="px-2 py-1.5 text-[12px] text-slate-500">{t("projects.inspector.label")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {inspectors.length > 0 ? (
          <DropdownMenuItem
            onSelect={(event) => {
              event.preventDefault();
              toggleAll(!allSelected);
            }}
            className="cursor-pointer gap-2 text-[12px] font-bold"
          >
            <MultiSelectOptionCheck checked={allSelected} />
            <span className="truncate">{t("projects.inspector.all")}</span>
          </DropdownMenuItem>
        ) : (
          <div className="px-2 py-2 text-[12px] font-semibold text-slate-400">
            {t("projects.inspector.noneWithRole")}
          </div>
        )}
        {inspectors.length > 0 ? <DropdownMenuSeparator /> : null}
        {inspectors.map((inspector) => {
          const checked = normalized.includes(inspector.id);
          return (
            <DropdownMenuItem
              key={inspector.id}
              onSelect={(event) => {
                event.preventDefault();
                toggleInspector(inspector.id, !checked);
              }}
              className="cursor-pointer gap-2 text-[12px]"
            >
              <MultiSelectOptionCheck checked={checked} />
              <span className="truncate" dir="auto">{inspectorOptionLabel(inspector, fallbackName)}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SystemInspectorSearchDialog({
  open,
  onOpenChange,
  projectId,
  onSelect,
  isSelected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: string;
  onSelect: (inspector: ProjectInspectorOption) => void;
  isSelected: (inspector: ProjectInspectorOption) => boolean;
}) {
  const { t, isArabic, dir } = useMvI18n();
  const numberFormatter = useMemo(() => createNumberFormatter(isArabic), [isArabic]);
  const fallbackName = t("projects.inspector.fallbackName");
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [cityFilter, setCityFilter] = useState("all");
  const [inspectors, setInspectors] = useState<ProjectInspectorOption[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !projectId) return;
    let cancelled = false;
    void (async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await fetch(`/api/mv/projects/${projectId}/system-inspectors`, {
          credentials: "include",
        });
        if (!response.ok) throw new Error();
        const data = (await response.json().catch(() => null)) as {
          inspectors?: ProjectInspectorOption[];
        } | null;
        if (!cancelled) setInspectors(data?.inspectors ?? []);
      } catch {
        if (!cancelled) {
          setInspectors([]);
          setError(t("errors.inspectors.systemLoadFailed"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, projectId, t]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setCityFilter("all");
      setError(null);
    }
  }, [open]);

  const cityOptions = useMemo(() => {
    const names = inspectors
      .flatMap((inspector) => systemInspectorCoverageCities(inspector))
      .filter(Boolean);
    return Array.from(new Set(names)).sort((a, b) => a.localeCompare(b, isArabic ? "ar" : "en"));
  }, [inspectors, isArabic]);

  const filteredInspectors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inspectors.filter((inspector) => {
      const coverageCities = systemInspectorCoverageCities(inspector);
      const cityMatches = cityFilter === "all" || coverageCities.includes(cityFilter);
      const queryMatches = !q || systemInspectorSearchText(inspector).includes(q);
      return cityMatches && queryMatches;
    });
  }, [inspectors, query, cityFilter]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <MvDialogContent
        className="flex max-h-[86vh] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden border-slate-200 p-0 shadow-2xl sm:max-w-5xl"
        dir={dir}
      >
        <DialogHeader className="shrink-0 border-b border-slate-100 bg-white px-4 py-3 pe-14 text-start">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <UserPlus className="h-4 w-4" />
            </span>
            <DialogTitle className="truncate text-[15px] font-bold text-slate-900">
              {t("projects.inspector.freelance.title")}
            </DialogTitle>
          </div>
        </DialogHeader>

        <div className="grid shrink-0 gap-2 border-b border-slate-100 bg-slate-50 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_180px]">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("projects.inspector.freelance.searchPlaceholder")}
              className="h-10 rounded-lg border-slate-200 bg-white ps-9 text-start text-[12px] font-semibold"
            />
          </div>
          <Select
            value={cityFilter}
            onValueChange={setCityFilter}
            disabled={cityOptions.length === 0}
          >
            <SelectTrigger className="h-10 rounded-lg border-slate-200 bg-white text-[12px] font-bold">
              <SelectValue placeholder={t("projects.inspector.freelance.allCities")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("projects.inspector.freelance.allCities")}</SelectItem>
              {cityOptions.map((city) => (
                <SelectItem key={city} value={city}>
                  {city}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-white">
          {loading ? (
            <div className="flex min-h-[220px] items-center justify-center text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : error ? (
            <div className="px-4 py-8 text-center text-[13px] font-semibold text-red-600">{error}</div>
          ) : filteredInspectors.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] font-semibold text-slate-400">
              {t("projects.inspector.freelance.noResults")}
            </div>
          ) : (
            <table className="min-w-[900px] w-full text-start text-[12px]">
              <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] font-black text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="px-3 py-2 text-start">{t("projects.inspector.freelance.colName")}</th>
                  <th className="px-3 py-2 text-start">{t("projects.inspector.freelance.colPhone")}</th>
                  <th className="px-3 py-2 text-start">{t("projects.inspector.freelance.colCities")}</th>
                  <th className="px-3 py-2 text-center">{t("projects.inspector.freelance.colTasks")}</th>
                  <th className="px-3 py-2 text-center">{t("projects.inspector.freelance.colInProgress")}</th>
                  <th className="px-3 py-2 text-center">{t("projects.inspector.freelance.colRating")}</th>
                  <th className="px-3 py-2 text-start">{t("projects.inspector.freelance.colStatus")}</th>
                  <th className="px-3 py-2 text-center">{t("projects.inspector.freelance.colSelect")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredInspectors.map((inspector) => {
                  const selected = isSelected(inspector);
                  const active = systemInspectorIsRecentlyActive(inspector.lastLoginAt);
                  return (
                    <tr key={inspector.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <p className="max-w-[220px] truncate text-[12px] font-black text-slate-900" dir="auto">
                          {inspectorOptionLabel(inspector, fallbackName)}
                        </p>
                        <p className="mt-0.5 max-w-[220px] truncate text-[11px] font-semibold text-slate-500" dir="auto">
                          {inspector.username}
                        </p>
                      </td>
                      <td className="px-3 py-2 font-bold tabular-nums text-sky-700" dir="ltr">
                        {inspector.phone || inspector.username || "-"}
                      </td>
                      <td className="px-3 py-2">
                        <p className="max-w-[240px] whitespace-normal break-words text-[11px] font-bold leading-5 text-slate-600" dir="auto">
                          {systemInspectorLocationLabel(inspector, isArabic, t)}
                        </p>
                      </td>
                      <td className="px-3 py-2 text-center font-bold text-slate-400">-</td>
                      <td className="px-3 py-2 text-center font-bold text-slate-400">-</td>
                      <td className="px-3 py-2 text-center font-bold text-slate-400">-</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-black",
                              active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500",
                            )}
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                active ? "bg-emerald-500" : "bg-slate-400",
                              )}
                            />
                            {active ? t("projects.inspector.freelance.active") : t("projects.inspector.freelance.inactive")}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">
                            {systemInspectorLastLoginLabel(inspector.lastLoginAt, isArabic, t)}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 rounded-lg bg-[#2f70b7] px-4 text-[11px] font-black text-white hover:bg-[#245d9d] disabled:bg-slate-200 disabled:text-slate-500"
                          disabled={selected}
                          onClick={() => onSelect(inspector)}
                        >
                          {selected ? t("projects.inspector.freelance.added") : t("projects.inspector.freelance.colSelect")}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="shrink-0 border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-500">
          {t("projects.inspector.freelance.count", { count: numberFormatter.format(filteredInspectors.length) })}
        </div>
      </MvDialogContent>
    </Dialog>
  );
}

function MvInspectorAssignmentsPanel({
  active,
  project,
  onSaved,
}: {
  active: boolean;
  project: MvProject | null;
  onSaved: (project: MvProject) => void;
}) {
  const { t } = useMvI18n();
  const { toast } = useToast();
  const fallbackName = t("projects.inspector.fallbackName");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inspectors, setInspectors] = useState<ProjectInspectorOption[]>([]);
  const [draftAssignments, setDraftAssignments] = useState<MvInspectionAssignment[]>([]);
  const [selectedInspectorIds, setSelectedInspectorIds] = useState<string[]>([]);
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([MV_ALL_LOCATIONS_VALUE]);
  const [projectSnapshot, setProjectSnapshot] = useState<MvProject | null>(project);
  const [systemInspectorSearchOpen, setSystemInspectorSearchOpen] = useState(false);
  const projectId = project?._id;

  // Latest sites (they are autosaved in the other tab) without touching the
  // inspector choices being edited here.
  useEffect(() => {
    if (project) setProjectSnapshot(project);
  }, [project]);

  const projectForDrafts = useRef(project);
  projectForDrafts.current = project;
  useEffect(() => {
    const current = projectForDrafts.current;
    if (!active || !current) return;
    setDraftAssignments(current.inspectionAssignments ?? []);
    setSelectedInspectorIds([]);
    setSelectedLocationIds([MV_ALL_LOCATIONS_VALUE]);
  }, [active, project?._id]);

  useEffect(() => {
    if (!active || !projectId) return;
    let cancelled = false;
    void (async () => {
      try {
        setLoading(true);
        const [projectRes, inspectorsRes] = await Promise.all([
          fetch(`/api/mv/projects/${projectId}?picAssetMode=summary`, { credentials: "include" }),
          fetch(`/api/mv/projects/${projectId}/inspectors`, { credentials: "include" }),
        ]);
        if (cancelled) return;
        if (projectRes.ok) {
          const data = (await projectRes.json().catch(() => null)) as { project?: MvProject } | null;
          if (data?.project) {
            setProjectSnapshot(data.project);
            setDraftAssignments(data.project.inspectionAssignments ?? []);
            onSaved(data.project);
          }
        }
        if (inspectorsRes.ok) {
          const data = (await inspectorsRes.json().catch(() => null)) as { inspectors?: ProjectInspectorOption[] } | null;
          setInspectors(data?.inspectors ?? []);
        } else {
          setInspectors([]);
        }
      } catch {
        if (!cancelled) {
          setInspectors([]);
          toast({ variant: "destructive", description: t("errors.inspectors.loadFailed") });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [active, projectId, onSaved, toast, t]);

  const locations = projectSnapshot?.locations ?? [];
  const selectedInspectors = inspectors.filter((item) => selectedInspectorIds.includes(item.id));
  const currentAssignmentLocationIds = useMemo(
    () => normalizeAssignmentLocationIds(selectedLocationIds),
    [selectedLocationIds],
  );
  const draftAssignmentKeys = useMemo(
    () =>
      new Set(
        draftAssignments.map((assignment) =>
          inspectionAssignmentKey(assignment.inspectorUserId, assignment.locationIds ?? []),
        ),
      ),
    [draftAssignments],
  );

  const addInspectorsToDraft = (nextInspectors: ProjectInspectorOption[]) => {
    if (nextInspectors.length === 0) return;
    const locationIds = currentAssignmentLocationIds;
    const addedKeys = new Set(
      nextInspectors.map((inspector) => inspectionAssignmentKey(inspector.id, locationIds)),
    );
    const now = new Date().toISOString();
    setDraftAssignments((prev) => [
      ...prev.filter((assignment) => {
        const existingKey = inspectionAssignmentKey(assignment.inspectorUserId, assignment.locationIds ?? []);
        return !addedKeys.has(existingKey);
      }),
      ...nextInspectors.map((inspector, index) => ({
        id: `${inspector.id}-${locationIds.join("-") || "all"}-${Date.now()}-${index}`,
        inspectorUserId: inspector.id,
        inspectorName: inspectorOptionLabel(inspector, fallbackName),
        ...(locationIds.length > 0 ? { locationIds } : {}),
        createdAt: now,
        updatedAt: now,
      })),
    ]);
  };

  const addAssignment = () => {
    addInspectorsToDraft(selectedInspectors);
  };

  const selectSystemInspector = (inspector: ProjectInspectorOption) => {
    addInspectorsToDraft([inspector]);
    setSystemInspectorSearchOpen(false);
  };

  const saveAssignments = async () => {
    if (!projectSnapshot?._id) return;
    try {
      setSaving(true);
      const response = await fetch(`/api/mv/projects/${projectSnapshot._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ inspectionAssignments: draftAssignments }),
      });
      if (!response.ok) throw new Error();
      const data = (await response.json().catch(() => null)) as { project?: MvProject } | null;
      if (data?.project) {
        onSaved(data.project);
        setProjectSnapshot(data.project);
        setDraftAssignments(data.project.inspectionAssignments ?? []);
      }
      toast({ description: t("projects.inspector.save") });
    } catch {
      toast({ variant: "destructive", description: t("errors.inspectors.saveFailed") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <div className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="grid gap-2 sm:grid-cols-2">
            <ProjectInspectorMultiSelect
              inspectors={inspectors}
              value={selectedInspectorIds}
              onChange={setSelectedInspectorIds}
              disabled={loading}
              loading={loading}
            />
            <MvLocationMultiSelect
              locations={locations}
              value={selectedLocationIds}
              onChange={setSelectedLocationIds}
              disabled={loading}
              className="h-10"
              label={t("projects.inspector.scopeLabel")}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-lg border-slate-200 bg-white px-4 text-[12px] font-bold text-slate-700 shadow-none hover:bg-slate-50"
            onClick={() => setSystemInspectorSearchOpen(true)}
            disabled={loading || !projectSnapshot?._id}
          >
            <Search className="h-3.5 w-3.5" />
            {t("projects.inspector.search")}
          </Button>
          <Button
            type="button"
            className="h-10 rounded-lg bg-slate-950 px-4 text-[12px] font-bold text-white hover:bg-slate-800"
            onClick={addAssignment}
            disabled={selectedInspectors.length === 0 || loading}
          >
            {t("projects.inspector.add")}
          </Button>
        </div>

        <div className="mt-3 space-y-2">
          {draftAssignments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-5 text-center text-[13px] font-semibold text-slate-400">
              {t("projects.inspector.noAssignments")}
            </div>
          ) : (
            draftAssignments.map((assignment) => (
              <div
                key={assignment.id}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-black text-slate-900">{assignment.inspectorName}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                    {mvLocationSelectionSummary(
                      assignment.locationIds?.length ? assignment.locationIds : [MV_ALL_LOCATIONS_VALUE],
                      locations,
                      t,
                    )}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 self-start rounded-lg px-2 text-[11px] font-bold text-red-600 hover:bg-red-50 hover:text-red-700 sm:self-auto"
                  onClick={() => setDraftAssignments((prev) => prev.filter((item) => item.id !== assignment.id))}
                >
                  {t("projects.inspector.delete")}
                </Button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-slate-50/80 px-3 py-2">
        <Button
          type="button"
          className="h-10 min-w-[120px] rounded-xl bg-slate-950 px-5 text-white hover:bg-slate-800"
          onClick={() => void saveAssignments()}
          disabled={saving}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : t("projects.inspector.save")}
        </Button>
      </div>
    </div>
    <SystemInspectorSearchDialog
      open={systemInspectorSearchOpen}
      onOpenChange={setSystemInspectorSearchOpen}
      projectId={projectSnapshot?._id}
      onSelect={selectSystemInspector}
      isSelected={(inspector) =>
        draftAssignmentKeys.has(inspectionAssignmentKey(inspector.id, currentAssignmentLocationIds))
      }
    />
    </>
  );
}

const MV_PROJECTS_SESSION_CACHE_KEY = "mv:projects:list:v2";
const MV_PROJECTS_SESSION_CACHE_TTL_MS = 5 * 60_000;

function readMvProjectsSessionCache(): MvProject[] | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(MV_PROJECTS_SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; rows?: MvProject[] };
    if (!parsed?.at || Date.now() - parsed.at > MV_PROJECTS_SESSION_CACHE_TTL_MS) return null;
    return Array.isArray(parsed.rows) ? parsed.rows : null;
  } catch {
    return null;
  }
}

function writeMvProjectsSessionCache(rows: MvProject[]) {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(
      MV_PROJECTS_SESSION_CACHE_KEY,
      JSON.stringify({ at: Date.now(), rows }),
    );
  } catch {
    /* quota */
  }
}

function clearMvProjectsSessionCache() {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(MV_PROJECTS_SESSION_CACHE_KEY);
    clearMvProjectsViewState();
  } catch {
    /* ignore */
  }
}

export default function MvProjectsDashboard() {
  const { t, isArabic, dir } = useMvI18n();
  const numberFormatter = useMemo(() => createNumberFormatter(isArabic), [isArabic]);
  const notAvailable = t("common.notAvailable");
  const percentFormatter = useMemo(() => createPercentFormatter(isArabic), [isArabic]);
  const { navigate } = useMvInPageNavigation();
  const { toast } = useToast();
  const { user, csrfToken, loading: authLoading } = useAuthTracking();
  const { can } = useProductPermissions("machine-valuation");
  const duplicateBusy = useMvBusyPercent();
  const [initialViewState] = useState(readMvProjectsViewState);
  const [projects, setProjects] = useState<MvProject[]>(() => readMvProjectsSessionCache() ?? []);
  const [loading, setLoading] = useState(() => readMvProjectsSessionCache() == null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshingList, setRefreshingList] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  /** يمنع إنشاء مشروعين بضغطتين سريعتين قبل أن تتحدث الحالة. */
  const creatingRef = useRef(false);
  /** مفتاح عدم التكرار لنفس بيانات الإنشاء: «حاول مرة أخرى» بعد انتهاء المهلة لا ينشئ مشروعًا ثانيًا. */
  const createKeyRef = useRef<{ key: string; sig: string } | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [companyOptions, setCompanyOptions] = useState<CompanyOptionRow[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [projectQuery, setProjectQuery] = useState(initialViewState.projectQuery);
  const [statusFilter, setStatusFilter] = useState<ProjectStatusFilter>(initialViewState.statusFilter);
  const [sortRecentlyWorked, setSortRecentlyWorked] = useState(initialViewState.sortRecentlyWorked);
  const [stageCard, setStageCard] = useState<MvStageCardKey | null>(() =>
    isMvStageCardKey(initialViewState.stageCard) ? initialViewState.stageCard : null,
  );
  const [projectTypeFilter, setProjectTypeFilter] = useState(initialViewState.projectType);
  const openTaqeem = useOpenMvTaqeem();
  const [taqeemFilter, setTaqeemFilter] = useState<MvProjectsTaqeemFilter>(initialViewState.taqeemFilter);
  const [reportDataModels, setReportDataModels] = useState<MvReportDataModel[]>([]);
  /** نماذج بيانات التقرير وصلت (أو تعذّر جلبها فبقي النموذج الافتراضي) — يلزم لاختيار نموذج المشروع الجديد. */
  const [reportDataModelsLoaded, setReportDataModelsLoaded] = useState(false);
  const [currentPage, setCurrentPage] = useState(initialViewState.currentPage);
  const [pageSize, setPageSize] = useState<MvProjectsPageSize>(initialViewState.pageSize);
  const [contactDataOpen, setContactDataOpen] = useState(false);
  const [contactDataProject, setContactDataProject] = useState<MvProject | null>(null);
  const [contactDialogTab, setContactDialogTab] = useState<ContactDialogTab>("locations");
  /** The sites editor mounts once the latest copy of the project is loaded. */
  const [contactDataReady, setContactDataReady] = useState(false);
  const [contactEditorSession, setContactEditorSession] = useState(0);
  const [sitesEditorState, setSitesEditorState] = useState<MvProjectSitesEditorState>({
    status: "saved",
    pendingUploads: 0,
    failedUploads: 0,
  });
  const sitesEditorRef = useRef<MvProjectSitesEditorHandle | null>(null);
  const contactProjectRef = useRef<MvProject | null>(null);
  const contactOpenTokenRef = useRef(0);
  const [savingContactData, setSavingContactData] = useState(false);
  /** لتصيير قوائم المنطقة/المدينة داخل طبقة الحوار وليس خلف الغلافة التي تعطل النقرات */
  const [inspectionPickersPortalHost, setInspectionPickersPortalHost] = useState<HTMLElement | null>(null);
  const bindInspectionPickersPortalHost = useCallback((node: HTMLElement | null) => {
    setInspectionPickersPortalHost((prev) => (prev === node ? prev : node));
  }, []);
  const [createdFlowProject, setCreatedFlowProject] = useState<MvProject | null>(null);
  const [assetFoldersOpen, setAssetFoldersOpen] = useState(false);
  const [assetFoldersProject, setAssetFoldersProject] = useState<MvProject | null>(null);
  const [downloadingFinalReportId, setDownloadingFinalReportId] = useState<string | null>(null);
  const [duplicatingProjectId, setDuplicatingProjectId] = useState<string | null>(null);
  const [workflowStatusOptions, setWorkflowStatusOptions] = useState<MvProjectWorkflowStatusOption[]>(
    getWorkflowStatusOptions(),
  );
  /** عدد التعديلات السريعة الجارية؛ التحديث الحي يتوقف ما دام فيه حفظ شغال. */
  const [workflowStatusSavingCount, setWorkflowStatusSavingCount] = useState(0);
  /** طابور لكل مشروع: تعديلات نفس المشروع تُرسل بالترتيب، والمشاريع المختلفة تُحفظ معًا. */
  const workflowStatusQueuesRef = useRef(new Map<string, Promise<unknown>>());
  contactProjectRef.current = contactDataProject;

  /**
   * القائمة مُصفّاة من الخادم حسب شركة الجلسة؛ لا نعيد تصفية حسب `companyId` هنا
   * حتى لا نُخفي مشاريع صالحة إن كان الحقل ناقصاً في JSON أو بسبب بيانات قديمة.
   */
  const visibleProjects = useMemo(() => {
    if (!user) return [];
    return projects;
  }, [projects, user]);

  const canCreateMvProject = can("projects.create") && (() => {
    if (!user) return false;
    return user.role === "super_admin" || Boolean(user.companyId?.trim());
  })();

  const needsCompanyMembership = (() => {
    if (!user) return false;
    return user.role !== "super_admin" && !user.companyId?.trim();
  })();

  const fetchProjects = useCallback(async (options?: { forceRefresh?: boolean }) => {
    const forceRefresh = options?.forceRefresh === true;
    const cachedRows = readMvProjectsSessionCache();
    const hasStaleList = projects.length > 0 || (cachedRows?.length ?? 0) > 0;

    try {
      if (!hasStaleList) {
        setLoading(true);
      } else {
        setRefreshingList(true);
      }
      setLoadError(null);
      const rows = await mvFetchJson<MvProject[]>(
        "/api/mv/projects",
        {},
        {
          cacheKey: "projects:list",
          cacheTtlMs: 60_000,
          forceRefresh,
          trackLoading: false,
          timeoutMs: 45_000,
          retries: 2,
        },
      );
      const list = Array.isArray(rows) ? rows : [];
      setProjects(list);
      writeMvProjectsSessionCache(list);
    } catch (error) {
      if (error instanceof MvApiError && error.status === 401) {
        setProjects([]);
        clearMvProjectsSessionCache();
        toast({
          variant: "destructive",
          description: t("errors.projects.authRequired"),
        });
        return;
      }
      if (error instanceof MvApiError && error.status === 403) {
        if (!hasStaleList) setProjects([]);
        return;
      }
      const message = mvErrorMessage(error, t("errors.projects.loadList"));
      if (!hasStaleList) {
        setProjects([]);
        setLoadError(message);
      }
    } finally {
      setLoading(false);
      setRefreshingList(false);
    }
  }, [projects.length, toast, t]);

  /**
   * القائمة حيّة عبر Socket.IO: أي كتابة على مشاريع الشركة (إنشاء، حذف، استعادة، الحالة،
   * المرحلة، النوع، الاسم، المجلدات، الأصول) أو صور/أصول تطبيق المعاينة (`assets`) تعيد
   * جلبها بصمت، من أي متصفح أو مستخدم. التبويب نفسه يُحدَّث أيضًا لأن أعمالًا تجري في
   * الخلفية (الرفع المستمر بعد مغادرة المشروع) تغيّر الأعداد والتقدّم. لا تتداخل
   * الطلبات، وتُجمع موجات التغييرات (رفع صور كثيرة) بحد أدنى بين جلبين، وتُؤجَّل أثناء
   * حفظ تعديل سريع من الجدول حتى لا يعيد جلبٌ قديم القيمة السابقة.
   */
  useMvLiveRefresh(
    undefined,
    () => (user && !authLoading ? fetchProjects({ forceRefresh: true }) : undefined),
    {
      includeSelf: true,
      minIntervalMs: 1500,
      paused: workflowStatusSavingCount > 0,
      enabled: Boolean(user) && !authLoading,
    },
  );

  /** بعد انتهاء تحميل الجلسة (أو تغيّر المستخدم/الشركة) نعيد الجلب حتى تُطبَّق فلترة الخادم بالكوكيز الصحيحة. */
  useEffect(() => {
    if (authLoading) return;
    void fetchProjects();
  }, [authLoading, fetchProjects, user?.id, user?.companyId, user?.role]);

  useEffect(() => {
    if (user?.role !== "super_admin" || !csrfToken) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(toApiUrl("/api/admin/companies"), {
          credentials: "include",
          headers: { "x-csrf-token": csrfToken },
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { companies?: CompanyOptionRow[] };
        const rows = data.companies ?? [];
        if (cancelled) return;
        setCompanyOptions(rows.map((c) => ({ id: c.id, name: c.name })));
        setSelectedCompanyId((prev) => prev || rows[0]?.id || "");
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.role, csrfToken]);

  useEffect(() => {
    writeMvProjectsViewState({
      currentPage,
      pageSize,
      projectQuery,
      statusFilter,
      sortRecentlyWorked,
      stageCard,
      projectType: projectTypeFilter,
      taqeemFilter,
    });
  }, [currentPage, pageSize, projectQuery, sortRecentlyWorked, statusFilter, stageCard, projectTypeFilter, taqeemFilter]);

  // المناطق والمدن تُحمَّل عند الحاجة فقط (نافذة بيانات المشروع/المواقع)، لا مع فتح اللوحة.

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const rows = await mvFetchJson<MvProjectWorkflowStatusOption[]>(
          "/api/mv/project-workflow-statuses",
          {},
          { cacheKey: "project-workflow-statuses", cacheTtlMs: 60_000 },
        );
        if (cancelled) return;
        // خادم أقدم يعيد الحالات الثلاث القديمة؛ نُبقي القائمة المحلية الجديدة حينها.
        if (Array.isArray(rows) && rows.some((row) => row?.value === "in_progress")) {
          setWorkflowStatusOptions(rows);
        }
      } catch {
        /* keep fallback */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * أنواع المشاريع = نماذج بيانات التقرير الخاصة بالشركة (نفس مصدر صفحة بيانات التقرير وبنفس مفتاح
   * التخزين المؤقت): جلبها عند فتح «مشروع جديد» وعند الإنشاء يجعل صفحة بيانات التقرير تفتح فورًا بلا تحميل.
   */
  const loadReportDataModels = useCallback(
    () =>
      loadMvCompanyReportDefaults<{ reportDefaults?: { reportDataModels?: unknown } }>()
        .then((data) => normalizeReportDataModels(data?.reportDefaults?.reportDataModels)),
    [],
  );
  // فتح اللوحة: أسماء الأنواع فقط (لا إعدادات التقرير الكاملة وتواقيعها). الكاملة عند فتح «مشروع جديد».
  useEffect(() => {
    let cancelled = false;
    loadMvReportDataModelsOnly<{ reportDefaults?: { reportDataModels?: unknown } }>()
      .then((data) => normalizeReportDataModels(data?.reportDefaults?.reportDataModels))
      .then((models) => {
        if (!cancelled) setReportDataModels(models);
      })
      .catch(() => {
        if (!cancelled) setReportDataModels([]);
      })
      .finally(() => {
        if (!cancelled) setReportDataModelsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  /** نماذج الاختيار في «مشروع جديد»: إن تعذّر الجلب يبقى النموذج الافتراضي للنظام. */
  const createModels = useMemo(
    () => (reportDataModels.length ? reportDataModels : reportDataModelsLoaded ? normalizeReportDataModels(null) : []),
    [reportDataModels, reportDataModelsLoaded],
  );
  useEffect(() => {
    setCreateError(null);
    if (!createOpen) return;
    // صفحة بيانات التقرير تُحمَّل مسبقًا أثناء كتابة الاسم، فيكون الانتقال بعد الإنشاء فوريًا.
    void import("./mv-workflow-shell").catch(() => undefined);
    void import("./mv-report-data-workspace").catch(() => undefined);
    // تحديث النماذج عند فتح النافذة (من التخزين المؤقت إن كان حديثًا)
    let cancelled = false;
    loadReportDataModels()
      .then((models) => {
        if (!cancelled) setReportDataModels(models);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [createOpen, loadReportDataModels]);

  const projectTypes = useMemo<ProjectTypeChip[]>(
    () =>
      reportDataModels.map((model, index) => ({
        id: model.id,
        name: model.name || model.id,
        color: mvProjectTypeColor(index),
      })),
    [reportDataModels],
  );

  const projectTypeOptions = useMemo<MvColorPillOption[]>(
    () => projectTypes.map((type) => ({ value: type.id, labelAr: type.name, labelEn: type.name, color: type.color })),
    [projectTypes],
  );

  const stageOptions = useMemo<MvColorPillOption<MvProjectStage>[]>(
    () =>
      MV_PROJECT_STAGES.map((stage) => ({
        value: stage.value,
        labelAr: t(`projects.stage.values.${stage.value}`),
        labelEn: t(`projects.stage.values.${stage.value}`),
        color: stage.color,
      })),
    [t],
  );

  /** نوع محفوظ في الجلسة لم يعد ضمن نماذج الشركة: نلغي التصفية بدل عرض قائمة فارغة. */
  useEffect(() => {
    if (projectTypeFilter === "all" || projectTypes.length === 0) return;
    if (!projectTypes.some((type) => type.id === projectTypeFilter)) setProjectTypeFilter("all");
  }, [projectTypeFilter, projectTypes]);

  useEffect(() => {
    if (contactDataOpen) prefetchMvLocationCatalog();
  }, [contactDataOpen]);

  const metrics = useMemo(() => {
    const withAssets = visibleProjects.filter((project) => projectAssetFolderCount(project) > 0).length;
    const withSubfolders = visibleProjects.filter((project) => (project.subProjectCount ?? 0) > 0).length;
    const completed = visibleProjects.filter(
      (project) => normalizeWorkflowStatus(project.workflowStatus) === "completed",
    ).length;

    return [
      {
        hint: t("projects.metrics.total"),
        value: numberFormatter.format(visibleProjects.length),
        icon: <LayoutGrid />,
      },
      {
        hint: t("projects.metrics.withAssets"),
        value: numberFormatter.format(withAssets),
        icon: <FileSpreadsheet />,
      },
      {
        hint: t("projects.metrics.subprojects"),
        value: numberFormatter.format(withSubfolders),
        icon: <FolderSymlink />,
      },
      {
        hint: t("projects.metrics.completed"),
        value: numberFormatter.format(completed),
        icon: <CircleCheckBig />,
      },
    ];
  }, [visibleProjects, t, numberFormatter]);

  const filteredProjects = useMemo(() => {
    // أ/إ/آ = ا، ة = ه، ى = ي، بلا تشكيل، و«٣٥» = «35»
    const normalizedQuery = normalizeArabicSearch(projectQuery);

    const next = visibleProjects.filter((project) => {
      if (normalizedQuery) {
        const nameMatch = normalizeArabicSearch(project.name).includes(normalizedQuery);
        const displayNumber = typeof project.displayNumber === "number" && Number.isFinite(project.displayNumber)
          ? String(project.displayNumber) : "";
        // الرقم المعروض في عمود «الرقم المرجعي» (رقم التقرير)، ورقم المشروع القديم حتى لا يضيع البحث به
        const reportNumber = normalizeArabicSearch(mvProjectReportNumber(project));
        const referenceNumber = normalizeArabicSearch(project.referenceNumber);
        if (
          !nameMatch &&
          !displayNumber.includes(normalizedQuery) &&
          !reportNumber.includes(normalizedQuery) &&
          !referenceNumber.includes(normalizedQuery)
        ) {
          return false;
        }
      }

      if (statusFilter !== "all" && normalizeWorkflowStatus(project.workflowStatus) !== statusFilter) {
        return false;
      }

      if (stageCard && !mvProjectMatchesStageCard(project, stageCard)) return false;

      if (projectTypeFilter !== "all" && mvProjectTypeId(project) !== projectTypeFilter) return false;

      if (taqeemFilter !== "all" && (project.taqeem?.status ?? "none") !== taqeemFilter) return false;

      return true;
    });

    return [...next].sort((a, b) => {
      const delta = sortRecentlyWorked
        ? projectRecentTimestamp(b) - projectRecentTimestamp(a)
        : projectCreatedTimestamp(b) - projectCreatedTimestamp(a);
      if (delta !== 0) return delta;
      return b._id.localeCompare(a._id);
    });
  }, [projectQuery, sortRecentlyWorked, statusFilter, stageCard, projectTypeFilter, taqeemFilter, visibleProjects]);

  const projectTypeCount = useCallback(
    (typeId: string) => visibleProjects.filter((project) => mvProjectTypeId(project) === typeId).length,
    [visibleProjects],
  );
  const formatCount = useCallback((value: number) => numberFormatter.format(value), [numberFormatter]);

  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / pageSize));

  useEffect(() => {
    setCurrentPage((prev) => Math.min(prev, totalPages));
  }, [totalPages]);

  const paginatedProjects = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredProjects.slice(start, start + pageSize);
  }, [currentPage, filteredProjects, pageSize]);

  const handleCreate = async (
    name: string,
    options?: {
      reportType: MvProjectReportType;
      reportDataModelId?: string;
    },
  ) => {
    const model = options?.reportDataModelId
      ? createModels.find((row) => row.id === options.reportDataModelId)
      : undefined;
    if (!model) {
      toast({ variant: "destructive", description: t("projects.create.modelRequired") });
      return;
    }
    if (creatingRef.current) return;
    let networkFailed = false;
    let serverMessage = "";
    try {
      creatingRef.current = true;
      setCreating(true);
      // النموذج المختار يُرسل مع الإنشاء نفسه فيُحفظ في طلب واحد (لا PATCH ينتظره المستخدم).
      const modelReportData = applyReportDataModel({}, model);
      const payload: {
        name: string;
        companyId?: string;
        reportType?: MvProjectReportType;
        locations?: MvProjectLocation[];
        contacts?: MvProjectContact[];
        reportData?: MvProjectReportData;
      } = {
        name,
        reportType: options?.reportType ?? "simple",
        locations: [],
        contacts: [],
        reportData: modelReportData,
      };
      if (user?.role === "super_admin") {
        const cid = selectedCompanyId.trim();
        if (!cid) {
          toast({ variant: "destructive", description: t("errors.projects.selectCompany") });
          return;
        }
        payload.companyId = cid;
      }
      setCreateError(null);
      const createSig = JSON.stringify(payload);
      if (createKeyRef.current?.sig !== createSig) createKeyRef.current = { key: newIdempotencyKey(), sig: createSig };
      // شبكة متوقفة لا تُبقي النافذة معلّقة بلا نهاية: بعد مهلة تظهر رسالة واضحة بدل مؤشر دائم.
      const response = await fetch("/api/mv/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": createKeyRef.current.key },
        credentials: "include",
        body: JSON.stringify(payload),
        signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(45_000) : undefined,
      }).catch((error: unknown) => {
        networkFailed = true;
        throw error;
      });
      if (!response.ok) {
        const failure = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
        const message = Array.isArray(failure?.message) ? failure?.message[0] : failure?.message;
        serverMessage = typeof message === "string" ? message.trim() : "";
        throw new Error();
      }
      const raw = (await response.json()) as MvProject;
      createKeyRef.current = null;
      // ما يعرضه المشروع فورًا: النموذج المختار بحقوله فوق ما أعاده الخادم (والرقم المرجعي من الخادم).
      const created: MvProject = {
        ...raw,
        reportData: applyReportDataModel({ ...modelReportData, ...(raw.reportData ?? {}) }, model),
      };
      // خادم لم يُحدَّث بعد لا يحفظ النموذج مع الإنشاء: يُحفظ في الخلفية بعد الانتقال دون انتظار،
      // وصفحة بيانات التقرير تفتح على النموذج من التخزين المؤقت في الحالتين.
      if (raw.reportData?.reportDataModelId !== model.id) {
        void fetch(`/api/mv/projects/${created._id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ reportData: created.reportData }),
        })
          .then((res) => {
            if (!res.ok) throw new Error();
          })
          .catch(() => toast({ variant: "destructive", description: t("projects.create.modelSaveFailed") }));
      }
      // نماذج الشركة تُحدَّث في الخلفية (التخزين المؤقت حديث غالبًا منذ فتح النافذة).
      void loadReportDataModels().catch(() => undefined);
      toast({ description: t("projects.toast.created") });
      invalidateMvApiCache("projects:");
      setProjects((prev) => {
        const next = [created, ...prev.filter((project) => project._id !== created._id)];
        writeMvProjectsSessionCache(next);
        return next;
      });
      // The report-data workspace is opened directly after creation, rather
      // than through a project-card click (which normally seeds this cache).
      // Seed it here as well so the workspace can immediately determine
      // whether the new project needs the report-data model picker.
      writeProjectSummaryCache(created._id, { project: created, subProjects: [] }, "report");
      setCreateOpen(false);
      setCreatedFlowProject(null);
      setContactDataProject(null);
      setAssetFoldersProject(null);
      setContactDataOpen(false);
      setAssetFoldersOpen(false);
      navigate(`/machine-valuation/${created._id}/workflow/report-data`);
    } catch {
      // الرسالة داخل النافذة (مع بقاء الاسم والنموذج) حتى يحاول المستخدم مرة أخرى بضغطة واحدة.
      setCreateError(
        networkFailed ? t("projects.create.failedRetry") : serverMessage || t("errors.projects.createFailed"),
      );
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  const mergeProjectIntoList = useCallback((updated: MvProject) => {
    setProjects((prev) => {
      const next = prev.map((project) =>
        project._id === updated._id ? { ...project, ...updated } : project,
      );
      writeMvProjectsSessionCache(next);
      return next;
    });
  }, []);

  const handleInspectorAssignmentsSaved = useCallback(
    (updated: MvProject) => {
      mergeProjectIntoList(updated);
      setContactDataProject(updated);
    },
    [mergeProjectIntoList],
  );

  const openAssetFoldersModal = (project: MvProject) => {
    setAssetFoldersProject(project);
    setAssetFoldersOpen(true);
  };

  const openContactDataModal = async (project: MvProject) => {
    const token = ++contactOpenTokenRef.current;
    setContactDataProject(project);
    setContactDialogTab("locations");
    setContactDataReady(false);
    setSitesEditorState({ status: "saved", pendingUploads: 0, failedUploads: 0 });
    setContactEditorSession((value) => value + 1);
    setContactDataOpen(true);

    try {
      // Always the latest sites and files: the editor starts from them.
      const response = await fetch(`/api/mv/projects/${project._id}?picAssetMode=summary`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) return;
      const raw = (await response.json().catch(() => null)) as { project?: MvProject } | MvProject | null;
      const freshProject: MvProject | undefined =
        raw && "project" in raw
          ? raw.project
          : raw && "_id" in raw
            ? raw
            : undefined;
      if (!freshProject?._id || token !== contactOpenTokenRef.current) return;

      setProjects((prev) =>
        prev.map((item) => (item._id === freshProject._id ? { ...item, ...freshProject } : item)),
      );
      setContactDataProject(freshProject);
    } catch {
      // Keep the copy from the projects list.
    } finally {
      if (token === contactOpenTokenRef.current) setContactDataReady(true);
    }
  };

  /** Autosaved sites / uploaded files flow back into the list and the inspectors tab. */
  const handleSitesProjectChange = useCallback((patch: Partial<MvProject>) => {
    const projectId = contactProjectRef.current?._id;
    if (!projectId) return;
    setContactDataProject((current) => (current?._id === projectId ? { ...current, ...patch } : current));
    setProjects((prev) => {
      const next = prev.map((item) => (item._id === projectId ? { ...item, ...patch } : item));
      writeMvProjectsSessionCache(next);
      return next;
    });
  }, []);

  /**
   * Leaves the sites dialog only once everything is on the server: pending
   * edits are saved now and uploads in progress must finish first.
   */
  const settleSitesEditor = async (): Promise<boolean> => {
    const editor = sitesEditorRef.current;
    if (!editor) return true;
    const pending = editor.pendingUploads();
    if (pending > 0) {
      toast({ description: t("inspector.sites.waitUploads", { count: pending }) });
      return false;
    }
    if (sitesEditorState.failedUploads > 0) {
      toast({
        variant: "destructive",
        description: t("inspector.sites.failedUploadsLeft", { count: sitesEditorState.failedUploads }),
      });
      return false;
    }
    setSavingContactData(true);
    try {
      const saved = await editor.flush();
      if (!saved) toast({ variant: "destructive", description: t("inspector.sites.saveFailedClose") });
      return saved;
    } finally {
      setSavingContactData(false);
    }
  };

  const finishContactDialog = async (mode: "close" | "continue") => {
    if (savingContactData) return;
    if (!(await settleSitesEditor())) return;
    const project = contactProjectRef.current;
    setContactDataOpen(false);
    setContactDialogTab("locations");
    if (!project) return;
    if (mode === "close") {
      setCreatedFlowProject((current) => (current?._id === project._id ? null : current));
      setContactDataProject(null);
      return;
    }
    if (createdFlowProject?._id === project._id) {
      setCreatedFlowProject(project);
      setAssetFoldersProject(project);
      setAssetFoldersOpen(true);
      return;
    }
    setContactDataProject(null);
    navigate(`/machine-valuation/${project._id}/workflow/report-data`);
  };

  const handleContactBackToCreate = async () => {
    if (!(await settleSitesEditor())) return;
    setContactDataOpen(false);
    setContactDialogTab("locations");
    setCreateOpen(true);
  };

  const finishAssetFoldersAndContinue = () => {
    const projectId = createdFlowProject?._id ?? assetFoldersProject?._id;
    setAssetFoldersOpen(false);
    setAssetFoldersProject(null);
    setCreatedFlowProject(null);
    setContactDataProject(null);
    if (projectId) {
      navigate(`/machine-valuation/${projectId}/workflow/report-data`);
    }
  };

  const startBackgroundFinalReportDownload = useCallback(
    async (project: MvProject) => {
      if (downloadingFinalReportId) return;
      const projectId = project._id;
      const projectName = (project.name || t("projects.table.project")).trim();
      setDownloadingFinalReportId(projectId);
      toast({
        description: t("projects.wordExport.preparing", { name: projectName }),
      });
      try {
        const { mergeWordReportTemplateViaServer } = await import(
          "@/lib/mv-word-template/server-merge"
        );
        const { prepareMvWordMergeInput } = await import("@/lib/mv-word-template/prepare-merge");
        const mergeInput = await prepareMvWordMergeInput({
          projectName,
          displayNumber: project.displayNumber,
          reportData: project.reportData ?? {},
          assetImageSources: [],
          valuationImageSources: [],
          clientImageSources: [],
          loadImages: false,
        });
        // بدون قوائم صور → الخادم يحمّل الأصول/الحسابات/ملفات العميل من قاعدة البيانات
        const result = await mergeWordReportTemplateViaServer({
          projectId,
          mergeInput,
          assetImageUrls: [],
          valuationImageUrls: [],
          alsoPdf: false,
          useStoredProjectState: true,
        });
        const safeName = projectName.replace(/[\\/:*?"<>|]+/g, "-") || "report";
        downloadMergedReportFiles({
          docxBlob: result.blob,
          baseName: safeName,
        });
        const warningDetail = result.mergeStats.warnings.join(" ");
        toast({
          description: warningDetail
            ? `${t("projects.wordExport.doneWordOnly")} ${warningDetail}`
            : t("projects.wordExport.doneWordOnly"),
        });
      } catch (error) {
        toast({
          variant: "destructive",
          description:
            error instanceof Error && error.message.trim()
              ? error.message
              : t("errors.projects.wordDownloadFailed"),
        });
      } finally {
        setDownloadingFinalReportId((current) => (current === projectId ? null : current));
      }
    },
    [downloadingFinalReportId, toast, t],
  );

  /**
   * تعديل سريع لمشروع من القائمة (حالة / مرحلة / نوع). يُرسل PATCH ثم يدمج ردّ الخادم
   * مع القيم المحلية، ويحدّث نسخة الجلسة حتى لا تعود القيم القديمة عند الرجوع للصفحة.
   */
  const patchProjectFromList = useCallback(
    async (
      projectId: string,
      body: Record<string, unknown>,
      localPatch: (project: MvProject, server: MvProject | undefined) => Partial<MvProject>,
      messages: { success: string; failure: string },
    ): Promise<boolean> => {
      const queues = workflowStatusQueuesRef.current;
      const previous = queues.get(projectId) ?? Promise.resolve();
      setWorkflowStatusSavingCount((count) => count + 1);
      const run = previous.then(async () => {
        try {
          const response = await fetch(`/api/mv/projects/${projectId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(body),
          });
          if (!response.ok) throw new Error();
          const raw = (await response.json().catch(() => null)) as { project?: MvProject } | null;
          const updatedProject = raw?.project;
          invalidateMvApiCache("projects:");
          setProjects((prev) => {
            const next = prev.map((project) =>
              project._id === projectId
                ? {
                    ...project,
                    ...(updatedProject ?? {}),
                    ...localPatch(project, updatedProject),
                    updatedAt: updatedProject?.updatedAt ?? new Date().toISOString(),
                  }
                : project,
            );
            writeMvProjectsSessionCache(next);
            return next;
          });
          toast({ description: messages.success });
          return true;
        } catch {
          toast({ variant: "destructive", description: messages.failure });
          return false;
        } finally {
          setWorkflowStatusSavingCount((count) => Math.max(0, count - 1));
        }
      });
      queues.set(projectId, run);
      void run.finally(() => {
        if (queues.get(projectId) === run) queues.delete(projectId);
      });
      return run;
    },
    [toast],
  );

  /** «جديد» يعيد المرحلة للبداية و«مكتمل» ينقلها إلى «استلام العميل»؛ باقي الحالات لا تغيّر المرحلة. */
  const handleWorkflowStatusChange = useCallback(
    (projectId: string, nextStatus: MvProjectWorkflowStatus) => {
      const stage = mvStageForStatus(nextStatus);
      return patchProjectFromList(
        projectId,
        stage ? { workflowStatus: nextStatus, stage } : { workflowStatus: nextStatus },
        (_project, server) => ({
          ...(stage ? { stage: server?.stage ?? stage } : {}),
          workflowStatus: server?.workflowStatus ?? nextStatus,
        }),
        { success: t("status.workflow.updated"), failure: t("status.workflow.updateFailed") },
      );
    },
    [patchProjectFromList, t],
  );

  /** تغيير المرحلة يضبط الحالة معها: البداية ← جديد، استلام العميل ← مكتمل، غير ذلك ← قيد التنفيذ. */
  const handleStageChange = useCallback(
    (projectId: string, nextStage: MvProjectStage) => {
      const workflowStatus = mvStatusForStage(nextStage);
      return patchProjectFromList(
        projectId,
        { stage: nextStage, workflowStatus },
        (_project, server) => ({
          stage: nextStage,
          workflowStatus: server?.workflowStatus ?? workflowStatus,
        }),
        { success: t("projects.stage.updated"), failure: t("projects.stage.updateFailed") },
      );
    },
    [patchProjectFromList, t],
  );

  /** نوع المشروع = نموذج بيانات التقرير؛ نحفظ نسخة النموذج معه كما تفعل صفحة بيانات التقرير. */
  const handleProjectTypeChange = useCallback(
    (projectId: string, nextTypeId: string) => {
      const model = reportDataModels.find((row) => row.id === nextTypeId);
      if (!model) return Promise.resolve(false);
      return patchProjectFromList(
        projectId,
        {
          reportData: {
            reportDataModelId: model.id,
            reportDataModelSnapshot: createReportDataModelSnapshot(model),
          },
        },
        (project, server) => ({
          reportData: {
            ...(project.reportData ?? {}),
            ...(server?.reportData ?? {}),
            reportDataModelId: model.id,
          },
        }),
        { success: t("projects.projectType.updated"), failure: t("projects.projectType.updateFailed") },
      );
    },
    [patchProjectFromList, reportDataModels, t],
  );

  const handleDeleteProject = async (projectId: string) => {
    const target = visibleProjects.find((p) => p._id === projectId);
    if (!window.confirm(t("projects.deleteConfirm", { name: target?.name || projectId }))) return;
    try {
      const response = await fetch(`/api/mv/projects/${projectId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) throw new Error();
      invalidateMvApiCache("projects:");
      setProjects((prev) => {
        const next = prev.filter((p) => p._id !== projectId);
        writeMvProjectsSessionCache(next);
        return next;
      });
      toast({ description: t("projects.toast.deleted") });
    } catch {
      toast({ variant: "destructive", description: t("errors.projects.deleteFailed") });
    }
  };

  const handleDuplicateProject = async (project: MvProject) => {
    if (duplicatingProjectId) return;
    setDuplicatingProjectId(project._id);
    duplicateBusy.start();
    try {
      const created = await duplicateMvProject({
        sourceProjectId: project._id,
        isArabic,
        companyId:
          user?.role === "super_admin"
            ? project.companyId ?? selectedCompanyId ?? null
            : null,
      });
      if (!created?._id) throw new Error();
      invalidateMvApiCache("projects:");
      setProjects((prev) => {
        const next = [created, ...prev.filter((row) => row._id !== created._id)];
        writeMvProjectsSessionCache(next);
        return next;
      });
      await duplicateBusy.finish();
      toast({ description: t("projects.toast.duplicated") });
    } catch (error) {
      duplicateBusy.fail();
      toast({
        variant: "destructive",
        description: mvErrorMessage(error, t("projects.toast.duplicateFailed")),
      });
    } finally {
      setDuplicatingProjectId(null);
    }
  };

  const resetFilters = () => {
    setProjectQuery("");
    setStatusFilter("all");
    setSortRecentlyWorked(false);
    setStageCard(null);
    setProjectTypeFilter("all");
    setTaqeemFilter("all");
    setCurrentPage(1);
  };

  const hasActiveFilters =
    projectQuery.trim().length > 0 ||
    statusFilter !== "all" ||
    sortRecentlyWorked ||
    stageCard !== null ||
    projectTypeFilter !== "all" ||
    taqeemFilter !== "all";

  const stageCards: { key: MvStageCardKey | "all"; label: string; color: string }[] = [
    ...MV_PROJECT_STAGES.map((stage) => ({
      key: stage.value,
      label: t(`projects.stage.values.${stage.value}`),
      color: stage.color,
    })),
    { key: "s:on_hold", label: t("status.workflow.on_hold"), color: MV_WORKFLOW_STATUS_COLORS.on_hold },
    { key: "s:cancelled", label: t("status.workflow.cancelled"), color: MV_WORKFLOW_STATUS_COLORS.cancelled },
    { key: "all", label: t("projects.stage.showAll"), color: "#0f172a" },
  ];

  const renderStageCell = (project: MvProject) => {
    const stage = mvProjectStage(project);
    if (can("projects.edit")) {
      return (
        <MvColorPillSelect
          projectId={project._id}
          value={stage}
          options={stageOptions}
          isArabic={isArabic}
          onChange={handleStageChange}
          ariaLabel={t("projects.stage.changeAria")}
        />
      );
    }
    const option = stageOptions.find((row) => row.value === stage) ?? stageOptions[0]!;
    return <MvColorPill label={option.labelAr} color={option.color} />;
  };

  const renderStatusCell = (project: MvProject, workflowStatus: MvProjectWorkflowStatus) => {
    if (can("projects.edit")) {
      return (
        <MvProjectWorkflowStatusSelect
          projectId={project._id}
          value={workflowStatus}
          options={workflowStatusOptions}
          isArabic={isArabic}
          onChange={handleWorkflowStatusChange}
        />
      );
    }
    const option = workflowStatusOptions.find((item) => item.value === workflowStatus) ?? workflowStatusOptions[0]!;
    return (
      <MvColorPill
        label={workflowStatusLabel(option, isArabic)}
        color={MV_WORKFLOW_STATUS_COLORS[workflowStatus]}
      />
    );
  };

  const renderProjectTypeCell = (project: MvProject) => {
    const typeId = mvProjectTypeId(project);
    const option = projectTypeOptions.find((row) => row.value === typeId);
    if (can("projects.edit") && projectTypeOptions.length > 0) {
      return (
        <MvColorPillSelect
          projectId={project._id}
          value={typeId}
          options={
            option
              ? projectTypeOptions
              : [...projectTypeOptions, { value: typeId, labelAr: notAvailable, labelEn: notAvailable, color: "#94a3b8" }]
          }
          isArabic={isArabic}
          onChange={handleProjectTypeChange}
          ariaLabel={t("projects.projectType.changeAria")}
        />
      );
    }
    return option ? (
      <MvColorPill label={option.labelAr} color={option.color} />
    ) : (
      <span className="block truncate text-[12px] font-semibold text-slate-500">{notAvailable}</span>
    );
  };

  /** من آخر فحص مخزّن في المشروع؛ لا تُحمَّل الأصول لحسابها. */
  const renderTaqeemBadge = (project: MvProject) => {
    const summary = project.taqeem;
    if (!summary) return null;
    const pill = (
      <MvColorPill
        label={t("taqeem.status.badge", { status: t(`taqeem.status.${summary.status}`) })}
        color={MV_TAQEEM_STATUS_COLORS[summary.status]}
      />
    );
    if (!can("reports.access")) return pill;
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation();
          openTaqeem(project._id);
        }}
        className="inline-flex max-w-full rounded-full outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-cyan-500"
        title={t("taqeem.status.hint", {
          blockers: numberFormatter.format(summary.blockerCount),
          warnings: numberFormatter.format(summary.warningCount),
        })}
      >
        {pill}
      </button>
    );
  };

  return (
    <div className={cn(tajawal.className, "min-h-full bg-white text-slate-950")} dir={dir}>
      <MvTopBar
        breadcrumbs={[{ label: t("navigation.projects") }]}
        sticky
        compact
        className="top-0 z-30 border-slate-200/70 bg-white/80 shadow-none backdrop-blur-xl supports-[backdrop-filter]:bg-white/70"
      />

      <main className="flex w-full flex-col bg-white">
        <section className="overflow-hidden border-b border-slate-200 bg-white">
          <div className="flex min-h-12 items-stretch overflow-x-auto bg-[#07111f] text-white">
            <ProjectMetricGrid items={metrics} />
            <div className="ms-auto flex shrink-0 items-center gap-2 border-s border-white/10 px-3">
              <MvHandbookLauncher
                autoOpenAllowed={!createOpen}
                className="h-9 rounded-lg border border-white/40 bg-white/10 px-3 text-[12px] font-bold text-white shadow-none hover:border-white hover:bg-white/20 focus-visible:ring-offset-0"
              />
              {can("projects.create") ? <Button
                type="button"
                size="sm"
                onClick={() => setCreateOpen(true)}
                disabled={!canCreateMvProject}
                title={
                  needsCompanyMembership
                    ? t("projects.createBlockedTitle")
                    : t("projects.createNew")
                }
                aria-label={t("projects.createNew")}
                className="h-9 shrink-0 gap-1.5 rounded-lg border border-white bg-white px-3.5 text-[13px] font-black text-slate-950 shadow-sm hover:bg-cyan-50 disabled:opacity-45"
              >
                <Plus className="h-4 w-4" aria-hidden />
                <span>{t("projects.createNew")}</span>
              </Button> : null}
            </div>
          </div>

          <ProjectTypeRow
            types={projectTypes}
            countFor={projectTypeCount}
            value={projectTypeFilter}
            format={formatCount}
            onPick={(next) => {
              setProjectTypeFilter(next || "all");
              setCurrentPage(1);
            }}
          />

          <StageScrollRow ariaLabel={t("projects.stage.groupAria")}>
            {stageCards.map((card) => {
              const isAll = card.key === "all";
              const active = isAll ? !hasActiveFilters : stageCard === card.key;
              const count = isAll
                ? visibleProjects.length
                : visibleProjects.filter((project) => mvProjectMatchesStageCard(project, card.key as MvStageCardKey)).length;
              return (
                <button
                  key={card.key}
                  type="button"
                  className={cn(styles.stageCard, active && styles.on, isAll && styles.all)}
                  style={{ "--c": card.color } as React.CSSProperties}
                  aria-pressed={active}
                  title={isAll ? t("projects.stage.showAllTitle") : card.label}
                  onClick={() => {
                    if (isAll) {
                      resetFilters();
                      return;
                    }
                    const key = card.key as MvStageCardKey;
                    setStageCard((current) => (current === key ? null : key));
                    setCurrentPage(1);
                  }}
                >
                  <i aria-hidden />
                  <span>{card.label}</span>
                  <b>{numberFormatter.format(count)}</b>
                </button>
              );
            })}
          </StageScrollRow>

          <div className="flex min-h-11 items-center gap-1.5 overflow-x-auto border-b border-cyan-200 bg-cyan-50/70 px-2 py-1 sm:px-3">
            <div className="relative min-w-[16rem] flex-1">
              <span className="pointer-events-none absolute end-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md bg-cyan-100 text-cyan-800" aria-hidden>
                <Search className="h-3.5 w-3.5" />
              </span>
              <Input
                value={projectQuery}
                onChange={(event) => {
                  setProjectQuery(event.target.value);
                  setCurrentPage(1);
                }}
                aria-label={t("projects.searchPlaceholder")}
                placeholder={t("projects.searchPlaceholder")}
                className={cn(
                  "h-9 rounded-lg border bg-white pe-10 text-[13px] font-semibold text-slate-900 shadow-sm placeholder:font-medium placeholder:text-slate-500 focus-visible:border-cyan-600 focus-visible:ring-cyan-200 focus-visible:ring-offset-0",
                  projectQuery.trim() ? "border-cyan-500" : "border-cyan-300",
                )}
              />
            </div>

            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as ProjectStatusFilter);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger
                aria-label={t("projects.status.filterAria")}
                className={cn(
                  "h-9 w-[12rem] shrink-0 justify-start gap-1.5 rounded-lg border text-[12px] font-bold shadow-sm focus:border-cyan-600 focus:ring-cyan-200 focus:ring-offset-0 [&>svg:last-child]:ms-auto",
                  statusFilter === "all"
                    ? "border-cyan-300 bg-white text-slate-800"
                    : "border-cyan-600 bg-cyan-100 text-cyan-950",
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-cyan-700" aria-hidden />
                <span className="shrink-0 text-[11px] text-slate-500">{t("projects.status.label")}</span>
                <SelectValue placeholder={t("projects.status.all")} />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="all">{t("projects.status.all")}</SelectItem>
                {workflowStatusOptions.map((status) => (
                  <SelectItem key={status.value} value={status.value}>
                    {workflowStatusLabel(status, isArabic)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={taqeemFilter}
              onValueChange={(value) => {
                setTaqeemFilter(value as MvProjectsTaqeemFilter);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger
                aria-label={t("taqeem.status.filterAria")}
                className={cn(
                  "h-9 w-[14rem] shrink-0 justify-start gap-1.5 rounded-lg border text-[12px] font-bold shadow-sm focus:border-cyan-600 focus:ring-cyan-200 focus:ring-offset-0 [&>svg:last-child]:ms-auto",
                  taqeemFilter === "all"
                    ? "border-cyan-300 bg-white text-slate-800"
                    : "border-cyan-600 bg-cyan-100 text-cyan-950",
                )}
              >
                <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-cyan-700" aria-hidden />
                <SelectValue placeholder={t("taqeem.status.all")} />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="all">{t("taqeem.status.all")}</SelectItem>
                {(["none", ...MV_TAQEEM_STATUSES] as const).map((status) => (
                  <SelectItem key={status} value={status}>{t(`taqeem.status.${status}`)}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSortRecentlyWorked((current) => !current);
                setCurrentPage(1);
              }}
              className={cn(
                "h-9 shrink-0 gap-1.5 rounded-lg px-3 text-[11px] font-bold shadow-sm",
                sortRecentlyWorked
                  ? "border-cyan-800 bg-cyan-800 text-white hover:border-cyan-900 hover:bg-cyan-900 hover:text-white"
                  : "border-cyan-300 bg-white text-slate-700 hover:border-cyan-500 hover:bg-cyan-100 hover:text-cyan-900",
              )}
              title={t("projects.sort.recentlyWorkedTitle")}
              aria-pressed={sortRecentlyWorked}
            >
              <ArrowDownWideNarrow className="h-3.5 w-3.5" aria-hidden />
              <span>{t("projects.sort.recentlyWorked")}</span>
            </Button>
            <span
              className="flex h-8 shrink-0 items-center rounded-lg bg-slate-900 px-2.5 text-[11px] font-bold tabular-nums text-white"
              aria-label={t("projects.filters.results", {
                shown: numberFormatter.format(filteredProjects.length),
                total: numberFormatter.format(visibleProjects.length),
              })}
              aria-live="polite"
            >
              {numberFormatter.format(filteredProjects.length)} / {numberFormatter.format(visibleProjects.length)}
            </span>
            {refreshingList ? (
              <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-white px-2 text-[11px] font-semibold text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                {t("projects.refreshingList")}
              </span>
            ) : null}
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0 rounded-lg border-cyan-300 bg-white text-cyan-800 shadow-sm hover:border-cyan-500 hover:bg-cyan-100 hover:text-cyan-950"
                onClick={resetFilters}
                title={t("projects.filters.clear")}
                aria-label={t("projects.filters.clear")}
              >
                <FilterX className="h-4 w-4" />
              </Button>
            ) : null}
          </div>

          {loading || (authLoading && projects.length === 0) ? (
            <div className="divide-y divide-slate-100 bg-white">
              {Array.from({ length: 7 }).map((_, index) => (
                <div key={index} className="flex animate-pulse items-center gap-3 border-b border-slate-100 px-3 py-2">
                  <div className="h-8 w-8 shrink-0 rounded-lg bg-slate-200" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-3 w-[42%] max-w-sm rounded bg-slate-200" />
                    <div className="h-2 w-24 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : loadError ? (
            <MvErrorState
              compact
              title={t("errors.projects.loadTitle")}
              description={loadError}
              onRetry={() => void fetchProjects({ forceRefresh: true })}
            />
          ) : needsCompanyMembership ? (
            <div className="border-b border-slate-200">
              <MvEmptyState title={t("projects.empty.noCompany")} />
            </div>
          ) : visibleProjects.length === 0 ? (
            <div className="border-b border-slate-200">
              <MvEmptyState
                title={t("projects.empty.noProjects")}
                action={
                  can("projects.create") ? <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCreateOpen(true)}
                    disabled={!canCreateMvProject}
                    className="rounded-lg border-slate-300 text-[12px]"
                  >
                    {t("projects.empty.create")}
                  </Button> : null
                }
              />
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="border-b border-slate-200">
              <MvEmptyState
                title={t("projects.empty.noResults")}
                action={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={resetFilters}
                    className="rounded-lg text-[12px]"
                  >
                    {t("projects.filters.clear")}
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto bg-white xl:block">
                <table className="w-full min-w-[1180px] table-fixed border-collapse text-start">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-black text-slate-500">
                      <th style={{ width: 60 }} className="px-2 py-2 text-center" title={t("projects.table.serialTitle")}>{t("projects.table.serial")}</th>
                      <th style={{ width: 112 }} className="px-2 py-2" title={t("projects.table.reference")}>{t("projects.table.reference")}</th>
                      <th className="px-3 py-2">{t("projects.table.project")}</th>
                      <th style={{ width: 132 }} className="px-2 py-2">{t("projects.table.stage")}</th>
                      <th style={{ width: 108 }} className="px-2 py-2">{t("projects.table.status")}</th>
                      <th style={{ width: 130 }} className="px-2 py-2">{t("projects.table.projectType")}</th>
                      <th style={{ width: 52 }} className="px-2 py-2 text-center">{t("projects.table.assets")}</th>
                      <th style={{ width: 52 }} className="px-2 py-2 text-center">{t("projects.table.subs")}</th>
                      <th style={{ width: 150 }} className="px-2 py-2">{t("projects.table.progress")}</th>
                      <th style={{ width: 98 }} className="px-2 py-2">{t("projects.table.lastUpdated")}</th>
                      <th className="w-[116px] px-2 py-2 text-center" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedProjects.map((project) => {
                      const workflowStatus = normalizeWorkflowStatus(project.workflowStatus);
                      const progress = projectProgressPctFromProject(project);
                      const assetFolders = projectAssetFolderCount(project);
                      const subs = project.subProjectCount ?? 0;

                      const serialLabel = typeof project.displayNumber === "number" && Number.isFinite(project.displayNumber)
                        ? numberFormatter.format(project.displayNumber) : notAvailable;
                      const referenceLabel = mvProjectReportNumber(project) || notAvailable;

                      return (
                        <tr key={project._id} className="bg-white text-start transition-colors hover:bg-cyan-50/40">
                          <td className="px-2 py-2 text-center align-middle">
                            <span className="inline-flex h-7 min-w-[2.25rem] items-center justify-center rounded-lg bg-cyan-50 px-2 text-[11px] font-black tabular-nums text-cyan-800 ring-1 ring-cyan-100" dir="ltr">
                              {serialLabel}
                            </span>
                          </td>
                          <td className="px-2 py-2 align-middle text-[11px] font-semibold text-slate-600">
                            <span className="block truncate" dir="ltr" title={referenceLabel}>{referenceLabel}</span>
                          </td>
                          <td className="px-3 py-2 align-middle">
                            <ProjectWorkspaceLink
                              project={project}
                              title={project.name || notAvailable}
                              compact
                              nameClassName="text-[13px] font-black"
                            />
                            {renderTaqeemBadge(project)}
                            <MvProjectPresenceBadge projectId={project._id} className="mt-1" />
                          </td>

                          <td className="px-2 py-2 align-middle">
                            {renderStageCell(project)}
                          </td>

                          <td className="px-2 py-2 align-middle">
                            {renderStatusCell(project, workflowStatus)}
                          </td>

                          <td className="px-2 py-2 align-middle">
                            {renderProjectTypeCell(project)}
                          </td>

                          <td className="px-2 py-2 text-center align-middle">
                            <span className="font-bold tabular-nums text-slate-800">
                              {numberFormatter.format(assetFolders)}
                            </span>
                          </td>

                          <td className="px-2 py-2 text-center align-middle">
                            <span className="font-bold tabular-nums text-slate-800">
                              {numberFormatter.format(subs)}
                            </span>
                          </td>

                          <td className="px-2 py-2 align-middle">
                            <div className={styles.progressCell}>
                            <ProjectQuickSteps project={project} />
                            <div className="flex items-center gap-2">
                              <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-gradient-to-l from-cyan-500 to-emerald-500 transition-[width]"
                                  style={{ width: `${progress}%` }}
                                />
                              </div>
                              <span className="w-9 shrink-0 text-[10px] font-bold tabular-nums text-slate-500">
                                {percentFormatter.format(progress / 100)}
                              </span>
                            </div>
                            </div>
                          </td>

                          <td className="px-2 py-2 align-middle text-[12px] font-semibold tabular-nums text-slate-500">
                            <span className="block whitespace-normal break-words leading-4">{formatDateLabel(project.updatedAt, isArabic, notAvailable)}</span>
                          </td>

                          <td className="px-2 py-2 align-middle">
                            <div className="inline-flex items-stretch overflow-hidden border border-slate-200">
                              <Button
                                asChild
                                variant="ghost"
                                size="sm"
                                className="h-8 gap-1 rounded-none border-0 border-e border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 shadow-none hover:bg-cyan-50 hover:text-cyan-800"
                              >
                                <Link href={projectWorkspaceHref(project._id)}>
                                  {t("projects.table.open")}
                                  <ChevronLeft className="h-3.5 w-3.5" />
                                </Link>
                              </Button>
                              <ProjectActionsMenu
                                project={project}
                                onOpenAssetFolders={openAssetFoldersModal}
                                onOpenLocations={openContactDataModal}
                                onDownloadFinalReport={(p) => void startBackgroundFinalReportDownload(p)}
                                downloadingFinalReport={downloadingFinalReportId === project._id}
                                onDuplicate={(p) => void handleDuplicateProject(p)}
                                duplicating={duplicatingProjectId === project._id}
                                onDelete={(id) => void handleDeleteProject(id)}
                                triggerClassName="h-8 w-8 rounded-none border-0 shadow-none"
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-slate-200 bg-white xl:hidden">
                {paginatedProjects.map((project) => {
                  const workflowStatus = normalizeWorkflowStatus(project.workflowStatus);
                  const progress = projectProgressPctFromProject(project);
                  const mobileSerialLabel = typeof project.displayNumber === "number" && Number.isFinite(project.displayNumber)
                    ? numberFormatter.format(project.displayNumber) : notAvailable;
                  const mobileReferenceLabel = mvProjectReportNumber(project) || notAvailable;

                  return (
                    <article key={project._id} className="bg-white">
                      <div className="flex items-start justify-between">
                        <div className="min-w-0 flex-1 px-3 py-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-6 min-w-[1.9rem] items-center justify-center bg-cyan-50 px-1.5 text-[10px] font-black tabular-nums text-cyan-800" dir="ltr">
                              {mobileSerialLabel}
                            </span>
                            <span className="max-w-40 truncate text-[10px] font-semibold text-slate-500" title={`${t("projects.table.reference")}: ${mobileReferenceLabel}`}>
                              {t("projects.table.reference")}: <bdi>{mobileReferenceLabel}</bdi>
                            </span>
                            <ProjectWorkspaceLink
                              project={project}
                              title={project.name || notAvailable}
                              compact
                              nameClassName="text-[13px] font-black"
                            />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {renderStageCell(project)}
                            {renderStatusCell(project, workflowStatus)}
                            {renderProjectTypeCell(project)}
                            {renderTaqeemBadge(project)}
                            <MvProjectPresenceBadge projectId={project._id} />
                          </div>
                          <div className="mt-1.5">
                            <ProjectQuickSteps project={project} />
                          </div>
                        </div>
                        <div className="flex items-stretch self-stretch border-s border-slate-200">
                          <Button
                            asChild
                            variant="ghost"
                            size="sm"
                            className="h-auto rounded-none border-0 border-e border-slate-200 px-3 text-[11px] font-bold text-slate-700 shadow-none hover:bg-cyan-50 hover:text-cyan-800"
                          >
                            <Link href={projectWorkspaceHref(project._id)}>
                              {t("projects.table.open")}
                            </Link>
                          </Button>
                          <ProjectActionsMenu
                            project={project}
                            onOpenAssetFolders={openAssetFoldersModal}
                            onOpenLocations={openContactDataModal}
                            onDownloadFinalReport={(p) => void startBackgroundFinalReportDownload(p)}
                            downloadingFinalReport={downloadingFinalReportId === project._id}
                            onDuplicate={(p) => void handleDuplicateProject(p)}
                            duplicating={duplicatingProjectId === project._id}
                            onDelete={(id) => void handleDeleteProject(id)}
                            triggerClassName="h-full w-10 rounded-none border-0 shadow-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-4 border-t border-slate-200 text-[11px] font-bold tabular-nums text-slate-600">
                        <span className="border-e border-slate-200 px-2 py-1.5 text-center">
                          {numberFormatter.format(projectAssetFolderCount(project))} {t("projects.table.assets")}
                        </span>
                        <span className="border-e border-slate-200 px-2 py-1.5 text-center">
                          {numberFormatter.format(project.subProjectCount ?? 0)} {t("projects.table.subs")}
                        </span>
                        <span className="border-e border-slate-200 px-2 py-1.5 text-center">
                          {percentFormatter.format(progress / 100)}
                        </span>
                        <span className="px-2 py-1.5 text-center text-slate-400">
                          {formatDateLabel(project.updatedAt, isArabic, notAvailable)}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>

              <ProjectsPagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={filteredProjects.length}
                onPageChange={(page) => setCurrentPage(Math.max(1, Math.min(page, totalPages)))}
                onPageSizeChange={(size) => {
                  setPageSize(size as MvProjectsPageSize);
                  setCurrentPage(1);
                }}
              />
            </>
          )}
        </section>
      </main>

      <Dialog
        open={contactDataOpen}
        onOpenChange={(open) => {
          if (open) {
            setContactDataOpen(true);
            return;
          }
          void finishContactDialog("close");
        }}
      >
        <MvDialogContent
          className="flex max-h-[92vh] flex-col overflow-visible border-slate-200 p-0 shadow-2xl sm:max-w-4xl"
          dir={dir}
        >
          <DialogHeader className="shrink-0 border-b border-slate-100 bg-white px-4 py-3 pe-14 text-start">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <MapPinned className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate text-[15px] font-bold text-slate-900">{t("projects.dialog.locationsInspectors.title")}</DialogTitle>
                {contactDataProject?.name ? (
                  <p className="truncate text-[11.5px] font-semibold text-slate-500">{contactDataProject.name}</p>
                ) : null}
              </div>
              {contactDataReady ? (
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold",
                    sitesEditorState.status === "error"
                      ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
                      : sitesEditorState.status === "saved"
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        : "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
                  )}
                  role="status"
                  aria-live="polite"
                >
                  {sitesEditorState.status === "saving" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : sitesEditorState.status === "saved" ? (
                    <Check className="h-3.5 w-3.5" aria-hidden />
                  ) : sitesEditorState.status === "error" ? (
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden />
                  )}
                  {t(`inspector.sites.status.${sitesEditorState.status}`)}
                  {sitesEditorState.status === "error" ? (
                    <button
                      type="button"
                      className="ms-1 underline underline-offset-2"
                      onClick={() => sitesEditorRef.current?.retrySave()}
                    >
                      {t("inspector.sites.retrySave")}
                    </button>
                  ) : null}
                </span>
              ) : null}
            </div>
          </DialogHeader>
          <div
            ref={bindInspectionPickersPortalHost}
            className="relative z-0 flex min-h-0 flex-1 flex-col overflow-visible"
          >
            <Tabs
              value={contactDialogTab}
              onValueChange={(value) => {
                const next: ContactDialogTab = value === "inspectors" ? "inspectors" : "locations";
                setContactDialogTab(next);
              }}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
            <div className="border-b border-slate-200 bg-white px-4">
              <TabsList
                dir={dir}
                className="grid h-12 w-full grid-cols-2 items-end rounded-none bg-transparent p-0 text-slate-500"
              >
                <TabsTrigger
                  value="locations"
                  dir={dir}
                  className="relative h-12 w-full rounded-none border-b-2 border-transparent bg-transparent px-2 pb-3 pt-2 text-center text-[12px] font-black text-slate-500 shadow-none transition hover:text-slate-800 data-[state=active]:border-slate-950 data-[state=active]:bg-transparent data-[state=active]:text-slate-950 data-[state=active]:shadow-none"
                >
                  {t("projects.dialog.locationsTab")}
                </TabsTrigger>
                <TabsTrigger
                  value="inspectors"
                  dir={dir}
                  className="relative h-12 w-full rounded-none border-b-2 border-transparent bg-transparent px-2 pb-3 pt-2 text-center text-[12px] font-black text-slate-500 shadow-none transition hover:text-slate-800 data-[state=active]:border-slate-950 data-[state=active]:bg-transparent data-[state=active]:text-slate-950 data-[state=active]:shadow-none"
                >
                  {t("projects.dialog.inspectorsTab")}
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent
              value="locations"
              forceMount
              className="m-0 min-h-0 flex-1 overflow-y-auto p-3 data-[state=inactive]:hidden"
            >
              {contactDataProject?._id && contactDataReady ? (
                <MvProjectSitesEditor
                  key={`${contactDataProject._id}:${contactEditorSession}`}
                  ref={sitesEditorRef}
                  project={contactDataProject}
                  pickerPopoverHost={inspectionPickersPortalHost}
                  onProjectChange={handleSitesProjectChange}
                  onStateChange={setSitesEditorState}
                />
              ) : contactDataProject?._id ? (
                <div className="space-y-3" aria-busy="true">
                  {[0, 1].map((item) => (
                    <div key={item} className="h-44 animate-pulse rounded-xl bg-slate-200/60" />
                  ))}
                </div>
              ) : (
                <div className="px-5 py-8 text-center text-[13px] font-semibold text-slate-400">
                  {t("projects.dialog.selectProjectFirst")}
                </div>
              )}
            </TabsContent>
            <TabsContent value="inspectors" forceMount className="m-0 min-h-0 flex-1 overflow-hidden data-[state=inactive]:hidden">
              {contactDataProject?._id ? (
                <MvInspectorAssignmentsPanel
                  active={contactDialogTab === "inspectors"}
                  project={contactDataProject}
                  onSaved={handleInspectorAssignmentsSaved}
                />
              ) : (
                <div className="px-5 py-8 text-center text-[13px] font-semibold text-slate-400">
                  {t("projects.dialog.selectProjectFirst")}
                </div>
              )}
            </TabsContent>
            </Tabs>
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t border-slate-100 bg-slate-50/80 px-4 py-2">
            {createdFlowProject ? (
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl border-slate-200 bg-white px-5"
                onClick={() => void handleContactBackToCreate()}
                disabled={savingContactData}
              >
                {t("projects.dialog.back")}
              </Button>
            ) : null}
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
              {sitesEditorState.pendingUploads > 0 ? (
                <span className="me-auto inline-flex items-center gap-1.5 text-[11.5px] font-bold text-sky-800">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  {t("inspector.sites.uploadingCount", { count: sitesEditorState.pendingUploads })}
                </span>
              ) : null}
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl border-slate-200 bg-white px-5 text-[12px] font-bold"
                onClick={() => void finishContactDialog("close")}
                disabled={savingContactData || sitesEditorState.pendingUploads > 0}
              >
                {t("projects.dialog.done")}
              </Button>
              <Button
                type="button"
                className="h-10 min-w-[170px] gap-1.5 rounded-xl bg-slate-950 px-5 text-[12px] font-bold text-white hover:bg-slate-800"
                onClick={() => void finishContactDialog("continue")}
                disabled={savingContactData || sitesEditorState.pendingUploads > 0}
              >
                {savingContactData ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {createdFlowProject
                  ? t("projects.dialog.nextAssetFolders")
                  : t("projects.dialog.openReportData")}
              </Button>
            </div>
          </DialogFooter>
        </MvDialogContent>
      </Dialog>

      <CreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        variant="project"
        loading={creating}
        errorMessage={createError}
        models={createModels}
        modelsLoading={!reportDataModelsLoaded}
        submitBlocked={
          !canCreateMvProject ||
          (user?.role === "super_admin" &&
            (!selectedCompanyId.trim() || companyOptions.length === 0))
        }
        extra={
          user?.role === "super_admin" ? (
            <div className="space-y-2 text-start">
              <p className="text-sm font-medium text-slate-800">{t("projects.company.label")}</p>
              <Select
                value={selectedCompanyId || undefined}
                onValueChange={setSelectedCompanyId}
                disabled={companyOptions.length === 0}
              >
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue
                    placeholder={
                      companyOptions.length === 0 ? t("projects.company.loading") : t("projects.company.select")
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {companyOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : undefined
        }
        onSubmit={handleCreate}
      />

      <MvAssetImageFoldersModal
        open={assetFoldersOpen}
        onOpenChange={(open) => {
          setAssetFoldersOpen(open);
          if (!open) {
            setAssetFoldersProject(null);
            setCreatedFlowProject(null);
          }
        }}
        projectId={createdFlowProject?._id ?? assetFoldersProject?._id ?? null}
        onGenerated={async () => {
          await fetchProjects();
        }}
        onBack={() => {
          const project = createdFlowProject ?? assetFoldersProject;
          setAssetFoldersOpen(false);
          setAssetFoldersProject(null);
          if (!project) return;
          void openContactDataModal(project);
        }}
        onSaveAndClose={() => {
          setAssetFoldersOpen(false);
          setAssetFoldersProject(null);
          setCreatedFlowProject(null);
          setContactDataProject(null);
        }}
        onSaveAndContinue={finishAssetFoldersAndContinue}
      />

      <MvBusyPercentOverlay
        open={duplicateBusy.open}
        percent={duplicateBusy.percent}
        label={t("projects.toast.duplicating")}
        dir={dir}
      />
    </div>
  );
}
