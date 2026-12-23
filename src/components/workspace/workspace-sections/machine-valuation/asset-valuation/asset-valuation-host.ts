import { enqueueUpload, getUploads, subscribeUploads, uploadOwner } from "@/lib/mv-background-uploads";
import { fetchPicAssetDetail } from "../mv-pic-asset-progressive-load";
import { mvPicAssetImagesRemovalPatch } from "../mv-pic-asset-panel";
import type { PicAsset, PicAssetImage, PicAssetVoiceNote } from "../types";
import type {
  AssetValuationDetail,
  AssetValuationHostAsset,
  AssetValuationPlateRead,
  AssetValuationVoice,
  AssetValuationVoiceTranscript,
} from "./asset-valuation-engine";
import type { AvTranslate } from "./asset-valuation-i18n";

/** مسار أصول جذر مجلد الصور (بلا مجلد). في الواجهة الإنجليزية يُعرض مترجمًا (`noFolder`). */
export const NO_FOLDER = "بدون مجلد";

/** ربط مسارات المجلدات ومعرّفات الأصول بما في تبويب الأصول. */
export interface AssetValuationRegistry {
  photosRootId: string | null;
  /** مسار المجلد ← معرّفه. */
  folderIds: Map<string, string>;
  /** معرّف الأصل ← معرّف وثيقة الأصل ومجلده. */
  assets: Map<string, { picAssetId: string; parentId: string | null; name: string }>;
  /** صور كل أصل كما وصلت من الخادم (لبناء حمولات التحديد والحذف). */
  images: Map<string, Map<string, PicAssetImage>>;
}

export function createAssetValuationRegistry(): AssetValuationRegistry {
  return { photosRootId: null, folderIds: new Map(), assets: new Map(), images: new Map() };
}

const api = (projectId: string, rest = "") => `/api/mv/projects/${encodeURIComponent(projectId)}${rest}`;

const SERVER_UNREACHABLE = "تعذّر الاتصال بالخادم. حاول مرة أخرى بعد قليل.";
const REQUEST_TIMED_OUT = "انتهت مهلة الطلب. حاول مرة أخرى.";
/** مهلة طلبات المحرّك؛ قراءة اللوحة وتحويل الصوت (ذكاء اصطناعي) أطول. */
const ENGINE_REQUEST_TIMEOUT_MS = 60_000;
const ENGINE_AI_REQUEST_TIMEOUT_MS = 180_000;

export async function readResponseError(response: Response, tr: AvTranslate = (text) => text): Promise<string> {
  const text = await response.text().catch(() => "");
  // صفحة HTML (مثل صفحة خطأ 502 من البوابة): رسالة عامة، لا نعرض الـ HTML
  const contentType = response.headers.get("content-type") ?? "";
  if (/text\/html/i.test(contentType) || /^\s*</.test(text)) return tr(SERVER_UNREACHABLE);
  try {
    const parsed = JSON.parse(text) as { message?: unknown; error?: unknown };
    const message = Array.isArray(parsed.message) ? parsed.message.join("، ") : parsed.message ?? parsed.error;
    if (typeof message === "string" && message.trim()) return message.trim();
  } catch {
    /* plain-text error */
  }
  return text.trim().slice(0, 200) || `HTTP ${response.status}`;
}

/** مهلة الطلب إن كان المتصفح يدعم ‎AbortSignal.timeout‎ (المتصفحات الأقدم: بلا مهلة كما كان). */
function timeoutSignal(timeoutMs: number | null): AbortSignal | undefined {
  if (timeoutMs == null) return undefined;
  return typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(timeoutMs) : undefined;
}

async function requestJson<T = unknown>(
  url: string,
  init: RequestInit = {},
  tr: AvTranslate = (text) => text,
  timeoutMs: number | null = ENGINE_REQUEST_TIMEOUT_MS,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: "include",
      signal: timeoutSignal(timeoutMs),
      ...init,
      headers: init.body ? { "Content-Type": "application/json", ...(init.headers ?? {}) } : init.headers,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") throw new Error(tr(REQUEST_TIMED_OUT));
    throw error;
  }
  if (!response.ok) throw new Error(await readResponseError(response, tr));
  return (await response.json().catch(() => null)) as T;
}

