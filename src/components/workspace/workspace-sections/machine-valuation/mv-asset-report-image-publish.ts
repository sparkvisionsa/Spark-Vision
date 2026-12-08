/**
 * إضافة صور «تقييم الأصول» إلى «صور حسابات القيمة» (‎project.valuationAccountingWorkspace‎) — نفس الصور التي
 * تظهر في «حسابات القيمة» بالتقرير النهائي وفي قوالب Word وPowerPoint.
 *
 * صور كل أصل تحمل معرّفًا ثابت البداية (‎avr-<assetId>-‎) فتُستبدل عند إعادة التوليد في مكانها نفسه من
 * ترتيب التقرير. الحفظ عبر ‎attachmentKnownIds‎ فلا يمس صورًا أضافها مستخدم آخر في الوقت نفسه.
 */
import { attachmentKnownIds } from "@/lib/mv-attachment-uploads";
import { fetchAttachmentSnapshot } from "@/lib/mv-attachment-sync";
import type { AssetReportMethod } from "./asset-valuation/asset-valuation-engine";
import { uploadProjectFileAndReturnId } from "./mv-project-gridfs-upload";
import {
  emptyValuationAccountingStore,
  parseValuationAccountingStoreFromApi,
  valuationAccountingStoreForApi,
  writeValuationAccountingStore,
  type MvValuationAccountingImage,
  type MvValuationAccountingApproachId,
  type MvValuationAccountingSourceFile,
  type MvValuationAccountingStore,
} from "./mv-valuation-accounting-store";

export const ASSET_REPORT_SOURCE_PREFIX = "asset-valuation-";
const imagePrefix = (assetId: string) => `avr-${assetId}-`;

export const isAssetReportSourceId = (id: string) => id.startsWith(ASSET_REPORT_SOURCE_PREFIX);

export interface AssetReportImageFile {
  assetId: string;
  /** جميع الأصول التي تمثلها الصورة المجمّعة. غيابها يعني صورة أصل واحد. */
  assetIds?: string[];
  assetName: string;
  method: AssetReportMethod;
  approachId?: MvValuationAccountingApproachId;
  kind?: "assets" | "comparisons" | "cost" | "asset";
  displayName?: string;
  /** اتجاه صفحة التقرير الذي صُممت له الصورة. */
  orientation: "landscape" | "portrait";
  index: number;
  count: number;
  blob: Blob;
}

/** عدد صور كل أصل في «حسابات القيمة» حاليًا. */
export function assetReportImageCounts(store: MvValuationAccountingStore | null): Map<string, number> {
  const out = new Map<string, number>();
  for (const image of store?.images ?? []) {
    if (image.assetValuationAssetIds?.length) {
      image.assetValuationAssetIds.forEach((id) => out.set(id, (out.get(id) ?? 0) + 1));
      continue;
    }
    const m = /^avr-(.+)-(market|cost)-\d+-[a-z0-9]+$/.exec(image.id);
    if (m) out.set(m[1]!, (out.get(m[1]!) ?? 0) + 1);
  }
  return out;
}

/** آخر ما عُرف من الأصول التي لها صور في التقرير (لكل مشروع) — لا نسأل الخادم مع كل حفظ. */
const knownAssets = new Map<string, { ids: Set<string>; at: number }>();
const KNOWN_TTL_MS = 60_000;
function remember(projectId: string, store: MvValuationAccountingStore) {
  knownAssets.set(projectId, { ids: new Set(assetReportImageCounts(store).keys()), at: Date.now() });
}

export async function loadAccountingStore(projectId: string): Promise<MvValuationAccountingStore> {
  const snapshot = await fetchAttachmentSnapshot(projectId);
  const store =
    parseValuationAccountingStoreFromApi(snapshot.valuationAccountingWorkspace) ?? emptyValuationAccountingStore();
  remember(projectId, store);
  return store;
}

