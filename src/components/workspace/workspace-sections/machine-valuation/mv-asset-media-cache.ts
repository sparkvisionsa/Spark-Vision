import { MV_WORKFLOW_SESSION, readMvWorkflowSessionJson, writeMvWorkflowSessionJson } from "./mv-workflow-session-cache";
import { markCachedSelectedAssetImageCountStale } from "./mv-project-summary-loader";
import type { MvDriveFile, PicAsset, PicAssetImage } from "./types";

function stableUrl(raw: string): string {
  try {
    const url = new URL(raw.trim());
    return `${url.origin}${url.pathname}`.toLowerCase();
  } catch {
    return raw.trim().toLowerCase();
  }
}

/**
 * Removes deleted images from the session copies other screens paint first, so a
 * deleted image never flashes back while the server list is being read.
 */
export function forgetDeletedAssetMedia(
  projectId: string,
  removed: { fileIds?: Iterable<string>; urls?: Iterable<string> },
) {
  const fileIds = new Set(removed.fileIds ?? []);
  const urls = new Set([...(removed.urls ?? [])].filter(Boolean).map(stableUrl));
  markCachedSelectedAssetImageCountStale(projectId);
  if (fileIds.size === 0 && urls.size === 0) return;

  const kept = (file: MvDriveFile) => {
    if (fileIds.has(file._id)) return false;
    const sourceUrl = (file as MvDriveFile & { sourceUrl?: string }).sourceUrl?.trim();
    if (!sourceUrl) return true;
    const linkedId = /\/files\/([^/?#]+)\/download/i.exec(sourceUrl)?.[1];
    if (linkedId && fileIds.has(decodeURIComponent(linkedId))) return false;
    return !urls.has(stableUrl(sourceUrl));
  };
  const listKey = MV_WORKFLOW_SESSION.assetImageFiles(projectId);
  const list = readMvWorkflowSessionJson<{ rows?: MvDriveFile[] }>(listKey);
  if (Array.isArray(list?.rows)) writeMvWorkflowSessionJson(listKey, { ...list, rows: list.rows.filter(kept) });

  const reportKey = MV_WORKFLOW_SESSION.valuationReportWorkspace(projectId);
  const report = readMvWorkflowSessionJson<{ files?: MvDriveFile[] }>(reportKey);
  if (Array.isArray(report?.files)) {
    writeMvWorkflowSessionJson(reportKey, { ...report, files: report.files.filter(kept) });
  }
}

function isVideo(image: PicAssetImage): boolean {
  const row = image as { mediaType?: unknown; mimeType?: unknown; url?: unknown };
  return (
    String(row.mediaType ?? "").toLowerCase() === "video" ||
    /^video\//i.test(String(row.mimeType ?? "")) ||
    /\.(mp4|webm|mov|m4v|ogv|mkv)(\?|#|$)/i.test(String(row.url ?? ""))
  );
}

/** An asset with a new image list and counters that match it (folder badges read the counters). */
export function withPicAssetImages(asset: PicAsset, images: PicAssetImage[]): PicAsset {
  const photos = images.filter((image) => !isVideo(image));
  return {
    ...asset,
    images,
    imageCount: images.length,
    photoCount: photos.length,
    reportImageCount: photos.filter(
      (image) => (image as { includeInReport?: unknown }).includeInReport === true,
    ).length,
    updatedAt: new Date().toISOString(),
  };
}
