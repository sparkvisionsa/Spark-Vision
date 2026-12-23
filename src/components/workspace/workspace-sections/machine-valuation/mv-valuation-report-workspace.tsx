"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  startTransition,
  type ReactNode,
  type RefObject,
} from "react";
import { getUploads } from "@/lib/mv-background-uploads";
import { fetchAttachmentSnapshot, watchAttachmentSnapshot, attachmentFields, type AttachmentSnapshot } from "@/lib/mv-attachment-sync";
import { settleMvMediaWrites } from "@/lib/mv-media-writes";
import { useMvLiveRefresh } from "./mv-realtime";
import { attachmentKnownIds } from "@/lib/mv-attachment-uploads";
import { systemArabicFont as reportFont } from "@/lib/system-fonts";
import {
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  Eye,
  FileText,
  FileType,
  ImageIcon,
  ListTree,
  Loader2,
  PencilRuler,
  Presentation,
  RotateCcw,
  Ruler,
  Save,
  Settings2,
  Sliders,
  X,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useProductPermissions } from "@/hooks/use-product-permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog,  DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { MvDialogContent } from "./mv-dialog";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { SystemTemplateReportPreview } from "@/components/system-template-report-preview";
import {
  MvProjectReportHeader,
  readVisitedSimpleReportSteps,
  writeVisitedSimpleReportSteps,
} from "./mv-simple-report-navigation";
import type {
  MvDriveFile,
  MvCompanyAiReportTemplate,
  MvCompanyReportCustomSection,
  MvCompanyReportSystemTemplate,
  MvCompanyReportSystemTemplateDefinition,
  MvCompanyReportSectionModel,
  MvProject,
  MvProjectReportData,
  MvReportPageOrientationPreference,
  MvReportEditableSection,
  MvSubProject,
  PicAssetImage,
} from "./types"
import {
  emptyValuationAccountingStore,
  mergeValuationAccountingStores,
  parseValuationAccountingStoreFromApi,
  readValuationAccountingStore,
  resolveValuationAccountingImageSrc,
  valuationAccountingStoreForApi,
  writeValuationAccountingStore,
  type MvValuationAccountingImage,
  type MvValuationAccountingStore,
} from "./mv-valuation-accounting-store";
import {
  clientDocumentImagesForReport,
  mergeClientDocumentsStores,
  parseClientDocumentsStoreFromApi,
  readClientDocumentsStore,
  resolveClientDocumentImageSrc,
  writeClientDocumentsStore,
  type MvClientDocumentsStore,
} from "./mv-client-documents-store";
import {
  readSceCertificateStore,
  writeSceCertificateStore,
  type MvSceCertificateStore,
} from "./mv-sce-certificate-store";
import { MvReportExportMenu, type MvReportExportFormat } from "./mv-report-export-menu";
import { MvTaqeemApprovePdfButton, type MvExportedReportPdf } from "./mv-taqeem-approve-pdf-button";
import { MvWordTemplateModal, type MvReportTemplateTab } from "./mv-word-template-modal";
import { buildMvWordImageLayout } from "./mv-word-template-settings";
import {
  downloadMergedReportFiles,
  mergeWordReportTemplateSmart,
  prepareMvWordMergeInput,
} from "@/lib/mv-word-template";
import { MvReportImagesControlPanel } from "./mv-report-images-control-panel";
import { mvAutoPdfDownloadStorageKey, postReportPdfExportToParent } from "./mv-home-routes";
import { useMvInPageNavigation } from "./mv-inpage-navigation";
import { MV_WORKFLOW_SESSION, readMvWorkflowSessionJson, writeMvWorkflowSessionJson } from "./mv-workflow-session-cache";
import { fetchWithRetry, mapWithConcurrency } from "./mv-concurrent-fetch";
import { useAuthTracking } from "@/components/auth-tracking-provider";
import { downloadDocxFromSheets, type DocxSheetSource } from "@/lib/docx-export";
import { downloadPptxFromPngSlides, type PptxImageSlide } from "@/lib/pptx-export";
import { MvWorkflowPageFrame } from "./mv-workflow-page-frame";
import { MvErrorState } from "./mv-ui";
import { mvErrorMessage, mvFetchJson } from "./mv-api-client";
import { loadMvCompanyReportDefaults } from "./mv-company-report-defaults";
import { useMvI18n, getMvT, type MvT } from "./mv-i18n";
import { ReportRichSelectionToolbar } from "./mv-report-rich-selection-toolbar";
import { MvValuationReportDocumentBody } from "./mv-valuation-report-document-body";
import {
  MV_DEFAULT_NARRATIVE_B1,
  MV_DEFAULT_NARRATIVE_B2,
  MV_DEFAULT_NARRATIVE_B3,
  MV_DEFAULT_NARRATIVE_B4,
} from "./mv-valuation-report-narrative-defaults";
import { MV_REPORT_SCROLL_ANCHOR_ORDER, MV_REPORT_TOC_ROWS } from "./mv-valuation-report-toc";
import { ReportViewportScaleContext } from "./mv-report-viewport-scale";
import { sanitizeCloneColorsForHtml2Canvas } from "@/lib/html2canvas-safe-colors";
import { createCaptureScopeFilter } from "@/lib/html2canvas-capture-scope";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { collectReportTemplateDataGaps, formatGapPages, type ReportTemplateDataGap } from "./mv-report-data-audit";
import { normalizeAssetPhotoFit, type AssetPhotoFit } from "./mv-asset-photo-grid";
import {
  normalizeReportPreparerOptions,
  normalizeReportTeam,
  type MvReportPreparerOption,
} from "./mv-report-preparers";
import {
  MV_DEFAULT_REPORT_SECTION_MODEL_ID,
  getReportSectionModel,
  isCompactDefaultReportSectionModel,
  materializeReportSectionModel,
  normalizeReportSectionModels,
  reportSectionModelAnchor,
  reportSectionModelItemAnchor,
} from "./mv-report-section-models";

function applyMvReportCaptureClone(clonedDoc: Document, clonedElement?: HTMLElement) {
  const stableCaptureStyle = clonedDoc.createElement("style");
  stableCaptureStyle.textContent = `
    [data-mv-report-sheet] {
      animation: none !important;
      opacity: 1 !important;
      transform: none !important;
      filter: none !important;
      transition: none !important;
      box-sizing: border-box !important;
      overflow: hidden !important;
      -webkit-font-smoothing: antialiased !important;
      -moz-osx-font-smoothing: grayscale !important;
    }
    [data-mv-report-sheet][data-mv-report-orientation="portrait"] {
      width: 210mm !important;
      height: 297mm !important;
      min-width: 210mm !important;
      max-width: 210mm !important;
      min-height: 297mm !important;
      max-height: 297mm !important;
    }
    [data-mv-report-sheet][data-mv-report-orientation="landscape"] {
      width: 297mm !important;
      height: 210mm !important;
      min-width: 297mm !important;
      max-width: 297mm !important;
      min-height: 210mm !important;
      max-height: 210mm !important;
    }
    [data-mv-report-page-content] {
      min-height: 0 !important;
      overflow: hidden !important;
    }
    [data-mv-report-footer] {
      flex-shrink: 0 !important;
    }
    [data-mv-report-sheet] * {
      -webkit-font-smoothing: antialiased !important;
    }
    [data-mv-report-sheet] img,
    [data-mv-report-sheet] picture img {
      image-rendering: auto !important;
    }
    [data-mv-annex-hq-wrap] {
      transform: none !important;
      width: 100% !important;
    }
  `;
  clonedDoc.head.appendChild(stableCaptureStyle);
  clonedDoc.querySelectorAll(".mv-report-chrome").forEach((n) => n.remove());
  clonedDoc.querySelectorAll<HTMLElement>("[data-mv-report-scale-viewport]").forEach((el) => {
    el.style.overflow = "visible";
    el.style.maxWidth = "none";
  });
  clonedDoc.querySelectorAll<HTMLElement>("[data-mv-report-scale-shell]").forEach((el) => {
    el.style.transform = "none";
    el.style.transformOrigin = "top left";
    el.style.willChange = "auto";
  });
  clonedDoc.querySelectorAll<HTMLElement>("[data-mv-report-sheet]").forEach((el) => {
    el.style.margin = "0";
    el.style.marginBottom = "0";
    el.style.transform = "none";
    el.style.opacity = "1";
    el.style.filter = "none";
    el.style.animation = "none";
    el.style.transition = "none";
    el.style.boxShadow = "none";
    el.style.borderRadius = "0";
  });
  clonedDoc.querySelectorAll<HTMLElement>("[data-mv-report-sheet], [data-mv-report-sheet] *").forEach((el) => {
    el.style.letterSpacing = "0";
    el.style.fontKerning = "normal";
    el.style.textRendering = "optimizeLegibility";
    el.style.fontFeatureSettings = '"liga" 1, "calt" 1, "kern" 1';
  });
  clonedDoc.querySelectorAll("img").forEach((raw) => {
    raw.setAttribute("loading", "eager");
    raw.setAttribute("decoding", "sync");
  });
  // A zero-sized canvas is legal in the live DOM, but Chromium rejects it
  // when html2canvas later supplies it to CanvasRenderingContext2D.createPattern.
  // The canvas contains no drawable pixels at that size, so a transparent 1px
  // placeholder is the lossless capture equivalent and prevents the export
  // from aborting before the affected page is rendered.
  const captureRoot = clonedElement ?? clonedDoc.body;
  const clonedCanvases = [
    ...(captureRoot.tagName === "CANVAS" ? [captureRoot as HTMLCanvasElement] : []),
    ...Array.from(captureRoot.querySelectorAll<HTMLCanvasElement>("canvas")),
  ];
  clonedCanvases.forEach((canvas) => {
    if (canvas.width < 1) canvas.width = 1;
    if (canvas.height < 1) canvas.height = 1;
  });
  clonedDoc.querySelectorAll("input.mv-report-preparer-field").forEach((raw) => {
    const inp = raw as HTMLInputElement;
    const span = clonedDoc.createElement("span");
    span.textContent = inp.value.trim() || "—";
    span.className = "my-1 block text-[12px] font-semibold text-slate-900";
    inp.replaceWith(span);
  });
  // html2canvas cannot parse color()/color-mix()/oklch() — convert them to rgba on the clone.
  sanitizeCloneColorsForHtml2Canvas(clonedDoc, clonedElement ?? clonedDoc.body);
}

/**
 * html2canvas can also create an internal zero-sized canvas while resolving a
 * repeated CSS background (so it is not present in `onclone`). Chromium throws
 * instead of returning `null` from createPattern in that case. Guard only for
 * the lifetime of one report capture and restore the native method immediately.
 */
async function withSafeReportCanvasPatterns<T>(capture: () => Promise<T>): Promise<T> {
  if (typeof window === "undefined" || typeof window.CanvasRenderingContext2D === "undefined") {
    return capture();
  }
  const prototype = window.CanvasRenderingContext2D.prototype;
  const nativeCreatePattern = prototype.createPattern;
  prototype.createPattern = function safeCreatePattern(
    image: CanvasImageSource,
    repetition: string | null,
  ): CanvasPattern | null {
    if (
      typeof window.HTMLCanvasElement !== "undefined" &&
      image instanceof window.HTMLCanvasElement &&
      (image.width < 1 || image.height < 1)
    ) {
      return null;
    }
    return nativeCreatePattern.call(this, image, repetition);
  };
  try {
    return await capture();
  } finally {
    prototype.createPattern = nativeCreatePattern;
  }
}

function isReportChromeNode(node: Element) {
  return node.classList?.contains("mv-report-chrome") ?? false;
}

function mvExportToastDescription(error: unknown, fallbackKey: string, t: MvT): string {
  if (!(error instanceof Error)) return t(fallbackKey);
  if (error.message.startsWith("report.")) {
    return t(error.message, (error as Error & { i18nVars?: Record<string, string | number> }).i18nVars);
  }
  // رسائلنا ورسائل الخادم عربية؛ رسالة تقنية إنجليزية (html2canvas / jsPDF) تبقى في السجل فقط
  if (/[\u0600-\u06FF]/.test(error.message)) return error.message;
  console.error("report export failed", error);
  return t(fallbackKey);
}

/** يضمن التقاط الصفحات العريضة والمحتوى الممتد دون قص في html2canvas */
const CSS_PX_PER_MM = 96 / 25.4;

function expectedA4CssBox(landscape: boolean) {
  return {
    w: Math.round((landscape ? 297 : 210) * CSS_PX_PER_MM),
    h: Math.round((landscape ? 210 : 297) * CSS_PX_PER_MM),
  };
}

function getSheetPixelBox(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  const landscape = el.dataset.mvReportOrientation === "landscape";
  const expected = expectedA4CssBox(landscape);
  const w = Math.max(Math.ceil(rect.width), el.offsetWidth, expected.w, 1);
  const h = Math.max(Math.ceil(rect.height), el.offsetHeight, expected.h, 1);
  return { w, h };
}

/**
 * A report sheet is physically A4.  If a non-flowing block grows past the
 * available body (for example a pasted rich-text annex), exporting only the
 * visible rectangle would silently cut it from the PDF.  The normal report
 * paths paginate before this check; this is the final guard for unusual user
 * content and custom templates.
 */
function assertReportSheetsFit(root: HTMLElement) {
  const overflowing: string[] = [];
  const sheets = Array.from(root.querySelectorAll<HTMLElement>("[data-mv-report-sheet]"));

  sheets.forEach((sheet, index) => {
    const body = sheet.querySelector<HTMLElement>("[data-mv-report-page-content]");
    const footer = sheet.querySelector<HTMLElement>("[data-mv-report-footer]");
    const bodyOverflowY = body ? body.scrollHeight - body.clientHeight : 0;
    const bodyOverflowX = body ? body.scrollWidth - body.clientWidth : 0;
    const footerOverflowY = footer ? footer.scrollHeight - footer.clientHeight : 0;
    const footerOverflowX = footer ? footer.scrollWidth - footer.clientWidth : 0;
    if (bodyOverflowY > 6 || bodyOverflowX > 6 || footerOverflowY > 6 || footerOverflowX > 6) {
      overflowing.push(String(index + 1));
    }
  });

  if (overflowing.length > 0) {
    const listed = overflowing.slice(0, 5).join("، ");
    const suffix = overflowing.length > 5 ? "…" : "";
    // مفتاح ترجمة + أرقام الصفحات: يُعرض بلغة الواجهة في رسالة التصدير
    throw Object.assign(new Error("report.export.pageOverflow"), { i18nVars: { pages: `${listed}${suffix}` } });
  }
}

/**
 * دقة لقطة الشاشة — توازن بين وضوح النص/الصور وسرعة التصدير.
 */
const REPORT_PDF_CAPTURE_SCALE_PORTRAIT = 2.65;
const REPORT_PDF_CAPTURE_SCALE_LANDSCAPE = 2.45;
/** حد أمان للبكسل — يمنع تجاوز ذاكرة المتصفح ويبطئ html2canvas */
const REPORT_PDF_CAPTURE_MAX_MEGAPIXELS = 48;
const REPORT_PDF_CAPTURE_MIN_SCALE = 0.25;
/** JPEG أسرع بكثير من PNG داخل jsPDF */
const REPORT_PDF_JPEG_QUALITY = 0.91;

function resolveReportPdfCaptureScale(boxW: number, boxH: number, landscape: boolean): number {
  const preferred = landscape ? REPORT_PDF_CAPTURE_SCALE_LANDSCAPE : REPORT_PDF_CAPTURE_SCALE_PORTRAIT;
  const areaPixels = Math.max(1, boxW * boxH);
  const cap = Math.sqrt((REPORT_PDF_CAPTURE_MAX_MEGAPIXELS * 1_000_000) / areaPixels);
  const next = Math.max(REPORT_PDF_CAPTURE_MIN_SCALE, Math.min(preferred, cap));
  return Math.round(next * 1000) / 1000;
}

function reportPdfPageMetrics(landscape: boolean) {
  return landscape
    ? { orientation: "l" as const, pdfW: 841.89, pdfH: 595.28 }
    : { orientation: "p" as const, pdfW: 595.28, pdfH: 841.89 };
}

function resolveReportPdfSliceCssHeight(boxW: number, boxH: number, landscape: boolean) {
  const { pdfW, pdfH } = reportPdfPageMetrics(landscape);
  const expected = expectedA4CssBox(landscape);
  const fullPageHeight = Math.max(expected.h, Math.round(boxW * (pdfH / pdfW)));
  return boxH <= fullPageHeight + 4 ? Math.max(1, boxH) : Math.max(1, fullPageHeight);
}

async function canvasToReportJpegBytes(
  canvas: HTMLCanvasElement,
  quality = REPORT_PDF_JPEG_QUALITY,
) {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (next) => {
        if (next) resolve(next);
        else reject(new Error("report.export.pdfCompressFailed"));
      },
      "image/jpeg",
      quality,
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

async function canvasToReportPngBytes(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (next) => {
        if (next) resolve(next);
        else reject(new Error("report.export.pdfCompressFailed"));
      },
      "image/png",
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

function prepareReportCaptureLayout(root: HTMLElement) {
  const sheets = Array.from(root.querySelectorAll<HTMLElement>("[data-mv-report-sheet]"));
  const scaleShells = Array.from(root.querySelectorAll<HTMLElement>("[data-mv-report-scale-shell]"));
  const scaleViewports = Array.from(root.querySelectorAll<HTMLElement>("[data-mv-report-scale-viewport]"));
  const savedSheets = sheets.map((el) => ({
    el,
    animation: el.style.animation,
    transition: el.style.transition,
    opacity: el.style.opacity,
    transform: el.style.transform,
    filter: el.style.filter,
  }));
  const savedShells = scaleShells.map((el) => ({
    el,
    transform: el.style.transform,
    transformOrigin: el.style.transformOrigin,
    willChange: el.style.willChange,
  }));
  const savedViewports = scaleViewports.map((el) => ({
    el,
    width: el.style.width,
    height: el.style.height,
    minHeight: el.style.minHeight,
    maxWidth: el.style.maxWidth,
    overflow: el.style.overflow,
  }));

  for (const el of sheets) {
    el.style.animation = "none";
    el.style.transition = "none";
    el.style.opacity = "1";
    el.style.transform = "none";
    el.style.filter = "none";
  }

  for (const el of scaleShells) {
    el.style.transform = "none";
    el.style.transformOrigin = "top left";
    el.style.willChange = "auto";
  }

  for (const el of scaleViewports) {
    const shell = el.querySelector<HTMLElement>("[data-mv-report-scale-shell]");
    const width = shell ? Math.max(shell.scrollWidth, shell.offsetWidth, 1) : Math.max(el.scrollWidth, 1);
    const height = shell ? Math.max(shell.scrollHeight, shell.offsetHeight, 1) : Math.max(el.scrollHeight, 1);
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    el.style.minHeight = `${height}px`;
    el.style.maxWidth = "none";
    el.style.overflow = "visible";
  }

  return () => {
    for (const item of savedViewports) {
      item.el.style.width = item.width;
      item.el.style.height = item.height;
      item.el.style.minHeight = item.minHeight;
      item.el.style.maxWidth = item.maxWidth;
      item.el.style.overflow = item.overflow;
    }
    for (const item of savedShells) {
      item.el.style.transform = item.transform;
      item.el.style.transformOrigin = item.transformOrigin;
      item.el.style.willChange = item.willChange;
    }
    for (const item of savedSheets) {
      item.el.style.animation = item.animation;
      item.el.style.transition = item.transition;
      item.el.style.opacity = item.opacity;
      item.el.style.transform = item.transform;
      item.el.style.filter = item.filter;
    }
  };
}

/**
 * Concurrency for parallel image downloads. Higher values shave seconds off
 * initial preview load when the asset gallery has many photos.
 */
const REPORT_IMAGE_DOWNLOAD_CONCURRENCY = 8;
const REPORT_IMAGE_RETRY_DELAYS_MS = [400, 900, 1800, 3400];
const REPORT_BACKGROUND_IMAGE_WARM_DELAY_MS = 40;
const REPORT_PREVIEW_WARM_IMAGE_LIMIT = 18;
const reportImageObjectUrlCache = new Map<string, string>();
const reportImagePromiseCache = new Map<string, Promise<string>>();

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function normalizeReportImageSrc(rawSrc: string) {
  if (!rawSrc || typeof window === "undefined") return rawSrc;
  try {
    return new URL(rawSrc, window.location.href).href;
  } catch {
    return rawSrc;
  }
}

function shouldCacheReportImage(rawSrc: string) {
  if (!rawSrc || typeof window === "undefined") return false;
  if (rawSrc.startsWith("data:") || rawSrc.startsWith("blob:")) return false;
  try {
    const url = new URL(rawSrc, window.location.href);
    return (
      url.origin === window.location.origin &&
      ((url.pathname.includes("/files/") && url.pathname.endsWith("/download")) ||
        url.pathname.startsWith("/uploads/company-report-templates/"))
    );
  } catch {
    return false;
  }
}

function getCachedReportImageSrc(rawSrc: string) {
  if (!shouldCacheReportImage(rawSrc)) return rawSrc;
  return reportImageObjectUrlCache.get(normalizeReportImageSrc(rawSrc)) ?? rawSrc;
}

async function fetchReportImageCached(rawSrc: string) {
  if (!shouldCacheReportImage(rawSrc)) return rawSrc;
  const key = normalizeReportImageSrc(rawSrc);
  const cached = reportImageObjectUrlCache.get(key);
  if (cached) return cached;
  const existing = reportImagePromiseCache.get(key);
  if (existing) return existing;

  const promise = (async () => {
    let lastError: unknown = null;
    for (let attempt = 0; attempt <= REPORT_IMAGE_RETRY_DELAYS_MS.length; attempt += 1) {
      try {
        const res = await fetch(key, {
          credentials: "include",
          cache: "force-cache",
        });
        if (res.status === 429 && attempt < REPORT_IMAGE_RETRY_DELAYS_MS.length) {
          await sleep(REPORT_IMAGE_RETRY_DELAYS_MS[attempt]! + Math.floor(Math.random() * 250));
          continue;
        }
        if (!res.ok) throw new Error(`Image download failed: ${res.status}`);
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        reportImageObjectUrlCache.set(key, objectUrl);
        return objectUrl;
      } catch (err) {
        lastError = err;
        if (attempt < REPORT_IMAGE_RETRY_DELAYS_MS.length) {
          await sleep(REPORT_IMAGE_RETRY_DELAYS_MS[attempt]!);
          continue;
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Image download failed");
  })();

  reportImagePromiseCache.set(key, promise);
  try {
    return await promise;
  } finally {
    reportImagePromiseCache.delete(key);
  }
}

async function preloadReportImageCache(
  srcs: string[],
  onProgress?: (done: number, total: number) => void,
) {
  const unique = Array.from(new Set(srcs.filter((src) => shouldCacheReportImage(src))));
  if (unique.length === 0) return;
  let done = 0;
  await mapWithConcurrency(unique, REPORT_IMAGE_DOWNLOAD_CONCURRENCY, async (src) => {
    try {
      await fetchReportImageCached(src);
    } catch {
      // A failed image should not block the whole report preview.
    } finally {
      done += 1;
      onProgress?.(done, unique.length);
    }
  });
}

/** يحمّل فقط الصور غير المخزّنة مسبقاً — أسرع عند التصدير المتكرر. */
async function preloadMissingReportImageCache(
  srcs: string[],
  onProgress?: (done: number, total: number) => void,
) {
  const unique = Array.from(new Set(srcs.filter((src) => shouldCacheReportImage(src))));
  if (unique.length === 0) return;
  const missing = unique.filter((src) => !reportImageObjectUrlCache.has(normalizeReportImageSrc(src)));
  let done = unique.length - missing.length;
  onProgress?.(done, unique.length);
  if (missing.length === 0) return;
  await mapWithConcurrency(missing, REPORT_IMAGE_DOWNLOAD_CONCURRENCY, async (src) => {
    try {
      await fetchReportImageCached(src);
    } catch {
      /* ignore */
    } finally {
      done += 1;
      onProgress?.(done, unique.length);
    }
  });
}

function applyCachedReportImageSrcs(root: HTMLElement) {
  root.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
    const raw = img.getAttribute("src") || img.currentSrc || img.src;
    if (!raw || !shouldCacheReportImage(raw)) return;
    const cached = reportImageObjectUrlCache.get(normalizeReportImageSrc(raw));
    if (cached && img.src !== cached) img.src = cached;
  });
}

async function prepareReportDocumentForCapture(root: HTMLElement): Promise<() => void> {
  await preloadMissingReportImageCache(collectReportImageSources(root));
  applyCachedReportImageSrcs(root);
  primeReportImagesForCapture(root);
  await waitForReportImages(root, 9000);
  await waitForReportFonts();
  const restoreLayout = prepareReportCaptureLayout(root);
  root.setAttribute("data-mv-report-capture", "1");
  await waitNextFrame();
  await waitForReportStableLayout(root, 1600);
  primeReportImagesForCapture(root);
  return () => {
    root.removeAttribute("data-mv-report-capture");
    restoreLayout();
  };
}

function reportDriveFileImageSrc(projectId: string, file: MvDriveFile) {
  const anyFile = file as MvDriveFile & { sourceUrl?: string };
  if (anyFile.sourceUrl) return anyFile.sourceUrl;
  return `/api/mv/projects/${projectId}/files/${file._id}/download`;
}

function reportValuationImageSrc(projectId: string, image: { dataUrl?: string; fileId?: string }) {
  return resolveValuationAccountingImageSrc(projectId, image);
}

function waitNextFrame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

function primeReportImagesForCapture(root: HTMLElement) {
  root.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
    img.loading = "eager";
    img.decoding = "sync";
    const src = img.currentSrc || img.getAttribute("src") || img.src;
    if (src && img.src !== src) img.src = src;
  });
}

async function waitForReportFonts() {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  try {
    await document.fonts.ready;
  } catch {
    // Capturing can continue with fallback fonts if the browser refuses a font promise.
  }
}

async function waitForReportImages(root: HTMLElement, timeoutMs = 9000) {
  const imgs = Array.from(root.querySelectorAll<HTMLImageElement>("img")).filter((img) => Boolean(img.src));
  if (imgs.length === 0) return;
  await Promise.allSettled(
    imgs.map(
      (img) =>
        (async () => {
          if (!img.complete) {
            await new Promise<void>((resolve) => {
              let finished = false;
              const finish = () => {
                if (finished) return;
                finished = true;
                window.clearTimeout(timer);
                img.removeEventListener("load", finish);
                img.removeEventListener("error", finish);
                resolve();
              };
              const timer = window.setTimeout(finish, timeoutMs);
              img.addEventListener("load", finish, { once: true });
              img.addEventListener("error", finish, { once: true });
            });
          }
          if (typeof img.decode === "function" && img.naturalWidth > 0) {
            try {
              await Promise.race([img.decode(), sleep(Math.min(timeoutMs, 800))]);
            } catch {
              /* continue */
            }
          }
        })(),
    ),
  );
}

async function waitForReportStableLayout(root: HTMLElement, timeoutMs = 900) {
  const startedAt = performance.now();
  let previous = "";
  let stableFrames = 0;
  while (performance.now() - startedAt < timeoutMs) {
    await waitNextFrame();
    const sheets = Array.from(root.querySelectorAll<HTMLElement>("[data-mv-report-sheet]"));
    const flowRoots = Array.from(root.querySelectorAll<HTMLElement>("[data-mv-report-flow-ready]"));
    const allFlowsReady = flowRoots.every((flow) => flow.dataset.mvReportFlowReady === "true");
    const next = sheets
      .map((sheet) => {
        const box = getSheetPixelBox(sheet);
        const rect = sheet.getBoundingClientRect();
        const body = sheet.querySelector<HTMLElement>("[data-mv-report-page-content]");
        const bodyMetrics = body
          ? `${body.clientWidth}x${body.clientHeight}:${body.scrollWidth}x${body.scrollHeight}`
          : "cover";
        const flowWindows = Array.from(sheet.querySelectorAll<HTMLElement>("[data-mv-flow-window]"))
          .map((window) => `${window.offsetHeight}:${window.scrollHeight}:${window.dataset.mvFlowOffset ?? "0"}`)
          .join(",");
        return `${box.w}x${box.h}@${Math.round(rect.top)}:${Math.round(rect.left)}:${bodyMetrics}:${flowWindows}`;
      })
      .join("|") + `#flows:${flowRoots.length}:${allFlowsReady ? "ready" : "pending"}`;
    if (next && allFlowsReady && next === previous) {
      stableFrames += 1;
      if (stableFrames >= 2) return;
    } else {
      stableFrames = 0;
    }
    previous = next;
  }
}

function collectReportImageSources(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLImageElement>("img"))
    .map((img) => img.getAttribute("src") || img.currentSrc || img.src)
    .filter((src): src is string => Boolean(src));
}

