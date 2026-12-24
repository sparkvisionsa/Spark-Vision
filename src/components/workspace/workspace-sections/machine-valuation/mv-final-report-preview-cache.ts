/**
 * Session cache for Word / PowerPoint PDF previews.
 * Survives in-app navigation without reconverting the same template.
 */

export type FinalReportPreviewFormat = "word" | "pptx";

export type CachedFinalReportPreview = {
  source: FinalReportPreviewFormat;
  blob: Blob;
  stamp: string;
  /** لحظة بدء إنتاج الملف. النسخ المخزنة قبل إضافته لا تُعتمد لـ«قيمة». */
  capturedAt?: number;
};

const memory = new Map<string, CachedFinalReportPreview>();
/** آخر مسح (خروج أو تغيّر المستخدم): معاينة بدأ إنتاجها قبله لا تُكتب بعده. */
let clearedAt = 0;
const DB_NAME = "spark-vision-final-report-preview";
const STORE = "pdfs";

/** المفتاح يتضمن المستخدم: معاينة مستخدم لا تُقرأ لمستخدم آخر على نفس المتصفح. */
export function finalReportPreviewCacheKey(
  projectId: string,
  format: FinalReportPreviewFormat,
  userId: string | null | undefined,
): string {
  return `${userId || "anonymous"}:${projectId}:${format}`;
}

/** يمسح كل المعاينات المحفوظة (الذاكرة وIndexedDB). يُستدعى عند تسجيل الخروج أو انتهاء الجلسة. */
export function clearFinalReportPreviewCache(): void {
  clearedAt = Date.now();
  memory.clear();
  if (typeof indexedDB === "undefined") return;
  try {
    indexedDB.deleteDatabase(DB_NAME);
  } catch {
    /* ignore */
  }
}

/** ‎FNV-1a‎ (‎32‎ بت): بصمة قصيرة ثابتة لنص، تكفي لمعرفة أن ربط المتغيرات تغيّر. */
function hashText(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * بصمة قالب الشركة في مفتاح المعاينة: ملف آخر (‎gridFsFileId‎ / ‎uploadedAt‎) أو ربط متغيرات آخر
 * يعني معاينة جديدة بدل إعادة ملف أُنشئ من القالب السابق.
 */
export function finalReportTemplateFingerprint(template: unknown): string {
  if (!template || typeof template !== "object" || Array.isArray(template)) return "";
  const row = template as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  return [
    text(row.gridFsFileId),
    text(row.uploadedAt),
    hashText(JSON.stringify([row.variableMappings ?? [], row.excludedVariableNames ?? []])),
  ].join(":");
}

export function finalReportPreviewStamp(input: {
  templateId: string;
  /** ‎finalReportTemplateFingerprint‎ للقالب المختار. */
  templateFingerprint?: string | null;
  updatedAt?: string | null;
  assetImagesPerRow?: number;
  clientImagesPerRow?: number;
  /** Images and attachments the preview was built from: a preview of other images is never reused. */
  mediaStamp?: string | null;
}): string {
  return [
    input.templateId.trim(),
    String(input.templateFingerprint ?? "").trim(),
    String(input.updatedAt ?? "").trim(),
    String(input.assetImagesPerRow ?? ""),
    String(input.clientImagesPerRow ?? ""),
    String(input.mediaStamp ?? ""),
  ].join("|");
}

export function readFinalReportPreviewCache(
  key: string,
  stamp: string,
): CachedFinalReportPreview | null {
  const row = memory.get(key);
  if (!row || row.stamp !== stamp || row.blob.size < 32) return null;
  return row;
}

export function writeFinalReportPreviewCache(
  key: string,
  entry: CachedFinalReportPreview,
): void {
  // بلا مستخدم، أو بدأ إنتاجها قبل خروج/تغيّر المستخدم: لا تُحفظ
  if (key.startsWith("anonymous:")) return;
  if (entry.capturedAt == null || entry.capturedAt <= clearedAt) return;
  memory.set(key, entry);
  void persistPreview(key, entry);
}

export async function readFinalReportPreviewCacheAsync(
  key: string,
  stamp: string,
): Promise<CachedFinalReportPreview | null> {
  const memoryHit = readFinalReportPreviewCache(key, stamp);
  if (memoryHit) return memoryHit;
  const stored = await loadPreview(key);
  if (!stored || stored.stamp !== stamp || stored.blob.size < 32) return null;
  memory.set(key, stored);
  return stored;
}

function openPreviewDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) {
          request.result.createObjectStore(STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function persistPreview(key: string, entry: CachedFinalReportPreview): Promise<void> {
  const db = await openPreviewDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.objectStore(STORE).put(entry, key);
    });
  } catch {
    /* ignore quota */
  } finally {
    db.close();
  }
}

async function loadPreview(key: string): Promise<CachedFinalReportPreview | null> {
  const db = await openPreviewDb();
  if (!db) return null;
  try {
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(key);
      request.onsuccess = () => {
        const value = request.result as CachedFinalReportPreview | undefined;
        resolve(value && value.blob instanceof Blob ? value : null);
      };
      request.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}
