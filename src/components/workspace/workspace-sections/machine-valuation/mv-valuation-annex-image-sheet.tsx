"use client";

import type { ReactNode } from "react";
import { RotateCw, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MvValuationAccountingImage } from "./mv-valuation-accounting-store";
import { resolveValuationAccountingImageSrc } from "./mv-valuation-accounting-store";
import type { MvReportPageOrientation } from "./mv-report-page-shell";
import { ReportFlowPages } from "./mv-report-section-group";
import { useMvI18n } from "./mv-i18n";
type Approach = { id: string; label: string };

/** نسبة عرض/ارتفاع أعلى من هذا الحد → صفحة عرضية (أفقية) لاستيعاب الجداول العريضة */const LANDSCAPE_ASPECT_THRESHOLD = 1.12;

function AnnexSectionShell({
  id,
  title,
  children,
  headerExtra,
  dir,
}: {
  id?: string;
  title: ReactNode;
  children: ReactNode;
  headerExtra?: ReactNode;
  dir: "ltr" | "rtl";
}) {
  return (
    <section
      {...(id ? { id, "data-mv-report-insert-anchor": id } : {})}
      dir={dir}
      className={cn("scroll-mt-4 text-right")}
    >
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <div
          className="min-w-0 flex-1 text-right text-[17px] font-black leading-tight text-[#0a1f33] sm:text-[19px]"
          style={{ letterSpacing: 0 }}
        >
          {title}
        </div>
        {headerExtra ? <div className="mv-report-chrome shrink-0 print:hidden">{headerExtra}</div> : null}
      </div>
      {children}
    </section>
  );
}

export interface MvValuationAnnexImageEntry {
  approach: Approach;
  image: MvValuationAccountingImage;
  vIdx: number;
  onOrientationChange?: (orientation: MvReportPageOrientation) => void;
  onDelete?: () => void;
  titleNode?: ReactNode;
}

export function MvValuationAnnexImageSheet({
  projectId,
  entries,
  orientation,
  companyName,
  commercialRegistration,
  logoSrc,
  footerLines,
  valuationImageWidth,
  imageCornerRadius = 0,
  imageShadow = 0,
  draftWatermark,
  resolveImageSrc,
}: {
  projectId: string;
  entries: MvValuationAnnexImageEntry[];
  orientation: MvReportPageOrientation;
  companyName: string;
  commercialRegistration?: string;
  logoSrc: string | null;
  footerLines: string[];
  valuationImageWidth: number;
  imageCornerRadius?: number;
  imageShadow?: number;
  draftWatermark: boolean;
  resolveImageSrc?: (src: string) => string;
}) {
  const { t, dir } = useMvI18n();
  /** تعويض تصغير معاينة اللوحة لعرض الصورة بكثافة بكسل أعلى */
  const imageShadowFilter =
    imageShadow > 0
      ? `drop-shadow(0 ${Math.max(1, imageShadow)}px ${Math.max(3, imageShadow * 4)}px rgba(15,23,42,${0.08 + imageShadow * 0.03}))`
      : "none";

  return (
    <ReportFlowPages
      orientation={orientation}
      shellProps={{
        companyName,
        commercialRegistration,
        logoSrc,
        footerLines,
        draftWatermark,
      }}
    >
      {entries.map(({ image, vIdx, onOrientationChange, onDelete, titleNode }) => {
        const rawSrc = resolveValuationAccountingImageSrc(projectId, image);
        const imgSrc = resolveImageSrc ? resolveImageSrc(rawSrc) : rawSrc;
        const displayWidth = Math.min(100, Math.max(24, image.displayWidthPercent ?? valuationImageWidth));
        return (
          <AnnexSectionShell
            key={image.id}
            id={vIdx === 0 ? "mv-annex-1" : `mv-annex-1-${vIdx}`}
            dir={dir}
            title={titleNode ?? <span className="text-[14px]">{t("report.annex.defaultTitle")}</span>}
            headerExtra={
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onOrientationChange?.(orientation === "landscape" ? "portrait" : "landscape")}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-sky-100 bg-white/95 px-2 text-[10.5px] font-black text-sky-900 shadow-sm transition hover:bg-sky-50"
                  title={orientation === "landscape" ? t("report.annex.rotateToPortrait") : t("report.annex.rotateToLandscape")}
                  aria-label={t("report.annex.rotatePageAria")}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {orientation === "landscape" ? t("report.annex.portrait") : t("report.annex.landscape")}
                </button>
                {onDelete ? (
                  <button
                    type="button"
                    onClick={onDelete}
                    className="inline-flex h-7 items-center justify-center rounded-md border border-red-100 bg-white/95 px-2 text-[10.5px] font-black text-red-600 shadow-sm transition hover:bg-red-50"
                    title={t("report.annex.hideImageTitle")}
                    aria-label={t("report.annex.hideImageAria")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            }
          >
            <figure className="flex w-full items-center justify-center overflow-hidden rounded-xl bg-white p-1 ring-1 ring-[#0C447C]/12">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgSrc}
                alt=""
                className="block object-contain"
                style={{
                  width: `${displayWidth}%`,
                  maxHeight: orientation === "landscape" ? "116mm" : "190mm",
                  maxWidth: "100%",
                  height: "auto",
                  borderRadius: imageCornerRadius,
                  filter: imageShadowFilter,
                  imageRendering: "auto",
                }}
                loading="eager"
                decoding="sync"
                onLoad={(event) => {
                  if (image.preferredOrientation) return;
                  const ratio = event.currentTarget.naturalWidth / Math.max(1, event.currentTarget.naturalHeight);
                  const detected = ratio >= LANDSCAPE_ASPECT_THRESHOLD ? "landscape" : "portrait";
                  if (detected !== orientation) onOrientationChange?.(detected);
                }}
              />
            </figure>
          </AnnexSectionShell>
        );
      })}
    </ReportFlowPages>
  );
}
