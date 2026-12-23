"use client";

import { writeStorageOrForget } from "./mv-workflow-session-cache";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  GripVertical,
  Images,
  Loader2,
  Trash2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useProductPermissions } from "@/hooks/use-product-permissions";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  
  DialogTitle,
} from "@/components/ui/dialog"
import { MvDialogContent } from "./mv-dialog";
import SmartGrid, { type CellChange } from "@/components/smart-grid/SmartGrid";
import DataImportSelector from "./data-import-selector";
import {
  type AssetImportResult,
  type AssetImportSheetStat,
  mergeImportResults,
  normalizeImportResult,
  stripSheetFromImportResult,
  updateSheetStatsInImportResult,
  withSheetImportIds,
} from "./asset-import-panel";
import { readActiveImportSheetRef, writeActiveImportSheetRef } from "./mv-asset-import-active-sheet";
import { MV_PROJECTS_TABLE_PATH } from "./mv-home-routes";
import { useMvInPageNavigation } from "./mv-inpage-navigation";
import { MvErrorState, MvPageLoading, MvTopBar } from "./mv-ui";
import type { MvProject } from "./types"
import { mvErrorMessage, mvFetchJson } from "./mv-api-client";
import { useMvI18n } from "./mv-i18n";
import { useMvLiveRefresh } from "./mv-realtime";
import { mvDisplaySheetName } from "./mv-display-text";

const ACCEPTED_ASSET_FILES =
  ".xlsx,.xlsm,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroenabled.12,application/vnd.ms-excel,text/csv,application/csv,application/zip,application/octet-stream";

/* ------------------------------------------------------------------ */
/*  GridModal — modal with built-in horizontal/vertical scroll handle */
/* ------------------------------------------------------------------ */
interface GridModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
}