/**
 * يعرض التقرير بمقياس يتناسب مع عرض اللوحة (بدون شريط تمرير أفقي)
 * مع الحفاظ على مقاسات A4 المنطقية للتصدير — يشبه عرض PDF مُقَيَّماً للنافذة.
 */
function ReportViewportFit({
  scrollRef,
  gutterPx,
  children,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  gutterPx: number;
  children: ReactNode;
}) {
  const { dir } = useMvI18n();
  const innerRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{ s: number; boxW: number; boxH: number }>({
    s: 1,
    boxW: 0,
    boxH: 0,
  });

  const recalc = useCallback(() => {
    const sc = scrollRef.current;
    const inner = innerRef.current;
    if (!sc || !inner) return;
    requestAnimationFrame(() => {
      const W = Math.max(1, inner.scrollWidth, inner.offsetWidth);
      const H = Math.max(1, inner.scrollHeight, inner.offsetHeight);
      const avail = Math.max(0, sc.clientWidth - gutterPx);
      const s = avail > 0 ? Math.min(1, Math.max(0.12, avail / W)) : 1;
      const next = { s, boxW: W * s, boxH: H * s };
      setLayout((prev) =>
        Math.abs(prev.s - next.s) < 0.001 &&
        Math.abs(prev.boxW - next.boxW) < 0.5 &&
        Math.abs(prev.boxH - next.boxH) < 0.5
          ? prev
          : next,
      );
    });
  }, [scrollRef, gutterPx]);

  useLayoutEffect(() => {
    recalc();
    const sc = scrollRef.current;
    const inner = innerRef.current;
    if (!sc) return;
    const roScroll = new ResizeObserver(recalc);
    roScroll.observe(sc);
    const roInner = inner ? new ResizeObserver(recalc) : null;
    if (inner) roInner!.observe(inner);
    window.addEventListener("orientationchange", recalc);
    return () => {
      roScroll.disconnect();
      roInner?.disconnect();
      window.removeEventListener("orientationchange", recalc);
    };
  }, [recalc, scrollRef]);

  useEffect(() => {
    recalc();
    const frame = requestAnimationFrame(() => recalc());
    const timer = window.setTimeout(recalc, 80);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [children, recalc]);

  return (
    /* LTR هنا فقط لضبط المقياس ومنع قصّ جانبي عند ‎dir=rtl‎ في الصفحة */
    <div className="flex w-full justify-center" dir="ltr">
      <div
        data-mv-report-scale-viewport
        className="mx-auto max-w-full overflow-hidden rounded-lg shadow-[0_1px_0_0_rgba(15,23,42,0.06)] ring-1 ring-slate-900/[0.04]"
        style={{
          width: layout.boxW > 0 ? layout.boxW : "fit-content",
          maxWidth: "100%",
          height: layout.boxH > 0 ? layout.boxH : "auto",
          minHeight: layout.boxH > 0 ? layout.boxH : undefined,
        }}
      >
        <div
          ref={innerRef}
          data-mv-report-scale-shell
          dir={dir}
          className="inline-block align-top will-change-transform"
          style={{
            transform: `translateZ(0) scale(${layout.s})`,
            transformOrigin: "top left",
            backfaceVisibility: "hidden",
          }}
        >
          <ReportViewportScaleContext.Provider value={layout.s}>
            {children}
          </ReportViewportScaleContext.Provider>
        </div>
      </div>
    </div>
  );
}

function resolveMvCompanyLogo(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.trim();
  if (!t) return null;
  if (t.startsWith("data:image/")) return t;
  if (t.startsWith("http://") || t.startsWith("https://")) return t;
  if (t.startsWith("/")) return t;
  return null;
}

interface MvValuationReportWorkspaceProps {
  projectId: string;
  variant?: "standalone" | "embedded-system";
}

type ReportSectionId = string;
type ReportPageOrientations = Record<string, MvReportPageOrientationPreference>;

const MV_REPORT_NAV_GROUPS = (t: MvT): Array<{
  title: string;
  anchor: ReportSectionId;
  icon: ReactNode;
  activeAnchors: string[];
}> => [
  {
    title: t("report.nav.coverSections"),
    anchor: "report-cover",
    icon: <ClipboardList className="h-3 w-3" />,
    activeAnchors: [
      "report-cover",
      "report-toc",
      ...MV_REPORT_TOC_ROWS.filter((row) => row.anchor.startsWith("mv-toc-") && row.anchor !== "mv-toc-24").map(
        (row) => row.anchor,
      ),
    ],
  },
  {
    title: t("report.nav.opinionSection"),
    anchor: "mv-toc-24",
    icon: <FileText className="h-3 w-3" />,
    activeAnchors: ["mv-toc-24"],
  },
  {
    title: t("report.nav.accountsSection"),
    anchor: "mv-annex-1",
    icon: <FileText className="h-3 w-3" />,
    activeAnchors: ["mv-annex-1"],
  },
  {
    title: t("report.nav.assetImagesSection"),
    anchor: "mv-annex-2",
    icon: <ImageIcon className="h-3 w-3" />,
    activeAnchors: ["mv-annex-2"],
  },
  {
    title: t("report.nav.otherFilesSection"),
    anchor: "mv-annex-3",
    icon: <FileText className="h-3 w-3" />,
    activeAnchors: ["mv-annex-3"],
  },
  {
    title: t("report.nav.registrationSection"),
    anchor: "mv-annex-sce",
    icon: <FileText className="h-3 w-3" />,
    activeAnchors: ["mv-annex-sce"],
  },
  {
    title: t("report.nav.closingPage"),
    anchor: "mv-report-closing",
    icon: <FileText className="h-3 w-3" />,
    activeAnchors: ["mv-report-closing"],
  },
];

function isReportNavGroupActive(activeSection: ReportSectionId, activeAnchors: string[]) {
  return activeAnchors.some((anchor) => activeSection === anchor || activeSection.startsWith(`${anchor}-`));
}

/** Resolve an exact anchor inside this report, never from another document instance. */
function findReportAnchor(root: HTMLElement | null, id: string): HTMLElement | null {
  if (!root) return null;
  if (root.id === id) return root;
  return Array.from(root.querySelectorAll<HTMLElement>("[id]")).find((element) => element.id === id) ?? null;
}

const REPORT_MODEL_NATIVE_SECTION_ANCHORS = new Set([
  "report-cover",
  "mv-annex-1",
  "mv-annex-2",
  "mv-annex-3",
  "mv-report-closing",
]);

type ReportSignatureRow = {
  id: string;
  name: string;
  jobTitle: string;
  roleLabel: string;
  membershipNo: string;
  signatureImageDataUrl: string;
  isCompanyAdmin: boolean;
};

type PreparerFieldEdits = Record<string, { name: string; roleLabel: string; membershipNo: string }>;

function newId() {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `r-${Date.now()}-${Math.random()}`;
}

function migratePreparerFieldEdits(bundle: {
  preparerFieldEdits?: unknown;
  signatureRows?: unknown;
} | null | undefined): PreparerFieldEdits {
  if (!bundle) return {};
  const direct = bundle.preparerFieldEdits;
  if (direct && typeof direct === "object" && !Array.isArray(direct)) {
    const out: PreparerFieldEdits = {};
    for (const [k, v] of Object.entries(direct as Record<string, unknown>)) {
      if (!v || typeof v !== "object" || Array.isArray(v)) continue;
      const o = v as { name?: unknown; roleLabel?: unknown; membershipNo?: unknown };
      out[k] = {
        name: typeof o.name === "string" ? o.name : "",
        roleLabel: typeof o.roleLabel === "string" ? o.roleLabel : "",
        membershipNo: typeof o.membershipNo === "string" ? o.membershipNo : "",
      };
    }
    return out;
  }
  const legacy = bundle.signatureRows;
  if (!Array.isArray(legacy)) return {};
  const out: PreparerFieldEdits = {};
  for (const r of legacy) {
    if (!r || typeof r !== "object") continue;
    const o = r as { id?: unknown; name?: unknown; roleLabel?: unknown; membershipNo?: unknown };
    const id = typeof o.id === "string" ? o.id : "";
    if (!id) continue;
    out[id] = {
      name: typeof o.name === "string" ? o.name : "",
      roleLabel: typeof o.roleLabel === "string" ? o.roleLabel : "",
      membershipNo: typeof o.membershipNo === "string" ? o.membershipNo : "",
    };
  }
  return out;
}

function normalizeEditableSections(raw: unknown): MvReportEditableSection[] {
  if (!Array.isArray(raw)) return [];
  return (raw as unknown[])
    .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === "object")
    .map((s) => ({
      id: typeof s.id === "string" ? s.id : newId(),
      ...(typeof s.sectionNumber === "string" && s.sectionNumber.trim()
        ? { sectionNumber: s.sectionNumber.trim() }
        : {}),
      title: typeof s.title === "string" ? s.title : "قسم جديد",
      body: typeof s.body === "string" ? s.body : "",
      ...(typeof s.insertAfterAnchorId === "string" && s.insertAfterAnchorId.trim()
        ? { insertAfterAnchorId: s.insertAfterAnchorId.trim() }
        : {}),
      ...(typeof s.companyDefaultSectionId === "string" && s.companyDefaultSectionId.trim()
        ? { companyDefaultSectionId: s.companyDefaultSectionId.trim() }
        : {}),
      ...(typeof s.reportSectionModelId === "string" && s.reportSectionModelId.trim()
        ? { reportSectionModelId: s.reportSectionModelId.trim() }
        : {}),
      ...(typeof s.reportSectionModelSectionId === "string" && s.reportSectionModelSectionId.trim()
        ? { reportSectionModelSectionId: s.reportSectionModelSectionId.trim() }
        : {}),
    }));
}

function normalizeReportPageOrientations(raw: unknown): ReportPageOrientations {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: ReportPageOrientations = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!key) continue;
    if (value === "portrait" || value === "landscape") out[key] = value;
  }
  return out;
}

const DEFAULT_REPORT_TEMPLATE_ID = "default-report-template";
const AI_REPORT_TEMPLATE_ID_PREFIX = "ai-template:";

/**
 * الاسم المحلي `MvCompanyAiTemplate` مُبقًى عليه (بدل إعادة تسمية كل الاستخدامات
 * في هذا الملف) لكنه الآن مجرد كنية للنوع المشترك المعرّف في `types.ts`، والذي
 * يستهلكه أيضاً مُركِّب صفحات التقرير (`MvValuationReportDocumentBody`) عبر
 * الخاصية `aiTemplate` لبناء الأقسام ديناميكياً بدل الاعتماد فقط على صور الغلاف.
 */
type MvCompanyAiTemplate = MvCompanyAiReportTemplate;

type MvReportTemplateOption = {
  id: string;
  title: string;
  description: string;
  badge: string;
  outputFormat: "pdf" | "pptx";
  accentClass: string;
  previewKind:
    | "default"
    | "classic"
    | "modern"
    | "executive"
    | "industrial"
    | "minimal"
    | "field"
    | "premium"
    | "creative"
    | "deck"
    | "custom"
    | "ai";
  usesAiTemplate?: boolean;
  aiTemplate?: MvCompanyAiTemplate;
  systemTemplate?: MvCompanyReportSystemTemplateDefinition;
};

const REPORT_TEMPLATE_OPTIONS = (t: MvT): MvReportTemplateOption[] => [
  {
    id: DEFAULT_REPORT_TEMPLATE_ID,
    title: t("report.templates.default.title"),
    description: t("report.templates.default.description"),
    badge: "PDF",
    outputFormat: "pdf",
    accentClass: "from-[#071f33] via-[#0C447C] to-[#0f6d91]",
    previewKind: "default",
  },
  {
    id: "classic-letterhead",
    title: t("report.templates.classic.title"),
    description: t("report.templates.classic.description"),
    badge: "PDF",
    outputFormat: "pdf",
    accentClass: "from-sky-600 to-cyan-500",
    previewKind: "classic",
  },
  {
    id: "modern-letterhead",
    title: t("report.templates.modern.title"),
    description: t("report.templates.modern.description"),
    badge: "PDF",
    outputFormat: "pdf",
    accentClass: "from-emerald-600 to-teal-500",
    previewKind: "modern",
  },
  {
    id: "executive-navy",
    title: t("report.templates.executive.title"),
    description: t("report.templates.executive.description"),
    badge: "PDF",
    outputFormat: "pdf",
    accentClass: "from-slate-950 via-[#0C447C] to-sky-500",
    previewKind: "executive",
  },
  {
    id: "industrial-amber",
    title: t("report.templates.industrial.title"),
    description: t("report.templates.industrial.description"),
    badge: "PDF",
    outputFormat: "pdf",
    accentClass: "from-stone-900 via-amber-700 to-orange-500",
    previewKind: "industrial",
  },
  {
    id: "minimal-graphite",
    title: t("report.templates.minimal.title"),
    description: t("report.templates.minimal.description"),
    badge: "PDF",
    outputFormat: "pdf",
    accentClass: "from-zinc-950 to-zinc-500",
    previewKind: "minimal",
  },
  {
    id: "field-teal",
    title: t("report.templates.field.title"),
    description: t("report.templates.field.description"),
    badge: "PDF",
    outputFormat: "pdf",
    accentClass: "from-teal-800 via-cyan-700 to-lime-500",
    previewKind: "field",
  },
  {
    id: "premium-burgundy",
    title: t("report.templates.premium.title"),
    description: t("report.templates.premium.description"),
    badge: "PDF",
    outputFormat: "pdf",
    accentClass: "from-rose-950 via-red-800 to-amber-500",
    previewKind: "premium",
  },
  {
    id: "creative-blocks",
    title: t("report.templates.creative.title"),
    description: t("report.templates.creative.description"),
    badge: "PDF",
    outputFormat: "pdf",
    accentClass: "from-fuchsia-700 via-sky-600 to-emerald-500",
    previewKind: "creative",
  },
  {
    id: "powerpoint-deck",
    title: t("report.templates.deck.title"),
    description: t("report.templates.deck.description"),
    badge: "PPTX",
    outputFormat: "pptx",
    accentClass: "from-orange-600 to-amber-500",
    previewKind: "deck",
  },
];

function findReportTemplateOption(id: string | null | undefined, t: MvT): MvReportTemplateOption {
  const options = REPORT_TEMPLATE_OPTIONS(t);
  return options.find((item) => item.id === id) ?? options[0]!;
}

function normalizeReportTemplateId(id: string | null | undefined, t: MvT): string {
  if (typeof id === "string" && id.startsWith(AI_REPORT_TEMPLATE_ID_PREFIX)) return id.trim().slice(0, 180);
  if (typeof id === "string" && id.startsWith("system-template-")) return id.trim().slice(0, 180);
  return findReportTemplateOption(typeof id === "string" ? id : null, t).id;
}

function findReportTemplateOptionFrom(
  options: MvReportTemplateOption[],
  id: string | null | undefined,
): MvReportTemplateOption {
  return options.find((item) => item.id === id) ?? options[0]!;
}

function normalizeReportTemplateIdFrom(options: MvReportTemplateOption[], id: string | null | undefined): string {
  if (typeof id !== "string") return options[0]!.id;
  return findReportTemplateOptionFrom(options, id).id;
}

function normalizeCompanyAiTemplatesForReport(raw: unknown, t: MvT): MvCompanyAiTemplate[] {
  if (!Array.isArray(raw)) return [];
  const image = (value: unknown): string | null => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.startsWith("data:image/") || trimmed.startsWith("/uploads/company-report-templates/")
      ? trimmed
      : null;
  };
  return raw
    .slice(0, 20)
    .map((item, index) => {
      const data = item && typeof item === "object" && !Array.isArray(item) ? (item as Record<string, unknown>) : {};
      const id = typeof data.id === "string" && data.id.trim() ? data.id.trim() : `ai-template-${index + 1}`;
      const name = typeof data.name === "string" && data.name.trim() ? data.name.trim() : t("report.templates.aiName", { n: index + 1 });
      return {
        id,
        name,
        analysisSummary: typeof data.analysisSummary === "string" ? data.analysisSummary : "",
        sourceFileName: typeof data.sourceFileName === "string" ? data.sourceFileName : "",
        coverImageDataUrl: image(data.coverImageDataUrl),
        pageImageDataUrl: image(data.pageImageDataUrl),
        landscapePageImageDataUrl: image(data.landscapePageImageDataUrl),
        theme: data.theme && typeof data.theme === "object" && !Array.isArray(data.theme) ? (data.theme as Record<string, unknown>) : {},
        layout:
          data.layout && typeof data.layout === "object" && !Array.isArray(data.layout)
            ? (data.layout as Record<string, unknown>)
            : {},
        sections: Array.isArray(data.sections) ? data.sections.slice(0, 60) as MvCompanyAiTemplate["sections"] : [],
        dynamicVariables: Array.isArray(data.dynamicVariables)
          ? data.dynamicVariables.slice(0, 120) as MvCompanyAiTemplate["dynamicVariables"]
          : [],
      };
    })
    .filter((template) => template.name.trim());
}

type MvCompanyDocumentTemplateAvailability = {
  status: "available" | "missing" | "unknown";
  fileName: string | null;
};

type MvCompanyDocumentTemplatesAvailability = {
  word: MvCompanyDocumentTemplateAvailability;
  pptx: MvCompanyDocumentTemplateAvailability;
};

const UNKNOWN_COMPANY_DOCUMENT_TEMPLATE: MvCompanyDocumentTemplateAvailability = {
  status: "unknown",
  fileName: null,
};

const UNKNOWN_COMPANY_DOCUMENT_TEMPLATES: MvCompanyDocumentTemplatesAvailability = {
  word: UNKNOWN_COMPANY_DOCUMENT_TEMPLATE,
  pptx: UNKNOWN_COMPANY_DOCUMENT_TEMPLATE,
};

/**
 * Only recognize a template that the company has persisted. In particular,
 * `/files/...` is deliberately not valid here: that path used to point to a
 * system sample and must never enable a company report merge.
 */
function companyDocumentTemplateAvailability(
  reportDefaults: unknown,
  field: "wordTemplate" | "pptxTemplate",
): MvCompanyDocumentTemplateAvailability {
  if (reportDefaults === null) return { status: "missing", fileName: null };
  if (!reportDefaults || typeof reportDefaults !== "object" || Array.isArray(reportDefaults)) {
    return UNKNOWN_COMPANY_DOCUMENT_TEMPLATE;
  }
  const defaults = reportDefaults as Record<string, unknown>;
  // Older response shapes do not include template metadata. Keep server-side
  // validation authoritative instead of blocking a member on that old shape.
  if (!Object.prototype.hasOwnProperty.call(defaults, field)) {
    return UNKNOWN_COMPANY_DOCUMENT_TEMPLATE;
  }
  const raw = defaults[field];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { status: "missing", fileName: null };
  }
  const template = raw as Record<string, unknown>;
  const fileName = typeof template.fileName === "string" && template.fileName.trim()
    ? template.fileName.trim()
    : null;
  const gridFsFileId = typeof template.gridFsFileId === "string" && template.gridFsFileId.trim();
  // A URL is merely a non-authoritative local mirror. The durable GridFS id
  // is required before the UI enables a merge, matching the backend contract.
  return gridFsFileId
    ? { status: "available", fileName }
    : { status: "missing", fileName: null };
}

function companyDocumentTemplatesAvailability(
  reportDefaults: unknown,
): MvCompanyDocumentTemplatesAvailability {
  return {
    word: companyDocumentTemplateAvailability(reportDefaults, "wordTemplate"),
    pptx: companyDocumentTemplateAvailability(reportDefaults, "pptxTemplate"),
  };
}

function ReportTemplateArtwork({
  option,
  previewImage,
  large = false,
}: {
  option: MvReportTemplateOption;
  previewImage?: string | null;
  large?: boolean;
}) {
  if (previewImage) {
    return (
      <img
        src={previewImage}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
    );
  }

  const titleBars = large ? "space-y-3" : "space-y-1.5";
  const lineClass = large ? "h-2.5" : "h-1.5";
  const blockClass = large ? "h-24" : "h-10";

  return (
    <div className={cn("absolute inset-0 overflow-hidden", large ? "text-[11px]" : "text-[9px]")}>
      {option.previewKind === "custom" && option.systemTemplate ? (
        <SystemTemplateReportPreview
          template={option.systemTemplate}
          page="cover"
          data={{ companyName: "" }}
          className="absolute inset-0"
        />
      ) : option.previewKind === "ai" ? (
        <>
          <div className="absolute inset-0 bg-violet-950" />
          <div className="absolute inset-x-0 top-0 h-[18%] bg-gradient-to-l from-violet-700 via-sky-600 to-emerald-500" />
          <div className="absolute right-[9%] top-[23%] h-[18%] w-[34%] rounded-sm border border-white/25 bg-white/10" />
          <div className="absolute bottom-[12%] left-[9%] right-[9%] h-px bg-white/30" />
          <div className="absolute bottom-[16%] left-[12%] h-[16%] w-[28%] rounded bg-white/15" />
        </>
      ) : option.previewKind === "executive" ? (
        <>
          <div className="absolute inset-y-0 right-0 w-[35%] bg-slate-950" />
          <div className="absolute inset-x-0 top-0 h-[18%] bg-gradient-to-l from-sky-500 via-[#0C447C] to-slate-950" />
          <div className="absolute bottom-[12%] left-[10%] right-[42%] h-px bg-sky-300/70" />
          <div className="absolute bottom-[15%] left-[10%] h-[18%] w-[22%] border border-sky-200/70 bg-white/80" />
        </>
      ) : option.previewKind === "industrial" ? (
        <>
          <div className="absolute inset-0 bg-stone-950" />
          <div className="absolute inset-y-0 left-0 w-[28%] bg-amber-500" />
          <div className="absolute right-[12%] top-[18%] h-[62%] w-[55%] border border-amber-300/60 bg-stone-900" />
          <div className="absolute inset-x-0 bottom-[16%] h-px bg-amber-400/70" />
          <div className="absolute inset-y-0 right-[16%] w-px bg-amber-400/40" />
        </>
      ) : option.previewKind === "minimal" ? (
        <>
          <div className="absolute inset-0 bg-white" />
          <div className="absolute inset-y-0 right-0 w-[10%] bg-zinc-950" />
          <div className="absolute left-[12%] top-[13%] h-px w-[68%] bg-zinc-950" />
          <div className="absolute bottom-[12%] left-[12%] h-px w-[40%] bg-zinc-300" />
        </>
      ) : option.previewKind === "field" ? (
        <>
          <div className="absolute inset-0 bg-cyan-50" />
          <div className="absolute inset-x-0 top-0 h-[23%] bg-gradient-to-l from-teal-900 via-cyan-700 to-lime-500" />
          <div className="absolute bottom-[14%] right-[9%] h-[25%] w-[38%] border border-teal-200 bg-white" />
          <div className="absolute bottom-[14%] left-[9%] h-[25%] w-[32%] bg-teal-100" />
        </>
      ) : option.previewKind === "premium" ? (
        <>
          <div className="absolute inset-0 bg-[#fff8f2]" />
          <div className="absolute inset-x-0 top-0 h-[18%] bg-gradient-to-l from-rose-950 via-red-800 to-amber-500" />
          <div className="absolute bottom-0 right-0 h-[30%] w-[55%] bg-rose-950" />
          <div className="absolute bottom-[30%] right-0 h-1 w-[55%] bg-amber-500" />
          <div className="absolute left-[10%] top-[23%] h-[42%] w-[34%] border border-amber-400/70 bg-white" />
        </>
      ) : option.previewKind === "creative" ? (
        <>
          <div className="absolute inset-0 bg-white" />
          <div className="absolute right-0 top-0 h-[34%] w-[48%] bg-fuchsia-700" />
          <div className="absolute left-0 top-0 h-[24%] w-[52%] bg-sky-600" />
          <div className="absolute bottom-0 right-[18%] h-[30%] w-[42%] bg-emerald-500" />
          <div className="absolute bottom-[18%] left-[8%] h-[22%] w-[25%] border-2 border-slate-900" />
        </>
      ) : option.previewKind === "deck" ? (
        <>
          <div className="absolute inset-0 bg-slate-950" />
          <div className="absolute inset-y-0 left-0 w-[44%] bg-gradient-to-b from-orange-500 to-amber-400" />
          <div className="absolute right-[10%] top-[18%] h-[46%] w-[38%] border border-white/35 bg-white/10" />
          <div className="absolute bottom-[16%] right-[10%] h-1 w-[38%] bg-white/80" />
        </>
      ) : option.previewKind === "modern" ? (
        <>
          <div className="absolute inset-0 bg-emerald-50" />
          <div className="absolute inset-x-0 top-0 h-[18%] bg-gradient-to-l from-emerald-700 to-teal-500" />
          <div className="absolute bottom-[14%] left-[10%] right-[10%] h-[18%] bg-white ring-1 ring-emerald-100" />
        </>
      ) : option.previewKind === "classic" ? (
        <>
          <div className="absolute inset-0 bg-sky-50" />
          <div className="absolute inset-x-0 top-0 h-[16%] bg-gradient-to-l from-[#0C447C] to-sky-500" />
          <div className="absolute inset-x-[10%] bottom-[12%] h-px bg-[#0C447C]/35" />
        </>
      ) : (
        <>
          {/* معاينة قالب Value Tech الرسمي: هوية كحلية هندسية عالية الوضوح. */}
          <div className="absolute inset-0 bg-[linear-gradient(135deg,#061b2d_0%,#082f55_48%,#0C447C_100%)]" />
          <div className="absolute inset-y-0 right-0 w-[37%] bg-[#041522]/55" />
          <div className="absolute inset-0 opacity-15 [background-image:linear-gradient(rgba(255,255,255,0.18)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.18)_1px,transparent_1px)] [background-size:11%_11%] [mask-image:linear-gradient(135deg,black_0%,transparent_68%)]" />
          <div className="absolute inset-x-[12%] top-[18%] h-px bg-white/20" />
          <div className="absolute right-[17%] top-[16%] h-[46%] w-px bg-[#f37021]/75" />
          <div className="absolute inset-x-[14%] bottom-[18%] h-px bg-[#f37021]/65" />
          <div className="absolute inset-x-[18%] top-[34%] h-[28%] rounded-md bg-white/92 ring-1 ring-white/70" />
        </>
      )}

      <div
        className={cn(
          "absolute rounded-sm bg-white/90 p-2 shadow-sm ring-1 ring-slate-900/10",
          large ? "left-[12%] right-[12%] top-[30%]" : "left-[12%] right-[12%] top-[32%]",
          option.previewKind === "executive" && "right-[42%] bg-white text-slate-950",
          option.previewKind === "industrial" && "left-[16%] right-[36%] bg-stone-100",
          option.previewKind === "minimal" && "left-[18%] right-[18%] top-[25%] shadow-none ring-0",
          option.previewKind === "deck" && "left-[49%] right-[9%] bg-white/95",
          option.previewKind === "custom" && "bg-white/90",
        )}
      >
        <div className={titleBars}>
          <div className={cn(lineClass, "w-1/2 rounded bg-slate-800")} />
          <div className={cn(lineClass, "w-full rounded bg-slate-300")} />
          <div className={cn(lineClass, "w-10/12 rounded bg-slate-200")} />
          {large ? <div className={cn(lineClass, "w-8/12 rounded bg-slate-200")} /> : null}
        </div>
        <div className={cn("mt-3 grid grid-cols-2 gap-2", large && "mt-5 gap-3")}>
          <div className={cn(blockClass, "rounded bg-slate-100")} />
          <div className={cn(blockClass, "rounded bg-slate-100")} />
        </div>
      </div>
    </div>
  );
}

