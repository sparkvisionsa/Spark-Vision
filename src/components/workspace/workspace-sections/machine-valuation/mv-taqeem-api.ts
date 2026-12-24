import { downloadBlob } from "@/lib/download-media";
import { MvApiError, mvFetch, mvFetchJson } from "./mv-api-client";
import { invalidateMvCachesForChange } from "./mv-realtime";
import type { MvTaqeemStatus } from "./mv-taqeem-status";

/**
 * تكامل «قيمة» في الواجهة. المطابقة والحساب وفحص الجاهزية كلها في الباك اند
 * (‎SparkVision-Backend/docs/taqeem-integration.md‎): هنا أنواع الرد واستدعاء المسارات فقط.
 */

/**
 * نقص الأصل يصل في رد الشاشة دون ‎message‎ و‎params‎: نصه من رمزه، ورقم الأصل واسمه من صفه.
 * بقية النواقص تصل كاملة.
 */
export interface MvTaqeemIssue {
  code: string;
  level: "blocker" | "warning";
  stage: 1 | 2 | 4;
  assetId?: string;
  field: string;
  message?: string;
  params?: Record<string, string | number>;
}

export interface MvTaqeemAssetRow {
  assetId: string;
  no: number;
  name: string | null;
  sector: string | null;
  partialDescription: string | null;
  siteScope: string | null;
  manufacturer: string | null;
  model: string | null;
  year: number | null;
  origin: string | null;
  location: string | null;
  condition: string | null;
  approach: string | null;
  method: string | null;
  unitValue: number | null;
  quantity: number;
  value: number | null;
  weight: number;
  finalOpinion: number | null;
}

export interface MvTaqeemAssetDetails {
  assetId: string;
  subProjectId: string;
  excluded: boolean;
  excludeReason: string | null;
  sector: string | null;
  siteScope: string | null;
  /**
   * نوع أصل مقارب من بيانات الأصل (نوعه المكتوب، اسمه، نوع التقييم، وصفه). يُحسب حتى مع وجود نوع افتراضي
   * للمشروع ليُعرض اقتراحًا، ولا يُرفع إلا إن لم يوجد نوع للأصل ولا للمشروع. ‎from‎: الكلمة التي بُني عليها.
   */
  sectorGuess: { value: string; source: string; from: string } | null;
  /** مصدر النوع الذي سيُرفع فعلًا: الأصل، ثم النوع الافتراضي للمشروع، ثم المقارب. */
  sectorSource: "asset" | "project" | "guess" | null;
  /** حالة «قيمة» المقاربة لحالة الأصل التي لا مقابل حرفيًا لها. لا تُحفظ في الأصل. */
  conditionGuess: { value: string; from: string } | null;
  brandUnavailable: boolean;
  modelUnavailable: boolean;
  isPresent: boolean | null;
  done: boolean;
  spark: {
    name: string;
    description: string;
    brand: string;
    model: string;
    year: string;
    origin: string;
    location: string;
    condition: string;
    quantity: number;
  };
}

export interface MvTaqeemParticipantSetting {
  memberId: string;
  roles: string[];
  percentage: number;
}

export interface MvTaqeemTeamMember {
  memberId: string;
  name: string;
  membershipNo: string;
  jobTitle: string;
  isManager: boolean;
}