function GridModal({ open, onOpenChange, title, children }: GridModalProps) {
  const { t, dir } = useMvI18n();
  const contentRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const cachedEl = useRef<HTMLElement | null>(null);

  const [info, setInfo] = useState({
    found: false,
    hasH: false,
    canL: false,
    canR: false,
    pct: 0,
  });

  const getEl = useCallback((): HTMLElement | null => {
    if (cachedEl.current?.isConnected) return cachedEl.current;
    cachedEl.current =
      (contentRef.current?.querySelector("[data-grid-scroll]") as HTMLElement | null) ??
      (contentRef.current?.querySelector(".sg-scroll") as HTMLElement | null);
    return cachedEl.current;
  }, []);

  const sync = useCallback(() => {
    const el = getEl();
    if (!el) {
      setInfo((p) => (p.found ? { found: false, hasH: false, canL: false, canR: false, pct: 0 } : p));
      return;
    }
    const hOver = el.scrollWidth - el.clientWidth;
    const hAbs = Math.abs(el.scrollLeft);
    const hasH = hOver > 1;
    setInfo((prev) => {
      const next = {
        found: true,
        hasH,
        canL: hasH && hAbs < hOver - 2,
        canR: hasH && hAbs > 2,
        pct: hOver > 0 ? hAbs / hOver : 0,
      };
      if (
        prev.found === next.found &&
        prev.hasH === next.hasH &&
        prev.canL === next.canL &&
        prev.canR === next.canR &&
        Math.abs(prev.pct - next.pct) < 0.005
      )
        return prev;
      return next;
    });
  }, [getEl]);

  useEffect(() => {
    if (!open) {
      cachedEl.current = null;
      return;
    }
    const id = setInterval(sync, 200);
    return () => clearInterval(id);
  }, [open, sync]);

  useEffect(() => {
    if (!open) return;
    const el = getEl();
    if (!el) return;
    const handler = () => sync();
    el.addEventListener("scroll", handler, { passive: true });
    const ro = new ResizeObserver(() => sync());
    ro.observe(el);
    const tbl = el.querySelector("table");
    if (tbl) ro.observe(tbl);
    return () => {
      el.removeEventListener("scroll", handler);
      ro.disconnect();
    };
  }, [open, getEl, sync, info.found]);

  useEffect(() => {
    if (!open) return;
    const container = contentRef.current;
    if (!container) return;
    const observer = new MutationObserver(() => requestAnimationFrame(sync));
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [open, sync]);

  const scrollH = useCallback(
    (dir: "left" | "right") => {
      const el = getEl();
      if (!el) return;
      const step = Math.max(el.clientWidth * 0.5, 250);
      el.scrollBy({ left: dir === "left" ? -step : step, behavior: "smooth" });
    },
    [getEl],
  );

  const handleTrackDrag = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      const el = getEl();
      const track = trackRef.current;
      if (!el || !track) return;
      document.body.style.cursor = "grabbing";

      const trackRect = track.getBoundingClientRect();
      const maxScroll = el.scrollWidth - el.clientWidth;

      const move = (me: MouseEvent) => {
        const x = me.clientX - trackRect.left;
        const pct = Math.max(0, Math.min(1, 1 - x / trackRect.width));
        el.scrollLeft = -(pct * maxScroll);
        sync();
      };
      const up = () => {
        document.body.style.cursor = "";
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
      };
      move(e.nativeEvent);
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
    },
    [getEl, sync],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <MvDialogContent
        className="flex h-[92vh] w-[96vw] max-w-[96vw] flex-col gap-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-0"
        dir={dir}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>

        {/* ① SmartGrid toolbar (اسم + إحصائيات + إجراءات) ← ② سكرول أفقي ← ③ الجدول */}
        <div ref={contentRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
          {children}
        </div>

        {/* شريط التمرير الأفقي — أسفل المودال */}
        <div
          className={cn(
            "flex shrink-0 items-center gap-2 border-t px-3 py-1 transition-colors",
            info.hasH ? "border-sky-100 bg-sky-50/50" : "border-slate-100 bg-slate-50/30",
          )}
        >
          <button
            type="button"
            disabled={!info.canR}
            onClick={() => scrollH("right")}
            className={cn(
              "rounded-md p-1 transition",
              info.hasH ? "text-slate-500 hover:bg-white hover:text-slate-700 disabled:opacity-30" : "text-slate-300 disabled:opacity-20",
            )}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div
            ref={trackRef}
            className={cn(
              "relative h-3 flex-1 rounded-full transition-colors",
              info.hasH ? "cursor-pointer bg-slate-200/70" : "bg-slate-100/60",
            )}
            onMouseDown={info.hasH ? handleTrackDrag : undefined}
          >
            {info.hasH ? (
              <>
                <div
                  className="absolute top-0 h-full rounded-full bg-sky-400/60 transition-all duration-100"
                  style={{ right: `${info.pct * 100}%`, width: "20%", transform: "translateX(50%)" }}
                />
                <div
                  className="absolute top-1/2 flex h-5 w-7 -translate-y-1/2 cursor-grab items-center justify-center rounded-md border border-sky-300 bg-white shadow-sm active:cursor-grabbing"
                  style={{ right: `calc(${info.pct * 100}% - 14px)` }}
                >
                  <GripVertical className="h-3 w-3 text-sky-400" />
                </div>
              </>
            ) : (
              <div className="flex h-full items-center justify-center gap-1.5 select-none">
                <GripVertical className="h-3 w-3 text-slate-300" />
                <span className="text-[9px] text-slate-300">{t("import.assetData.horizontalScroll")}</span>
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={!info.canL}
            onClick={() => scrollH("left")}
            className={cn(
              "rounded-md p-1 transition",
              info.hasH ? "text-slate-500 hover:bg-white hover:text-slate-700 disabled:opacity-30" : "text-slate-300 disabled:opacity-20",
            )}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      </MvDialogContent>
    </Dialog>
  );
}

interface MvAssetDataWorkspaceProps {
  projectId: string;
}

export default function MvAssetDataWorkspace({ projectId }: MvAssetDataWorkspaceProps) {
  const { t, dir, isArabic } = useMvI18n();
  const numberLocale = isArabic ? "ar-SA" : "en-US";
  const { navigate } = useMvInPageNavigation();
  const { toast } = useToast();
  const { can } = useProductPermissions("machine-valuation");
  const canImport = can("asset_data.import");
  const canCreate = can("asset_data.create");
  const canEdit = can("asset_data.edit");
  const canDelete = can("asset_data.delete");
  const storageKey = `sv:asset-import:${projectId}`;
  const persistentStorageKey = `sv:asset-import:persistent:${projectId}`;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [project, setProject] = useState<MvProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [importResult, setImportResult] = useState<AssetImportResult | null>(null);
  const [importHydrated, setImportHydrated] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [viewingSheet, setViewingSheet] = useState<AssetImportSheetStat | null>(null);
  const [manualGridOpen, setManualGridOpen] = useState(false);
  const [manualImportId, setManualImportId] = useState<string | null>(null);
  const [manualSheetName, setManualSheetName] = useState<string | null>(null);
  const [isCreatingManual, setIsCreatingManual] = useState(false);
  const [deletingSheet, setDeletingSheet] = useState<string | null>(null);
  const [sheetDisplayName, setSheetDisplayName] = useState<string | null>(null);
  const originalSheetNameRef = useRef<string | null>(null);
  const importTouchedRef = useRef(false);
  /** يزيد مع كل تغيير محلي لقائمة الأوراق (رفع، إنشاء، حذف، تسمية): رد تحديث بدأ قبله قديم. */
  const importLocalSeqRef = useRef(0);

  const handleSheetDimensionsChange = useCallback(
    (payload: {
      sheetName: string;
      importId?: string;
      rowCount: number;
      columnCount: number;
    }) => {
      importTouchedRef.current = true;
      importLocalSeqRef.current += 1;
      setImportResult((prev) => {
        if (!prev) return prev;
        return updateSheetStatsInImportResult(
          prev,
          payload.sheetName,
          {
            rowCount: payload.rowCount,
            columnCount: payload.columnCount,
          },
          payload.importId,
        );
      });
      setViewingSheet((vs) =>
        vs &&
        vs.sheetName === payload.sheetName &&
        (!payload.importId || vs.importId === payload.importId)
          ? {
              ...vs,
              rowCount: payload.rowCount,
              columnCount: payload.columnCount,
            }
          : vs,
      );
    },
    [],
  );

  const loadProject = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const data = await mvFetchJson<{ project: MvProject }>(
        `/api/mv/projects/${projectId}?picAssetMode=summary`,
        {},
        {
          cacheKey: `project-summary:${projectId}`,
          cacheTtlMs: 90_000,
          loadingLabel: t("import.assetData.loading"),
        },
      );
      setProject(data.project);
    } catch (error) {
      setProject(null);
      setLoadError(mvErrorMessage(error, t("import.assetData.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [projectId, t]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  const syncStoredActiveSheetRef = useCallback(
    (normalized: AssetImportResult) => {
      const stored = readActiveImportSheetRef(projectId);
      if (stored?.sheetName) {
        const sid =
          stored.importId?.trim() ||
          normalized.summary.sheets.find((s) => s.sheetName === stored.sheetName.trim())?.importId;
        if (
          sid &&
          normalized.summary.sheets.some(
            (s) => s.importId === sid && s.sheetName === stored.sheetName.trim(),
          )
        ) {
          writeActiveImportSheetRef(projectId, { importId: sid, sheetName: stored.sheetName.trim() });
        }
      }
    },
    [projectId],
  );

  useEffect(() => {
    if (typeof window === "undefined") {
      setImportHydrated(true);
      return;
    }

    let cancelled = false;

    const readStoredImport = (raw: string | null) => {
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as AssetImportResult;
        if (parsed.projectId !== projectId) return null;
        const normalized = normalizeImportResult(parsed);
        return normalized.summary.sheets.length > 0 ? normalized : null;
      } catch {
        return null;
      }
    };

    const readSessionImport = () => readStoredImport(window.sessionStorage.getItem(storageKey));
    const readPersistentImport = () => readStoredImport(window.localStorage.getItem(persistentStorageKey));

    const loadPersistedImport = async () => {
      const sessionImport = readSessionImport();
      const persistentImport = readPersistentImport();
      const localSnapshot = sessionImport ?? persistentImport;
      if (localSnapshot && !cancelled) {
        setImportResult(localSnapshot);
        syncStoredActiveSheetRef(localSnapshot);
      }

      try {
        const persisted = normalizeImportResult(
          await mvFetchJson<AssetImportResult>(
            `/api/assets/imports?projectId=${encodeURIComponent(projectId)}`,
            {},
            {
              cacheKey: `asset-import-summary:${projectId}`,
              cacheTtlMs: 3_000,
              retries: 1,
              timeoutMs: 12_000,
              trackLoading: false,
            },
          ),
        );
        if (persisted.projectId !== projectId || cancelled || importTouchedRef.current) return;
        const next = persisted.summary.sheets.length > 0 ? persisted : null;
        if (next) {
          setImportResult(next);
          syncStoredActiveSheetRef(next);
        } else if (!localSnapshot) {
          setImportResult(null);
          writeActiveImportSheetRef(projectId, null);
        }
      } catch {
        // Keep the latest local snapshot if loading from server fails.
      } finally {
        if (!cancelled) setImportHydrated(true);
      }
    };

    void loadPersistedImport();

    return () => {
      cancelled = true;
    };
  }, [persistentStorageKey, projectId, storageKey, syncStoredActiveSheetRef]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!importHydrated) return;
    if (importResult) {
      const raw = JSON.stringify(importResult);
      writeStorageOrForget(window.sessionStorage, storageKey, raw);
      writeStorageOrForget(window.localStorage, persistentStorageKey, raw);
    } else {
      window.sessionStorage.removeItem(storageKey);
      window.localStorage.removeItem(persistentStorageKey);
    }
  }, [importHydrated, importResult, persistentStorageKey, storageKey]);

  const handleFile = async (file: File) => {
    if (!canImport) return;
    setUploadError("");
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("projectId", projectId);
      formData.append("sourceFileNameUtf8", file.name);

      const response = await fetch("/api/assets/import", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const text = await response.text();
      if (!response.ok) {
        let msg = t("import.assetData.importFailed");
        try {
          const j = JSON.parse(text) as { message?: string | string[] };
          if (j?.message) msg = Array.isArray(j.message) ? j.message.join(" ") : String(j.message);
        } catch {
          if (text.length < 400) msg = text;
        }
        throw new Error(msg);
      }
      const result = normalizeImportResult(JSON.parse(text) as AssetImportResult);
      importTouchedRef.current = true;
      importLocalSeqRef.current += 1;
      setImportResult((prev) => mergeImportResults(prev, result));
      setRefreshToken((c) => c + 1);
      toast({ description: t("import.success") });
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : t("import.assetData.importFailed"));
    } finally {
      setIsUploading(false);
    }
  };

  const handleCreateManualSheet = async () => {
    if (!canCreate) return;
    setUploadError("");
    setIsCreatingManual(true);
    try {
      const headers = Array.from({ length: 10 }, (_, i) => t("import.assetData.defaultColumn", { n: i + 1 })).join(",");
      const placeholderRow = new Array(10).fill("-").join(",");
      const bom = "\uFEFF";
      const blob = new Blob([bom + [headers, placeholderRow].join("\n")], {
        type: "text/csv;charset=utf-8",
      });
      const file = new File([blob], `${t("import.assetData.manualEntry")}.csv`, { type: "text/csv" });

      const formData = new FormData();
      formData.append("file", file);
      formData.append("projectId", projectId);
      formData.append("sourceFileNameUtf8", file.name);

      const response = await fetch("/api/assets/import", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const text = await response.text();
      if (!response.ok) {
        let msg = t("import.assetData.createSheetFailed");
        try {
          const j = JSON.parse(text) as { message?: string | string[] };
          if (j?.message) msg = Array.isArray(j.message) ? j.message.join(" ") : String(j.message);
        } catch {
          if (text.length < 400) msg = text;
        }
        throw new Error(msg);
      }
      const result = normalizeImportResult(JSON.parse(text) as AssetImportResult);

      const sheetName = result.summary.sheets[0]?.sheetName ?? null;

      const addRowBody = JSON.stringify({
        projectId,
        importId: result.importId,
        ...(sheetName ? { sheetName } : {}),
      });
      // واحد بعد الآخر: الخادم يعطي كل صف (أكبر رقم + 1)، فالطلبات المتزامنة تأخذ الرقم نفسه.
      let failedRows = 0;
      for (let i = 0; i < 9; i += 1) {
        const ok = await fetch("/api/assets/rows", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: addRowBody,
        }).then((res) => res.ok, () => false);
        if (!ok) failedRows += 1;
      }
      if (failedRows > 0) setUploadError(t("import.assetData.createRowsFailed", { n: failedRows }));

      importTouchedRef.current = true;
      importLocalSeqRef.current += 1;
      setImportResult((prev) => mergeImportResults(prev, result));
      setManualImportId(result.importId);
      setManualSheetName(sheetName);
      setManualGridOpen(true);
      setRefreshToken((c) => c + 1);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : t("import.assetData.createSheetFailed"));
    } finally {
      setIsCreatingManual(false);
    }
  };

  const [isDeletingAll, setIsDeletingAll] = useState(false);

  // ورقة استوردها أو حذفها أو أعاد تسميتها زميل تظهر هنا مباشرة. لا تحديث أثناء رفع أو حذف أو إنشاء
  // أو تسمية، ولا والجدول مفتوح (الجدول نفسه يتحدث مباشرة)؛ يُطبَّق آخر ما وصل بعد انتهائها.
  const importLiveBusy =
    isUploading || isCreatingManual || deletingSheet !== null || isDeletingAll ||
    viewingSheet !== null || manualGridOpen || sheetDisplayName !== null;
  const importLiveBusyRef = useRef(importLiveBusy);
  importLiveBusyRef.current = importLiveBusy;
  const importLiveMissedRef = useRef(false);
  const refreshImportsLive = useCallback(async () => {
    const seqAtStart = importLocalSeqRef.current;
    const persisted = normalizeImportResult(
      await mvFetchJson<AssetImportResult>(
        `/api/assets/imports?projectId=${encodeURIComponent(projectId)}`,
        {},
        {
          cacheKey: `asset-import-summary:${projectId}`,
          cacheTtlMs: 3_000,
          forceRefresh: true,
          retries: 0,
          timeoutMs: 12_000,
          trackLoading: false,
        },
      ),
    );
    if (persisted.projectId !== projectId) return;
    // حُذفت ورقة أو أُعيدت تسميتها هنا بعد بدء الطلب، أو عملية جارية: الرد قديم، ويُعاد بعد انتهائها.
    if (importLocalSeqRef.current !== seqAtStart || importLiveBusyRef.current) {
      importLiveMissedRef.current = true;
      return;
    }
    importLiveMissedRef.current = false;
    const next = persisted.summary.sheets.length > 0 ? persisted : null;
    setImportResult((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
    if (next) syncStoredActiveSheetRef(next);
    else writeActiveImportSheetRef(projectId, null);
  }, [projectId, syncStoredActiveSheetRef]);
  useMvLiveRefresh(projectId, refreshImportsLive, {
    resources: ["assets"],
    enabled: importHydrated,
    paused: importLiveBusy,
  });
  useEffect(() => {
    if (!importHydrated || importLiveBusy || !importLiveMissedRef.current) return;
    importLiveMissedRef.current = false;
    void refreshImportsLive().catch(() => undefined);
  }, [importHydrated, importLiveBusy, refreshImportsLive]);

  const handleDeleteAll = async () => {
    if (!canDelete) return;
    if (!importResult) return;
    if (!window.confirm(t("import.assetData.deleteAllConfirm"))) return;
    setIsDeletingAll(true);
    setUploadError("");
    let deletedCount = 0;
    try {
      const sheetsToDelete = withSheetImportIds(importResult).summary.sheets;
      for (const s of sheetsToDelete) {
        const qs = new URLSearchParams({
          projectId,
          importId: s.importId,
          sheetName: s.sheetName,
        });
        const res = await fetch(`/api/assets/import-sheet?${qs.toString()}`, {
          method: "DELETE",
          credentials: "include",
        });
        if (!res.ok) {
          const text = await res.text();
          let msg = t("import.assetData.deleteSheetFailed");
          try {
            const j = JSON.parse(text) as { message?: string | string[] };
            if (j.message) msg = Array.isArray(j.message) ? j.message.join(" ") : j.message;
          } catch { /* ignore */ }
          throw new Error(msg);
        }
        deletedCount += 1;
      }
      importTouchedRef.current = true;
      importLocalSeqRef.current += 1;
      setImportResult(null);
      writeActiveImportSheetRef(projectId, null);
      setViewingSheet(null);
      setRefreshToken((c) => c + 1);
      toast({ description: t("import.deletedAllSheets") });
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : t("import.assetData.deleteAllFailed"));
      if (deletedCount > 0) {
        // حُذف جزء فقط: القائمة من الخادم بدل بقاء أوراق محذوفة على الشاشة
        importTouchedRef.current = true;
        importLocalSeqRef.current += 1;
        try {
          const fresh = normalizeImportResult(
            await mvFetchJson<AssetImportResult>(
              `/api/assets/imports?projectId=${encodeURIComponent(projectId)}`,
              {},
              { cacheKey: `asset-import-summary:${projectId}`, forceRefresh: true, retries: 1, timeoutMs: 12_000, trackLoading: false },
            ),
          );
          const next = fresh.summary.sheets.length > 0 ? fresh : null;
          setImportResult(next);
          if (!next) writeActiveImportSheetRef(projectId, null);
          setViewingSheet(null);
        } catch {
          // تبقى رسالة الخطأ؛ التحديث التالي يجلب القائمة
        }
        setRefreshToken((c) => c + 1);
      }
    } finally {
      setIsDeletingAll(false);
    }
  };

  const handleDeleteSheet = async (sheet: AssetImportSheetStat) => {
    if (!canDelete) return;
    if (!importResult) return;
    const norm = withSheetImportIds(importResult);
    const sid = sheet.importId ?? norm.importId;
    if (!window.confirm(t("import.assetData.deleteSheetConfirm", { name: sheet.sheetName }))) return;
    setDeletingSheet(`${sid}:${sheet.sheetName}`);
    setUploadError("");
    try {
      const qs = new URLSearchParams({
        projectId,
        importId: sid,
        sheetName: sheet.sheetName,
      });
      const res = await fetch(`/api/assets/import-sheet?${qs.toString()}`, {
        method: "DELETE",
        credentials: "include",
      });
      const text = await res.text();
      if (!res.ok) {
        let msg = t("import.assetData.deleteSheetFailed");
        try {
          const j = JSON.parse(text) as { message?: string | string[] };
          if (j.message) msg = Array.isArray(j.message) ? j.message.join(" ") : j.message;
        } catch {
          if (text.length < 400) msg = text;
        }
        throw new Error(msg);
      }
      const next = stripSheetFromImportResult(importResult, sheet.sheetName, sid);
      importTouchedRef.current = true;
      importLocalSeqRef.current += 1;
      setImportResult(next);
      if (!next) writeActiveImportSheetRef(projectId, null);
      if (
        viewingSheet?.sheetName === sheet.sheetName &&
        (viewingSheet.importId ?? "") === sid
      ) {
        setViewingSheet(null);
      }
      setRefreshToken((c) => c + 1);
      toast({ description: t("import.assetData.deleteSheetSuccess", { name: sheet.sheetName }) });
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : t("import.assetData.deleteSheetFailed"));
    } finally {
      setDeletingSheet(null);
    }
  };

  const sheets = importResult?.summary.sheets ?? [];

  if (loading) {
    return (
      <div className="min-h-screen" dir={dir}>
        <MvTopBar breadcrumbs={[{ label: "..." }]} saveState="idle" />
        <MvPageLoading label={t("import.assetData.loading")} />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen" dir={dir}>
        <MvTopBar breadcrumbs={[{ label: t("import.assetData.breadcrumb") }]} saveState="error" />
        <MvErrorState
          title={t("import.assetData.openFailedTitle")}
          description={loadError ?? t("import.assetData.loadProjectFailed")}
          onRetry={() => void loadProject()}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-background-primary)]" dir={dir}>
      <MvTopBar
        breadcrumbs={[{ label: project?.name ?? projectId }, { label: t("import.assetData.breadcrumb") }]}
        saveState="idle"
      />

      <div
        className="border-b border-slate-200/90 bg-slate-50/95"
        style={{ borderColor: "var(--color-border-tertiary)" }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-start gap-2 px-3 py-2.5 md:px-5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 border-slate-200 bg-white text-[11px] text-slate-700 shadow-sm hover:bg-slate-50"
            onClick={() => navigate(MV_PROJECTS_TABLE_PATH)}
          >
            {t("import.assetData.backToProjects")}
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 gap-1.5 border-0 bg-[#0C447C] text-[11px] text-white shadow-sm hover:bg-[#0a3a66]"
            onClick={() => navigate(`/machine-valuation/${projectId}/workflow/asset-images`)}
          >
            <Images className="h-3.5 w-3.5" />
            {t("import.assetData.nextAssetImages")}
          </Button>
        </div>
      </div>

      {canImport ? <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={ACCEPTED_ASSET_FILES}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
          e.currentTarget.value = "";
        }}
      /> : null}

      <div className="mx-auto max-w-7xl space-y-2 px-3 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <DataImportSelector
              onSelectImport={canImport ? () => inputRef.current?.click() : undefined}
              onSelectCreate={canCreate ? () => void handleCreateManualSheet() : undefined}
              labels={{
                label: t("import.assetData.addDataLabel"),
                importFile: t("import.assetData.importData"),
                createSheet: t("import.assetData.addManually"),
              }}
            />
            {isUploading || isCreatingManual ? (
              <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {isCreatingManual ? t("import.assetData.creatingSheet") : t("import.assetData.importing")}
              </span>
            ) : null}
          </div>

          {canDelete && importResult ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeletingAll}
              onClick={() => void handleDeleteAll()}
              className="h-7 gap-1 text-[10px] text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              {isDeletingAll ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Trash2 className="h-3 w-3" />
              )}
              {t("import.assetData.deleteAll")}
            </Button>
          ) : null}
        </div>

        {uploadError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
            {uploadError}
          </div>
        ) : null}

        {sheets.length > 0 ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sheets.map((s) => {
              const sid = s.importId ?? importResult?.importId ?? "";
              const busy = deletingSheet === `${sid}:${s.sheetName}`;
              return (
                <button
                  key={`${sid}:${s.sheetName}`}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    originalSheetNameRef.current = s.sheetName;
                    writeActiveImportSheetRef(projectId, { importId: sid, sheetName: s.sheetName });
                    setViewingSheet(s);
                  }}
                  className={cn(
                    "group flex items-center gap-2.5 rounded-lg border bg-white p-2.5 text-right shadow-sm transition",
                    "hover:border-sky-300 hover:shadow-md",
                    busy && "pointer-events-none opacity-50",
                  )}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700 transition group-hover:bg-sky-100">
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-semibold text-slate-900">
                      {mvDisplaySheetName(s.sheetName)}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {t("import.assetData.rowsColumns", {
                        rows: s.rowCount,
                        columns: s.columnCount,
                      })}
                    </p>
                  </div>
                  {canDelete ? <span
                    role="button"
                    tabIndex={0}
                    className="rounded p-1 text-slate-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteSheet(s);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.stopPropagation();
                        void handleDeleteSheet(s);
                      }
                    }}
                  >
                    {busy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Trash2 className="h-3 w-3" />
                    )}
                  </span> : null}
                </button>
              );
            })}
          </div>
        ) : !importResult ? (
          <div className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white/60 text-center">
            <FileSpreadsheet className="mb-2 h-7 w-7 text-slate-300" />
            <p className="text-[11px] text-slate-500">
              {t("import.assetData.emptyHint")}
            </p>
          </div>
        ) : (
          <p className="py-4 text-center text-[11px] text-slate-400">
            {t("import.assetData.noSheetsWithData")}
          </p>
        )}
      </div>

      <GridModal
        open={Boolean(viewingSheet) || manualGridOpen}
        onOpenChange={(open) => {
          if (!open) {
            setViewingSheet(null);
            setManualGridOpen(false);
            setSheetDisplayName(null);
            originalSheetNameRef.current = null;
          }
        }}
        title={sheetDisplayName ?? viewingSheet?.sheetName ?? manualSheetName ?? t("import.assetData.manualEntry")}
      >
        <SmartGrid
          projectId={projectId}
          importId={
            viewingSheet && importResult
              ? viewingSheet.importId ?? importResult.importId
              : manualImportId ?? ""
          }
          importSheetName={originalSheetNameRef.current ?? manualSheetName ?? undefined}
          assetType="other"
          omitAssetTypeFilter
          schemaAssetType="other"
          editOnSingleClick={canEdit}
          sheetColumns
          rowCheckboxColumn
          allowAppendImportRows={canEdit}
          quickAddMode={canEdit && manualGridOpen}
          displaySheetName={sheetDisplayName ?? viewingSheet?.sheetName ?? manualSheetName ?? t("import.assetData.manualEntry")}
          onSheetNameChange={canEdit ? (newName) => {
            const oldName = originalSheetNameRef.current ?? viewingSheet?.sheetName ?? manualSheetName ?? "";
            const impId =
              viewingSheet && importResult
                ? viewingSheet.importId ?? importResult.importId
                : manualImportId ?? "";

            if (!oldName || !impId || oldName === newName) {
              setSheetDisplayName(newName);
              return;
            }

            setSheetDisplayName(newName);

            void (async () => {
              try {
                const res = await fetch("/api/assets/rename-sheet", {
                  method: "PATCH",
                  credentials: "include",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ projectId, importId: impId, oldSheetName: oldName, newSheetName: newName }),
                });
                if (!res.ok) {
                  const body = await res.text().catch(() => "");
                  let msg = t("import.sheetRenameFailed");
                  try { const j = JSON.parse(body); if (j?.message) msg = Array.isArray(j.message) ? j.message.join(" ") : j.message; } catch {}
                  toast({ variant: "destructive", description: msg });
                  setSheetDisplayName(oldName);
                  return;
                }

                originalSheetNameRef.current = newName;
                if (viewingSheet) {
                  setViewingSheet((prev) => prev ? { ...prev, sheetName: newName } : prev);
                }
                importTouchedRef.current = true;
                importLocalSeqRef.current += 1;
                setImportResult((prev) => {
                  if (!prev) return prev;
                  return {
                    ...prev,
                    summary: {
                      ...prev.summary,
                      sheets: prev.summary.sheets.map((s) =>
                        s.sheetName === oldName && s.importId === impId
                          ? { ...s, sheetName: newName }
                          : s,
                      ),
                    },
                  };
                });
                toast({ description: t("import.sheetRenamed") });
              } catch {
                toast({ variant: "destructive", description: t("import.sheetRenameFailed") });
                setSheetDisplayName(oldName);
              }
            })();
          } : undefined}
          onSave={(_changes: CellChange[]) => {}}
          onSheetDimensionsChange={handleSheetDimensionsChange}
          refreshToken={refreshToken}
        />
      </GridModal>
    </div>
  );
}