function isReportDraftMode(data: MvProjectReportData | undefined | null) {
  return data?.reportPresentationDraft !== false;
}

function withDraftDefaultReportData(data: MvProjectReportData | undefined | null): MvProjectReportData {
  return {
    ...(data ?? {}),
    reportTemplateId: normalizeReportTemplateId(data?.reportTemplateId, getMvT()),
    reportPresentationDraft: isReportDraftMode(data),
  };
}

function withDraftDefaultProject(project: MvProject | null | undefined): MvProject | null {
  if (!project) return null;
  return {
    ...project,
    reportData: withDraftDefaultReportData(project.reportData),
  };
}

function normalizePath(path: string) {
  return path.replace(/\\/g, "/").split("/").filter(Boolean).join("/");
}

function folderPathFromFile(file: MvDriveFile) {
  if (file.folderPath) return normalizePath(file.folderPath);
  const path = normalizePath(file.relativePath || file.name);
  const parts = path.split("/").filter(Boolean);
  return parts.length > 1 ? parts.slice(0, -1).join("/") : "صور مباشرة";
}

function ReportTocItem({
  active,
  icon,
  title,
  onClick,
  collapsed = false,
}: {
  active: boolean;
  icon: ReactNode;
  title: string;
  onClick: () => void;
  collapsed?: boolean;
}) {
  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        aria-label={title}
        className={cn(
          "group relative mx-auto flex h-7 w-7 items-center justify-center rounded-md transition",
          active
            ? "bg-[#0C447C] text-white shadow-sm ring-1 ring-[#0C447C]/40"
            : "text-slate-500 hover:bg-slate-100 hover:text-[#0C447C]",
        )}
      >
        <span className="[&_svg]:h-3 [&_svg]:w-3">{icon}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-right transition",
        active
          ? "bg-sky-50 text-[#0a1f33]"
          : "text-slate-600 hover:bg-slate-50/80 hover:text-slate-900",
      )}
    >
      {active ? (
        <span
          className="absolute right-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-[#0C447C]"
          aria-hidden
        />
      ) : null}
      <span
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded",
          active ? "bg-[#0C447C] text-white" : "bg-slate-100 text-slate-500",
        )}
      >
        {icon}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-[10.5px] leading-snug",
          active ? "font-black" : "font-bold",
        )}
      >
        {title}
      </span>
    </button>
  );
}

function ControlSlider({
  icon,
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  const { dir } = useMvI18n();
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <label className="grid min-w-0 gap-1 rounded-md border border-slate-200/80 bg-white px-2 py-1.5 text-right transition hover:border-slate-300">
      <span className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-600">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="text-[#0C447C] opacity-80 [&_svg]:h-3 [&_svg]:w-3">{icon}</span>
          <span className="min-w-0 truncate leading-tight">{label}</span>
        </span>
        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-black tabular-nums text-[#0C447C]">
          {Math.round(value)}
          {suffix ?? ""}
        </span>
      </span>
      <div className="flex items-center gap-2">
        <Slider
          dir={dir}
          className="min-w-0 flex-1 py-1"
          min={min}
          max={max}
          step={step}
          value={[value]}
          onValueChange={(next) => {
            const first = next[0];
            if (typeof first === "number") onChange(first);
          }}
        />
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(value) ? value : min}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(clamp(n));
          }}
          className="h-7 w-[3rem] shrink-0 rounded-md border border-slate-200 bg-white px-1 text-center text-[10.5px] font-black tabular-nums text-[#0C447C] outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-300"
        />
      </div>
    </label>
  );
}

type ReportLayoutPrefs = {
  marginX: number;
  marginY: number;
  sectionGap: number;
  imageGroupGap: number;
  imageInnerGap: number;
  assetImageWidth: number;
  valuationImageWidth: number;
  /** 0 = automatic by rendered height; otherwise a maximum per system-report page. */
  valuationImagesPerPage: number;
  assetImagesPerPage: number;
  assetImagesPerRow: number;
  assetImagesUniformSize: boolean;
  /** ملء صفحة صور الأصول تلقائياً (أعمدة وصفوف ذكية). */
  assetImagesAutoLayout: boolean;
  /** ملاءمة الصورة داخل إطارها: قص لملء الإطار / الصورة كاملة / تمدد. */
  assetImagesFit: AssetPhotoFit;
  /** ترقيم صور الأصول. */
  assetImagesNumbered: boolean;
  /** نصف قطر حواف الصور (px). 0 = حواف حادة. */
  imageCornerRadius: number;
  /** ارتفاع السطر داخل الفقرات (×). */
  paragraphLineHeight: number;
  /** مقياس حجم خط عناوين الأقسام (×). */
  headingScale: number;
  /** قوة ظل الصور (0 = بدون ظل، 1..4 = مستويات تدرج). */
  imageShadow: number;
};

type ValuationReportSessionBundle = {
  project: MvProject | null;
  files: MvDriveFile[];
  fetchedAt: number;
  /** تعديلات محلية على الاسم والدور فقط؛ التوقيع يأتي من لوحة الشركة. */
  preparerFieldEdits?: PreparerFieldEdits;
  /** @deprecated — يُستورد إلى preparerFieldEdits عند التحميل */
  signatureRows?: ReportSignatureRow[];
  signatureRowsCompanySynced?: boolean;
  editableSections?: MvReportEditableSection[];
  reportLayout?: ReportLayoutPrefs;
  reportNarrativeB1?: string;
  reportNarrativeB2?: string;
  reportNarrativeB3?: string;
  reportNarrativeB4?: string;
  reportIntroExtraHtml?: string;
  reportPageOrientations?: ReportPageOrientations;
};

type ReportAssetImageFilesPage = {
  items: MvDriveFile[];
  nextCursor: string | null;
  hasMore: boolean;
  total: number;
};

type ReportPicAssetSubProject = MvSubProject & {
  picAsset?: { images?: PicAssetImage[] } | null;
};

function reportRowsFromPicAssetSubProject(
  projectId: string,
  sub: ReportPicAssetSubProject,
): (MvDriveFile & { sourceUrl?: string })[] {
  const images = (sub.picAsset?.images ?? []) as PicAssetImage[];
  return images
    .map((im, idx): (MvDriveFile & { sourceUrl?: string }) | null => {
      const isExternal = typeof (im as { url?: unknown }).url === "string";
      const url = isExternal ? String((im as { url: string }).url) : "";
      const fileId = "fileId" in (im as object) ? String((im as { fileId?: string }).fileId || "") : "";
      const sourceUrl = url || (fileId ? `/api/mv/projects/${projectId}/files/${fileId}/download` : "");
      if (!sourceUrl) return null;
      const includeInReport =
        typeof (im as { includeInReport?: unknown }).includeInReport === "boolean"
          ? (im as { includeInReport: boolean }).includeInReport
          : false;
      const keyPart =
        (im as { _id?: string })._id ||
        (im as { publicId?: string }).publicId ||
        sourceUrl;
      const mimeRaw = (im as { mimeType?: unknown }).mimeType;
      const mime =
        typeof mimeRaw === "string" && mimeRaw.trim().length > 0
          ? mimeRaw.trim()
          : /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(sourceUrl)
            ? "video/mp4"
            : "image/jpeg";
      const isVid = mime.startsWith("video/");
      return {
        _id: `picasset:${sub._id}:${keyPart}:${idx}`,
        projectId,
        name: isVid ? `video-${idx + 1}.mp4` : `image-${idx + 1}.jpg`,
        scope: "asset-images",
        relativePath: `${sub.name}/${isVid ? `video-${idx + 1}.mp4` : `image-${idx + 1}.jpg`}`,
        folderPath: sub.name,
        mimeType: mime,
        sizeBytes: 0,
        uploadedAt: (im as { createdAt?: string }).createdAt || new Date(0).toISOString(),
        updatedAt: (im as { createdAt?: string }).createdAt || new Date(0).toISOString(),
        includeInReport,
        sourceUrl,
      };
    })
    .filter((row): row is MvDriveFile & { sourceUrl?: string } => row != null);
}