export interface MvTaqeemScreen {
  project: { id: string; referenceNumber: string | null; name: string };
  /** من الحزمة نفسها: ‎reportNumber‎ هو رقم التقرير الذي يُرفع إلى قيمة (‎taqeemReportNumber‎ في الخادم). */
  report?: { reportNumber: string | null };
  status: MvTaqeemStatus;
  contentHash: string;
  participants: Array<MvTaqeemParticipantSetting & { name: string | null; membershipNo: string | null }>;
  assets: MvTaqeemAssetRow[];
  totals: { assetCount: number; sum: number; finalValue: number | null };
  reportPdf: { available: boolean; name: string | null; url: string | null };
  issues: MvTaqeemIssue[];
  submission: {
    status: string;
    taqeemReportId: string | null;
    contentHash: string;
    error: string | null;
    at: string;
  } | null;
  screen: {
    blockerCount: number;
    warningCount: number;
    eligible: boolean;
    reportFields: Array<{
      field: string;
      spark: string;
      taqeem: string | null;
      status: "ok" | "missing" | "unmapped" | "invalid";
    }>;
    settings: { defaultSector: string | null; defaultSiteScope: string | null };
    options: {
      sectors: string[];
      siteScopes: string[];
      conditions: string[];
      roles: string[];
      approvalRole: string;
    };
    team: MvTaqeemTeamMember[];
    participantsSaved: boolean;
    suggestedParticipants: MvTaqeemParticipantSetting[];
    assetDetails: MvTaqeemAssetDetails[];
    excludedAssets: MvTaqeemAssetRow[];
    reportDraft: boolean;
    reportPdf: { size: number; current: boolean; at: string; by: string | null } | null;
    ready: { current: boolean; at: string; by: string | null } | null;
  };
}

export type MvTaqeemAssetPatch = Partial<{
  sector: string | null;
  siteScope: string | null;
  brandUnavailable: boolean;
  modelUnavailable: boolean;
  excluded: boolean;
  excludeReason: string;
  name: string;
  description: string;
  manufacturer: string;
  model: string;
  year: string;
  origin: string;
  location: string;
  condition: string;
}>;

export type MvTaqeemSettingsPatch = Partial<{
  defaultSector: string | null;
  defaultSiteScope: string | null;
  participants: MvTaqeemParticipantSetting[];
  adoptAssetsTotal: { expectedTotal: number };
  reportDraft: boolean;
}>;

/** مشروع بآلاف الأصول يُعاد فحصه كاملًا مع كل حفظ. */
const TIMEOUT_MS = 90_000;
const UPLOAD_TIMEOUT_MS = 10 * 60_000;
/** جزء واحد (‎3‎ ميجا) من ملف PDF «قيمة». */
const UPLOAD_PART_TIMEOUT_MS = 2 * 60_000;

const base = (projectId: string) => `/api/mv/projects/${encodeURIComponent(projectId)}/taqeem`;

/** نواقص الأصول كما يرسلها الباك اند (‎compactAssetIssues‎): كل نوع مرة واحدة، ولكل أصل أرقام أنواعه. */
type CompactAssetIssues = {
  at: number;
  kinds: Array<Pick<MvTaqeemIssue, "code" | "level" | "stage" | "field">>;
  byAsset: Array<[string, number[]]>;
};
type RawTaqeemScreen = Omit<MvTaqeemScreen, "screen"> & {
  screen: MvTaqeemScreen["screen"] & { assetIssues?: CompactAssetIssues };
};

/** يعيد نواقص الأصول إلى ‎issues‎ بترتيب الحزمة. رد باك اند أقدم (نواقص كاملة) يمر كما هو. */
function expandScreen(raw: RawTaqeemScreen): MvTaqeemScreen {
  const { assetIssues, ...screen } = raw.screen;
  if (!assetIssues) return raw;
  const rows: MvTaqeemIssue[] = [];
  for (const [assetId, kinds] of assetIssues.byAsset) {
    for (const index of kinds) {
      const kind = assetIssues.kinds[index];
      if (kind) rows.push({ ...kind, assetId });
    }
  }
  const at = Math.min(Math.max(0, assetIssues.at), raw.issues.length);
  return { ...raw, issues: [...raw.issues.slice(0, at), ...rows, ...raw.issues.slice(at)], screen };
}

export async function fetchTaqeemScreen(projectId: string, signal?: AbortSignal): Promise<MvTaqeemScreen> {
  return expandScreen(await mvFetchJson<RawTaqeemScreen>(
    `${base(projectId)}?view=screen`, { cache: "no-store", signal }, { timeoutMs: TIMEOUT_MS },
  ));
}

/**
 * طلب الشاشة يبدأ لحظة فتح النافذة، بالتوازي مع تحميل كود الشاشة، ويستهلكه أول تحميل لها.
 * يُحذف عند إغلاق النافذة حتى لا يُعرض طلب قديم في فتح لاحق.
 */
