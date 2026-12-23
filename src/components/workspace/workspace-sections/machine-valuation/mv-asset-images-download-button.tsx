"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Folder, ImageIcon, Loader2, X } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { useMvI18n } from "./mv-i18n";

type DownloadPhase =
  | "preparing"
  | "folders"
  | "images"
  | "finalizing"
  | "completed"
  | "failed";

type AssetImagesDownloadProgress = {
  id: string;
  phase: DownloadPhase;
  folderTotal: number;
  foldersCompleted: number;
  imageTotal: number;
  imagesCompleted: number;
  bytesTotal: number;
  bytesProcessed: number;
  percent: number;
  currentFileName: string | null;
  error: string | null;
};

function initialProgress(id: string): AssetImagesDownloadProgress {
  return {
    id,
    phase: "preparing",
    folderTotal: 0,
    foldersCompleted: 0,
    imageTotal: 0,
    imagesCompleted: 0,
    bytesTotal: 0,
    bytesProcessed: 0,
    percent: 1,
    currentFileName: null,
    error: null,
  };
}

function makeDownloadId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `download-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function MvAssetImagesDownloadButton({
  projectId,
  className,
  children,
  title,
  disabled = false,
  buttonRef,
}: {
  projectId: string;
  className?: string;
  children: ReactNode;
  title?: string;
  disabled?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const { t, dir } = useMvI18n();
  const phaseLabels: Record<DownloadPhase, string> = {
    preparing: t("assetImages.download.phases.preparing"),
    folders: t("assetImages.download.phases.folders"),
    images: t("assetImages.download.phases.images"),
    finalizing: t("assetImages.download.phases.finalizing"),
    completed: t("assetImages.download.phases.completed"),
    failed: t("assetImages.download.phases.failed"),
  };
  const resolvedTitle = title ?? t("assetImages.download.title");

  const [progressVisible, setProgressVisible] = useState(false);
  const [progress, setProgress] = useState<AssetImagesDownloadProgress | null>(null);
  const pollingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeIdRef = useRef<string | null>(null);
  /** إطار مخفي يستقبل التنزيل: لو رجّع الخادم خطأ يظهر فيه هو، لا تخرج الصفحة من التطبيق. */
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  const stopPolling = useCallback(() => {
    if (pollingRef.current) clearTimeout(pollingRef.current);
    pollingRef.current = null;
  }, []);

  const removeFrame = useCallback(() => {
    frameRef.current?.remove();
    frameRef.current = null;
  }, []);

  useEffect(() => () => {
    stopPolling();
    // لا تُلغِ تنزيلًا جاريًا عند مغادرة الشاشة: أزل الإطار لاحقًا
    const frame = frameRef.current;
    frameRef.current = null;
    if (frame) setTimeout(() => frame.remove(), 10 * 60_000);
  }, [stopPolling]);

  useEffect(() => {
    if (progress?.phase !== "completed") return;
    const timeout = setTimeout(() => setProgressVisible(false), 5000);
    return () => clearTimeout(timeout);
  }, [progress?.phase]);

  const pollProgress = useCallback((downloadId: string, notFoundAttempts = 0, errorAttempts = 0) => {
    stopPolling();
    const run = async () => {
      if (activeIdRef.current !== downloadId) return;
      try {
        const response = await fetch(
          `/api/mv/projects/${encodeURIComponent(projectId)}/asset-image-files/download-progress/${encodeURIComponent(downloadId)}`,
          { cache: "no-store" },
        );
        if (response.status === 404 && notFoundAttempts < 30) {
          pollingRef.current = setTimeout(() => pollProgress(downloadId, notFoundAttempts + 1), 1000);
          return;
        }
        if (!response.ok) {
          throw new Error(t("assetImages.download.readStatusFailed", { status: response.status }));
        }
        const next = await response.json() as AssetImagesDownloadProgress;
        setProgress(next);
        if (next.phase === "completed" || next.phase === "failed") {
          activeIdRef.current = null;
          return;
        }
        pollingRef.current = setTimeout(() => pollProgress(downloadId), 1000);
      } catch (error) {
        if (activeIdRef.current !== downloadId) return;
        // خطأ شبكة واحد لا يعني فشل التنزيل: أعد السؤال حتى ‎5‎ مرات متتالية
        if (errorAttempts < 4) {
          pollingRef.current = setTimeout(
            () => pollProgress(downloadId, notFoundAttempts, errorAttempts + 1),
            2000,
          );
          return;
        }
        setProgress((current) => ({
          ...(current ?? initialProgress(downloadId)),
          phase: "failed",
          error: error instanceof Error ? error.message : t("assetImages.download.pollFailed"),
        }));
        activeIdRef.current = null;
      }
    };
    void run();
  }, [projectId, stopPolling, t]);

  const startDownload = useCallback(() => {
    if (disabled || activeIdRef.current) {
      if (activeIdRef.current) setProgressVisible(true);
      return;
    }
    const downloadId = makeDownloadId();
    activeIdRef.current = downloadId;
    setProgress(initialProgress(downloadId));
    setProgressVisible(true);

    removeFrame();
    const frame = document.createElement("iframe");
    frame.style.display = "none";
    frame.setAttribute("aria-hidden", "true");
    // التنزيل الناجح لا يغيّر محتوى الإطار؛ لو ظهر فيه نص فهو رد خطأ من الخادم
    frame.addEventListener("load", () => {
      if (activeIdRef.current !== downloadId) return;
      let text = "";
      try {
        text = frame.contentDocument?.body?.textContent?.trim() ?? "";
      } catch {
        return;
      }
      if (!text) return;
      let message = "";
      try {
        const data = JSON.parse(text) as { message?: unknown };
        if (typeof data.message === "string") message = data.message.trim();
      } catch {
        /* صفحة خطأ غير JSON: رسالة عامة */
      }
      stopPolling();
      activeIdRef.current = null;
      setProgress((current) => ({
        ...(current ?? initialProgress(downloadId)),
        phase: "failed",
        error: message || t("assetImages.download.phases.failed"),
      }));
    });
    frame.src = `/api/mv/projects/${encodeURIComponent(projectId)}/asset-image-files/download?downloadId=${encodeURIComponent(downloadId)}`;
    document.body.appendChild(frame);
    frameRef.current = frame;
    pollingRef.current = setTimeout(() => pollProgress(downloadId), 500);
  }, [disabled, pollProgress, projectId, removeFrame, stopPolling, t]);

  const phase = progress?.phase ?? "preparing";
  const isDone = phase === "completed";
  const isFailed = phase === "failed";
  const percent = Math.max(0, Math.min(100, Math.round(progress?.percent ?? 0)));

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={startDownload}
        disabled={disabled}
        title={resolvedTitle}
        aria-label={resolvedTitle}
        className={className}
      >
        {children}
      </button>

      {progressVisible && progress && typeof document !== "undefined" ? createPortal(
        <div
          dir={dir}
          role="status"
          aria-live="polite"
          className="fixed bottom-4 start-4 z-[100] w-[min(22rem,calc(100vw-2rem))] animate-in fade-in slide-in-from-bottom-2 rounded-xl border border-slate-200 bg-white p-3.5 text-start shadow-2xl"
        >
          <div className="flex items-center gap-2.5">
            <div className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
              isDone ? "bg-emerald-100 text-emerald-700" : isFailed ? "bg-red-100 text-red-700" : "bg-sky-100 text-sky-700",
            )}>
              {isDone ? <CheckCircle2 className="h-4 w-4" /> : isFailed ? <AlertCircle className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black text-slate-900">{t("assetImages.download.title")}</p>
              <p className={cn("mt-0.5 truncate text-[11px] font-medium", isFailed ? "text-red-600" : "text-slate-500")}>
                {isFailed ? (progress.error || phaseLabels.failed) : phaseLabels[phase]}
              </p>
            </div>
            <span className="text-sm font-black tabular-nums text-slate-800">{percent}%</span>
            <button
              type="button"
              onClick={() => setProgressVisible(false)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label={t("assetImages.download.hideProgress")}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <Progress dir="ltr" value={percent} className="mt-3 h-1.5 bg-slate-100 [&>div]:bg-emerald-600" />

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-slate-500">
                <Folder className="h-3.5 w-3.5 text-sky-600" /> {t("assetImages.download.folders")}
              </span>
              <span className="font-black tabular-nums text-slate-900">
                {progress.foldersCompleted} / {progress.folderTotal}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-slate-500">
                <ImageIcon className="h-3.5 w-3.5 text-emerald-600" /> {t("assetImages.download.images")}
              </span>
              <span className="font-black tabular-nums text-slate-900">
                {progress.imagesCompleted} / {progress.imageTotal}
              </span>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