function dedupeReportMediaRows(rows: MvDriveFile[]): MvDriveFile[] {
  const seen = new Set<string>();
  const output: MvDriveFile[] = [];
  for (const file of rows) {
    const sourceUrl = (file as MvDriveFile & { sourceUrl?: string }).sourceUrl?.trim() || "";
    const fileIdFromUrl = sourceUrl.match(/\/files\/([^/?#]+)\/download(?:[?#]|$)/i)?.[1];
    const key = sourceUrl
      ? fileIdFromUrl
        ? `file:${decodeURIComponent(fileIdFromUrl)}`
        : `url:${stableReportMediaUrl(sourceUrl)}`
      : `file:${file._id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(file);
  }
  return output;
}

function stableReportMediaUrl(url: string): string {
  const raw = url.trim();
  try {
    const parsed = new URL(raw);
    return `${parsed.origin.toLowerCase()}${parsed.pathname}`.toLowerCase();
  } catch {
    return raw.toLowerCase();
  }
}

/**
 * يدمج صفوف GridFS مع صفوف صور التطبيق دون إسقاط التحديد.
 * كانت صور التطبيق تُفرض كمصدر وحيد وتُحوَّل القيم الناقصة إلى false فتمسح اختيار GridFS.
 * السياسة: الصورة تظهر في التقرير إذا كانت محدّدة في أي من المصدرين (OR).
 */
/** Same images, same order, same report selection: a live refresh then changes nothing on screen. */
function sameReportMediaRows(a: MvDriveFile[], b: MvDriveFile[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((file, index) => {
    const other = b[index]!;
    return (
      file._id === other._id &&
      file.name === other.name &&
      (file.includeInReport === true) === (other.includeInReport === true) &&
      (file as MvDriveFile & { sourceUrl?: string }).sourceUrl ===
        (other as MvDriveFile & { sourceUrl?: string }).sourceUrl
    );
  });
}

function mergeReportAssetMediaRows(
  driveRows: MvDriveFile[],
  picRows: (MvDriveFile & { sourceUrl?: string })[],
): MvDriveFile[] {
  const picIncludeByFileId = new Map<string, boolean>();
  const picIncludeByUrl = new Map<string, boolean>();

  for (const file of picRows) {
    const included = file.includeInReport === true;
    const sourceUrl = file.sourceUrl?.trim() || "";
    const fileIdFromUrl = sourceUrl.match(/\/files\/([^/?#]+)\/download(?:[?#]|$)/i)?.[1];
    if (fileIdFromUrl) {
      const fid = decodeURIComponent(fileIdFromUrl);
      picIncludeByFileId.set(fid, picIncludeByFileId.get(fid) === true || included);
    } else if (sourceUrl) {
      const urlKey = stableReportMediaUrl(sourceUrl);
      picIncludeByUrl.set(urlKey, picIncludeByUrl.get(urlKey) === true || included);
    }
  }

  const resolveMergedInclude = (
    driveIncluded: boolean,
    picFlag: boolean | undefined,
  ): boolean => {
    if (picFlag === undefined) return driveIncluded;
    return driveIncluded || picFlag;
  };

  const adjustedDrive = driveRows.map((file) => {
    if (picIncludeByFileId.has(String(file._id))) {
      return {
        ...file,
        includeInReport: resolveMergedInclude(
          file.includeInReport === true,
          picIncludeByFileId.get(String(file._id)),
        ),
      };
    }
    const driveSource = (file as MvDriveFile & { sourceUrl?: string }).sourceUrl?.trim() || "";
    if (!driveSource) return file;
    const fileIdFromUrl = driveSource.match(/\/files\/([^/?#]+)\/download(?:[?#]|$)/i)?.[1];
    if (fileIdFromUrl) {
      const fid = decodeURIComponent(fileIdFromUrl);
      if (picIncludeByFileId.has(fid)) {
        return {
          ...file,
          includeInReport: resolveMergedInclude(
            file.includeInReport === true,
            picIncludeByFileId.get(fid),
          ),
        };
      }
      return file;
    }
    const urlKey = stableReportMediaUrl(driveSource);
    if (picIncludeByUrl.has(urlKey)) {
      return {
        ...file,
        includeInReport: resolveMergedInclude(
          file.includeInReport === true,
          picIncludeByUrl.get(urlKey),
        ),
      };
    }
    return file;
  });

  const driveFileIds = new Set(adjustedDrive.map((file) => String(file._id)));
  const adjustedPic = picRows.map((file) => {
    const sourceUrl = file.sourceUrl?.trim() || "";
    const fileIdFromUrl = sourceUrl.match(/\/files\/([^/?#]+)\/download(?:[?#]|$)/i)?.[1];
    if (fileIdFromUrl) {
      const fid = decodeURIComponent(fileIdFromUrl);
      const driveMatch = adjustedDrive.find((row) => String(row._id) === fid);
      if (driveMatch) {
        return { ...file, includeInReport: driveMatch.includeInReport === true };
      }
      if (driveFileIds.has(fid)) {
        return file;
      }
    }
    return file;
  });

  return dedupeReportMediaRows([...adjustedDrive, ...adjustedPic]);
}

const defaultReportLayout: ReportLayoutPrefs = {
  marginX: 0,
  marginY: 20,
  sectionGap: 22,
  imageGroupGap: 12,
  imageInnerGap: 4,
  assetImageWidth: 32,
  valuationImageWidth: 86,
  valuationImagesPerPage: 0,
  assetImagesPerPage: 9,
  assetImagesPerRow: 3,
  assetImagesUniformSize: true,
  assetImagesAutoLayout: true,
  assetImagesFit: "cover",
  assetImagesNumbered: false,
  imageCornerRadius: 6,
  paragraphLineHeight: 1.75,
  headingScale: 1,
  imageShadow: 0,
};

const legacyDefaultReportLayout: ReportLayoutPrefs = {
  marginX: 0,
  marginY: 28,
  sectionGap: 28,
  imageGroupGap: 12,
  imageInnerGap: 4,
  assetImageWidth: 32,
  valuationImageWidth: 86,
  valuationImagesPerPage: 0,
  assetImagesPerPage: 9,
  assetImagesPerRow: 3,
  assetImagesUniformSize: true,
  assetImagesAutoLayout: true,
  assetImagesFit: "cover",
  assetImagesNumbered: false,
  imageCornerRadius: 0,
  paragraphLineHeight: 1.75,
  headingScale: 1,
  imageShadow: 0,
};

function readLayoutFromBundle(bundle: ValuationReportSessionBundle | null | undefined): ReportLayoutPrefs {
  const raw = bundle?.reportLayout;
  if (!raw || typeof raw !== "object") return { ...defaultReportLayout };
  const o = raw as Record<string, unknown>;
  const n = (k: keyof ReportLayoutPrefs, fallback: number) => {
    const v = o[k as string];
    return typeof v === "number" && Number.isFinite(v) ? v : fallback;
  };
  const layout = {
    marginX: n("marginX", defaultReportLayout.marginX),
    marginY: n("marginY", defaultReportLayout.marginY),
    sectionGap: n("sectionGap", defaultReportLayout.sectionGap),
    imageGroupGap: n("imageGroupGap", defaultReportLayout.imageGroupGap),
    imageInnerGap: n("imageInnerGap", defaultReportLayout.imageInnerGap),
    assetImageWidth: n("assetImageWidth", defaultReportLayout.assetImageWidth),
    valuationImageWidth: n("valuationImageWidth", defaultReportLayout.valuationImageWidth),
    valuationImagesPerPage: Math.max(0, Math.min(8, n("valuationImagesPerPage", 0))),
    assetImagesPerPage: n("assetImagesPerPage", defaultReportLayout.assetImagesPerPage),
    assetImagesPerRow: n("assetImagesPerRow", defaultReportLayout.assetImagesPerRow),
    assetImagesUniformSize:
      typeof o.assetImagesUniformSize === "boolean" ? o.assetImagesUniformSize : defaultReportLayout.assetImagesUniformSize,
    assetImagesAutoLayout:
      typeof o.assetImagesAutoLayout === "boolean" ? o.assetImagesAutoLayout : defaultReportLayout.assetImagesAutoLayout,
    assetImagesFit: normalizeAssetPhotoFit(
      o.assetImagesFit,
      typeof o.assetImagesUniformSize === "boolean" ? o.assetImagesUniformSize : true,
    ),
    assetImagesNumbered:
      typeof o.assetImagesNumbered === "boolean" ? o.assetImagesNumbered : defaultReportLayout.assetImagesNumbered,
    imageCornerRadius: n("imageCornerRadius", defaultReportLayout.imageCornerRadius),
    paragraphLineHeight: n("paragraphLineHeight", defaultReportLayout.paragraphLineHeight),
    headingScale: n("headingScale", defaultReportLayout.headingScale),
    imageShadow: n("imageShadow", defaultReportLayout.imageShadow),
  };
  const isLegacyDefault = (Object.keys(legacyDefaultReportLayout) as (keyof ReportLayoutPrefs)[]).every(
    (key) => layout[key] === legacyDefaultReportLayout[key],
  );
  return isLegacyDefault ? { ...defaultReportLayout } : layout;
}

export default function MvValuationReportWorkspace({
  projectId,
  variant = "standalone",
}: MvValuationReportWorkspaceProps) {
  const { t, dir } = useMvI18n();
  const { navigate } = useMvInPageNavigation();
  const { toast } = useToast();
  const { can } = useProductPermissions("machine-valuation");
  const canEditReports = can("reports.edit");
  const canGenerateReports = can("reports.generate");
  const canDownloadReports = can("reports.download");
  const { user, profile } = useAuthTracking();
  const embeddedSystemReport = variant === "embedded-system";
  const sessionKey = MV_WORKFLOW_SESSION.valuationReportWorkspace(projectId);
  const initialBundle = readMvWorkflowSessionJson<ValuationReportSessionBundle>(sessionKey);
  const initialProjectSummary = readMvWorkflowSessionJson<{
    project?: MvProject | null;
    subProjects?: MvSubProject[];
    fetchedAt?: number;
  }>(MV_WORKFLOW_SESSION.projectSummary(projectId));
  const initialAssetImageFiles = readMvWorkflowSessionJson<{ rows?: MvDriveFile[] }>(
    MV_WORKFLOW_SESSION.assetImageFiles(projectId),
  );
  const initialProject = withDraftDefaultProject(initialBundle?.project ?? initialProjectSummary?.project ?? null);
  const initialFiles =
    initialBundle?.files ??
    (Array.isArray(initialAssetImageFiles?.rows) ? initialAssetImageFiles.rows : []);
  const initialLayout = readLayoutFromBundle(initialBundle ?? undefined);
  const [project, setProject] = useState<MvProject | null>(() => initialProject);
  const projectRef = useRef<MvProject | null>(project);
  /**
   * Newest attachment snapshot seen. The project summary is slower and cacheable,
   * so it must never put older attachments back over this one.
   */
  const freshAttachmentsRef = useRef<AttachmentSnapshot | null>(null);
  const withFreshAttachments = useCallback((next: MvProject | null): MvProject | null => {
    const fresh = freshAttachmentsRef.current;
    if (!next || !fresh || fresh._id !== next._id) return next;
    return { ...next, ...Object.fromEntries(attachmentFields.map((field) => [field, fresh[field]])) };
  }, []);
  const reportDataPersistTimerRef = useRef<number | null>(null);
  const reportDataPersistRequestRef = useRef(0);
  const beforeWordMergeRef = useRef<() => Promise<void>>(async () => undefined);
  const draftModeOverrideRef = useRef<boolean | null>(null);
  const [files, setFiles] = useState<MvDriveFile[]>(() => initialFiles);
  const filesRef = useRef(files);
  filesRef.current = files;
  const [loading, setLoading] = useState(() => initialProject == null);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** True from the first render until the asset image list has been read from the server. */
  const [reportMediaLoading, setReportMediaLoading] = useState(true);
  const [valuationAccountStore, setValuationAccountStore] =
    useState<MvValuationAccountingStore>(() => emptyValuationAccountingStore());
  const [clientDocumentsStore, setClientDocumentsStore] =
    useState<MvClientDocumentsStore>(() => readClientDocumentsStore(projectId));
  const [sceCertificateStore, setSceCertificateStore] =
    useState<MvSceCertificateStore>(() => readSceCertificateStore(projectId));
  const [companySignatories, setCompanySignatories] = useState<MvReportPreparerOption[]>([]);
  const [companyAdminMembershipNo, setCompanyAdminMembershipNo] = useState<string | null>(null);
  const [companyBrand, setCompanyBrand] = useState<{
    name: string;
    logoSrc: string | null;
    commercialRegistration: string;
  }>({
    name: "",
    logoSrc: null,
    commercialRegistration: "",
  });
  /**
   * Templates pulled from the company-admin tab. They feed narrative paragraphs
   * in the report preview as fallback text when the per-project field is empty.
   */
  const [companyReportDefaults, setCompanyReportDefaults] = useState<{
    scope: Record<string, string>;
    methodology: Record<string, string>;
    assumptions: Record<string, string>;
  }>({
    scope: {},
    methodology: {},
    assumptions: {},
  });
  const [companyDefaultSections, setCompanyDefaultSections] = useState<MvCompanyReportCustomSection[]>([]);
  const [companyReportSectionModels, setCompanyReportSectionModels] =
    useState<MvCompanyReportSectionModel[]>([]);
  const reportSectionModelSyncRef = useRef<string | null>(null);
  /** Company section models arrived: until then the report keeps its saved sections as they are. */
  const [companyReportSectionModelsLoaded, setCompanyReportSectionModelsLoaded] = useState(false);
  const [letterheadTemplate, setLetterheadTemplate] = useState<MvCompanyReportSystemTemplate | null>(null);
  const [companyDocumentTemplates, setCompanyDocumentTemplates] =
    useState<MvCompanyDocumentTemplatesAvailability>(UNKNOWN_COMPANY_DOCUMENT_TEMPLATES);
  const [companyAiTemplates, setCompanyAiTemplates] = useState<MvCompanyAiTemplate[]>([]);
  const [preparerFieldEdits] = useState<PreparerFieldEdits>(() =>
    migratePreparerFieldEdits(initialBundle),
  );
  const [editableSections, setEditableSections] = useState<MvReportEditableSection[]>(() =>
    normalizeEditableSections(initialBundle?.project?.reportData?.reportEditableSections ?? initialBundle?.editableSections),
  );
  const [narrativeB1, setNarrativeB1] = useState(
    () => initialBundle?.project?.reportData?.reportNarrativeB1 ?? initialBundle?.reportNarrativeB1 ?? MV_DEFAULT_NARRATIVE_B1,
  );
  const [narrativeB2, setNarrativeB2] = useState(
    () => initialBundle?.project?.reportData?.reportNarrativeB2 ?? initialBundle?.reportNarrativeB2 ?? MV_DEFAULT_NARRATIVE_B2,
  );
  const [narrativeB3, setNarrativeB3] = useState(
    () => initialBundle?.project?.reportData?.reportNarrativeB3 ?? initialBundle?.reportNarrativeB3 ?? MV_DEFAULT_NARRATIVE_B3,
  );
  const [narrativeB4, setNarrativeB4] = useState(
    () => initialBundle?.project?.reportData?.reportNarrativeB4 ?? initialBundle?.reportNarrativeB4 ?? MV_DEFAULT_NARRATIVE_B4,
  );
  const [introExtraHtml, setIntroExtraHtml] = useState(
    () =>
      typeof initialBundle?.project?.reportData?.reportIntroExtraHtml === "string"
        ? initialBundle.project.reportData.reportIntroExtraHtml
        : typeof initialBundle?.reportIntroExtraHtml === "string"
          ? initialBundle.reportIntroExtraHtml
          : "",
  );
  const [tocApproxPages, setTocApproxPages] = useState<Record<string, string>>({});
  const [activeSection, setActiveSection] = useState<ReportSectionId>("report-cover");
  const [expandedReportModelSections, setExpandedReportModelSections] = useState<Set<string>>(new Set());
  const [marginX, setMarginX] = useState(initialLayout.marginX);
  const [marginY, setMarginY] = useState(initialLayout.marginY);
  const [sectionGap, setSectionGap] = useState(initialLayout.sectionGap);
  const [imageGroupGap, setImageGroupGap] = useState(initialLayout.imageGroupGap);
  const [imageInnerGap, setImageInnerGap] = useState(initialLayout.imageInnerGap);
  const [assetImageWidth, setAssetImageWidth] = useState(initialLayout.assetImageWidth);
  const [valuationImageWidth, setValuationImageWidth] = useState(initialLayout.valuationImageWidth);
  const [valuationImagesPerPage, setValuationImagesPerPage] = useState(initialLayout.valuationImagesPerPage);
  const [assetImagesPerPage, setAssetImagesPerPage] = useState(initialLayout.assetImagesPerPage);
  const [assetImagesPerRow, setAssetImagesPerRow] = useState(initialLayout.assetImagesPerRow);
  const [assetImagesUniformSize, setAssetImagesUniformSize] = useState(initialLayout.assetImagesUniformSize);
  const [assetImagesAutoLayout, setAssetImagesAutoLayout] = useState(initialLayout.assetImagesAutoLayout);
  const [assetImagesFit, setAssetImagesFit] = useState<AssetPhotoFit>(initialLayout.assetImagesFit);
  const [assetImagesNumbered, setAssetImagesNumbered] = useState(initialLayout.assetImagesNumbered);
  const [imageCornerRadius, setImageCornerRadius] = useState(initialLayout.imageCornerRadius);
  const [paragraphLineHeight, setParagraphLineHeight] = useState(initialLayout.paragraphLineHeight);
  const [headingScale, setHeadingScale] = useState(initialLayout.headingScale);
  const [imageShadow, setImageShadow] = useState(initialLayout.imageShadow);
  const [imageOrder, setImageOrder] = useState<string[]>([]);
  const [valuationImageOrder, setValuationImageOrder] = useState<string[]>([]);
  const [reportPageOrientations, setReportPageOrientations] = useState<ReportPageOrientations>(() =>
    normalizeReportPageOrientations(
      initialBundle?.project?.reportData?.reportPageOrientations ?? initialBundle?.reportPageOrientations,
    ),
  );
  const [hiddenImageIds, setHiddenImageIds] = useState<Set<string>>(() => new Set());
  const [pdfExportProgress, setPdfExportProgress] = useState<number | null>(null);
  const [pdfExportLabel, setPdfExportLabel] = useState("");
  const autoPdfTriggeredRef = useRef(false);
  const reportSectionsScrollRef = useRef<HTMLDivElement>(null);
  const reportNavigationFrameRef = useRef<number | null>(null);
  const previewScrollRef = useRef<HTMLDivElement>(null);
  const assetImagesPreviewScrollRef = useRef<HTMLDivElement>(null);
  const reportPdfRef = useRef<HTMLElement | null>(null);
  const previewReportRef = useRef<HTMLElement | null>(null);
  const assetImagesPreviewReportRef = useRef<HTMLElement | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingPptx, setDownloadingPptx] = useState(false);
  const [downloadingDocx, setDownloadingDocx] = useState(false);
  const [downloadingDocxTemplate, setDownloadingDocxTemplate] = useState(false);
  /** Format whose pre-export attachment check is running, so the export button reacts at once. */
  const [checkingExportFormat, setCheckingExportFormat] = useState<MvReportExportFormat | null>(null);
  const exportCheckInFlightRef = useRef(false);
  const [templateDataGapPrompt, setTemplateDataGapPrompt] = useState<{
    gaps: ReportTemplateDataGap[];
    resolve: (proceed: boolean) => void;
  } | null>(null);
  /**
   * Before exporting, make sure every template field has its report data.
   * Lists any field that would print blank and lets the user review or export.
   */
  const confirmReportTemplateData = useCallback(() => {
    const root = reportPdfRef.current;
    const gaps = root ? collectReportTemplateDataGaps(root) : [];
    if (gaps.length === 0) return Promise.resolve(true);
    // The check bar gives way to the prompt: nothing runs while the user decides.
    setPdfExportProgress(null);
    setPdfExportLabel("");
    return new Promise<boolean>((resolve) => setTemplateDataGapPrompt({ gaps, resolve }));
  }, []);
  const closeTemplateDataGapPrompt = useCallback((proceed: boolean, reviewPage?: number) => {
    setTemplateDataGapPrompt((current) => {
      current?.resolve(proceed);
      return null;
    });
    if (reviewPage) {
      const sheet = reportPdfRef.current?.querySelectorAll<HTMLElement>("[data-mv-report-sheet]")[reviewPage - 1];
      const missing = sheet?.querySelector<HTMLElement>("[data-mv-template-missing]");
      window.setTimeout(() => (missing ?? sheet)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
    }
  }, []);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [assetImagesPreviewOpen, setAssetImagesPreviewOpen] = useState(false);
  const [reportImageCacheVersion, setReportImageCacheVersion] = useState(0);
  const reportImageWarmKeyRef = useRef("");
  const loadRunRef = useRef(0);
  const loadAbortRef = useRef<AbortController | null>(null);
  /** Whether the full asset image list is in: an export must never start before "ready". */
  const assetMediaStateRef = useRef<"loading" | "ready" | "failed">("loading");
  const assetMediaTaskRef = useRef<Promise<boolean> | null>(null);
  /** Live refresh of the image list in flight, if any: an export lets it finish first. */
  const assetMediaRefreshRef = useRef<Promise<boolean> | null>(null);
  /** Asset folders from the last project summary; null until one arrives. */
  const previewSubsRef = useRef<MvSubProject[] | null>(null);
  const [reportSaving, setReportSaving] = useState(false);
  /** Toggles the right-side floating settings drawer (page metrics + images). */
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  const [settingsDrawerTab, setSettingsDrawerTab] = useState<"templates" | "documents" | "layout" | "images">("templates");
  const [wordTemplateModalOpen, setWordTemplateModalOpen] = useState(false);
  const [reportTemplateModalTab, setReportTemplateModalTab] = useState<MvReportTemplateTab>("word");
  const [settingsImagesTab, setSettingsImagesTab] = useState<"assets" | "valuation">("assets");
  const [pendingReportTemplateId, setPendingReportTemplateId] = useState(() =>
    normalizeReportTemplateId(initialProject?.reportData?.reportTemplateId, getMvT()),
  );
  const [reportTemplatePreviewId, setReportTemplatePreviewId] = useState<string | null>(null);
  const [desktopReportChrome, setDesktopReportChrome] = useState(false);
  /** Persists user preference for the navigation sidebar collapsed/expanded state. */
  const [navCollapsed, setNavCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem("mv-report-nav-collapsed") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem("mv-report-nav-collapsed", navCollapsed ? "1" : "0");
    } catch {
      // Ignore storage errors (private mode, quota, etc.).
    }
  }, [navCollapsed]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(min-width: 1024px)");
    const sync = () => setDesktopReportChrome(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const resetLayoutToDefaults = useCallback(() => {
    const d = defaultReportLayout;
    setMarginX(d.marginX);
    setMarginY(d.marginY);
    setSectionGap(d.sectionGap);
    setImageGroupGap(d.imageGroupGap);
    setImageInnerGap(d.imageInnerGap);
    setAssetImageWidth(d.assetImageWidth);
    setValuationImageWidth(d.valuationImageWidth);
    setValuationImagesPerPage(d.valuationImagesPerPage);
    setAssetImagesPerPage(d.assetImagesPerPage);
    setAssetImagesPerRow(d.assetImagesPerRow);
    setAssetImagesUniformSize(d.assetImagesUniformSize);
    setAssetImagesAutoLayout(d.assetImagesAutoLayout);
    setAssetImagesFit(d.assetImagesFit);
    setAssetImagesNumbered(d.assetImagesNumbered);
    setImageCornerRadius(d.imageCornerRadius);
    setParagraphLineHeight(d.paragraphLineHeight);
    setHeadingScale(d.headingScale);
    setImageShadow(d.imageShadow);
  }, []);

  /** Session copy of the asset images, shown until the server list arrives. */
  const readCachedReportFiles = useCallback((): MvDriveFile[] => {
    const cachedReportBundle = readMvWorkflowSessionJson<ValuationReportSessionBundle>(sessionKey);
    const cachedAssetRows = readMvWorkflowSessionJson<{ rows?: MvDriveFile[] }>(
      MV_WORKFLOW_SESSION.assetImageFiles(projectId),
    );
    return (
      cachedReportBundle?.files ??
      (Array.isArray(cachedAssetRows?.rows) ? cachedAssetRows.rows : [])
    );
  }, [projectId, sessionKey]);

  /**
   * Lists every asset image of the project. Uploaded files do not depend on the
   * project summary, so they start loading at once; app photos wait for `subsReady`.
   * Resolves true only when the whole list was read: exports wait on this task.
   *
   * `mode: "refresh"` is the live update after a change made elsewhere: it shows no
   * loading state, replaces the list only once it is complete and really different,
   * and resolves true only when it changed what the report shows.
   */
  const loadAssetMedia = useCallback(
    (
      runId: number,
      signal: AbortSignal,
      subsReady: Promise<MvSubProject[]>,
      mode: "initial" | "refresh" = "initial",
    ) => {
      const background = mode === "refresh";
      if (!background) {
        assetMediaStateRef.current = "loading";
        setReportMediaLoading(true);
      }
      const task = (async (): Promise<boolean> => {
        // A deletion or selection made on the previous screen may still be running.
        await settleMvMediaWrites(projectId);
        if (runId !== loadRunRef.current) return false;
        const cachedFiles = readCachedReportFiles();
        const mergeWithCachedMedia = (incoming: MvDriveFile[]) => {
          const seen = new Set(incoming.map((file) => file._id));
          return dedupeReportMediaRows([
            ...incoming,
            ...cachedFiles.filter((file) => !seen.has(file._id)),
          ]);
        };
        const driveRows: MvDriveFile[] = [];
        let picRows: (MvDriveFile & { sourceUrl?: string })[] = [];
        const publishPartialMedia = () => {
          if (background || runId !== loadRunRef.current) return;
          const next = mergeWithCachedMedia(mergeReportAssetMediaRows(driveRows, picRows));
          startTransition(() => setFiles(next));
        };

        const loadDriveRowsProgressively = async () => {
          const seenIds = new Set<string>();
          const seenCursors = new Set<string>();
          let cursor = "0";
          let firstPage = true;
          let completed = false;
          while (!seenCursors.has(cursor)) {
            seenCursors.add(cursor);
            const limit = firstPage ? 100 : 250;
            const query = new URLSearchParams({ cursor, limit: String(limit) });
            const payload = await mvFetchJson<ReportAssetImageFilesPage | MvDriveFile[]>(
              `/api/mv/projects/${encodeURIComponent(projectId)}/asset-image-files?${query.toString()}`,
              { signal },
              {
                cacheKey: `asset-image-files-page:${projectId}:${cursor}:${limit}`,
                cacheTtlMs: 2_000,
                // Always the server's list: a cached page would bring back deleted images.
                forceRefresh: true,
                retries: 1,
                retryBaseMs: 650,
                timeoutMs: firstPage ? 12_000 : 18_000,
                trackLoading: false,
              },
            );
            if (runId !== loadRunRef.current) return;
            const page: ReportAssetImageFilesPage = Array.isArray(payload)
              ? { items: payload, nextCursor: null, hasMore: false, total: payload.length }
              : {
                  items: Array.isArray(payload.items) ? payload.items : [],
                  nextCursor: typeof payload.nextCursor === "string" ? payload.nextCursor : null,
                  hasMore: payload.hasMore === true,
                  total: Number.isFinite(payload.total) ? payload.total : 0,
                };
            for (const row of page.items) {
              if (!row?._id || seenIds.has(row._id)) continue;
              seenIds.add(row._id);
              driveRows.push(row);
            }
            publishPartialMedia();
            firstPage = false;
            if (!page.hasMore || !page.nextCursor) {
              completed = true;
              break;
            }
            cursor = page.nextCursor;
            await new Promise<void>((resolve) => window.setTimeout(resolve, 35));
          }
          if (!completed) throw new Error("report_asset_image_pagination_incomplete");
        };

        const loadPicRowsProgressively = async () => {
          const previewSubs = await subsReady;
          const photoSubs = previewSubs.filter((sub) => Boolean(sub.picAsset?._id));
          for (let offset = 0; offset < photoSubs.length; offset += 40) {
            const ids = photoSubs.slice(offset, offset + 40).map((sub) => sub._id);
            const query = new URLSearchParams({ ids: ids.join(",") });
            const payload = await mvFetchJson<{ items?: ReportPicAssetSubProject[] }>(
              `/api/mv/projects/${encodeURIComponent(projectId)}/subproject-details?${query.toString()}`,
              { signal },
              {
                retries: 1,
                retryBaseMs: 700,
                timeoutMs: 18_000,
                trackLoading: false,
              },
            );
            if (runId !== loadRunRef.current) return;
            const rows = Array.isArray(payload.items) ? payload.items : [];
            picRows = [...picRows, ...rows.flatMap((sub) => reportRowsFromPicAssetSubProject(projectId, sub))];
            publishPartialMedia();
            if (offset + 40 < photoSubs.length) {
              await new Promise<void>((resolve) => window.setTimeout(resolve, 50));
            }
          }
        };

        const mediaResults = await Promise.allSettled([
          loadDriveRowsProgressively(),
          loadPicRowsProgressively(),
        ]);
        // A newer load owns the state now.
        if (runId !== loadRunRef.current) return false;

        const streamedMedia = mergeReportAssetMediaRows(driveRows, picRows);
        const mediaComplete = mediaResults.every((result) => result.status === "fulfilled");
        if (background) {
          // A partial list would drop images that still exist: keep what is shown.
          if (!mediaComplete || sameReportMediaRows(filesRef.current, streamedMedia)) return false;
          setFiles(streamedMedia);
          return true;
        }
        const merged = mediaComplete ? streamedMedia : mergeWithCachedMedia(streamedMedia);
        setFiles(merged);
        // Eagerly warm the image cache for the merged set so the preview renders
        // with real images immediately instead of swapping in after the warm
        // timer fires.
        const eagerSources = merged
          .map((f) => {
            const fileWithSource = f as MvDriveFile & { sourceUrl?: string };
            return (
              fileWithSource.sourceUrl ||
              `/api/mv/projects/${projectId}/files/${encodeURIComponent(String(fileWithSource._id))}/download`
            );
          })
          .filter((src): src is string => Boolean(src));
        const warmSources = eagerSources.slice(0, REPORT_PREVIEW_WARM_IMAGE_LIMIT);
        if (warmSources.length > 0) {
          void preloadReportImageCache(warmSources).then(() => {
            if (runId === loadRunRef.current) setReportImageCacheVersion((v) => v + 1);
          });
        }
        assetMediaStateRef.current = mediaComplete ? "ready" : "failed";
        setReportMediaLoading(false);
        return mediaComplete;
      })();
      if (background) {
        assetMediaRefreshRef.current = task;
        void task.finally(() => {
          if (assetMediaRefreshRef.current === task) assetMediaRefreshRef.current = null;
        });
      } else {
        assetMediaTaskRef.current = task;
      }
      return task;
    },
    [projectId, readCachedReportFiles],
  );

  /**
   * Live: asset images added, deleted or (de)selected for the report somewhere else
   * — another tab, another user, the inspection app. Rereads the folders and the
   * image list; the report text and its unsaved edits are not touched.
   */
  const refreshAssetMediaLive = useCallback(async (): Promise<boolean> => {
    if (assetMediaStateRef.current !== "ready") return false;
    await settleMvMediaWrites(projectId);
    const signal = loadAbortRef.current?.signal ?? new AbortController().signal;
    const subsReady = mvFetchJson<{ subProjects?: MvSubProject[] }>(
      `/api/mv/projects/${projectId}?picAssetMode=summary`,
      { signal },
      { cacheKey: `project-summary:${projectId}`, cacheTtlMs: 90_000, forceRefresh: true, trackLoading: false },
    ).then((payload) => {
      const subs = Array.isArray(payload?.subProjects) ? payload.subProjects : [];
      previewSubsRef.current = subs;
      return subs;
    });
    subsReady.catch(() => undefined);
    return loadAssetMedia(loadRunRef.current, signal, subsReady, "refresh");
  }, [loadAssetMedia, projectId]);

  const load = useCallback(async () => {
    const runId = ++loadRunRef.current;
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const reportSessionProject = readMvWorkflowSessionJson<ValuationReportSessionBundle>(
      MV_WORKFLOW_SESSION.valuationReportWorkspace(projectId),
    )?.project;
    const summarySessionProject = readMvWorkflowSessionJson<{ project?: MvProject | null }>(
      MV_WORKFLOW_SESSION.projectSummary(projectId),
    )?.project;
    const hasFastProject = reportSessionProject != null || summarySessionProject != null || projectRef.current != null;
    if (!hasFastProject) setLoading(true);
    setLoadError(null);

    // Asset images start loading together with the project instead of after it.
    let publishSubs: (subs: MvSubProject[]) => void = () => undefined;
    let failSubs: (reason: unknown) => void = () => undefined;
    const subsReady = new Promise<MvSubProject[]>((resolve, reject) => {
      publishSubs = resolve;
      failSubs = reject;
    });
    subsReady.catch(() => undefined);
    void loadAssetMedia(runId, controller.signal, subsReady);

    try {
      // The session copy above already paints the page; the folders and their images
      // must come from the server, after any change still being saved.
      await settleMvMediaWrites(projectId);
      if (runId !== loadRunRef.current) return;
      const projectSummaryUrl = `/api/mv/projects/${projectId}?picAssetMode=summary`;
      const projectRequest = mvFetchJson<{ project?: MvProject; subProjects?: MvSubProject[] }>(
        projectSummaryUrl,
        { signal: controller.signal },
        {
          cacheKey: `project-summary:${projectId}`,
          cacheTtlMs: 90_000,
          forceRefresh: true,
          loadingLabel: t("report.loadingLabel"),
        },
      );

      const projectPayload = await projectRequest;
      if (runId !== loadRunRef.current) return;

      const fetchedProject = withDraftDefaultProject(projectPayload?.project ?? null);
      const previewSubs = Array.isArray(projectPayload?.subProjects) ? projectPayload.subProjects : [];
      const quickProject =
        fetchedProject
          ? {
              ...fetchedProject,
              reportData: {
                ...(fetchedProject.reportData ?? {}),
                ...(draftModeOverrideRef.current === null
                  ? {}
                  : { reportPresentationDraft: draftModeOverrideRef.current }),
              },
            }
          : null;

      previewSubsRef.current = previewSubs;
      publishSubs(previewSubs);

      const cachedFiles = readCachedReportFiles();
      setProject((prev) => {
        const nextP = withFreshAttachments(quickProject ?? prev);
        const prevBundle = readMvWorkflowSessionJson<ValuationReportSessionBundle>(sessionKey) ?? {};
        writeMvWorkflowSessionJson(sessionKey, {
          ...prevBundle,
          project: nextP,
          files: cachedFiles,
          fetchedAt: Date.now(),
        });
        if (nextP) {
          writeMvWorkflowSessionJson(MV_WORKFLOW_SESSION.projectSummary(projectId), {
            project: nextP,
            subProjects: previewSubs,
            fetchedAt: Date.now(),
          });
        }
        return nextP;
      });
    } catch (error) {
      if (runId === loadRunRef.current) {
        setLoadError(mvErrorMessage(error, t("report.loadFailed")));
      }
    } finally {
      // No-op once the folders were published; otherwise the image task stops waiting.
      failSubs(new Error("report_project_summary_unavailable"));
      if (runId === loadRunRef.current) setLoading(false);
    }
  }, [loadAssetMedia, projectId, readCachedReportFiles, sessionKey, withFreshAttachments]);

  useEffect(() => {
    void load();
    return () => {
      loadRunRef.current += 1;
      loadAbortRef.current?.abort();
      loadAbortRef.current = null;
    };
  }, [load, projectId]);


  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  const reportTemplateOptions = useMemo<MvReportTemplateOption[]>(
    () => [
      ...REPORT_TEMPLATE_OPTIONS(t).slice(0, 1),
      ...(letterheadTemplate?.customTemplates ?? []).map((template) => ({
        id: template.id,
        title: template.name,
        description: template.description || "قالب نظام مخصص معتمد من إعدادات الشركة.",
        badge: "PDF",
        outputFormat: "pdf" as const,
        accentClass: "from-[#061B2D] via-[#0C447C] to-[#C9A227]",
        previewKind: "custom" as const,
        systemTemplate: template,
      })),
      ...companyAiTemplates.map((template) => ({
        id: `${AI_REPORT_TEMPLATE_ID_PREFIX}${template.id}`,
        title: template.name,
        description:
          template.analysisSummary ||
          template.sourceFileName ||
          t("report.templates.aiFallback"),
        badge: "AI",
        outputFormat: "pdf" as const,
        accentClass: "from-violet-700 via-sky-600 to-emerald-500",
        previewKind: "ai" as const,
        usesAiTemplate: true,
        aiTemplate: template,
      })),
    ],
    [companyAiTemplates, letterheadTemplate?.customTemplates, t],
  );

  useEffect(() => {
    const savedProjectTemplateId = project?.reportData?.reportTemplateId;
    const hasSavedProjectTemplate =
      typeof savedProjectTemplateId === "string" && savedProjectTemplateId.trim().length > 0;
    const companySystemTemplateId = letterheadTemplate?.templateId;
    setPendingReportTemplateId(
      normalizeReportTemplateIdFrom(
        reportTemplateOptions,
        hasSavedProjectTemplate ? savedProjectTemplateId : companySystemTemplateId,
      ),
    );
  }, [letterheadTemplate, project?._id, project?.reportData?.reportTemplateId, reportTemplateOptions]);

  useEffect(() => {
    const rd = project?.reportData;
    if (!rd) return;
    if (Array.isArray(rd.reportEditableSections)) {
      setEditableSections(normalizeEditableSections(rd.reportEditableSections));
    }
    if (typeof rd.reportNarrativeB1 === "string") setNarrativeB1(rd.reportNarrativeB1);
    if (typeof rd.reportNarrativeB2 === "string") setNarrativeB2(rd.reportNarrativeB2);
    if (typeof rd.reportNarrativeB3 === "string") setNarrativeB3(rd.reportNarrativeB3);
    if (typeof rd.reportNarrativeB4 === "string") setNarrativeB4(rd.reportNarrativeB4);
    if (typeof rd.reportIntroExtraHtml === "string") setIntroExtraHtml(rd.reportIntroExtraHtml);
    if (rd.reportPageOrientations && typeof rd.reportPageOrientations === "object") {
      setReportPageOrientations(normalizeReportPageOrientations(rd.reportPageOrientations));
    }
  }, [loading, project?._id]);

  /**
   * Kick off the company-defaults request immediately on mount — it does not
   * depend on the project payload and running it in parallel with the main
   * `load()` shaves a round-trip off the initial render time.
   */
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await loadMvCompanyReportDefaults<{
          companyName?: string;
          logoDataUrl?: string | null;
          commercialRegistration?: string | null;
          companyAdminMembershipNo?: string | null;
          companyAdminName?: string | null;
          reportSignatoryRows?: Array<{
            id?: string;
            name?: string;
            jobTitle?: string;
            roleLabel?: string;
            membershipNo?: string;
            signatureImageDataUrl?: string;
            memberRole?: string;
            isCompanyAdmin?: boolean;
          }>;
          reportDefaults?: {
            scope?: Record<string, string | undefined>;
            methodology?: Record<string, string | undefined>;
            assumptions?: Record<string, string | undefined>;
            customSections?: Array<{
              id?: string;
              sectionNumber?: string;
              title?: string;
              body?: string;
            }>;
            reportSectionModels?: unknown[];
            letterhead?: MvCompanyReportSystemTemplate | null;
            aiTemplates?: unknown[];
            wordTemplate?: unknown;
            pptxTemplate?: unknown;
          } | null;
        }>();
        if (cancelled) return;
        if (Object.prototype.hasOwnProperty.call(data, "reportDefaults")) {
          setCompanyDocumentTemplates(companyDocumentTemplatesAvailability(data.reportDefaults));
        }
        setCompanyBrand({
          name: typeof data.companyName === "string" ? data.companyName.trim() : "",
          logoSrc: resolveMvCompanyLogo(data.logoDataUrl),
          commercialRegistration:
            typeof data.commercialRegistration === "string" ? data.commercialRegistration.trim() : "",
        });
        setCompanyAdminMembershipNo(
          typeof data.companyAdminMembershipNo === "string" && data.companyAdminMembershipNo.trim()
            ? data.companyAdminMembershipNo.trim()
            : null,
        );
        const rows = Array.isArray(data.reportSignatoryRows) ? data.reportSignatoryRows : [];
        setCompanySignatories(normalizeReportPreparerOptions(rows));
        const pickStrings = (
          source: Record<string, string | undefined> | undefined,
        ): Record<string, string> => {
          if (!source || typeof source !== "object") return {};
          const out: Record<string, string> = {};
          for (const [key, value] of Object.entries(source)) {
            if (typeof value === "string" && value.trim()) out[key] = value;
          }
          return out;
        };
        setCompanyReportDefaults({
          scope: pickStrings(data.reportDefaults?.scope),
          methodology: pickStrings(data.reportDefaults?.methodology),
          assumptions: pickStrings(data.reportDefaults?.assumptions),
        });
        const customSections = Array.isArray(data.reportDefaults?.customSections)
          ? data.reportDefaults.customSections
              .map((section, index) => ({
                id: typeof section.id === "string" && section.id ? section.id : `company-section-${index + 1}`,
                sectionNumber: typeof section.sectionNumber === "string" ? section.sectionNumber : "",
                title: typeof section.title === "string" ? section.title : "",
                body: typeof section.body === "string" ? section.body : "",
              }))
              .filter((section) => section.title.trim() || section.body.trim())
          : [];
        setCompanyDefaultSections(customSections);
        setCompanyReportSectionModelsLoaded(true);
        setCompanyReportSectionModels(
          normalizeReportSectionModels(data.reportDefaults?.reportSectionModels),
        );
        const rawLetterhead = data.reportDefaults?.letterhead;
        setLetterheadTemplate(
          rawLetterhead
            ? {
                templateId: typeof rawLetterhead.templateId === "string" ? rawLetterhead.templateId : null,
                outputFormat: "pdf",
                customTemplates: Array.isArray(rawLetterhead.customTemplates)
                  ? rawLetterhead.customTemplates.filter(
                      (template): template is MvCompanyReportSystemTemplateDefinition =>
                        Boolean(template) &&
                        typeof template === "object" &&
                        typeof template.id === "string" &&
                        typeof template.name === "string",
                    )
                  : [],
              }
            : null,
        );
        setCompanyAiTemplates(normalizeCompanyAiTemplatesForReport(data.reportDefaults?.aiTemplates, t));
      } catch {
        /* ignore */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [t]);

  const serverAccountingKey = useMemo(
    () => JSON.stringify(project?.valuationAccountingWorkspace ?? null),
    [project?.valuationAccountingWorkspace],
  );
  const serverClientDocsKey = useMemo(
    () => JSON.stringify(project?.clientDocumentsWorkspace ?? null),
    [project?.clientDocumentsWorkspace],
  );
  const serverSceCertificateKey = useMemo(
    () => JSON.stringify(project?.sceCertificateWorkspace ?? null),
    [project?.sceCertificateWorkspace],
  );

  useEffect(() => {
    if (!project) return;
    const local = readValuationAccountingStore(projectId);
    const merged = parseValuationAccountingStoreFromApi(project.valuationAccountingWorkspace) ?? mergeValuationAccountingStores(project.valuationAccountingWorkspace, local);
    setValuationAccountStore((prev) =>
      JSON.stringify(prev) === JSON.stringify(merged) ? prev : merged,
    );
    writeValuationAccountingStore(projectId, merged);
  }, [project, projectId, serverAccountingKey]);

  useEffect(() => {
    if (!project) return;
    const local = readClientDocumentsStore(projectId);
    const merged = parseClientDocumentsStoreFromApi(project.clientDocumentsWorkspace) ?? mergeClientDocumentsStores(project.clientDocumentsWorkspace, local);
    setClientDocumentsStore((prev) =>
      JSON.stringify(prev) === JSON.stringify(merged) ? prev : merged,
    );
    writeClientDocumentsStore(projectId, merged);
  }, [project, projectId, serverClientDocsKey]);

  useEffect(() => {
    if (!project) return;
    const local = readSceCertificateStore(projectId);
    const merged = parseClientDocumentsStoreFromApi(project.sceCertificateWorkspace) ?? mergeClientDocumentsStores(project.sceCertificateWorkspace, local);
    setSceCertificateStore((prev) =>
      JSON.stringify(prev) === JSON.stringify(merged) ? prev : merged,
    );
    writeSceCertificateStore(projectId, merged);
  }, [project, projectId, serverSceCertificateKey]);

  useEffect(() => {
    if (typeof window === "undefined" || loading) return;
    const prev = readMvWorkflowSessionJson<ValuationReportSessionBundle>(sessionKey) ?? {};
    writeMvWorkflowSessionJson(sessionKey, {
      ...prev,
      project,
      files,
      fetchedAt: Date.now(),
      preparerFieldEdits,
      editableSections,
      reportNarrativeB1: narrativeB1,
      reportNarrativeB2: narrativeB2,
      reportNarrativeB3: narrativeB3,
      reportNarrativeB4: narrativeB4,
      reportIntroExtraHtml: introExtraHtml,
      reportPageOrientations,
      reportLayout: {
        marginX,
        marginY,
        sectionGap,
        imageGroupGap,
        imageInnerGap,
        assetImageWidth,
        valuationImageWidth,
        valuationImagesPerPage,
        assetImagesPerPage,
        assetImagesPerRow,
        assetImagesUniformSize,
        assetImagesAutoLayout,
        assetImagesFit,
        assetImagesNumbered,
        imageCornerRadius,
        paragraphLineHeight,
        headingScale,
        imageShadow,
      },
    });
  }, [
    project,
    files,
    preparerFieldEdits,
    editableSections,
    narrativeB1,
    narrativeB2,
    narrativeB3,
    narrativeB4,
    introExtraHtml,
    reportPageOrientations,
    loading,
    sessionKey,
    marginX,
    marginY,
    sectionGap,
    imageGroupGap,
    imageInnerGap,
    assetImageWidth,
    valuationImageWidth,
    valuationImagesPerPage,
    assetImagesPerPage,
    assetImagesPerRow,
    assetImagesUniformSize,
    assetImagesAutoLayout,
    assetImagesFit,
    assetImagesNumbered,
    imageCornerRadius,
    paragraphLineHeight,
    headingScale,
    imageShadow,
  ]);

  const openReportPreview = useCallback(() => {
    if (loading || reportMediaLoading) return;
    setPreviewOpen(true);
  }, [loading, reportMediaLoading]);

  const refreshAttachments = useCallback(async () => {
    const fresh = await fetchAttachmentSnapshot(projectId);
    freshAttachmentsRef.current = fresh;
    const fields = attachmentFields;
    const changed = fields.some(field => JSON.stringify(projectRef.current?.[field]) !== JSON.stringify(fresh[field]));
    if (changed) setProject(current => current ? { ...current, ...Object.fromEntries(fields.map(field => [field, fresh[field]])) } : fresh as MvProject);
    return changed;
  }, [projectId]);

  useEffect(() => watchAttachmentSnapshot(projectId, (fresh) => {
    freshAttachmentsRef.current = fresh;
    if (loading || !projectRef.current || downloadingPdf || downloadingPptx || downloadingDocx || downloadingDocxTemplate) return false;
    setProject(current => current ? { ...current, ...Object.fromEntries(attachmentFields.map(field => [field, fresh[field]])) } : current);
  }), [projectId, loading, downloadingPdf, downloadingPptx, downloadingDocx, downloadingDocxTemplate]);

  /**
   * Pre-export check, visible from the first click: confirms no attachment upload
   * is still running and that the report shows the latest saved attachments. When
   * newer attachments are found the report is refreshed and the export carries on
   * by itself. On success the progress bar is left for the export to take over.
   */
  const ensureAttachmentsReady = useCallback(async (format: MvReportExportFormat) => {
    if (exportCheckInFlightRef.current) return false;
    exportCheckInFlightRef.current = true;
    setCheckingExportFormat(format);
    setPdfExportProgress(1);
    setPdfExportLabel(t("report.export.checkingAttachments"));
    let ready = false;
    try {
      // Asset images are listed in the background after the page opens. Wait for the
      // whole list (one retry if a page failed) so the report is never exported without them.
      let reportChanged = false;
      if (assetMediaStateRef.current !== "ready") {
        setPdfExportLabel(t("report.export.loadingAssetImages"));
        let loaded = assetMediaStateRef.current === "loading" ? await assetMediaTaskRef.current : false;
        if (!loaded && previewSubsRef.current) {
          loaded = await loadAssetMedia(
            loadRunRef.current,
            loadAbortRef.current?.signal ?? new AbortController().signal,
            Promise.resolve(previewSubsRef.current),
          );
        }
        if (!loaded) {
          toast({ variant: "destructive", description: t("report.export.assetImagesLoadFailed") });
          return false;
        }
        reportChanged = true;
        setPdfExportLabel(t("report.export.checkingAttachments"));
      }
      const localPending = getUploads().some(job => job.projectId === projectId && job.attachment && job.state !== "done");
      const response = await fetch(`/api/mv/projects/${encodeURIComponent(projectId)}/attachment-jobs`, { credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error(t("report.export.attachmentsCheckOffline"));
      const pending = await response.json();
      if (localPending || !Array.isArray(pending) || pending.length) {
        toast({ description: t("report.export.attachmentsPending") });
        return false;
      }
      // Last reading of the image list: what is exported is what the server holds now.
      if (await assetMediaRefreshRef.current) reportChanged = true;
      if (await refreshAssetMediaLive()) reportChanged = true;
      if (await refreshAttachments()) reportChanged = true;
      if (reportChanged) {
        setPdfExportProgress(2);
        setPdfExportLabel(t("report.export.refreshingAttachments"));
        // Let React commit the refreshed images, then wait for the pages to settle.
        await sleep(250);
        const root = reportPdfRef.current;
        if (root) await waitForReportStableLayout(root, 4000);
      }
      ready = true;
      return true;
    } catch (error) {
      toast({
        variant: "destructive",
        description: error instanceof Error && error.message.trim() ? error.message : t("report.export.attachmentsCheckFailed"),
      });
      return false;
    } finally {
      exportCheckInFlightRef.current = false;
      setCheckingExportFormat(null);
      if (!ready) {
        setPdfExportProgress(null);
        setPdfExportLabel("");
      }
    }
  }, [loadAssetMedia, projectId, refreshAssetMediaLive, refreshAttachments, t, toast]);

  /** آخر PDF صُدّر من هذه الصفحة، ليُعتمد كنسخة «قيمة» دون إنتاجه مرة ثانية. */
  const [exportedPdf, setExportedPdf] = useState<MvExportedReportPdf | null>(null);

  const downloadAsPdf = useCallback(async () => {
    if (loading) return;
    if (!await ensureAttachmentsReady("pdf")) return;
    const hostedInIframe = typeof window !== "undefined" && window.parent !== window.self;
    if (!hostedInIframe && !await confirmReportTemplateData()) return;
    const capturedAt = Date.now();
    setDownloadingPdf(true);
    setPdfExportProgress(3);
    setPdfExportLabel(t("report.export.preparing"));
    let restoreCaptureLayout: (() => void) | null = null;
    const scrollEl = reportSectionsScrollRef.current;
    const prevTop = scrollEl?.scrollTop ?? 0;
    const prevLeft = scrollEl?.scrollLeft ?? 0;
    let exportOk = false;
    try {
      const root = reportPdfRef.current;
      if (!root) return;
      if (scrollEl) {
        scrollEl.scrollTop = 0;
        scrollEl.scrollLeft = 0;
      }

      setPdfExportProgress(12);
      setPdfExportLabel(t("report.export.loadingImages"));
      restoreCaptureLayout = await prepareReportDocumentForCapture(root);
      assertReportSheetsFit(root);

      const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
        import("jspdf"),
        import("html2canvas"),
      ]);

      const sheets = Array.from(root.querySelectorAll<HTMLElement>("[data-mv-report-sheet]"));
      if (sheets.length === 0) return;

      let pdf = null as import("jspdf").jsPDF | null;
      // JPEG encoding of page N runs while page N+1 is being captured; pages
      // are still appended strictly in order and at most two canvases live.
      let previousPage: Promise<void> = Promise.resolve();

      for (let i = 0; i < sheets.length; i++) {
        setPdfExportLabel(t("report.export.exportingPage", { current: i + 1, total: sheets.length }));
        setPdfExportProgress(15 + Math.round(((i + 0.35) / sheets.length) * 80));
        const el = sheets[i]!;
        const landscape = el.dataset.mvReportOrientation === "landscape";
        const { orientation, pdfW, pdfH } = reportPdfPageMetrics(landscape);
        const { w, h } = getSheetPixelBox(el);
        const sliceHeightCss = resolveReportPdfSliceCssHeight(w, h, landscape);
        const sliceCount = Math.max(1, Math.ceil(h / sliceHeightCss));
        const scale = resolveReportPdfCaptureScale(w, sliceHeightCss, landscape);

        for (let sliceIndex = 0; sliceIndex < sliceCount; sliceIndex += 1) {
          if (sliceCount > 1) {
            setPdfExportLabel(t("report.export.exportingSlice", { page: i + 1, slice: sliceIndex + 1, total: sheets.length }));
          }
          const canvas = await withSafeReportCanvasPatterns(() =>
            html2canvas(el, {
              scale,
              useCORS: true,
              allowTaint: false,
              logging: false,
              backgroundColor: "#ffffff",
              scrollX: 0,
              scrollY: 0,
              x: 0,
              y: sliceIndex * sliceHeightCss,
              width: Math.max(1, w),
              height: Math.max(1, sliceHeightCss),
              windowWidth: Math.max(1, w),
              windowHeight: Math.max(1, sliceHeightCss),
              imageTimeout: 12000,
              removeContainer: true,
              ignoreElements: createCaptureScopeFilter(el, isReportChromeNode),
              onclone: applyMvReportCaptureClone,
            }),
          );
          const imageBytes = canvasToReportJpegBytes(canvas).finally(() => {
            canvas.width = 1;
            canvas.height = 1;
          });
          const pageNumber = i + 1;
          const sliceNumber = sliceIndex + 1;
          const before = previousPage;
          const current = before
            .then(() => imageBytes)
            .then((imgData) => {
              if (!pdf) {
                pdf = new jsPDF({ orientation, unit: "pt", format: "a4" });
              } else {
                pdf.addPage("a4", orientation);
              }
              pdf.addImage(imgData, "JPEG", 0, 0, pdfW, pdfH, `mv-report-${pageNumber}-${sliceNumber}`, "FAST");
            });
          // Failures surface through the awaits below, never as unhandled rejections.
          current.catch(() => undefined);
          await before;
          previousPage = current;
        }
      }
      await previousPage;

      if (pdf) {
        setPdfExportProgress(98);
        setPdfExportLabel(t("report.export.savingPdf"));
        const safeName = (project?.name || "report").replace(/[\\/:*?"<>|]+/g, "-");
        pdf.save(`${safeName}-valuation-report.pdf`);
        if (!hostedInIframe) {
          setExportedPdf({ blob: pdf.output("blob"), name: `${safeName}-valuation-report.pdf`, capturedAt });
        }
        setPdfExportProgress(100);
        exportOk = true;
        if (!hostedInIframe) {
          toast({ description: t("report.export.downloadedPdf") });
        }
      }
    } catch (error) {
      if (!hostedInIframe) {
        toast({
          variant: "destructive",
          description: mvExportToastDescription(error, "report.export.pdfFailed", t),
        });
      }
    } finally {
      restoreCaptureLayout?.();
      if (scrollEl) {
        scrollEl.scrollTop = prevTop;
        scrollEl.scrollLeft = prevLeft;
      }
      setDownloadingPdf(false);
      setPdfExportProgress(null);
      setPdfExportLabel("");
      if (hostedInIframe) {
        postReportPdfExportToParent(projectId, exportOk);
      }
    }
  }, [confirmReportTemplateData, ensureAttachmentsReady, loading, project?.name, projectId, t, toast]);

  const downloadAsPptx = useCallback(async () => {
    if (loading) return;
    if (!await ensureAttachmentsReady("pptx")) return;
    if (!await confirmReportTemplateData()) return;
    setDownloadingPptx(true);
    setPdfExportProgress(3);
    setPdfExportLabel(t("report.export.preparingPpt"));
    let restoreCaptureLayout: (() => void) | null = null;
    const scrollEl = reportSectionsScrollRef.current;
    const prevTop = scrollEl?.scrollTop ?? 0;
    const prevLeft = scrollEl?.scrollLeft ?? 0;

    try {
      const root = reportPdfRef.current;
      if (!root) return;
      if (scrollEl) {
        scrollEl.scrollTop = 0;
        scrollEl.scrollLeft = 0;
      }

      setPdfExportProgress(12);
      setPdfExportLabel(t("report.export.loadingImages"));
      restoreCaptureLayout = await prepareReportDocumentForCapture(root);
      assertReportSheetsFit(root);

      const { default: html2canvas } = await import("html2canvas");
      const sheets = Array.from(root.querySelectorAll<HTMLElement>("[data-mv-report-sheet]"));
      if (sheets.length === 0) return;
      const slides: PptxImageSlide[] = [];
      let slideCounter = 0;

      for (let i = 0; i < sheets.length; i += 1) {
        const el = sheets[i]!;
        const landscape = el.dataset.mvReportOrientation === "landscape";
        const { w, h } = getSheetPixelBox(el);
        const sliceHeightCss = resolveReportPdfSliceCssHeight(w, h, landscape);
        const sliceCount = Math.max(1, Math.ceil(h / sliceHeightCss));
        const scale = resolveReportPdfCaptureScale(w, sliceHeightCss, landscape);

        for (let sliceIndex = 0; sliceIndex < sliceCount; sliceIndex += 1) {
          slideCounter += 1;
          setPdfExportLabel(
            sliceCount > 1
              ? t("report.export.convertingSlice", { page: i + 1, slice: sliceIndex + 1 })
              : t("report.export.convertingSlide", { current: i + 1, total: sheets.length }),
          );
          setPdfExportProgress(15 + Math.round(((slideCounter - 0.4) / Math.max(sheets.length, slideCounter)) * 78));

          const canvas = await withSafeReportCanvasPatterns(() =>
            html2canvas(el, {
              scale,
              useCORS: true,
              allowTaint: false,
              logging: false,
              backgroundColor: "#ffffff",
              scrollX: 0,
              scrollY: 0,
              x: 0,
              y: sliceIndex * sliceHeightCss,
              width: Math.max(1, w),
              height: Math.max(1, sliceHeightCss),
              windowWidth: Math.max(1, w),
              windowHeight: Math.max(1, sliceHeightCss),
              imageTimeout: 30000,
              removeContainer: true,
              ignoreElements: createCaptureScopeFilter(el, isReportChromeNode),
              onclone: applyMvReportCaptureClone,
            }),
          );
          slides.push({
            dataUrl: canvas.toDataURL("image/png", 1),
            width: canvas.width,
            height: canvas.height,
            title: sliceCount > 1
              ? t("report.export.pageSliceTitle", { page: i + 1, slice: sliceIndex + 1 })
              : t("report.export.pageTitle", { n: i + 1 }),
            landscape,
          });
          canvas.width = 1;
          canvas.height = 1;
        }
      }

      setPdfExportProgress(98);
      setPdfExportLabel(t("report.export.savingPpt"));
      const safeName = (project?.name || "report").replace(/[\\/:*?"<>|]+/g, "-");
      downloadPptxFromPngSlides(slides, `${safeName}-valuation-report.pptx`, `${project?.name || "Valuation Report"} PowerPoint`);
      setPdfExportProgress(100);
      toast({ description: t("report.export.downloadedPpt") });
    } catch (error) {
      toast({
        variant: "destructive",
        description: mvExportToastDescription(error, "report.export.pptFailed", t),
      });
    } finally {
      restoreCaptureLayout?.();
      if (scrollEl) {
        scrollEl.scrollTop = prevTop;
        scrollEl.scrollLeft = prevLeft;
      }
      setDownloadingPptx(false);
      setPdfExportProgress(null);
      setPdfExportLabel("");
    }
  }, [confirmReportTemplateData, ensureAttachmentsReady, loading, project?.name, t, toast]);

  const downloadAsDocx = useCallback(async () => {
    if (loading) return;
    if (!await ensureAttachmentsReady("docx")) return;
    if (!await confirmReportTemplateData()) return;
    setDownloadingDocx(true);
    setPdfExportProgress(3);
    setPdfExportLabel(t("report.export.preparingWord"));
    const scrollEl = reportSectionsScrollRef.current;
    const prevTop = scrollEl?.scrollTop ?? 0;
    const prevLeft = scrollEl?.scrollLeft ?? 0;

    try {
      const root = reportPdfRef.current;
      if (!root) return;
      if (scrollEl) {
        scrollEl.scrollTop = 0;
        scrollEl.scrollLeft = 0;
      }

      setPdfExportProgress(12);
      setPdfExportLabel(t("report.export.loadingImages"));
      await preloadMissingReportImageCache(collectReportImageSources(root));
      applyCachedReportImageSrcs(root);
      primeReportImagesForCapture(root);
      await waitForReportImages(root);
      await waitForReportFonts();
      await waitNextFrame();

      const sheets = Array.from(root.querySelectorAll<HTMLElement>("[data-mv-report-sheet]"));
      if (sheets.length === 0) return;

      const sources: DocxSheetSource[] = sheets.map((el, i) => ({
        root: el,
        landscape: el.dataset.mvReportOrientation === "landscape",
        title: t("report.export.pageTitle", { n: i + 1 }),
      }));

      setPdfExportProgress(50);
      setPdfExportLabel(t("report.export.generatingWord"));
      const safeName = (project?.name || "report").replace(/[\\/:*?"<>|]+/g, "-");
      await downloadDocxFromSheets(
        sources,
        `${safeName}-valuation-report.docx`,
        { title: `${project?.name || "Valuation Report"} Word` },
      );
      setPdfExportProgress(100);
      toast({ description: t("report.export.downloadedWord") });
    } catch (error) {
      toast({
        variant: "destructive",
        description: mvExportToastDescription(error, "report.export.wordFailed", t),
      });
    } finally {
      if (scrollEl) {
        scrollEl.scrollTop = prevTop;
        scrollEl.scrollLeft = prevLeft;
      }
      setDownloadingDocx(false);
      setPdfExportProgress(null);
      setPdfExportLabel("");
    }
  }, [confirmReportTemplateData, ensureAttachmentsReady, loading, project?.name, t, toast]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (autoPdfTriggeredRef.current) return;
    if (loading || reportMediaLoading || downloadingPdf) return;
    const key = mvAutoPdfDownloadStorageKey(projectId);
    if (window.sessionStorage.getItem(key) !== "1") return;
    autoPdfTriggeredRef.current = true;
    window.sessionStorage.removeItem(key);
    void downloadAsPdf();
  }, [downloadAsPdf, downloadingPdf, loading, projectId, reportMediaLoading]);

  useEffect(() => {
    const steps = readVisitedSimpleReportSteps(projectId);
    if (!steps.includes("final-report")) {
      writeVisitedSimpleReportSteps(projectId, [...steps, "final-report"]);
    }
  }, [projectId]);

  const reportData: MvProjectReportData = useMemo(
    () => withDraftDefaultReportData(project?.reportData),
    [project?.reportData],
  );
  const selectedReportSectionModel = useMemo(
    () =>
      getReportSectionModel(
        companyReportSectionModels,
        reportData.reportSectionModelId,
      ),
    [companyReportSectionModels, reportData.reportSectionModelId],
  );
  const companyDefaultReportSectionModel = useMemo(
    () => companyReportSectionModels.find((model) => model.isDefault && model.visibleInReport !== false) ?? companyReportSectionModels[0] ?? null,
    [companyReportSectionModels],
  );
  const visibleReportSectionModels = useMemo(
    () =>
      companyReportSectionModels.filter(
        (model) => model.visibleInReport !== false && model.id !== companyDefaultReportSectionModel?.id,
      ),
    [companyDefaultReportSectionModel, companyReportSectionModels],
  );
  const selectedReportSectionModelIsHidden = selectedReportSectionModel?.visibleInReport === false;
  const modelDrivenReportNavigation = Boolean(
    selectedReportSectionModel &&
      selectedReportSectionModel.visibleInReport !== false &&
      (selectedReportSectionModel.id !== MV_DEFAULT_REPORT_SECTION_MODEL_ID ||
        isCompactDefaultReportSectionModel(selectedReportSectionModel)),
  );
  const reportModelNavEntries = useMemo(() => {
    if (!modelDrivenReportNavigation || !selectedReportSectionModel) return [];
    return selectedReportSectionModel.sections
      .filter((section) => section.visibleInReport !== false && section.items.some((item) => item.visibleInReport !== false))
      .map((section) => ({
        section,
        anchor: reportSectionModelAnchor(selectedReportSectionModel.id, section),
      }));
  }, [modelDrivenReportNavigation, selectedReportSectionModel]);
  const projectReportSectionModelId =
    typeof reportData.reportSectionModelId === "string" ? reportData.reportSectionModelId.trim() : "";
  const hasProjectReportSectionModelSelection =
    Boolean(projectReportSectionModelId) &&
    companyReportSectionModels.some((model) => model.id === projectReportSectionModelId) &&
    projectReportSectionModelId !== companyDefaultReportSectionModel?.id;
  const reportSectionModelSelectValue = hasProjectReportSectionModelSelection
    ? projectReportSectionModelId
    : "__company-default-report-section-model__";
  const draftMode = isReportDraftMode(reportData);
  const savedProjectTemplateId = project?.reportData?.reportTemplateId;
  const hasSavedProjectTemplate =
    typeof savedProjectTemplateId === "string" && savedProjectTemplateId.trim().length > 0;
  const companySystemTemplateId = letterheadTemplate?.templateId;
  const appliedReportTemplateId = normalizeReportTemplateIdFrom(
    reportTemplateOptions,
    hasSavedProjectTemplate ? reportData.reportTemplateId : companySystemTemplateId,
  );
  const appliedReportTemplate = findReportTemplateOptionFrom(reportTemplateOptions, appliedReportTemplateId);
  const reportTemplatePreviewOption = reportTemplatePreviewId
    ? findReportTemplateOptionFrom(reportTemplateOptions, reportTemplatePreviewId)
    : null;
  const includeAssetImages = reportData.includeAssetImages !== false;
  const includeValuationAccountImages =
    reportData.includeValuationAccountImages !== false &&
    valuationAccountStore.includeInReport !== false;
  const valuationAccountImages = useMemo(
    () =>
      includeValuationAccountImages
        ? valuationAccountStore.images.filter((image) => image.includeInReport !== false)
        : [],
    [includeValuationAccountImages, valuationAccountStore.images],
  );
  const valuationImageIdKey = valuationAccountImages.map((image) => image.id).join("|");

  useEffect(() => {
    const ids = valuationImageIdKey ? valuationImageIdKey.split("|") : [];
    setValuationImageOrder((current) => {
      const known = new Set(current);
      return [...current.filter((id) => ids.includes(id)), ...ids.filter((id) => !known.has(id))];
    });
  }, [valuationImageIdKey]);

  const orderedValuationImages = useMemo(() => {
    const byId = new Map(valuationAccountImages.map((image) => [image.id, image]));
    return valuationImageOrder
      .map((id) => byId.get(id))
      .filter((image): image is MvValuationAccountingImage => image != null);
  }, [valuationAccountImages, valuationImageOrder]);

  const clientDocumentImages = useMemo(
    () => clientDocumentImagesForReport(clientDocumentsStore),
    [clientDocumentsStore],
  );
  const sceCertificateImages = useMemo(
    () => clientDocumentImagesForReport(sceCertificateStore),
    [sceCertificateStore],
  );

  const persistValuationAccountingFromReport = useCallback(
    async (nextStore: MvValuationAccountingStore) => {
      if (!canEditReports) return;
      writeValuationAccountingStore(projectId, nextStore);
      setValuationAccountStore(nextStore);
      try {
        await fetch(`/api/mv/projects/${encodeURIComponent(projectId)}?permissionScope=reports`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            valuationAccountingWorkspace: valuationAccountingStoreForApi(nextStore),
            attachmentKnownIds: { valuationAccountingWorkspace: attachmentKnownIds(nextStore) },
          }),
        });
      } catch {
        /* ignore */
      }
    },
    [canEditReports, projectId],
  );

  const reorderValuationImages = useCallback(
    (nextOrder: string[]) => {
      setValuationImageOrder(nextOrder);
      const byId = new Map(valuationAccountStore.images.map((image) => [image.id, image]));
      const reordered = [
        ...nextOrder.map((id) => byId.get(id)).filter(Boolean),
        ...valuationAccountStore.images.filter((image) => !nextOrder.includes(image.id)),
      ] as MvValuationAccountingImage[];
      void persistValuationAccountingFromReport({ ...valuationAccountStore, images: reordered });
    },
    [persistValuationAccountingFromReport, valuationAccountStore],
  );

  const updateValuationImageWidth = useCallback(
    (imageId: string, width: number) => {
      const nextStore: MvValuationAccountingStore = {
        ...valuationAccountStore,
        images: valuationAccountStore.images.map((image) =>
          image.id === imageId ? { ...image, displayWidthPercent: width } : image,
        ),
      };
      void persistValuationAccountingFromReport(nextStore);
    },
    [persistValuationAccountingFromReport, valuationAccountStore],
  );

  const hideValuationImage = useCallback(
    (imageId: string) => {
      const nextStore: MvValuationAccountingStore = {
        ...valuationAccountStore,
        images: valuationAccountStore.images.map((image) =>
          image.id === imageId ? { ...image, includeInReport: false } : image,
        ),
      };
      setValuationImageOrder((current) => current.filter((id) => id !== imageId));
      void persistValuationAccountingFromReport(nextStore);
    },
    [persistValuationAccountingFromReport, valuationAccountStore],
  );

  /** فقط الصور المعلّمة للتقرير في خطوة صور الأصول (جهاز أو تطبيق) */
  const selectedImages = useMemo(
    () =>
      includeAssetImages
        ? files.filter(
            (file) =>
              file.includeInReport === true && !(file.mimeType || "").toLowerCase().startsWith("video/"),
          )
        : [],
    [files, includeAssetImages],
  );
  const selectedImageIdKey = selectedImages.map((file) => file._id).join("|");

  useEffect(() => {
    const ids = selectedImageIdKey ? selectedImageIdKey.split("|") : [];
    setImageOrder((current) => {
      const currentSet = new Set(current);
      return [
        ...current.filter((id) => ids.includes(id)),
        ...ids.filter((id) => !currentSet.has(id)),
      ];
    });
    setHiddenImageIds((current) => {
      const idsSet = new Set(ids);
      const next = new Set<string>();
      current.forEach((id) => {
        if (idsSet.has(id)) next.add(id);
      });
      return next;
    });
  }, [selectedImageIdKey]);

  const orderedImages = useMemo(() => {
    const byId = new Map(selectedImages.map((file) => [file._id, file]));
    return imageOrder
      .map((id) => byId.get(id))
      .filter((file): file is MvDriveFile => file != null && !hiddenImageIds.has(file._id));
  }, [hiddenImageIds, imageOrder, selectedImages]);

  const wordTemplateAssetImageSources = useMemo(
    () =>
      orderedImages
        .filter((file) => !file.mimeType?.startsWith("video/"))
        .map((file) => {
          const fileWithSource = file as MvDriveFile & { sourceUrl?: string };
          // ملف مخزّن لدينا (حتى لو نُسخ من رابط خارجي): مسار التنزيل دائمًا؛ ‎sourceUrl‎ فقط بلا معرّف.
          const storedId = /^[a-f0-9]{24}$/i.test(String(file._id)) ? String(file._id) : "";
          const url = storedId
            ? `/api/mv/projects/${projectId}/files/${encodeURIComponent(storedId)}/download`
            : fileWithSource.sourceUrl ||
              `/api/mv/projects/${projectId}/files/${encodeURIComponent(String(file._id))}/download`;
          return { url, caption: file.name, ...(storedId ? { fileId: storedId } : {}) };
        })
        .filter((row) => Boolean(row.url)),
    [orderedImages, projectId],
  );

  const wordTemplateValuationImageSources = useMemo(
    () =>
      orderedValuationImages.map((image) => ({
        url: resolveValuationAccountingImageSrc(projectId, image),
        caption: image.name || image.sourceFileName,
      })).filter((row) => Boolean(row.url)),
    [orderedValuationImages, projectId],
  );

  const wordTemplateClientImageSources = useMemo(
    () =>
      clientDocumentImages
        .map((image) => ({
          url: resolveClientDocumentImageSrc(projectId, image),
          caption: image.name || image.sourceFileName,
        }))
        .filter((row) => Boolean(row.url)),
    [clientDocumentImages, projectId],
  );
  const wordTemplateCertificateImageSources = useMemo(
    () =>
      sceCertificateImages
        .map((image) => ({
          url: resolveClientDocumentImageSrc(projectId, image),
          caption: image.name || image.sourceFileName,
        }))
        .filter((row) => Boolean(row.url)),
    [projectId, sceCertificateImages],
  );

  const isSimpleReport = (project?.reportType ?? "simple") === "simple";

  const downloadAsDocxTemplate = useCallback(async () => {
    if (loading) return;
    if (companyDocumentTemplates.word.status === "missing") {
      toast({
        variant: "destructive",
        description: t("report.wordTemplate.missingCompanyTemplateDescription"),
      });
      return;
    }
    if (!await ensureAttachmentsReady("docx-template")) return;
    setDownloadingDocxTemplate(true);
    setPdfExportProgress(8);
    setPdfExportLabel(t("report.export.preparingWordData"));
    try {
      await beforeWordMergeRef.current();
      const mergeInput = await prepareMvWordMergeInput({
        projectName: project?.name || "report",
        displayNumber: project?.displayNumber,
        reportData,
        assetImageSources: wordTemplateAssetImageSources,
        valuationImageSources: wordTemplateValuationImageSources,
        clientImageSources: wordTemplateClientImageSources,
        certificateImageSources: wordTemplateCertificateImageSources,
        loadImages: false,
      });
      setPdfExportProgress(55);
      setPdfExportLabel(t("report.wordTemplate.merging"));
      const result = await mergeWordReportTemplateSmart({
        projectId,
        mergeInput,
        assetImageUrls: wordTemplateAssetImageSources.map((s) => s.url),
        valuationImageUrls: wordTemplateValuationImageSources.map((s) => s.url),
        clientImageUrls: wordTemplateClientImageSources.map((s) => s.url),
        certificateImageUrls: wordTemplateCertificateImageSources.map((s) => s.url),
        alsoPdf: false,
        useStoredProjectState: true,
        imageLayout: buildMvWordImageLayout(reportData),
      });
      const safeName = (project?.name || "report").replace(/[\\/:*?"<>|]+/g, "-");
      downloadMergedReportFiles({
        docxBlob: result.blob,
        baseName: safeName,
      });
      setPdfExportProgress(100);
      const mergeStats = result.mergeStats;
      const hasMergedContent =
        mergeStats.variablesFilled > 0 ||
        mergeStats.assetImagesInserted > 0 ||
        mergeStats.valuationImagesInserted > 0 ||
        mergeStats.clientImagesInserted > 0 ||
        mergeStats.certificateImagesInserted > 0;
      const warningDetail = mergeStats.warnings.filter(Boolean).join(" ");
      const successLabel = t("report.export.wordTemplate");
      toast({
        variant: hasMergedContent ? "default" : "destructive",
        description: warningDetail
          ? hasMergedContent
            ? `${successLabel} ${warningDetail}`
            : warningDetail
          : hasMergedContent
            ? successLabel
            : t("report.wordTemplate.toastNoData"),
      });
    } catch (error) {
      toast({
        variant: "destructive",
        description: mvExportToastDescription(error, "report.export.wordTemplateFailed", t),
      });
    } finally {
      setDownloadingDocxTemplate(false);
      setPdfExportProgress(null);
      setPdfExportLabel("");
    }
  }, [
    ensureAttachmentsReady,
    companyDocumentTemplates.word.status,
    loading,
    project?.displayNumber,
    project?.name,
    projectId,
    reportData,
    t,
    toast,
    wordTemplateAssetImageSources,
    wordTemplateClientImageSources,
    wordTemplateCertificateImageSources,
    wordTemplateValuationImageSources,
  ]);

  const assetFolderLabels = useMemo(() => {
    const set = new Set<string>();
    orderedImages.forEach((file) => set.add(folderPathFromFile(file)));
    return [...set].filter(Boolean);
  }, [orderedImages]);

  const moveImage = useCallback((fileId: string, direction: -1 | 1) => {
    setImageOrder((current) => {
      const next = [...current];
      const index = next.indexOf(fileId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }, []);

  const hideImage = useCallback((fileId: string) => {
    setHiddenImageIds((current) => new Set(current).add(fileId));
    setImageOrder((current) => current.filter((id) => id !== fileId));
  }, []);

  const preparerDisplayRows = useMemo(() => {
    const selected = normalizeReportTeam(reportData.valuationTeam, companySignatories);
    const optionById = new Map(companySignatories.map((row) => [row.id, row]));
    return selected.map((member): ReportSignatureRow => {
      const source = optionById.get(member.id);
      return {
        id: member.id,
        name: source?.name || member.name || "",
        jobTitle: source?.jobTitle || member.title || "",
        roleLabel: member.role || "",
        membershipNo: source?.membershipNo || member.membershipNo || "",
        signatureImageDataUrl: source?.signatureImageDataUrl || "",
        isCompanyAdmin: source?.isCompanyAdmin === true,
      };
    });
  }, [companySignatories, reportData.valuationTeam]);

  const reportImageSources = useMemo(() => {
    const sources: string[] = [];
    if (companyBrand.logoSrc) sources.push(companyBrand.logoSrc);
    // لا داعٍ لتحميل صور قوالب AI مسبقاً — لم تعد تُستخدم كخلفية إطلاقاً (انظر `renderedLetterheadTemplate` أعلاه).
    for (const file of orderedImages.slice(0, REPORT_PREVIEW_WARM_IMAGE_LIMIT)) {
      sources.push(reportDriveFileImageSrc(projectId, file));
    }
    const remainingWarmSlots = Math.max(0, REPORT_PREVIEW_WARM_IMAGE_LIMIT - orderedImages.length);
    for (const image of orderedValuationImages.slice(0, remainingWarmSlots)) {
      sources.push(reportValuationImageSrc(projectId, image));
    }
    for (const row of preparerDisplayRows) {
      if (row.signatureImageDataUrl) sources.push(row.signatureImageDataUrl);
    }
    return sources.filter(Boolean);
  }, [companyBrand.logoSrc, orderedImages, orderedValuationImages, preparerDisplayRows, projectId]);

  const reportImageSourcesKey = useMemo(
    () =>
      reportImageSources
        .filter((src) => shouldCacheReportImage(src))
        .map((src) => normalizeReportImageSrc(src))
        .join("|"),
    [reportImageSources],
  );

  const resolveReportImageSrc = useCallback(
    (src: string) => getCachedReportImageSrc(src),
    [reportImageCacheVersion],
  );

  const renderedLetterheadTemplate = useMemo<MvCompanyReportSystemTemplate | null>(() => {
    if (appliedReportTemplateId === DEFAULT_REPORT_TEMPLATE_ID) return null;
    const appliedTemplate = findReportTemplateOptionFrom(reportTemplateOptions, appliedReportTemplateId);
    if (appliedTemplate.systemTemplate) {
      return {
        templateId: appliedTemplate.id,
        outputFormat: "pdf",
        customTemplates: [appliedTemplate.systemTemplate],
      };
    }
    if (appliedTemplate.usesAiTemplate && appliedTemplate.aiTemplate) {
      /**
       * لا نستخدم أي لقطة شاشة من ملف PDF المرفوع (غلاف أو صفحة داخلية) كخلفية إطلاقاً.
       * كل لقطة رُفعت تحوي نصاً حقيقياً ثابتاً بلونه وخطه الأصليين من المستند المصدر
       * (عنوان، اسم عميل، فهرس...)، وتراكيب مباشرة تحته/فوقه محتوى ديناميكياً بتصميمنا
       * الخاص (نص أبيض ثابت يفرض تصميماً داكناً) كان يُسبب تعارضاً/تراكب نص لا يمكن
       * ضمان سلامته لملف مرفوع عشوائي — بل كانت الخلفية نفسها تتسرب أيضاً إلى صفحة
       * الشكر الختامية (نفس `variant="cover"`). لذلك نتعامل مع قالب AI بالضبط كما
       * نتعامل مع أي قالب جاهز مبني بالكود (مثل «executive-navy»): بلا صور خلفية إطلاقاً.
       * معرّف القالب غير المعروف لدى `reportTemplateChrome`/
       * `ReportTemplateCoverDecor` فيسقط تلقائياً وبأمان على تصميم الغلاف الاحترافي
       * الافتراضي (كحلي/ذهبي) — نفس جودة والاتساق البصري لبقية التقرير تماماً.
       * محتوى الصفحات الداخلية لقالب AI يُبنى ديناميكياً من `aiTemplate.sections` داخل
       * `MvValuationReportDocumentBody`، لا من أي صورة.
       */
      return {
        templateId: appliedTemplate.id,
        outputFormat: "pdf",
      };
    }
    return {
      templateId: appliedTemplate.id,
      outputFormat: appliedTemplate.outputFormat,
    };
  }, [appliedReportTemplateId, reportTemplateOptions]);

  useEffect(() => {
    if (loading || reportImageSources.length === 0) return;
    if (reportImageWarmKeyRef.current === reportImageSourcesKey) return;
    reportImageWarmKeyRef.current = reportImageSourcesKey;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void preloadReportImageCache(reportImageSources).then(() => {
        if (!cancelled) setReportImageCacheVersion((v) => v + 1);
      });
    }, REPORT_BACKGROUND_IMAGE_WARM_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [loading, reportImageSources, reportImageSourcesKey]);

  const projectName = project?.name ?? projectId;
  const primarySignatory = preparerDisplayRows[0];
  const inspectionLocationLine = useMemo(() => {
    const loc = project?.locations?.[0];
    if (!loc) return { text: "غير محدد", mapUrl: "" as string };
    const bits = [loc.city, loc.region].filter(Boolean).join("، ");
    const mapUrl = (loc.mapUrl ?? "").trim();
    return { text: bits || "موقع المعاينة", mapUrl };
  }, [project?.locations]);

  const reportFooterLines = useMemo(() => {
    const lines: string[] = [];
    const company = companyBrand.name.trim();
    if (company) lines.push(company);
    if (companyBrand.commercialRegistration.trim()) {
      lines.push(`السجل التجاري: ${companyBrand.commercialRegistration.trim()}`);
    }
    const valuer = project?.reportData?.leadValuerName?.trim() || primarySignatory?.name?.trim();
    if (valuer) lines.push(`المقيم المعتمد: ${valuer}`);
    const membership = primarySignatory?.membershipNo?.trim();
    if (membership) lines.push(`عضوية رقم: ${membership}`);
    const reference = project?.reportData?.reportReference?.trim();
    if (reference) lines.push(`الرقم المرجعي: ${reference}`);
    const issueDate = project?.reportData?.reportIssueDate?.trim();
    if (issueDate) lines.push(`تاريخ التقرير: ${issueDate}`);
    return lines;
  }, [
    companyBrand.name,
    companyBrand.commercialRegistration,
    project?.reportData?.leadValuerName,
    project?.reportData?.reportReference,
    project?.reportData?.reportIssueDate,
    primarySignatory?.name,
    primarySignatory?.membershipNo,
  ]);

  const persistProjectReportData = useCallback(
    async (nextReportData: MvProjectReportData): Promise<boolean> => {
      if (!canEditReports) return false;
      const p = projectRef.current;
      if (!p?._id) return false;
      const requestId = ++reportDataPersistRequestRef.current;
      const normalizedReportData = withDraftDefaultReportData(nextReportData);
      try {
        const res = await fetch(`/api/mv/projects/${projectId}?permissionScope=reports`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            name: p.name,
            reportType: p.reportType ?? "simple",
            reportData: normalizedReportData,
            // أسماء الأقسام المحذوفة من التقرير كما يراها المستخدم، لعرضها في سلة المحذوفات.
            trashLabels: Object.fromEntries(
              (normalizedReportData.reportHiddenAnchorIds ?? []).map((anchorId) => {
                const row = MV_REPORT_TOC_ROWS.find((item) => item.anchor === anchorId);
                return [anchorId, row ? `${row.num} ${row.title}` : anchorId];
              }),
            ),
          }),
        });
        if (!res.ok) return false;
        const j = (await res.json()) as { project?: MvProject };
        if (j.project && requestId === reportDataPersistRequestRef.current) {
          const savedProject = withDraftDefaultProject(j.project)!;
          setProject((current) => {
            const currentDraft = current?._id === savedProject._id ? current?.reportData?.reportPresentationDraft : undefined;
            const nextProject =
              currentDraft === undefined
                ? savedProject
                : {
                    ...savedProject,
                    reportData: {
                      ...(savedProject.reportData ?? {}),
                      reportPresentationDraft: currentDraft,
                    },
                  };
            const prevBundle = readMvWorkflowSessionJson<ValuationReportSessionBundle>(sessionKey) ?? {};
            writeMvWorkflowSessionJson(sessionKey, { ...prevBundle, project: nextProject, fetchedAt: Date.now() });
            return nextProject;
          });
        }
        return true;
      } catch {
        return false;
      }
    },
    [canEditReports, projectId, sessionKey],
  );

  const onReportDataPatch = useCallback(
    (patch: Partial<MvProjectReportData>) => {
      if (!canEditReports) return;
      setProject((p) => {
        if (!p) return p;
        const rd = withDraftDefaultReportData({ ...(p.reportData ?? {}), ...patch });
        if (typeof patch.reportPresentationDraft === "boolean") {
          draftModeOverrideRef.current = patch.reportPresentationDraft;
        }
        const next = { ...p, reportData: rd };
        projectRef.current = next;
        const prevBundle = readMvWorkflowSessionJson<ValuationReportSessionBundle>(sessionKey) ?? {};
        writeMvWorkflowSessionJson(sessionKey, { ...prevBundle, project: next, fetchedAt: Date.now() });
        if (reportDataPersistTimerRef.current) window.clearTimeout(reportDataPersistTimerRef.current);
        reportDataPersistTimerRef.current = window.setTimeout(() => {
          reportDataPersistTimerRef.current = null;
          void persistProjectReportData(rd).then((saved) => {
            if (saved) return;
            toast({
              variant: "destructive",
              description: t("report.settings.saveFailed"),
            });
          });
        }, 900);
        return next;
      });
    },
    [canEditReports, persistProjectReportData, sessionKey, t, toast],
  );

  const selectReportSectionModelForProject = useCallback(
    (value: string) => {
      if (value === "__company-default-report-section-model__") {
        // Clearing the project override makes this report follow whichever
        // visible model the company has marked as its default.
        // "" (not undefined): the server keeps keys a save does not carry.
        onReportDataPatch({ reportSectionModelId: "" });
        return;
      }
      const model = companyReportSectionModels.find((entry) => entry.id === value);
      if (!model || model.visibleInReport === false) return;
      // This patch touches only the current project's report data; it never
      // changes the company-level default model.
      onReportDataPatch({ reportSectionModelId: model.id });
    },
    [companyReportSectionModels, onReportDataPatch],
  );

  const flushPendingReportDataForWord = useCallback(async () => {
    if (!reportDataPersistTimerRef.current) return;
    window.clearTimeout(reportDataPersistTimerRef.current);
    reportDataPersistTimerRef.current = null;
    const pendingReportData = projectRef.current?.reportData;
    if (!pendingReportData) return;
    const saved = await persistProjectReportData(pendingReportData);
    if (!saved) {
      throw new Error(t("report.settings.saveFailed"));
    }
  }, [persistProjectReportData, t]);

  // كلا مساري تنزيل Word (زر الشريط والنافذة) ينتظران أي حفظ محلي معلّق
  // ثم يتركان الخادم يقرأ أحدث نسخة موحدة للمشروع والصور والحسابات والعميل.
  beforeWordMergeRef.current = flushPendingReportDataForWord;

  useEffect(
    () => () => {
      if (!reportDataPersistTimerRef.current) return;
      window.clearTimeout(reportDataPersistTimerRef.current);
      reportDataPersistTimerRef.current = null;
      const pendingReportData = projectRef.current?.reportData;
      if (pendingReportData) void persistProjectReportData(pendingReportData);
    },
    [persistProjectReportData],
  );

  const updatePreparerRole = useCallback(
    (id: string, value: string) => {
      const currentTeam = normalizeReportTeam(
        projectRef.current?.reportData?.valuationTeam,
        companySignatories,
      );
      onReportDataPatch({
        valuationTeam: currentTeam.map((member) =>
          member.id === id ? { ...member, role: value } : member,
        ),
      });
    },
    [companySignatories, onReportDataPatch],
  );

  const applyReportTemplateById = useCallback((templateId: string) => {
    const option = findReportTemplateOptionFrom(reportTemplateOptions, templateId);
    setPendingReportTemplateId(option.id);
    onReportDataPatch({ reportTemplateId: option.id });
    toast({ description: t("report.templates.applied", { title: option.title }) });
  }, [onReportDataPatch, reportTemplateOptions, t, toast]);

  const applyProjectReportTemplate = useCallback(() => {
    applyReportTemplateById(pendingReportTemplateId);
  }, [applyReportTemplateById, pendingReportTemplateId]);

  /**
   * Company-defined sections are a live part of the selected standard model,
   * rather than a one-time copy.  This keeps renamed, removed, hidden, and
   * edited definitions in sync when a simplified project's final report is
   * opened again, while leaving genuinely manual project sections untouched.
   */
  useEffect(() => {
    if (!project || companyReportSectionModels.length === 0) return;
    const isStandardModel = selectedReportSectionModel?.id === MV_DEFAULT_REPORT_SECTION_MODEL_ID;
    const sources = isStandardModel ? companyDefaultSections : [];
    const sourceById = new Map(sources.map((section) => [section.id, section]));

    setEditableSections((current) => {
      const seen = new Set<string>();
      let changed = false;
      const next = current.flatMap((section) => {
        const sourceId =
          section.companyDefaultSectionId ??
          (section.id.startsWith("company-default:")
            ? section.id.slice("company-default:".length)
            : "");
        if (!sourceId) return [section];

        const source = sourceById.get(sourceId);
        if (!source) {
          changed = true;
          return [];
        }
        seen.add(source.id);
        const synchronized = {
          ...section,
          companyDefaultSectionId: source.id,
          sectionNumber: source.sectionNumber,
          title: source.title || "بند إضافي",
          body: source.body,
        } satisfies MvReportEditableSection;
        if (JSON.stringify(section) !== JSON.stringify(synchronized)) changed = true;
        return [synchronized];
      });

      for (const source of sources) {
        if (seen.has(source.id)) continue;
        changed = true;
        next.push({
          id: `company-default:${source.id}`,
          companyDefaultSectionId: source.id,
          sectionNumber: source.sectionNumber,
          title: source.title || "بند إضافي",
          body: source.body,
        });
      }

      if (!changed) return current;
      onReportDataPatch({ reportEditableSections: next });
      return next;
    });
  }, [
    companyDefaultSections,
    companyReportSectionModels.length,
    onReportDataPatch,
    project,
    selectedReportSectionModel?.id,
  ]);

  /**
   * A report-section model is copied into the project's editable report only
   * when the chosen model (or its company definition) changes. Manual project
   * sections are intentionally kept untouched.
   */
  useEffect(() => {
    if (!project || !companyReportSectionModelsLoaded) return;
    const requestedModelId =
      typeof reportData.reportSectionModelId === "string"
        ? reportData.reportSectionModelId.trim()
        : "";
    // The project chose a model the company has since deleted: the report
    // keeps the sections it already copied from it (never swapped for the
    // default model's sections, never emptied).
    if (requestedModelId && !companyReportSectionModels.some((model) => model.id === requestedModelId)) return;
    const modelId = selectedReportSectionModel?.id ?? requestedModelId;
    const syncKey = modelId + ":" + JSON.stringify(selectedReportSectionModel ?? null);
    if (reportSectionModelSyncRef.current === syncKey) return;
    reportSectionModelSyncRef.current = syncKey;

    setEditableSections((current) => {
      const retained = current.filter(
        (section) =>
          !section.reportSectionModelId &&
          !section.id.startsWith("report-model:"),
      );
      const generated = materializeReportSectionModel(selectedReportSectionModel);
      const next = [...retained, ...generated];
      const sectionsChanged = JSON.stringify(current) !== JSON.stringify(next);
      // A blank project selection deliberately follows the company default.
      // Only an explicit user choice writes `reportSectionModelId`, so a
      // later change to the company default is reflected in every project
      // that has not chosen its own model.
      if (sectionsChanged) {
        onReportDataPatch({
          reportEditableSections: next,
        });
      }
      return sectionsChanged ? next : current;
    });
  }, [
    companyReportSectionModels,
    companyReportSectionModelsLoaded,
    onReportDataPatch,
    project,
    reportData.reportSectionModelId,
    selectedReportSectionModel,
  ]);

  const saveReportSettingsNow = useCallback(async () => {
    const p = projectRef.current;
    if (!p) return;
    setReportSaving(true);
    if (reportDataPersistTimerRef.current) {
      window.clearTimeout(reportDataPersistTimerRef.current);
      reportDataPersistTimerRef.current = null;
    }
    const rd = withDraftDefaultReportData({
      ...(p.reportData ?? {}),
      reportNarrativeB1: narrativeB1,
      reportNarrativeB2: narrativeB2,
      reportNarrativeB3: narrativeB3,
      reportNarrativeB4: narrativeB4,
      reportIntroExtraHtml: introExtraHtml,
      reportEditableSections: editableSections,
      reportPageOrientations,
    });
    try {
      const saved = await persistProjectReportData(rd);
      if (!saved) throw new Error("report settings save failed");
      toast({ description: t("report.settings.saved") });
    } catch {
      toast({
        variant: "destructive",
        description: t("report.settings.saveFailed"),
      });
    } finally {
      setReportSaving(false);
    }
  }, [
    editableSections,
    introExtraHtml,
    narrativeB1,
    narrativeB2,
    narrativeB3,
    narrativeB4,
    persistProjectReportData,
    reportPageOrientations,
    toast,
  ]);

  // Ctrl/⌘ + S saves the report instead of opening the browser's "Save page" dialog.
  const saveShortcutRef = useRef<() => void>(() => {});
  saveShortcutRef.current = () => {
    if (!canEditReports || reportSaving || loading) return;
    void saveReportSettingsNow();
  };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "s" && event.code !== "KeyS") return;
      event.preventDefault();
      saveShortcutRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggleDraftMode = useCallback(() => {
    setProject((p) => {
      if (!p) return p;
      const nextDraftMode = !isReportDraftMode(p.reportData);
      draftModeOverrideRef.current = nextDraftMode;
      const rd = {
        ...(p.reportData ?? {}),
        reportPresentationDraft: nextDraftMode,
      };
      const next = { ...p, reportData: rd };
      const prevBundle = readMvWorkflowSessionJson<ValuationReportSessionBundle>(sessionKey) ?? {};
      writeMvWorkflowSessionJson(sessionKey, { ...prevBundle, project: next, fetchedAt: Date.now() });
      if (reportDataPersistTimerRef.current) {
        window.clearTimeout(reportDataPersistTimerRef.current);
        reportDataPersistTimerRef.current = null;
      }
      void persistProjectReportData(rd);
      return next;
    });
  }, [persistProjectReportData, sessionKey]);

  const updateReportPageOrientation = useCallback(
    (pageKey: string, orientation: MvReportPageOrientationPreference) => {
      setReportPageOrientations((current) => {
        const next = { ...current, [pageKey]: orientation };
        onReportDataPatch({ reportPageOrientations: next });
        return next;
      });
    },
    [onReportDataPatch],
  );

  const updateIntroExtraHtml = useCallback(
    (html: string) => {
      setIntroExtraHtml(html);
      onReportDataPatch({ reportIntroExtraHtml: html });
    },
    [onReportDataPatch],
  );

  const updateNarrativeB1 = useCallback(
    (html: string) => {
      setNarrativeB1(html);
      onReportDataPatch({ reportNarrativeB1: html });
    },
    [onReportDataPatch],
  );

  const updateNarrativeB2 = useCallback(
    (html: string) => {
      setNarrativeB2(html);
      onReportDataPatch({ reportNarrativeB2: html });
    },
    [onReportDataPatch],
  );

  const updateNarrativeB3 = useCallback(
    (html: string) => {
      setNarrativeB3(html);
      onReportDataPatch({ reportNarrativeB3: html });
    },
    [onReportDataPatch],
  );

  const updateNarrativeB4 = useCallback(
    (html: string) => {
      setNarrativeB4(html);
      onReportDataPatch({ reportNarrativeB4: html });
    },
    [onReportDataPatch],
  );

  const sectionIdsOrdered = useMemo((): ReportSectionId[] => {
    if (modelDrivenReportNavigation) {
      return reportModelNavEntries.map((entry) => entry.anchor);
    }
    return [
      ...MV_REPORT_SCROLL_ANCHOR_ORDER,
      ...editableSections.map((s) => `custom:${s.id}` as ReportSectionId),
    ];
  }, [editableSections, modelDrivenReportNavigation, reportModelNavEntries]);

  /** ربط الفهرس بورقة التقرير الفعلية دون عرض رقم الصفحة على الورقة. */
  useLayoutEffect(() => {
    const root = reportPdfRef.current;
    if (!root || loading) return;

    const collectSheets = (targetRoot: HTMLElement | null) => {
      if (!targetRoot) return [] as Element[];
      return Array.from(targetRoot.querySelectorAll("[data-mv-report-sheet]"));
    };

    const sheets = collectSheets(root);
    const activeTocAnchors = modelDrivenReportNavigation
      ? reportModelNavEntries.map((entry) => entry.anchor)
      : MV_REPORT_TOC_ROWS.map((row) => row.anchor);

    const next: Record<string, string> = {};
    for (const anchor of activeTocAnchors) {
      const el = findReportAnchor(root, anchor);
      if (!el) {
        next[anchor] = "—";
        continue;
      }
      let idx = 0;
      for (let si = 0; si < sheets.length; si++) {
        if (sheets[si]!.contains(el)) {
          idx = si + 1;
          break;
        }
      }
      next[anchor] = idx > 0 ? String(idx) : "—";
    }
    setTocApproxPages((prev) => {
      const same =
        Object.keys(prev).length === Object.keys(next).length &&
        Object.keys(next).every((k) => prev[k] === next[k]);
      return same ? prev : next;
    });
  }, [
    loading,
    narrativeB1,
    narrativeB2,
    narrativeB3,
    narrativeB4,
    introExtraHtml,
    editableSections,
    orderedImages.length,
    valuationAccountImages.length,
    reportData,
    project?.name,
    preparerDisplayRows.length,
    includeAssetImages,
    includeValuationAccountImages,
    companyBrand.name,
    companyBrand.logoSrc,
    selectedReportSectionModel,
    modelDrivenReportNavigation,
    reportModelNavEntries,
  ]);

  /**
   * Adds a new custom editable section. When `insertAfterAnchorId` is supplied
   * (from the "+" cue between any two sections), the new section is rendered
   * directly after that anchor — otherwise it appends at the end (legacy).
   */
  const addEditableSection = useCallback(
    (insertAfterAnchorId?: string) => {
      setEditableSections((list) => {
        const next = [
          ...list,
          { id: newId(), title: "قسم جديد", body: "", insertAfterAnchorId },
        ];
        onReportDataPatch({ reportEditableSections: next });
        return next;
      });
    },
    [onReportDataPatch],
  );

  /**
   * Moves a custom section so it renders after a different anchor (via the "+"
   * cue drop target). Keeps the section data intact — only the placement
   * metadata changes.
   */
  const moveEditableSectionTo = useCallback(
    (sectionId: string, insertAfterAnchorId?: string) => {
      setEditableSections((list) => {
        const idx = list.findIndex((s) => s.id === sectionId);
        if (idx < 0) return list;
        const updated = { ...list[idx], insertAfterAnchorId };
        const next = list.filter((_, i) => i !== idx);
        next.push(updated);
        onReportDataPatch({ reportEditableSections: next });
        return next;
      });
    },
    [onReportDataPatch],
  );

  const removeEditableSection = useCallback((id: string) => {
    setEditableSections((list) => {
      const next = list.filter((s) => s.id !== id);
      onReportDataPatch({ reportEditableSections: next });
      return next;
    });
    setActiveSection((current) => (current === `custom:${id}` ? "report-cover" : current));
  }, [onReportDataPatch]);

  const updateEditableSection = useCallback((id: string, patch: Partial<MvReportEditableSection>) => {
    setEditableSections((list) => {
      const next = list.map((s) => (s.id === id ? { ...s, ...patch } : s));
      onReportDataPatch({ reportEditableSections: next });
      return next;
    });
  }, [onReportDataPatch]);

  const appliedAiTemplate = useMemo(() => {
    const appliedTemplate = findReportTemplateOptionFrom(reportTemplateOptions, appliedReportTemplateId);
    return appliedTemplate.usesAiTemplate ? appliedTemplate.aiTemplate ?? null : null;
  }, [appliedReportTemplateId, reportTemplateOptions]);

  const reportDocumentProps = {
    projectId,
    project,
    projectName,
    reportData,
    companyBrand,
    letterheadTemplate: renderedLetterheadTemplate,
    aiTemplate: appliedAiTemplate,
    reportFooterLines,
    draftWatermark: draftMode,
    onReportDataPatch,
    tocApproxPages,
    sectionGap,
    narrativeB1,
    narrativeB2,
    narrativeB3,
    narrativeB4,
    introExtraHtml,
    onNarrativeB1: updateNarrativeB1,
    onNarrativeB2: updateNarrativeB2,
    onNarrativeB3: updateNarrativeB3,
    onNarrativeB4: updateNarrativeB4,
    onIntroExtraHtml: updateIntroExtraHtml,
    assetFolderLabels,
    inspectionLocationText: inspectionLocationLine.text,
    inspectionMapUrl: inspectionLocationLine.mapUrl,
    primarySignatory,
    preparerDisplayRows,
    companyAdminMembershipNo,
    currentUserMembershipNo: user?.valuationReportMembershipNo ?? null,
    updatePreparerRole,
    includeAssetImages,
    includeValuationAccountImages,
    orderedImages,
    imageOrder,
    imageGroupGap,
    imageInnerGap,
    assetImageWidth,
    valuationImageWidth,
    valuationImagesPerPage,
    assetImagesPerPage,
    assetImagesPerRow,
    assetImagesUniformSize,
    assetImagesAutoLayout,
    assetImagesFit,
    assetImagesNumbered,
    imageCornerRadius,
    paragraphLineHeight,
    headingScale,
    imageShadow,
    reportPageOrientations,
    onReportPageOrientationChange: updateReportPageOrientation,
    valuationAccountImages: orderedValuationImages,
    clientDocumentImages,
    sceCertificateImages,
    clientDocumentsImagesPerRow: reportData.clientDocumentsImagesPerRow ?? 2,
    resolveImageSrc: resolveReportImageSrc,
    moveImage,
    hideImage,
    hideValuationImage,
    setImageOrder,
    navigate,
    editableSections,
    updateEditableSection,
    removeEditableSection,
    addEditableSection,
    moveEditableSectionTo,
    companyReportDefaults,
    reportSectionModel: selectedReportSectionModel,
    onTocAnchorClick: (anchorId: string) => scrollToSection(anchorId as ReportSectionId),
  };

  const scrollToSection = useCallback((id: ReportSectionId) => {
    setActiveSection(id);
    if (reportNavigationFrameRef.current != null) {
      window.cancelAnimationFrame(reportNavigationFrameRef.current);
    }

    const navigateToRenderedAnchor = (remainingFrames: number) => {
      const container = reportSectionsScrollRef.current;
      const reportRoot = reportPdfRef.current;
      const el =
        findReportAnchor(reportRoot, id);
      const ownerFlow = el?.closest<HTMLElement>("[data-mv-report-flow-ready]");
      const flowPending = Boolean(ownerFlow && ownerFlow.dataset.mvReportFlowReady !== "true");
      if ((!container || !el || flowPending) && remainingFrames > 0) {
        reportNavigationFrameRef.current = window.requestAnimationFrame(() => {
          navigateToRenderedAnchor(remainingFrames - 1);
        });
        return;
      }
      reportNavigationFrameRef.current = null;
      if (!container || !el) return;
      el.classList.remove("mv-report-nav-highlight");
      // Force a reflow so repeated clicks restart the four-second attention cue.
      void el.offsetWidth;
      el.classList.add("mv-report-nav-highlight");
      window.setTimeout(() => el.classList.remove("mv-report-nav-highlight"), 4000);
      const cRect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const nextTop = container.scrollTop + (elRect.top - cRect.top) - 8;
      // An immediate scroll is deliberate: it cannot be interrupted by the
      // paginator replacing a measured flow page during a smooth animation.
      container.scrollTo({ top: Math.max(0, nextTop), behavior: "auto" });
    };

    reportNavigationFrameRef.current = window.requestAnimationFrame(() => {
      navigateToRenderedAnchor(60);
    });
  }, []);

  useEffect(() => () => {
    if (reportNavigationFrameRef.current != null) {
      window.cancelAnimationFrame(reportNavigationFrameRef.current);
    }
  }, []);

  useEffect(() => {
    const container = reportSectionsScrollRef.current;
    if (!container || loading) return;
    const ANCHOR_LINE_PX = 72;
    /** القسم النشط = آخر قسم (بالترتيب) بدأ فوق خط ‎72px‎ من أعلى منطقة التمرير. */
    const pickActive = (isAbove: (id: ReportSectionId) => boolean) => {
      let current: ReportSectionId = "report-cover";
      for (const id of sectionIdsOrdered) {
        if (isAbove(id)) current = id;
      }
      setActiveSection((prev) => (prev === current ? prev : current));
    };
    /** نفس نتيجة ‎findReportAnchor‎ لكل قسم، بمسح واحد للتقرير بدل مسح لكل قسم. */
    const anchorsById = () => {
      const root = reportPdfRef.current;
      const map = new Map<string, HTMLElement>();
      if (!root) return map;
      if (root.id) map.set(root.id, root);
      root.querySelectorAll<HTMLElement>("[id]").forEach((element) => {
        if (!map.has(element.id)) map.set(element.id, element);
      });
      return map;
    };

    if (typeof IntersectionObserver === "undefined") {
      let frame = 0;
      const onScroll = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const anchor = container.getBoundingClientRect().top + ANCHOR_LINE_PX;
          const anchors = anchorsById();
          pickActive((id) => {
            const el = anchors.get(id);
            return !!el && el.getBoundingClientRect().top <= anchor;
          });
        });
      };
      container.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
      return () => {
        container.removeEventListener("scroll", onScroll);
        cancelAnimationFrame(frame);
      };
    }

    // منطقة المراقبة تمتد من أعلى التقرير كله حتى خط ‎72px‎: القسم «داخلها» = بدايته فوق الخط.
    // لا قياس مع كل تمرير؛ المتصفح يبلّغ فقط حين يعبر قسمٌ الخط.
    const REACH_PX = 1_000_000;
    let observer: IntersectionObserver | null = null;
    let observed = new Map<string, HTMLElement>();
    const above = new Set<Element>();
    let observedHeight = -1;
    const connect = () => {
      observer?.disconnect();
      above.clear();
      observedHeight = container.clientHeight;
      const bottomMargin = Math.min(0, ANCHOR_LINE_PX - observedHeight);
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) above.add(entry.target);
            else above.delete(entry.target);
          }
          pickActive((id) => {
            const el = observed.get(id);
            return !!el && above.has(el);
          });
        },
        { root: container, rootMargin: `${REACH_PX}px 0px ${bottomMargin}px 0px`, threshold: 0 },
      );
      const anchors = anchorsById();
      observed = new Map();
      for (const id of sectionIdsOrdered) {
        const el = anchors.get(id);
        if (!el) continue;
        observed.set(id, el);
        observer.observe(el);
      }
      if (observed.size === 0) pickActive(() => false);
    };
    connect();

    // المُرقِّم قد يستبدل عناصر الأقسام: نعيد الربط فقط إن تغيّر عنصر قسم فعلاً.
    let recheckTimer = 0;
    const recheckAnchors = () => {
      window.clearTimeout(recheckTimer);
      recheckTimer = window.setTimeout(() => {
        const anchors = anchorsById();
        const changed = sectionIdsOrdered.some((id) => (anchors.get(id) ?? null) !== (observed.get(id) ?? null));
        if (changed || container.clientHeight !== observedHeight) connect();
      }, 150);
    };
    const mutationObserver = new MutationObserver(recheckAnchors);
    mutationObserver.observe(container, { childList: true, subtree: true });
    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(recheckAnchors);
    resizeObserver?.observe(container);
    return () => {
      window.clearTimeout(recheckTimer);
      mutationObserver.disconnect();
      resizeObserver?.disconnect();
      observer?.disconnect();
    };
  }, [loading, sectionIdsOrdered]);

  const showReportPreparationModal = false;
  const navPanelGutterPx = desktopReportChrome ? (navCollapsed ? 44 : 188) : 0;
  const settingsPanelGutterPx = desktopReportChrome && settingsDrawerOpen ? 304 : 0;
  const reportChromeGutterPx = navPanelGutterPx + settingsPanelGutterPx;

  const exportingFormat = useMemo<MvReportExportFormat | null>(() => {
    if (downloadingPdf) return "pdf";
    if (downloadingPptx) return "pptx";
    if (downloadingDocxTemplate) return "docx-template";
    if (downloadingDocx) return "docx";
    return checkingExportFormat;
  }, [checkingExportFormat, downloadingPdf, downloadingPptx, downloadingDocx, downloadingDocxTemplate]);

  // Asset images still loading do not disable export: the pre-export check waits for them visibly.
  const exportActionsDisabled = loading || exportingFormat != null;

  // Never while exporting: the pages being captured must not change under the camera.
  // Report text, attachments and inspector files are not asset images: ignored here.
  useMvLiveRefresh(projectId, refreshAssetMediaLive, {
    ignoreScopes: ["project", "attachment-jobs", "valuation-excel-files", "inspectorFiles", "workflow", "locations", "data-extraction"],
    paused: loading || reportMediaLoading || exportingFormat != null,
    ownMediaWrites: true,
    minIntervalMs: 2500,
  });

  const handleReportExport = useCallback(
    (format: MvReportExportFormat) => {
      if (exportActionsDisabled) return;
      if (format === "pdf") void downloadAsPdf();
      else if (format === "pptx") void downloadAsPptx();
      else if (format === "docx-template") void downloadAsDocxTemplate();
      else void downloadAsDocx();
    },
    [downloadAsDocx, downloadAsDocxTemplate, downloadAsPdf, downloadAsPptx, exportActionsDisabled],
  );

  useEffect(() => {
    if (!assetImagesPreviewOpen) return;
    const timer = window.setTimeout(() => {
      const root = assetImagesPreviewReportRef.current;
      const sc = assetImagesPreviewScrollRef.current;
      const el = root?.querySelector<HTMLElement>("#mv-annex-2");
      if (!root || !sc || !el) return;
      const rootRect = root.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      sc.scrollTop += elRect.top - rootRect.top - 16;
    }, 120);
    return () => window.clearTimeout(timer);
  }, [assetImagesPreviewOpen]);

  if (!project && !loading && loadError) {
    return (
      <MvWorkflowPageFrame
        className={cn(
          "bg-[var(--color-background-primary)]",
          embeddedSystemReport && "rounded-xl bg-white",
          reportFont.className,
        )}
        dir={dir}
      >
        {!embeddedSystemReport ? (
          <MvProjectReportHeader
            compact
            projectId={projectId}
            activeStep="final-report"
            breadcrumbs={[{ label: projectId }, { label: t("report.breadcrumb") }]}
          />
        ) : null}
        <MvErrorState
          title={t("report.openFailed")}
          description={loadError}
          onRetry={() => void load()}
          className="flex-1"
        />
      </MvWorkflowPageFrame>
    );
  }

  return (
    <MvWorkflowPageFrame
      className={cn("bg-[var(--color-background-primary)]", reportFont.className)}
      dir={dir}
    >
      {!embeddedSystemReport ? (
        <MvProjectReportHeader
          compact
          projectId={projectId}
          project={project}
          activeStep="final-report"
          breadcrumbs={[
            { label: projectName, href: `/machine-valuation/${projectId}/workflow/report-data` },
            { label: t("report.breadcrumb") },
          ]}
        />
      ) : null}

      <div className="mx-auto flex h-full min-h-0 w-full max-w-[1920px] flex-1 flex-col overflow-hidden px-0.5 pb-1 pt-1 sm:px-1">
        {/* === شريط أدوات التقرير — responsive === */}
        <div
          className={cn(
            "mv-report-chrome flex shrink-0 flex-col rounded-xl border border-slate-200/80 bg-white/95 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur",
            embeddedSystemReport
              ? "mb-1 gap-1.5 p-1.5 sm:gap-2 md:flex-row md:items-center md:justify-between"
              : "mb-1.5 gap-2 p-2 sm:gap-2.5 lg:flex-row lg:items-center lg:justify-between",
          )}
        >
          {/* أدوات التنقل والإعدادات */}
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(
                "h-8 w-8 shrink-0 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0C447C]",
                !navCollapsed && "bg-slate-100/80 text-[#0C447C]",
              )}
              title={navCollapsed ? t("report.nav.showNav") : t("report.nav.hideNav")}
              aria-label={t("report.nav.sectionsList")}
              aria-pressed={!navCollapsed}
              onClick={() => setNavCollapsed((v) => !v)}
            >
              <ListTree className="h-4 w-4" />
            </Button>
            {canEditReports ? <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(
                "h-8 w-8 shrink-0 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0C447C]",
                settingsDrawerOpen && settingsDrawerTab !== "images" && "bg-slate-100/80 text-[#0C447C]",
              )}
              title={t("report.toolbar.templatesSettings")}
              aria-label={t("report.toolbar.reportSettings")}
              aria-pressed={settingsDrawerOpen && settingsDrawerTab !== "images"}
              onClick={() => {
                setSettingsDrawerTab("templates");
                setSettingsDrawerOpen((v) => !v);
              }}
            >
              <Sliders className="h-4 w-4" />
            </Button> : null}
            {canEditReports ? <Button
              type="button"
              variant="ghost"
              size="sm"
              className={cn(
                "h-8 shrink-0 gap-1.5 rounded-lg px-2 text-slate-500 hover:bg-slate-100 hover:text-[#0C447C]",
                settingsDrawerOpen && settingsDrawerTab === "images" && "bg-slate-100/80 text-[#0C447C]",
              )}
              title={t("report.toolbar.imageLayout")}
              aria-label={t("report.toolbar.manageImages")}
              onClick={() => {
                setSettingsDrawerTab("images");
                setSettingsImagesTab("assets");
                setSettingsDrawerOpen(true);
              }}
            >
              <ImageIcon className="h-4 w-4" />
              <span className="hidden text-[10.5px] font-black sm:inline">{t("report.toolbar.images")}</span>
              <span
                className="inline-flex min-h-[18px] items-center rounded-md bg-white px-1.5 py-0.5 text-[9px] font-black tabular-nums text-[#0C447C] ring-1 ring-slate-200"
                title={reportMediaLoading ? t("report.toolbar.imagesLoading") : undefined}
              >
                {/* No number until the server list is in: a cached or empty count would mislead. */}
                {reportMediaLoading ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-label={t("report.toolbar.imagesLoading")} />
                ) : (
                  selectedImages.length
                )}
              </span>
            </Button> : null}

            <span className="mx-0.5 hidden h-5 w-px bg-slate-200 md:block" aria-hidden />

            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  "inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 text-[9.5px] font-black",
                  draftMode
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800",
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    draftMode ? "bg-amber-500" : "bg-emerald-500",
                  )}
                  aria-hidden
                />
                {draftMode ? t("report.toolbar.draft") : t("report.toolbar.final")}
              </span>
              {loading ? (
                <span className="inline-flex h-6 items-center gap-1 rounded-full bg-slate-100 px-2 text-[9.5px] font-bold text-slate-700">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span className="hidden sm:inline">{t("report.toolbar.refreshing")}</span>
                </span>
              ) : reportMediaLoading ? (
                <span className="inline-flex h-6 items-center gap-1 rounded-full bg-sky-50 px-2 text-[9.5px] font-bold text-sky-900">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span className="hidden sm:inline">{t("report.toolbar.loadingImages")}</span>
                </span>
              ) : null}
            </div>
          </div>

          {/* القالب + الإجراءات */}
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end lg:gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 sm:min-w-[240px] sm:flex-initial">
              <div className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 shadow-sm sm:min-w-[180px] sm:max-w-[260px]">
                <FileText className="h-3.5 w-3.5 shrink-0 text-[#0C447C]" />
                <span className="hidden shrink-0 text-[10px] font-black text-slate-500 lg:inline">{t("report.toolbar.template")}</span>
                <Select value={pendingReportTemplateId} onValueChange={applyReportTemplateById} disabled={!canEditReports}>
                  <SelectTrigger
                    className="h-7 min-w-0 flex-1 border-0 bg-transparent px-1 text-right text-[10.5px] font-black text-slate-800 shadow-none outline-none ring-0 focus:ring-0 [&>span]:truncate"
                    title={t("report.toolbar.selectTemplate")}
                  >
                    <SelectValue placeholder={t("report.toolbar.selectTemplate")} />
                  </SelectTrigger>
                  <SelectContent className="z-[760]">
                    {reportTemplateOptions.map((option) => (
                      <SelectItem
                        key={option.id}
                        value={option.id}
                      >
                        {option.title} - {option.badge}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {embeddedSystemReport ? (
                <div className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/60 px-2 shadow-sm sm:min-w-[220px] sm:max-w-[360px]">
                  <ListTree className="h-3.5 w-3.5 shrink-0 text-[#0C447C]" />
                  <span className="hidden shrink-0 text-[10px] font-black text-[#0C447C] sm:inline">نموذج التقرير</span>
                  <Select
                    value={reportSectionModelSelectValue}
                    onValueChange={selectReportSectionModelForProject}
                    disabled={!canEditReports}
                  >
                    <SelectTrigger
                      className="h-7 min-w-0 flex-1 border-0 bg-transparent px-1 text-right text-[10.5px] font-black text-slate-800 shadow-none outline-none ring-0 focus:ring-0 [&>span]:truncate"
                      title="اختيار نموذج أقسام التقرير"
                    >
                      <SelectValue placeholder="النموذج الافتراضي للشركة" />
                    </SelectTrigger>
                    <SelectContent className="z-[760]">
                      <SelectItem value="__company-default-report-section-model__">
                        الافتراضي للشركة — {selectedReportSectionModel?.name ?? "بدون نموذج"}
                      </SelectItem>
                      {selectedReportSectionModelIsHidden && hasProjectReportSectionModelSelection ? (
                        <SelectItem value={projectReportSectionModelId} disabled>
                          {selectedReportSectionModel?.name ?? "النموذج المختار"} — مخفي
                        </SelectItem>
                      ) : null}
                      {companyReportSectionModels.length === 0 ? (
                        <SelectItem value="__no-report-section-model__" disabled>
                          لا يوجد نموذج ظاهر للتقرير
                        </SelectItem>
                      ) : null}
                      {visibleReportSectionModels.map((model) => (
                        <SelectItem key={model.id} value={model.id}>
                          {model.name}{model.isDefault ? " — افتراضي" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              {canGenerateReports && canDownloadReports && isSimpleReport && !embeddedSystemReport ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-9 shrink-0 gap-1.5 rounded-lg border-sky-200 bg-sky-50/80 px-2.5 text-[10.5px] font-black text-[#0C447C] hover:bg-sky-100"
                    disabled={loading || reportMediaLoading}
                    onClick={() => {
                      setReportTemplateModalTab("word");
                      setWordTemplateModalOpen(true);
                    }}
                    title={t("report.toolbar.downloadWord")}
                  >
                    <FileType className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t("report.toolbar.downloadWord")}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-9 shrink-0 gap-1.5 rounded-lg border-orange-200 bg-orange-50/80 px-2.5 text-[10.5px] font-black text-orange-800 hover:bg-orange-100"
                    disabled={loading || reportMediaLoading}
                    onClick={() => {
                      setReportTemplateModalTab("pptx");
                      setWordTemplateModalOpen(true);
                    }}
                    title={t("report.toolbar.downloadPptxTemplate")}
                  >
                    <Presentation className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t("report.toolbar.downloadPptxTemplate")}</span>
                  </Button>
                </>
              ) : null}

              {canEditReports ? <label
                htmlFor="mv-report-draft-mode-switch"
                className={cn(
                  "inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-[11px] font-black shadow-sm transition",
                  loading && "cursor-not-allowed opacity-60",
                  draftMode
                    ? "border-amber-200 bg-amber-50 text-amber-900"
                    : "border-emerald-200 bg-emerald-50 text-emerald-900",
                )}
                title={
                  draftMode
                    ? t("report.toolbar.draftOn")
                    : t("report.toolbar.draftOff")
                }
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md",
                    draftMode ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800",
                  )}
                  aria-hidden
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                </span>
                <span className="hidden sm:inline">{draftMode ? t("report.toolbar.draft") : t("report.toolbar.final")}</span>
                <Switch
                  id="mv-report-draft-mode-switch"
                  checked={draftMode}
                  onCheckedChange={() => toggleDraftMode()}
                  disabled={loading}
                  dir="ltr"
                  aria-label={t("report.toolbar.toggleDraft")}
                  className="border-0 shadow-inner data-[state=checked]:bg-amber-500 data-[state=unchecked]:bg-emerald-500"
                />
              </label> : null}
            </div>

            <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 shrink-0 gap-1.5 rounded-lg border-slate-200 bg-white px-2.5 text-[10.5px] font-bold text-slate-700 hover:bg-slate-50 hover:text-[#0C447C]"
                disabled={loading || reportMediaLoading}
                onClick={openReportPreview}
                title={t("report.toolbar.previewBeforeExport")}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{t("report.toolbar.preview")}</span>
              </Button>

              {canGenerateReports && canDownloadReports ? <MvReportExportMenu
                disabled={exportActionsDisabled}
                exportingFormat={exportingFormat}
                onExport={handleReportExport}
                hiddenFormats={embeddedSystemReport ? ["docx-template"] : undefined}
              /> : null}
              {exportedPdf ? (
                <MvTaqeemApprovePdfButton
                  projectId={projectId}
                  pdf={exportedPdf}
                  draft={draftMode}
                  className="h-8 shrink-0 gap-1.5 rounded-lg border-emerald-200 px-2.5 text-[10.5px] font-black text-emerald-800 hover:bg-emerald-50"
                />
              ) : null}

              {canEditReports ? <Button
                type="button"
                size="sm"
                className="h-8 shrink-0 gap-1.5 rounded-lg bg-emerald-700 px-3 text-[10.5px] font-black text-white shadow-sm hover:bg-emerald-800"
                disabled={reportSaving || loading}
                onClick={() => void saveReportSettingsNow()}
                title={`${t("report.toolbar.saveChanges")} (Ctrl+S)`}
              >
                {reportSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{t("report.toolbar.save")}</span>
              </Button> : null}
            </div>
          </div>
        </div>

        {/* === Workspace body (sidebar + canvas) === */}
        <div className="relative flex h-0 min-h-0 w-full flex-1 gap-0 overflow-hidden">
          <aside
            className={cn(
              "mv-report-chrome absolute right-0 top-0 z-[90] shrink-0 transition-[width] duration-200 ease-out print:hidden",
              "max-h-[min(42vh,300px)] min-h-0 lg:max-h-none lg:h-full",
              navCollapsed ? "hidden lg:block lg:w-10" : "w-[min(250px,calc(100%-0.5rem))] lg:w-[180px] xl:w-[188px]",
            )}
          >
            <div className="flex h-full max-h-[min(38vh,280px)] min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white/95 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur lg:max-h-none">
              {!navCollapsed ? (
                <div className="flex shrink-0 items-center justify-between gap-1 border-b border-slate-100 px-2 py-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#0C447C] text-white">
                      <ListTree className="h-3 w-3" />
                    </span>
                    <span className="min-w-0 truncate text-[10.5px] font-black text-slate-800">
                      {t("report.nav.reportSections")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNavCollapsed(true)}
                    title={t("report.nav.collapseList")}
                    aria-label={t("report.nav.collapseNav")}
                    className="hidden h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:flex"
                  >
                    <ChevronsRight className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="hidden shrink-0 items-center justify-center border-b border-slate-100 py-1.5 lg:flex">
                  <button
                    type="button"
                    onClick={() => setNavCollapsed(false)}
                    title={t("report.nav.expandList")}
                    aria-label={t("report.nav.expandNav")}
                    className="flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-[#0C447C]"
                  >
                    <ChevronsLeft className="h-3 w-3" />
                  </button>
                </div>
              )}

              <nav
                className={cn(
                  "min-h-0 flex-1 overflow-y-auto overscroll-contain",
                  navCollapsed ? "space-y-1 px-1 py-1.5" : "space-y-0.5 px-1.5 py-1.5",
                )}
              >
                {modelDrivenReportNavigation ? reportModelNavEntries.map(({ section, anchor }) => {
                  const expanded = expandedReportModelSections.has(section.id);
                  const active = isReportNavGroupActive(activeSection, [anchor]);
                  const hasNavigableItems = !REPORT_MODEL_NATIVE_SECTION_ANCHORS.has(section.systemAnchor ?? "");
                  return (
                    <div key={section.id} className="space-y-0.5">
                      <ReportTocItem
                        active={active}
                        icon={section.systemAnchor === "mv-annex-2" ? <ImageIcon className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                        title={`${section.sectionNumber ? `${section.sectionNumber} ` : ""}${section.title}`}
                        onClick={() => {
                          if (hasNavigableItems) {
                            setExpandedReportModelSections((current) => {
                              const next = new Set(current);
                              if (next.has(section.id)) next.delete(section.id); else next.add(section.id);
                              return next;
                            });
                          }
                          scrollToSection(anchor);
                          if (section.systemAnchor === "mv-annex-2") {
                            setSettingsImagesTab("assets");
                            setSettingsDrawerTab("images");
                            setSettingsDrawerOpen(true);
                          }
                        }}
                        collapsed={navCollapsed}
                      />
                      {!navCollapsed && expanded && hasNavigableItems ? (
                        <div className="mr-7 space-y-0.5 border-r border-slate-200 pr-2">
                          {section.items
                            .filter(
                              (item) =>
                                item.visibleInReport !== false,
                            )
                            .map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className="block w-full truncate rounded px-2 py-1 text-right text-[9.5px] font-semibold text-slate-500 transition hover:bg-sky-50 hover:text-[#0C447C]"
                              title={item.title}
                              onClick={() =>
                                scrollToSection(
                                  reportSectionModelItemAnchor(
                                    selectedReportSectionModel!.id,
                                    section,
                                    item.id,
                                  ) as ReportSectionId,
                                )
                              }
                            >
                              {item.title}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                }) : MV_REPORT_NAV_GROUPS(t).map((row) => (
                  <ReportTocItem
                    key={row.anchor}
                    active={isReportNavGroupActive(activeSection, row.activeAnchors)}
                    icon={row.icon}
                    title={row.title}
                    onClick={() => {
                      scrollToSection(row.anchor);
                      if (row.anchor === "mv-annex-2") {
                        setSettingsImagesTab("assets");
                        setSettingsDrawerTab("images");
                        setSettingsDrawerOpen(true);
                      }
                    }}
                    collapsed={navCollapsed}
                  />
                ))}
                {!modelDrivenReportNavigation && editableSections.length > 0 && !navCollapsed ? (
                  <p className="px-1 pt-1.5 pb-0.5 text-[9px] font-black uppercase tracking-wider text-slate-400">
                    {t("report.nav.additionalSections")}
                  </p>
                ) : null}
                {!modelDrivenReportNavigation && editableSections.map((s) => (
                  <ReportTocItem
                    key={s.id}
                    active={activeSection === `custom:${s.id}`}
                    icon={<FileText className="h-3 w-3" />}
                    title={s.title.trim() || t("report.nav.extraSection")}
                    onClick={() => scrollToSection(`custom:${s.id}`)}
                    collapsed={navCollapsed}
                  />
                ))}
              </nav>
            </div>
          </aside>

          <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-gradient-to-b from-slate-100/40 via-slate-50/30 to-slate-100/40 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div
              ref={reportSectionsScrollRef}
              className={cn(
                "min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto [overflow-anchor:none]",
                embeddedSystemReport ? "overscroll-y-auto" : "overscroll-y-contain",
                "touch-pan-y [-webkit-overflow-scrolling:touch]",
                "transition-[padding] duration-200 ease-out",
                !navCollapsed && "lg:pr-[188px]",
                navCollapsed && "lg:pr-11",
                settingsDrawerOpen && "lg:pl-[304px]",
                "bg-transparent",
              )}
            >
              <article
                ref={(el) => {
                  reportPdfRef.current = el;
                }}
                className={cn(
                  "mx-auto min-h-0 w-full bg-transparent pb-8 text-slate-950",
                )}
                style={{
                  padding: `${marginY}px ${marginX}px`,
                }}
              >
                <ReportViewportFit
                  scrollRef={reportSectionsScrollRef}
                  gutterPx={Math.max(0, Math.round(marginX * 2) + reportChromeGutterPx)}
                >
                  <MvValuationReportDocumentBody {...reportDocumentProps} />
                </ReportViewportFit>
              </article>
            </div>
          </main>

          {/* === Settings drawer (margins + images) === */}
          {canEditReports && settingsDrawerOpen ? (
            <>
              {/* Backdrop only on mobile so desktop keeps the canvas visible alongside the drawer. */}
              <button
                type="button"
                aria-label={t("report.toolbar.closeSettings")}
                onClick={() => setSettingsDrawerOpen(false)}
                className="mv-report-chrome fixed inset-0 z-[120] bg-slate-900/20 backdrop-blur-[1px] lg:hidden"
              />
              <div
                role="dialog"
                aria-label={t("report.toolbar.reportSettings")}
                className={cn(
                  "mv-report-chrome absolute inset-y-0 left-0 z-[130] flex w-[min(340px,92vw)] flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/95 shadow-[0_8px_32px_rgba(15,23,42,0.10)] backdrop-blur",
                  "lg:w-[300px]",
                  "lg:bg-white",
                )}
              >
                <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-slate-100 px-2.5 py-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="flex h-5 w-5 items-center justify-center rounded bg-[#0C447C] text-white">
                      <Sliders className="h-3 w-3" />
                    </span>
                    <span className="text-[11px] font-black text-slate-800">{t("report.toolbar.reportSettings")}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSettingsDrawerOpen(false)}
                    title={t("report.toolbar.close")}
                    aria-label={t("report.toolbar.close")}
                    className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="shrink-0 border-b border-slate-100 px-2 py-1.5">
                  <div
                    className={cn(
                      "grid gap-0.5 rounded-md bg-slate-100/70 p-0.5 ring-1 ring-slate-200/70",
                      embeddedSystemReport ? "grid-cols-3" : "grid-cols-4",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSettingsDrawerTab("templates")}
                      className={cn(
                        "flex flex-1 items-center justify-center gap-1.5 rounded px-1.5 py-1 text-[10.5px] font-black transition",
                        settingsDrawerTab === "templates"
                          ? "bg-white text-[#0C447C] shadow-sm"
                          : "text-slate-500 hover:bg-white/50",
                      )}
                    >
                      <FileText className="h-3 w-3" />
                      {t("report.settings.tabs.templates")}
                    </button>
                    {!embeddedSystemReport ? (
                      <button
                        type="button"
                        onClick={() => setSettingsDrawerTab("documents")}
                        title={t("report.settings.tabs.documents")}
                        className={cn(
                          "flex min-w-0 items-center justify-center gap-1 rounded px-1 py-1 text-[10px] font-black transition",
                          settingsDrawerTab === "documents"
                            ? "bg-white text-[#0C447C] shadow-sm"
                            : "text-slate-500 hover:bg-white/50",
                        )}
                      >
                        <FileType className="h-3 w-3 shrink-0" />
                        <span className="truncate">{t("report.settings.tabs.documents")}</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setSettingsDrawerTab("layout")}
                      className={cn(
                        "flex flex-1 items-center justify-center gap-1.5 rounded px-1.5 py-1 text-[10.5px] font-black transition",
                        settingsDrawerTab === "layout"
                          ? "bg-white text-[#0C447C] shadow-sm"
                          : "text-slate-500 hover:bg-white/50",
                      )}
                    >
                      <PencilRuler className="h-3 w-3" />
                      {t("report.settings.tabs.layout")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettingsDrawerTab("images")}
                      className={cn(
                        "flex flex-1 items-center justify-center gap-1.5 rounded px-1.5 py-1 text-[10.5px] font-black transition",
                        settingsDrawerTab === "images"
                          ? "bg-white text-[#0C447C] shadow-sm"
                          : "text-slate-500 hover:bg-white/50",
                      )}
                    >
                      <ImageIcon className="h-3 w-3" />
                      {t("report.settings.tabs.images")}
                    </button>
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
                  {settingsDrawerTab === "templates" ? (
                    <div className="space-y-2.5">
                      <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-black text-slate-700">{t("report.toolbar.selectTemplate")}</span>
                          <Badge className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] text-slate-700">
                            {appliedReportTemplate.title}
                          </Badge>
                        </div>
                        <Select value={pendingReportTemplateId} onValueChange={setPendingReportTemplateId}>
                          <SelectTrigger className="h-8 rounded-lg border-slate-200 bg-white text-right text-[11px] font-black">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="z-[760]">
                            {reportTemplateOptions.map((option) => (
                              <SelectItem
                                key={option.id}
                                value={option.id}
                              >
                                {option.title} - {option.badge}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          type="button"
                          size="sm"
                          className="mt-2 h-8 w-full rounded-lg bg-[#0C447C] text-[11px] font-black hover:bg-[#09345f]"
                          disabled={loading || pendingReportTemplateId === appliedReportTemplateId}
                          onClick={applyProjectReportTemplate}
                        >
                          {t("report.settings.apply")}
                        </Button>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-black text-slate-700">نموذج أقسام التقرير</span>
                          <Badge
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[9px]",
                              selectedReportSectionModelIsHidden
                                ? "bg-amber-50 text-amber-700"
                                : "bg-sky-50 text-[#0C447C]",
                            )}
                          >
                            {selectedReportSectionModel?.name ?? "بدون نموذج"}
                          </Badge>
                        </div>
                        <Select
                          value={reportSectionModelSelectValue}
                          onValueChange={selectReportSectionModelForProject}
                        >
                          <SelectTrigger className="h-8 rounded-lg border-slate-200 bg-white text-right text-[11px] font-black">
                            <SelectValue placeholder="اختر نموذج الأقسام" />
                          </SelectTrigger>
                          <SelectContent className="z-[760]">
                            <SelectItem value="__company-default-report-section-model__">
                              الافتراضي للشركة — {selectedReportSectionModel?.name ?? "بدون نموذج"}
                            </SelectItem>
                            {companyReportSectionModels.length === 0 ? (
                              <SelectItem value="__no-report-section-model__" disabled>لا يوجد نموذج ظاهر للتقرير</SelectItem>
                            ) : null}
                            {visibleReportSectionModels.map((model) => (
                              <SelectItem key={model.id} value={model.id}>
                                {model.name}{model.isDefault ? " — افتراضي" : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="mt-1.5 text-[9.5px] leading-4 text-slate-500">
                          يطبّق الاختيار مرة واحدة على هذا المشروع، مع الاحتفاظ بالأقسام التي أضفتها يدويًا.
                        </p>
                      </div>

                      <div className="grid gap-2">
                        {reportTemplateOptions.map((option) => {
                          const active = option.id === appliedReportTemplateId;
                          const pending = option.id === pendingReportTemplateId;
                          const previewImage = option.usesAiTemplate
                            ? option.aiTemplate?.coverImageDataUrl || option.aiTemplate?.pageImageDataUrl
                            : null;
                          return (
                            <div
                              key={option.id}
                              className={cn(
                                "overflow-hidden rounded-xl border bg-white shadow-sm",
                                active
                                  ? "border-emerald-300 ring-2 ring-emerald-100"
                                  : pending
                                    ? "border-sky-300 ring-2 ring-sky-100"
                                    : "border-slate-200",
                              )}
                            >
                              <div className="relative h-24 bg-slate-50">
                                <ReportTemplateArtwork option={option} previewImage={previewImage} />
                                <Badge className="absolute left-2 top-2 rounded-full bg-white px-2 py-0.5 text-[9px] text-slate-800 shadow-sm">
                                  {option.badge}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-2 p-2">
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 shrink-0 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0C447C]"
                                  title={t("report.toolbar.preview")}
                                  aria-label={t("report.preview.templateAria", { title: option.title })}
                                  onClick={() => setReportTemplatePreviewId(option.id)}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </Button>
                                <div className="min-w-0 flex-1 text-right">
                                  <div className="truncate text-[11.5px] font-black text-slate-900">{option.title}</div>
                                  <p className="mt-0.5 line-clamp-2 text-[9.5px] font-semibold leading-snug text-slate-500">
                                    {option.description}
                                  </p>
                                </div>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={pending ? "secondary" : "outline"}
                                  className="h-7 shrink-0 rounded-lg px-2 text-[10px] font-black"
                                  onClick={() => setPendingReportTemplateId(option.id)}
                                >
                                  {active ? t("report.toolbar.applied") : pending ? t("report.toolbar.selected") : t("report.toolbar.choose")}
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : settingsDrawerTab === "documents" && !embeddedSystemReport ? (
                    <div className="space-y-2.5">
                      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                        <div className="flex items-start gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-[#0C447C]">
                            <FileType className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 text-right">
                            <p className="text-[11px] font-black text-slate-900">
                              {t("report.settings.documents.title")}
                            </p>
                            <p className="mt-1 text-[9.5px] font-semibold leading-4 text-slate-500">
                              {t("report.settings.documents.hint")}
                            </p>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="flex w-full items-center gap-3 rounded-xl border border-sky-200 bg-white p-3 text-right shadow-sm transition hover:border-sky-300 hover:bg-sky-50/50"
                        onClick={() => {
                          setReportTemplateModalTab("word");
                          setWordTemplateModalOpen(true);
                        }}
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0C447C] text-white">
                          <FileText className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-black text-slate-900">
                            {t("report.settings.documents.wordTitle")}
                          </span>
                          <span className="mt-0.5 block text-[9.5px] font-semibold leading-4 text-slate-500">
                            {t("report.settings.documents.wordHint")}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        className="flex w-full items-center gap-3 rounded-xl border border-orange-200 bg-white p-3 text-right shadow-sm transition hover:border-orange-300 hover:bg-orange-50/50"
                        onClick={() => {
                          setReportTemplateModalTab("pptx");
                          setWordTemplateModalOpen(true);
                        }}
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-600 text-white">
                          <Presentation className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-black text-slate-900">
                            {t("report.settings.documents.pptxTitle")}
                          </span>
                          <span className="mt-0.5 block text-[9.5px] font-semibold leading-4 text-slate-500">
                            {t("report.settings.documents.pptxHint")}
                          </span>
                        </span>
                      </button>
                    </div>
                  ) : settingsDrawerTab === "layout" ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-[10px] font-bold text-slate-500">
                          {t("report.settings.layoutHint")}
                        </p>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 gap-1 px-1.5 text-[10px] font-bold text-slate-500 hover:bg-slate-100 hover:text-[#0C447C]"
                          title={t("report.toolbar.resetLayout")}
                          onClick={resetLayoutToDefaults}
                        >
                          <RotateCcw className="h-3 w-3" />
                          {t("report.settings.default")}
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 gap-1.5">
                        <ControlSlider
                          icon={<Ruler className="h-3.5 w-3.5" />}
                          label={t("report.toolbar.marginHorizontal")}
                          value={marginX}
                          min={0}
                          max={120}
                          step={2}
                          suffix="px"
                          onChange={setMarginX}
                        />
                        <ControlSlider
                          icon={<Ruler className="h-3.5 w-3.5" />}
                          label={t("report.toolbar.marginVertical")}
                          value={marginY}
                          min={0}
                          max={140}
                          step={2}
                          suffix="px"
                          onChange={setMarginY}
                        />
                        <ControlSlider
                          icon={<Settings2 className="h-3.5 w-3.5" />}
                          label={t("report.toolbar.sectionGap")}
                          value={sectionGap}
                          min={0}
                          max={72}
                          step={2}
                          suffix="px"
                          onChange={setSectionGap}
                        />
                        <ControlSlider
                          icon={<ImageIcon className="h-3.5 w-3.5" />}
                          label={t("report.toolbar.imageGroupGap")}
                          value={imageGroupGap}
                          min={0}
                          max={120}
                          step={2}
                          suffix="px"
                          onChange={setImageGroupGap}
                        />
                        <ControlSlider
                          icon={<ImageIcon className="h-3.5 w-3.5" />}
                          label={t("report.toolbar.imageInnerGap")}
                          value={imageInnerGap}
                          min={0}
                          max={40}
                          step={2}
                          suffix="px"
                          onChange={setImageInnerGap}
                        />
                        <ControlSlider
                          icon={<ImageIcon className="h-3.5 w-3.5" />}
                          label={t("report.toolbar.assetImageWidth")}
                          value={assetImageWidth}
                          min={24}
                          max={100}
                          step={2}
                          suffix="%"
                          onChange={setAssetImageWidth}
                        />
                        <ControlSlider
                          icon={<ImageIcon className="h-3.5 w-3.5" />}
                          label={t("report.toolbar.actionImageWidth")}
                          value={valuationImageWidth}
                          min={40}
                          max={100}
                          step={2}
                          suffix="%"
                          onChange={setValuationImageWidth}
                        />
                        <ControlSlider
                          icon={<ImageIcon className="h-3.5 w-3.5" />}
                          label={t("report.toolbar.imageRadius")}
                          value={imageCornerRadius}
                          min={0}
                          max={24}
                          step={1}
                          suffix="px"
                          onChange={setImageCornerRadius}
                        />
                        <ControlSlider
                          icon={<ImageIcon className="h-3.5 w-3.5" />}
                          label={t("report.toolbar.imageShadow")}
                          value={imageShadow}
                          min={0}
                          max={4}
                          step={1}
                          onChange={setImageShadow}
                        />
                        <ControlSlider
                          icon={<FileText className="h-3.5 w-3.5" />}
                          label={t("report.toolbar.paragraphLineHeight")}
                          value={Math.round(paragraphLineHeight * 100)}
                          min={140}
                          max={220}
                          step={5}
                          suffix="%"
                          onChange={(v) => setParagraphLineHeight(v / 100)}
                        />
                        <ControlSlider
                          icon={<FileText className="h-3.5 w-3.5" />}
                          label={t("report.toolbar.headingScale")}
                          value={Math.round(headingScale * 100)}
                          min={85}
                          max={120}
                          step={5}
                          suffix="%"
                          onChange={(v) => setHeadingScale(v / 100)}
                        />
                      </div>
                    </div>
                  ) : (
                    <MvReportImagesControlPanel
                      projectId={projectId}
                      activeTab={settingsImagesTab}
                      onTabChange={setSettingsImagesTab}
                      assetFiles={selectedImages}
                      assetOrder={imageOrder}
                      assetWidthPercent={assetImageWidth}
                      assetImagesPerPage={assetImagesPerPage}
                      assetImagesPerRow={assetImagesPerRow}
                      assetImagesUniformSize={assetImagesUniformSize}
                      assetImagesAutoLayout={assetImagesAutoLayout}
                      assetImagesFit={assetImagesFit}
                      assetImagesNumbered={assetImagesNumbered}
                      onAssetImagesAutoLayoutChange={setAssetImagesAutoLayout}
                      onAssetImagesFitChange={setAssetImagesFit}
                      onAssetImagesNumberedChange={setAssetImagesNumbered}
                      onAssetReorder={setImageOrder}
                      getAssetImageSrc={(file) => reportDriveFileImageSrc(projectId, file)}
                      onAssetWidthChange={setAssetImageWidth}
                      onAssetImagesPerPageChange={setAssetImagesPerPage}
                      onAssetImagesPerRowChange={(count) => {
                        const next = Math.min(8, Math.max(1, Math.round(count)));
                        setAssetImagesPerRow(next);
                        setAssetImageWidth(Math.round((100 / next) * 100) / 100);
                      }}
                      onAssetImagesUniformSizeChange={setAssetImagesUniformSize}
                      imageGroupGap={imageGroupGap}
                      imageInnerGap={imageInnerGap}
                      imageCornerRadius={imageCornerRadius}
                      imageShadow={imageShadow}
                      onImageGroupGapChange={setImageGroupGap}
                      onImageInnerGapChange={setImageInnerGap}
                      onImageCornerRadiusChange={setImageCornerRadius}
                      onImageShadowChange={setImageShadow}
                      onAssetPreview={() => setAssetImagesPreviewOpen(true)}
                      onManageAssetImages={() => navigate(`/machine-valuation/${projectId}/workflow/asset-images`)}
                      valuationImages={valuationAccountImages}
                      valuationImagesPerPage={valuationImagesPerPage}
                      valuationOrder={valuationImageOrder}
                      onValuationReorder={reorderValuationImages}
                      onValuationWidthChange={updateValuationImageWidth}
                      onValuationImagesPerPageChange={setValuationImagesPerPage}
                    />
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>

      {showReportPreparationModal ? (
        <>
          {/* Full-screen frosted blur over the page chrome — keeps the
              workspace visible but signals that interaction should pause. */}
          <div
            className="mv-report-chrome fixed inset-0 z-[640] bg-white/45 backdrop-blur-md"
            aria-hidden
          />
          {/* Slim top toast with the loading state, mirroring the design
              language of the redesigned toolbar (small icon, compact pill). */}
          <div
            className="mv-report-chrome pointer-events-none fixed inset-x-0 top-14 z-[650] flex justify-center px-2 sm:top-20"
            role="status"
            aria-live="polite"
            aria-label={t("report.export.loadingReport")}
          >
            <div
              dir={dir}
              className="pointer-events-auto inline-flex w-auto max-w-[min(560px,calc(100%-1rem))] items-center gap-2 rounded-full border border-sky-200/80 bg-white/95 px-3 py-1.5 shadow-[0_8px_24px_rgba(12,68,124,0.16)] ring-1 ring-sky-100/70 backdrop-blur-md"
            >
              <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-sky-300/40" aria-hidden />
                <Loader2 className="relative h-3.5 w-3.5 animate-spin text-[#0C447C]" />
              </span>
              <p className="min-w-0 flex-1 truncate text-[11.5px] font-black text-slate-900">
                {t("report.loading.reportData")}
              </p>
              {reportMediaLoading ? (
                <span className="hidden shrink-0 rounded-full bg-sky-50 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-900 sm:inline">
                  {t("report.loading.images")}
                </span>
              ) : null}
            </div>
          </div>
        </>
      ) : null}

      {pdfExportProgress != null ? (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-0 z-[660] border-t border-emerald-200/90 bg-white/95 px-4 py-3 shadow-[0_-8px_30px_rgba(15,23,42,0.14)] backdrop-blur-md"
          role="status"
          aria-live="polite"
          aria-label={pdfExportLabel || t("report.export.downloading")}
        >
          <div className="ms-auto flex w-full max-w-3xl flex-col gap-2 text-right" dir={dir}>
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 flex-1 text-[12px] font-black text-slate-900">
                {pdfExportLabel || t("report.export.downloading")}
              </p>
              <p className="shrink-0 text-[11px] font-bold tabular-nums text-emerald-800" dir="ltr">
                {pdfExportProgress}%
              </p>
            </div>
            <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200/90" dir={dir}>
              <div
                className="absolute inset-y-0 right-0 rounded-full bg-emerald-700 transition-all duration-300"
                style={{ width: `${pdfExportProgress}%` }}
              />
            </div>
          </div>
        </div>
      ) : null}

      {isSimpleReport && !embeddedSystemReport ? (
        <MvWordTemplateModal
          open={wordTemplateModalOpen}
          onOpenChange={setWordTemplateModalOpen}
          initialTab={reportTemplateModalTab}
          projectId={projectId}
          projectName={project?.name || "report"}
          displayNumber={project?.displayNumber}
          reportData={reportData}
          assetImageSources={wordTemplateAssetImageSources}
          valuationImageSources={wordTemplateValuationImageSources}
          clientImageSources={wordTemplateClientImageSources}
          certificateImageSources={wordTemplateCertificateImageSources}
          onReportDataPatch={onReportDataPatch}
          onBeforeMerge={flushPendingReportDataForWord}
          templateAvailability={companyDocumentTemplates.word.status}
          companyTemplateFileName={companyDocumentTemplates.word.fileName}
          pptxTemplateAvailability={companyDocumentTemplates.pptx.status}
          pptxCompanyTemplateFileName={companyDocumentTemplates.pptx.fileName}
          disabled={loading || reportMediaLoading}
        />
      ) : null}

      <Dialog
        open={reportTemplatePreviewOption != null}
        onOpenChange={(open) => {
          if (!open) setReportTemplatePreviewId(null);
        }}
      >
        <MvDialogContent className="max-w-3xl rounded-2xl border-slate-200 p-0" dir={dir}>
          <DialogHeader className="border-b border-slate-100 bg-white px-4 py-3 pe-14 text-start">
            <DialogTitle className="text-base font-black text-slate-900">
              {reportTemplatePreviewOption?.title ?? t("report.toolbar.previewTemplate")}
            </DialogTitle>
          </DialogHeader>
          <div className="bg-slate-100 p-4">
            <div className="mx-auto aspect-[210/297] max-h-[70vh] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="relative h-full w-full bg-white">
                {reportTemplatePreviewOption ? (
                  <ReportTemplateArtwork
                    option={reportTemplatePreviewOption}
                    previewImage={
                      reportTemplatePreviewOption.usesAiTemplate
                        ? reportTemplatePreviewOption.aiTemplate?.coverImageDataUrl ||
                          reportTemplatePreviewOption.aiTemplate?.pageImageDataUrl ||
                          null
                        : null
                    }
                    large
                  />
                ) : null}
              </div>
            </div>
            {reportTemplatePreviewOption?.description ? (
              <p className="mx-auto mt-3 max-w-xl text-center text-[12px] font-semibold leading-relaxed text-slate-600">
                {reportTemplatePreviewOption.description}
              </p>
            ) : null}
          </div>
        </MvDialogContent>
      </Dialog>

      <Dialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
      >
        <MvDialogContent
          className="!fixed !inset-3 !left-3 !right-3 !top-3 !bottom-3 flex h-[calc(100dvh-1.5rem)] !max-h-none w-auto !max-w-none !translate-x-0 !translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl border-slate-200/90 bg-gradient-to-b from-[#e8edf4] via-white to-[#f0f4fa] p-0 shadow-2xl ring-1 ring-slate-900/10 sm:!inset-5 sm:h-[calc(100dvh-2.5rem)]"
          dir={dir}
        >
          <DialogHeader className="flex shrink-0 flex-col gap-3 border-b border-[#0C447C]/10 bg-gradient-to-l from-white via-sky-50/30 to-[#e8f0fa] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
            <div className="min-w-0 flex-1 text-right">
              <DialogTitle className="text-base font-black text-[#0a1f33] sm:text-lg">
                {t("report.preview.finalTitle")}
              </DialogTitle>
              <p className="mt-1 text-[11px] font-semibold leading-relaxed text-slate-500">
                {t("report.preview.finalHint")}
              </p>
            </div>
            {canGenerateReports && canDownloadReports ? <MvReportExportMenu
              variant="preview"
              disabled={exportActionsDisabled}
              exportingFormat={exportingFormat}
              onExport={handleReportExport}
              hiddenFormats={embeddedSystemReport ? ["docx-template"] : undefined}
              className="self-end sm:self-auto"
            /> : null}
          </DialogHeader>
          <div
            ref={previewScrollRef}
            className="min-h-0 flex-1 overflow-auto overscroll-contain bg-[#cbd5e1]/25 p-3 sm:p-5"
          >
            <article
              ref={(el) => {
                previewReportRef.current = el;
              }}
              className="pointer-events-none mx-auto min-h-0 w-full bg-transparent pb-8 text-slate-950 [&_.mv-report-chrome]:!hidden"
              style={{ padding: `${marginY}px ${marginX}px` }}
              aria-label={t("report.preview.report")}
            >
              <ReportViewportFit
                scrollRef={previewScrollRef}
                gutterPx={Math.max(0, Math.round(marginX * 2))}
              >
                <MvValuationReportDocumentBody {...reportDocumentProps} />
              </ReportViewportFit>
            </article>
          </div>
        </MvDialogContent>
      </Dialog>
      <Dialog
        open={assetImagesPreviewOpen}
        onOpenChange={setAssetImagesPreviewOpen}
      >
        <MvDialogContent
          className="!fixed !inset-4 flex h-[calc(100dvh-2rem)] !max-h-none w-auto !max-w-none !translate-x-0 !translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl border-slate-200/90 bg-gradient-to-b from-[#e8edf4] via-white to-[#f0f4fa] p-0 shadow-2xl sm:!inset-6 sm:h-[calc(100dvh-3rem)]"
          dir={dir}
        >
          <DialogHeader className="shrink-0 border-b border-[#0C447C]/10 bg-white px-4 py-3 text-right">
            <DialogTitle className="text-base font-black text-[#0a1f33]">{t("report.preview.assetImagesPage")}</DialogTitle>
          </DialogHeader>
          <div
            ref={assetImagesPreviewScrollRef}
            className="min-h-0 flex-1 overflow-auto overscroll-contain bg-[#cbd5e1]/25 p-3 sm:p-5"
          >
            <article
              ref={(el) => {
                assetImagesPreviewReportRef.current = el;
              }}
              className="mx-auto min-h-0 w-full bg-transparent pb-8 text-slate-950 [&_.mv-report-chrome]:!hidden"
              style={{ padding: `${marginY}px ${marginX}px` }}
              aria-label={t("report.preview.assetImagesPage")}
            >
              <ReportViewportFit
                scrollRef={assetImagesPreviewScrollRef}
                gutterPx={Math.max(0, Math.round(marginX * 2))}
              >
                <MvValuationReportDocumentBody {...reportDocumentProps} />
              </ReportViewportFit>
            </article>
          </div>
        </MvDialogContent>
      </Dialog>
      <AlertDialog
        open={templateDataGapPrompt !== null}
        onOpenChange={(open) => {
          if (!open) closeTemplateDataGapPrompt(false);
        }}
      >
        <AlertDialogContent dir={dir} className="max-w-lg" data-testid="report-data-check">
          <AlertDialogHeader className="text-start">
            <AlertDialogTitle className="flex items-center gap-2 text-base font-black text-[#0a1f33]">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-amber-100 text-sm text-amber-700" aria-hidden>!</span>
              {t("report.dataCheck.title")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-start text-xs leading-relaxed text-slate-600">
              {t("report.dataCheck.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="max-h-[45vh] space-y-1.5 overflow-y-auto rounded-xl border border-amber-200 bg-amber-50/60 p-2">
            {(templateDataGapPrompt?.gaps ?? []).slice(0, 12).map((gap) => (
              <li key={gap.label} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs shadow-sm">
                <span className="min-w-0 truncate font-bold text-slate-800" dir="auto">{gap.label}</span>
                <button
                  type="button"
                  className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold text-[#0C447C] hover:bg-sky-50"
                  title={t("report.dataCheck.review")}
                  onClick={() => closeTemplateDataGapPrompt(false, gap.pages[0])}
                >
                  {t("report.dataCheck.pages", { pages: formatGapPages(gap.pages) })}
                </button>
              </li>
            ))}
            {(templateDataGapPrompt?.gaps.length ?? 0) > 12 ? (
              <li className="px-2.5 py-1 text-[11px] font-bold text-slate-500">
                {t("report.dataCheck.more", { count: (templateDataGapPrompt?.gaps.length ?? 0) - 12 })}
              </li>
            ) : null}
          </ul>
          <AlertDialogFooter className="gap-2 sm:justify-start">
            <button
              type="button"
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[#0C447C] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#0a3866]"
              onClick={() => closeTemplateDataGapPrompt(false, templateDataGapPrompt?.gaps[0]?.pages[0])}
            >
              {t("report.dataCheck.review")}
            </button>
            <AlertDialogCancel
              className="mt-0 h-9 text-sm font-bold"
              onClick={(event) => {
                event.preventDefault();
                closeTemplateDataGapPrompt(true);
              }}
            >
              {t("report.dataCheck.exportAnyway")}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ReportRichSelectionToolbar containerRef={reportPdfRef} enabled={!loading && !previewOpen && !assetImagesPreviewOpen} />
    </MvWorkflowPageFrame>
  );
}