const prefetched = new Map<string, Promise<MvTaqeemScreen>>();

export function prefetchTaqeemScreen(projectId: string) {
  if (prefetched.has(projectId)) return;
  const request = fetchTaqeemScreen(projectId);
  request.catch(() => undefined);
  prefetched.set(projectId, request);
}

/** يبقى الطلب نفسه لإعادة التركيب في وضع التطوير (‎StrictMode‎) حتى يُغلق. */
export const prefetchedTaqeemScreen = (projectId: string) => prefetched.get(projectId);

export function dropPrefetchedTaqeemScreen(projectId: string) {
  prefetched.delete(projectId);
}

/**
 * آخر شاشة عُرضت لكل مشروع (في هذا التبويب): تظهر فورًا عند إعادة الفتح ثم تُستبدل بالحديثة.
 * مشروعان فقط، لأن شاشة مشروع بآلاف الأصول كبيرة في الذاكرة.
 */
const SCREEN_CACHE_LIMIT = 2;
const SCREEN_CACHE_MAX_AGE_MS = 30 * 60_000;
const lastScreens = new Map<string, { data: MvTaqeemScreen; at: number }>();

export function rememberTaqeemScreen(projectId: string, data: MvTaqeemScreen) {
  lastScreens.delete(projectId);
  lastScreens.set(projectId, { data, at: Date.now() });
  while (lastScreens.size > SCREEN_CACHE_LIMIT) lastScreens.delete(lastScreens.keys().next().value!);
}

export function cachedTaqeemScreen(projectId: string): MvTaqeemScreen | null {
  const entry = lastScreens.get(projectId);
  if (!entry) return null;
  if (Date.now() - entry.at > SCREEN_CACHE_MAX_AGE_MS) {
    lastScreens.delete(projectId);
    return null;
  }
  return entry.data;
}

/**
 * الحفظ من هنا يغيّر حقول المشروع والأصل نفسها: تُنسى النسخ المخزنة في هذا التبويب
 * حتى تفتح بقية الصفحات بالقيم الجديدة.
 */
export function forgetMvProjectCopies(projectId: string) {
  invalidateMvCachesForChange({
    resource: "mv", projectId, at: new Date().toISOString(), scopes: [], methods: [], self: false, actorIds: [],
  });
}