/**
 * صورة حسابات القيمة للأصل المكتمل فقط: عند حفظ أصل «غير مكتمل» تُزال صوره من التقرير إن وُجدت.
 * يرجع ‎true‎ إن أُزيلت صور.
 */
export async function removeReportImagesOfIncompleteAsset(
  projectId: string,
  assetId: string,
  sourceLabel: string,
): Promise<boolean> {
  const known = knownAssets.get(projectId);
  if (!known || Date.now() - known.at > KNOWN_TTL_MS) await loadAccountingStore(projectId);
  if (!knownAssets.get(projectId)?.ids.has(assetId)) return false;
  await publishAssetReportImages({
    projectId,
    files: [],
    replaceAssetIds: [assetId],
    labels: { source: sourceLabel, method: () => "", page: () => "" },
  });
  return true;
}

const safeName = (text: string) =>
  text.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "asset";

/**
 * يستبدل صور الأصول المذكورة (‎replaceAssetIds‎) بالصور الجديدة، ثم يحفظ.
 * بدون ‎files‎ = إزالة صور هذه الأصول من التقرير فقط.
 */
export async function publishAssetReportImages({
  projectId,
  files,
  replaceAssetIds,
  labels,
  onProgress,
  replaceAllAssetReportImages = false,
}: {
  projectId: string;
  files: AssetReportImageFile[];
  replaceAssetIds: string[];
  labels: { source: string; method: (m: AssetReportMethod) => string; page: (i: number, n: number) => string };
  onProgress?: (done: number, total: number) => void;
  /** يُستخدم عند إنشاء الملخص وصور التفاصيل المجمّعة لمنع بقاء صور مولّدة قديمة بجانبها. */
  replaceAllAssetReportImages?: boolean;
}): Promise<MvValuationAccountingStore> {
  const stamp = Date.now().toString(36);
  const uploaded: MvValuationAccountingImage[] = [];
  let done = 0;
  onProgress?.(0, files.length);
  // رفع متوازٍ محدود (3 في نفس الوقت) مع الحفاظ على الترتيب
  const queue = files.map((file, order) => ({ file, order }));
  const results: Array<MvValuationAccountingImage | null> = new Array(files.length).fill(null);
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const { file, order } = item;
      const approachId = file.approachId ?? file.method;
      const name = `${safeName(file.displayName || file.assetName)}-${file.kind || file.method}${file.count > 1 ? `-${file.index}` : ""}.png`;
      const fileId = await uploadProjectFileAndReturnId(projectId, new File([file.blob], name, { type: "image/png" }), {
        valuationAccounting: true,
      });
      results[order] = {
        id: file.assetIds?.length
          ? `avrg-${file.kind || "assets"}-${file.index}-${stamp}`
          : `${imagePrefix(file.assetId)}${file.method}-${file.index}-${stamp}`,
        approachId,
        sourceId: `${ASSET_REPORT_SOURCE_PREFIX}${approachId}`,
        sourceKind: "image",
        sourceFileName: labels.source,
        name: file.displayName || `${file.assetName} — ${labels.method(file.method)}${file.count > 1 ? ` (${labels.page(file.index, file.count)})` : ""}`,
        fileId,
        createdAt: new Date().toISOString(),
        displayWidthPercent: 100,
        displayMaxHeightPx: 2400,
        qualityScale: 3,
        preferredOrientation: file.orientation,
        assetValuationAssetIds: file.assetIds?.length ? [...new Set(file.assetIds)] : [file.assetId],
        assetValuationKind: file.kind || "asset",
        includeInReport: true,
        autoGenerated: true,
        autoPageIndex: file.index,
        autoPageCount: file.count,
      };
      done += 1;
      onProgress?.(done, files.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  uploaded.push(...results.filter((r): r is MvValuationAccountingImage => r != null));

  const current = await loadAccountingStore(projectId);
  const known = attachmentKnownIds(current);
  const replace = new Set(replaceAssetIds);
  const isGenerated = (image: MvValuationAccountingImage) =>
    isAssetReportSourceId(image.sourceId) || image.id.startsWith("avr-") || image.id.startsWith("avrg-");
  const ownersOf = (image: MvValuationAccountingImage) => {
    if (image.assetValuationAssetIds?.length) return image.assetValuationAssetIds;
    const owner = replaceAssetIds.find((id) => image.id.startsWith(imagePrefix(id)));
    return owner ? [owner] : [];
  };
  const shouldReplace = (image: MvValuationAccountingImage) =>
    replaceAllAssetReportImages ? isGenerated(image) : ownersOf(image).some((id) => replace.has(id));
  // إزالة فقط ولا صور لهذه الأصول: لا حاجة للحفظ
  if (!uploaded.length && !current.images.some(shouldReplace)) return current;

  // الصور الجديدة تأخذ مكان صور الأصل القديمة في الترتيب؛ أصل بلا صور سابقة يُضاف في النهاية
  const byAsset = new Map<string, MvValuationAccountingImage[]>();
  for (const image of uploaded) {
    const owner = image.assetValuationAssetIds?.[0] ?? replaceAssetIds.find((id) => image.id.startsWith(imagePrefix(id)));
    if (!owner) continue;
    byAsset.set(owner, [...(byAsset.get(owner) ?? []), image]);
  }
  const images: MvValuationAccountingImage[] = [];
  const placed = new Set<string>();
  for (const image of current.images) {
    const owners = ownersOf(image);
    const owner = owners[0] ?? null;
    if (!shouldReplace(image)) {
      images.push(image);
      continue;
    }
    if (owner && !placed.has(owner)) {
      placed.add(owner);
      images.push(...(byAsset.get(owner) ?? []));
    }
  }
  for (const id of replaceAssetIds) {
    if (!placed.has(id)) images.push(...(byAsset.get(id) ?? []));
  }

  // مصدر لكل أسلوب في «إجراءات التقييم» يجمع صوره (يُحذف إن لم تبقَ له صور)
  const sources: MvValuationAccountingSourceFile[] = current.sources.filter(
    (s) => !isAssetReportSourceId(s.id) || images.some((im) => im.sourceId === s.id),
  );
  for (const method of ["market", "cost", "comparisons"] as const) {
    const id = `${ASSET_REPORT_SOURCE_PREFIX}${method}`;
    if (!images.some((im) => im.sourceId === id) || sources.some((s) => s.id === id)) continue;
    sources.push({
      id,
      approachId: method,
      kind: "image",
      name: labels.source,
      originalName: labels.source,
      mimeType: "image/png",
      sizeBytes: 0,
      createdAt: new Date().toISOString(),
    });
  }

  const next: MvValuationAccountingStore = {
    ...current,
    version: 1,
    sources,
    images,
    updatedAt: new Date().toISOString(),
  };
  const response = await fetch(`/api/mv/projects/${encodeURIComponent(projectId)}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      valuationAccountingWorkspace: valuationAccountingStoreForApi(next),
      attachmentKnownIds: { valuationAccountingWorkspace: known },
    }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    let message = "";
    try {
      const parsed = JSON.parse(text) as { message?: unknown };
      message = Array.isArray(parsed.message) ? parsed.message.join("، ") : String(parsed.message ?? "");
    } catch {
      message = text.slice(0, 200);
    }
    throw new Error(message || `HTTP ${response.status}`);
  }
  let saved = next;
  try {
    const data = (await response.json()) as { project?: { valuationAccountingWorkspace?: unknown } };
    saved = parseValuationAccountingStoreFromApi(data.project?.valuationAccountingWorkspace) ?? next;
  } catch {
    /* 200 = تم الحفظ */
  }
  writeValuationAccountingStore(projectId, saved);
  remember(projectId, saved);
  return saved;
}