function isVideo(image: PicAssetImage): boolean {
  if (!("url" in image) || !image.url) return false;
  if (image.mediaType?.toLowerCase() === "video") return true;
  if (image.mimeType?.toLowerCase().startsWith("video/")) return true;
  return /\.(mp4|webm|mov|m4v|ogv|mkv)(\?|#|$)/i.test(image.url);
}

export function picImageKey(image: PicAssetImage | null | undefined): string | null {
  if (!image) return null;
  if ("fileId" in image && image.fileId) return image.fileId;
  if ("url" in image && image.url) return image._id || image.url;
  return null;
}

function picImageSrc(projectId: string, image: PicAssetImage): string {
  if ("fileId" in image && image.fileId) return api(projectId, `/files/${encodeURIComponent(image.fileId)}/download`);
  return (image as { url: string }).url;
}

/** اسم ملف الصورة إن عُرف من رابطها؛ غير ذلك تُرقَّم حسب موضعها (image-N.jpg) كما في الصفحة الأصلية. */
function picImageName(image: PicAssetImage): string | undefined {
  if ("url" in image && image.url) {
    try {
      const last = decodeURIComponent(new URL(image.url, "https://x").pathname.split("/").pop() || "");
      if (last && /\.[a-z0-9]{2,5}$/i.test(last)) return last;
    } catch {
      /* ignore */
    }
  }
  return undefined;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

/** أقصى ضلع لنسخة صورة اللوحة المرسلة للقراءة (يطابق ما يرسله الخادم للنموذج). */
const PLATE_EDGE = 2048;

/**
 * نسخة JPEG مصغّرة من صورة اللوحة كما يعرضها المتصفح (غالبًا من ذاكرته فورًا)، فلا يحتاج الخادم لتنزيل
 * الأصل الكامل من التخزين. ‎null‎ إن لم تكن الصورة جاهزة بسرعة أو كانت من نطاق آخر — فيقرأها الخادم بنفسه.
 */
async function plateImageForRead(src: string | undefined): Promise<string | null> {
  if (!src || typeof window === "undefined" || typeof document === "undefined") return null;
  let url: URL;
  try {
    url = new URL(src, window.location.href);
  } catch {
    return null;
  }
  // صورة من نطاق آخر تجعل اللوحة «ملوّثة» فلا يمكن تصديرها
  if (url.origin !== window.location.origin) return null;
  const img = new Image();
  img.decoding = "async";
  img.src = url.href;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      img.decode(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), 2500);
      }),
    ]);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return null;
    const scale = Math.min(1, PLATE_EDGE / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob || blob.size < 1024) return null;
    return await blobToDataUrl(blob);
  } catch {
    // لم تجهز الصورة في الوقت المحدد: أوقف تنزيلها ودع الخادم يقرأ الأصل
    img.src = "";
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function voiceNoteSrc(projectId: string, note: PicAssetVoiceNote): AssetValuationVoice | null {
  if ("fileId" in note && note.fileId) {
    return { key: note.fileId, src: api(projectId, `/files/${encodeURIComponent(note.fileId)}/download`) };
  }
  if ("url" in note && note.url) return { key: note._id || note.url, src: note.url };
  return null;
}

/** يحوّل وثيقة الأصل إلى السجل الذي يحتاجه المحرّك. */
export function hostAssetFromPic(id: string, fallbackName: string, city: string, pic: PicAsset): AssetValuationHostAsset {
  const imageCount = pic.photoCount ?? pic.imageCount ?? (pic.images ?? []).filter((im) => !isVideo(im)).length;
  return {
    id,
    name: pic.name?.trim() || fallbackName,
    city,
    n: imageCount,
    sel: Math.min(imageCount, pic.reportImageCount ?? imageCount),
    desc: pic.writtenDescription ?? null,
    notes: pic.notes ?? null,
    qty: pic.quantity ?? null,
    cond: pic.condition ?? null,
    brand: pic.brand ?? null,
    model: pic.model ?? null,
    year: pic.manufactureYear ?? null,
    km: pic.kilometersDriven ?? null,
    loc: pic.newAssetLocation?.trim() || pic.asset_location?.trim() || null,
    assetType: typeof pic.assetType === "string" ? pic.assetType : null,
    voice: [],
    valuation: pic.valuation && typeof pic.valuation === "object" ? pic.valuation : null,
  };
}

/** عمليات الصفحة على أصول المشروع — نفس واجهات تبويب الأصول. */
export function createAssetValuationApi(options: {
  projectId: string;
  projectName: () => string;
  registry: () => AssetValuationRegistry;
  uploadUser: () => { id: string; companyId?: string | null } | null;
  /** ترجمة رسائل الأخطاء للواجهة الإنجليزية. */
  tr?: AvTranslate;
  /** اسم «بدون مجلد» كما يظهر في الصفحة (مترجم في الإنجليزية). */
  noFolder?: string;
}) {
  const { projectId } = options;
  const tr: AvTranslate = options.tr ?? ((text) => text);
  const call = <T = unknown>(url: string, init: RequestInit = {}, timeoutMs?: number | null) =>
    requestJson<T>(url, init, tr, timeoutMs);
  const isNoFolder = (folder: string) => folder === NO_FOLDER || folder === options.noFolder;
  const reg = options.registry;
  const subUrl = (id: string, rest = "") => api(projectId, `/subprojects/${encodeURIComponent(id)}${rest}`);

  const loadDetail = async (id: string): Promise<AssetValuationDetail> => {
    const detail = await fetchPicAssetDetail(projectId, id, { fresh: true });
    const pic = detail?.picAsset;
    if (!pic) throw new Error(tr("تعذّر تحميل بيانات الأصل."));
    const meta = reg().assets.get(id);
    if (meta) meta.picAssetId = pic._id;
    const byKey = new Map<string, PicAssetImage>();
    const images = (pic.images ?? [])
      .filter((image) => !isVideo(image))
      .map((image) => {
        const key = picImageKey(image);
        if (!key || byKey.has(key)) return null;
        byKey.set(key, image);
        return {
          key,
          src: picImageSrc(projectId, image),
          name: picImageName(image),
          report: (image as { includeInReport?: boolean }).includeInReport !== false,
        };
      })
      .filter((image): image is NonNullable<typeof image> => image != null);
    reg().images.set(id, byKey);
    return {
      images,
      mainKey: picImageKey(pic.mainImage ?? null),
      voice: (pic.voiceNotes ?? [])
        .map((note) => voiceNoteSrc(projectId, note))
        .filter((note): note is AssetValuationVoice => note != null),
    };
  };

  return {
    loadDetail,

    // بلا مهلة في المتصفح: طلب أُلغي محليًا قد يكمل على الخادم ويصل بعد الحفظ التالي في طابور الأصل
    // فيُحسب الاثنان على الأساس نفسه ويمسح القديمُ الجديد.
    saveAsset: (id: string, body: Record<string, unknown>) =>
      call(subUrl(id), { method: "PATCH", body: JSON.stringify(body) }, null),

    saveSettings: (settings: Record<string, unknown>) =>
      call(api(projectId), { method: "PATCH", body: JSON.stringify({ assetValuationSettings: settings }) }),

    saveSelection: async (id: string, changes: Array<{ key: string; include: boolean }>) => {
      const byKey = reg().images.get(id);
      const selections = changes
        .map(({ key, include }) => {
          const image = byKey?.get(key);
          if (!image) return null;
          if ("fileId" in image && image.fileId) return { fileId: image.fileId, includeInReport: include };
          const external = image as { url: string; _id?: string };
          return { url: external.url, ...(external._id ? { _id: external._id } : {}), includeInReport: include };
        })
        .filter(Boolean);
      if (!selections.length) return null;
      return call(subUrl(id), { method: "PATCH", body: JSON.stringify({ imageReportSelections: selections }) });
    },

    /** يحذف الصورة من الأصل (تنتقل إلى سلة المحذوفات) ثم ملفها المرتبط — كما في تبويب الأصول. */
    deleteImage: async (id: string, key: string) => {
      const detail = await fetchPicAssetDetail(projectId, id, { fresh: true });
      const current = detail?.picAsset?.images ?? [];
      const removed = current.find((image) => picImageKey(image) === key);
      if (!removed) return null;
      const remaining = current.filter((image) => image !== removed);
      await call(subUrl(id), { method: "PATCH", body: JSON.stringify(mvPicAssetImagesRemovalPatch(current, remaining)) });
      reg().images.get(id)?.delete(key);
      if ("fileId" in removed && removed.fileId) {
        await fetch(api(projectId, `/files/${encodeURIComponent(removed.fileId)}`), {
          method: "DELETE",
          credentials: "include",
          keepalive: true,
        }).catch(() => undefined);
      }
      return null;
    },

    /** يرفع الصور عبر طابور الرفع نفسه (يكمل حتى لو تنقّل المستخدم) ويُحلّ عند اكتماله. */
    uploadImages: async (id: string, files: File[]) => {
      const user = options.uploadUser();
      if (!user) throw new Error(tr("سجّل الدخول مرة أخرى لرفع الصور."));
      const registry = reg();
      let meta = registry.assets.get(id);
      if (!meta?.picAssetId) {
        await loadDetail(id);
        meta = registry.assets.get(id);
      }
      if (!meta?.picAssetId) throw new Error(tr("تعذّر تحديد الأصل."));
      const jobId = await enqueueUpload({
        owner: uploadOwner(user),
        projectId,
        parentId: meta.parentId || registry.photosRootId || "",
        label: `${options.projectName() || projectId} / ${meta.name}`,
        folders: [],
        items: files.map((file) => ({ file, name: file.name, path: `${meta!.name}/${file.name}`, assetId: meta!.picAssetId })),
      });
      await new Promise<void>((resolve, reject) => {
        let seen = false;
        const timer = setTimeout(() => finish(() => reject(new Error(tr("استغرق الرفع وقتًا طويلًا، ستظهر الصور عند اكتماله.")))), 15 * 60_000);
        const finish = (fn: () => void) => {
          clearTimeout(timer);
          unsubscribe();
          fn();
        };
        const check = () => {
          const job = getUploads().find((row) => row.id === jobId);
          if (!job) {
            if (seen) finish(resolve);
            return;
          }
          seen = true;
          if (job.state === "done") finish(resolve);
          else if (job.state === "error") finish(() => reject(new Error(job.error || tr("تعذّر رفع الصور."))));
        };
        const unsubscribe = subscribeUploads(check);
        check();
      });
      return null;
    },

    readPlate: async (id: string, key: string, src?: string) => {
      const image = await plateImageForRead(src);
      return call<AssetValuationPlateRead>(subUrl(id, "/nameplate-ocr"), {
        method: "POST",
        body: JSON.stringify(image ? { key, image } : { key }),
      }, ENGINE_AI_REQUEST_TIMEOUT_MS);
    },

    /** يحوّل ملاحظة صوتية إلى نص: المقطع المحفوظ بمفتاحه، والمقطع المحلي (‎blob:‎) بصوته نفسه. */
    transcribeVoice: async (id: string, clip: { key: string; src: string }) => {
      const body: Record<string, unknown> = { key: clip.key };
      if (/^(blob:|data:)/.test(clip.src)) {
        const blob = await fetch(clip.src).then((response) => response.blob());
        if (blob.size > 60 * 1024 * 1024) throw new Error(tr("المقطع الصوتي كبير جدًا للتحويل إلى نص."));
        body.audio = await blobToDataUrl(blob);
        if (blob.type) body.mimeType = blob.type;
      }
      return call<AssetValuationVoiceTranscript>(subUrl(id, "/voice-transcribe"), {
        method: "POST",
        body: JSON.stringify(body),
      }, ENGINE_AI_REQUEST_TIMEOUT_MS);
    },

    updateAsset: async (id: string, change: { name?: string; folder?: string }) => {
      const registry = reg();
      const body: Record<string, unknown> = {};
      if (change.name) body.name = change.name;
      if (change.folder !== undefined) {
        const target = isNoFolder(change.folder) ? registry.photosRootId : registry.folderIds.get(change.folder);
        if (!target) throw new Error(tr("المجلد غير موجود."));
        body.targetParentId = target;
      }
      if (!Object.keys(body).length) return null;
      const result = await call(subUrl(id), { method: "PATCH", body: JSON.stringify(body) });
      const meta = registry.assets.get(id);
      if (meta) {
        if (change.name) meta.name = change.name;
        if (body.targetParentId) meta.parentId = String(body.targetParentId);
      }
      return result;
    },

    deleteAsset: async (id: string) => {
      await call(subUrl(id), { method: "DELETE" });
      reg().assets.delete(id);
      return null;
    },

    createFolder: async (path: string) => {
      const registry = reg();
      if (!registry.photosRootId) throw new Error(tr("لا يوجد مجلد صور للمشروع بعد."));
      // بلا مهلة: إعادة المحاولة بعد مهلة قد تُنشئ المجلد مرتين
      const created = await call<{ _id: string }>(api(projectId, "/subprojects"), {
        method: "POST",
        body: JSON.stringify({ name: path, parent: registry.photosRootId, folderKind: "folder" }),
      }, null);
      registry.folderIds.set(path, created._id);
      return null;
    },

    createAsset: async (name: string, folder: string) => {
      const registry = reg();
      const parent = isNoFolder(folder) ? registry.photosRootId : registry.folderIds.get(folder) ?? null;
      if (!parent) throw new Error(tr("المجلد غير موجود."));
      // بلا مهلة: إعادة المحاولة بعد مهلة قد تُنشئ الأصل مرتين
      const created = await call<{ _id: string; name?: string; picAsset?: PicAsset | null }>(api(projectId, "/subprojects"), {
        method: "POST",
        body: JSON.stringify({ name, parent, folderKind: "asset" }),
      }, null);
      if (!created.picAsset) throw new Error(tr("تعذّر إنشاء الأصل."));
      registry.assets.set(created._id, { picAssetId: created.picAsset._id, parentId: parent, name });
      return hostAssetFromPic(created._id, name, folder, created.picAsset);
    },

    renameFolder: async (path: string, text: string) => {
      const registry = reg();
      const id = registry.folderIds.get(path);
      if (!id) throw new Error(tr("المجلد غير موجود."));
      const name = text.split(" / ").pop()!.trim();
      if (!name) throw new Error(tr("اكتب اسم المجلد."));
      await call(subUrl(id), { method: "PATCH", body: JSON.stringify({ name }) });
      const cut = path.lastIndexOf(" / ");
      const nextPath = (cut >= 0 ? path.slice(0, cut + 3) : "") + name;
      for (const [key, value] of Array.from(registry.folderIds.entries())) {
        if (key === path || key.startsWith(path + " / ")) {
          registry.folderIds.delete(key);
          registry.folderIds.set(nextPath + key.slice(path.length), value);
        }
      }
      return nextPath;
    },

    deleteFolder: async (path: string) => {
      const registry = reg();
      const id = registry.folderIds.get(path);
      if (!id) throw new Error(tr("المجلد غير موجود."));
      await call(subUrl(id), { method: "DELETE" });
      registry.folderIds.delete(path);
      return null;
    },
  };
}