async function write(
  projectId: string,
  path: string,
  method: "PATCH" | "POST" | "DELETE",
  body?: unknown,
): Promise<MvTaqeemScreen> {
  const result = await mvFetchJson<RawTaqeemScreen>(
    `${base(projectId)}${path}`,
    {
      method,
      ...(body === undefined
        ? {}
        : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    },
    { timeoutMs: TIMEOUT_MS },
  );
  forgetMvProjectCopies(projectId);
  return expandScreen(result);
}

export const saveTaqeemSettings = (projectId: string, patch: MvTaqeemSettingsPatch) =>
  write(projectId, "", "PATCH", patch);

/** الرد يحمل صفوف الأصول المعدّلة فقط، وبقية الشاشة كاملة (انظر ‎mergeTaqeemAssets‎). */
export const saveTaqeemAssets = (projectId: string, assetIds: string[], set: MvTaqeemAssetPatch) =>
  write(projectId, "/assets", "PATCH", { assetIds, set });

export const markTaqeemReady = (projectId: string, contentHash: string) =>
  write(projectId, "/ready", "POST", { contentHash });

export const cancelTaqeemReady = (projectId: string) => write(projectId, "/ready", "DELETE");

/**
 * يعتمد ملف PDF كنسخة «قيمة».
 * ‎capturedAt‎: لحظة بدء إنتاج الملف من بيانات المشروع (أو آخر تعديل للملف المختار من الجهاز)؛
 * مطلوب، ويرفض السيرفر الملف إن تغيّرت البيانات بعدها.
 * يُرفع دائمًا على أجزاء (‎report-pdf/uploads‎، مثل ملفات الدعم): كل طلب أقل من حد ‎4.5‎ ميجا لمسار ‎/api‎ على Vercel.
 * إن فشل الرفع في المنتصف تُلغى الجلسة في الخادم، والخطأ يصل كما هو.
 */
export async function approveTaqeemReportPdf(
  projectId: string,
  file: Blob,
  fileName: string,
  capturedAt: number,
): Promise<MvTaqeemScreen> {
  const uploads = `${base(projectId)}/report-pdf/uploads`;
  let uploadId = "";
  try {
    const started = await mvFetchJson<{ uploadId: string; chunkSize: number }>(
      uploads,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: fileName, size: file.size }) },
      { timeoutMs: TIMEOUT_MS },
    );
    uploadId = started.uploadId;
    const url = `${uploads}/${encodeURIComponent(uploadId)}`;
    const partSize = Math.max(1, Math.floor(started.chunkSize));
    let offset = 0;
    while (offset < file.size) {
      const part = file.slice(offset, Math.min(offset + partSize, file.size));
      const saved = await mvFetchJson<{ offset: number }>(
        url,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-Upload-Offset": String(offset),
            "X-Upload-Length": String(part.size),
          },
          body: part,
        },
        { timeoutMs: UPLOAD_PART_TIMEOUT_MS },
      );
      // رد غير متوقع من الخادم: رسالة الفشل المعتادة للزر (نص فارغ ← ‎mvErrorMessage‎ يعرض رسالته)
      if (saved.offset !== offset + part.size) throw new MvApiError("", { kind: "unknown" });
      offset = saved.offset;
    }
    // عمر الملف لحظة طلب الاعتماد، كما في الرفع بطلب واحد
    const result = await mvFetchJson<RawTaqeemScreen>(
      `${url}/complete`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ageMs: String(Math.max(0, Math.round(Date.now() - capturedAt))) }),
      },
      { timeoutMs: UPLOAD_TIMEOUT_MS },
    );
    uploadId = "";
    forgetMvProjectCopies(projectId);
    return expandScreen(result);
  } catch (error) {
    if (uploadId) {
      void mvFetch(`${uploads}/${encodeURIComponent(uploadId)}`, { method: "DELETE", keepalive: true }).catch(() => undefined);
    }
    throw error;
  }
}

function fileNameOf(response: Response, fallback: string): string {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(response.headers.get("content-disposition") ?? "")?.[1];
  if (!encoded) return fallback;
  try {
    return decodeURIComponent(encoded);
  } catch {
    return fallback;
  }
}

async function download(url: string, fallbackName: string) {
  const response = await mvFetch(url, {}, { timeoutMs: UPLOAD_TIMEOUT_MS });
  downloadBlob(await response.blob(), fileNameOf(response, fallbackName));
}

export const downloadTaqeemExcel = (projectId: string, type: "assets" | "full") =>
  download(`${base(projectId)}/excel?type=${type}`, `qima-${type}.xlsx`);

export const downloadTaqeemReportPdf = (projectId: string) =>
  download(`${base(projectId)}/report-pdf`, "report.pdf");

/** يدمج صفوف الأصول المعدّلة في الشاشة الحالية؛ كل ما عداها يأتي كاملًا في الرد. */
export function mergeTaqeemAssets(current: MvTaqeemScreen, update: MvTaqeemScreen): MvTaqeemScreen {
  const rows = new Map(update.assets.map((row) => [row.assetId, row]));
  const excluded = new Map(update.screen.excludedAssets.map((row) => [row.assetId, row]));
  const details = new Map(update.screen.assetDetails.map((row) => [row.assetId, row]));
  return {
    ...update,
    assets: current.assets.map((row) => rows.get(row.assetId) ?? row),
    screen: {
      ...update.screen,
      excludedAssets: current.screen.excludedAssets.map((row) => excluded.get(row.assetId) ?? row),
      assetDetails: current.screen.assetDetails.map((row) => details.get(row.assetId) ?? row),
    },
  };
}

/** تغيير الاسم أو الاستبعاد يعيد ترتيب الصفوف وترقيمها، فلا يكفي معه دمج الصف. */
export const taqeemPatchReorders = (set: MvTaqeemAssetPatch) => "name" in set || "excluded" in set;
