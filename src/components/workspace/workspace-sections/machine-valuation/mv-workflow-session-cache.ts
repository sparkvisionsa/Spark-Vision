/**
 * تخزين مؤقت في sessionStorage لبيانات مسار التقرير خلال الجلسة فقط.
 * يقلل إعادة الجلب من الخادم عند التنقل بين الخطوات دون الإبقاء على بيانات قديمة بين الجلسات.
 */

const CACHE_VER = 2;

export const MV_WORKFLOW_SESSION = {
  projectSummary: (projectId: string) => `sv:mv:wf:v${CACHE_VER}:summary:${projectId}`,
  assetImageFiles: (projectId: string) => `sv:mv:wf:v${CACHE_VER}:asset-files:${projectId}`,
  previewPhotoFolders: (projectId: string) => `sv:mv:wf:v${CACHE_VER}:preview-folders:${projectId}`,
  valuationReportWorkspace: (projectId: string) => `sv:mv:wf:v${CACHE_VER}:valuation-report:${projectId}`,
} as const;

export function readMvWorkflowSessionJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeMvWorkflowSessionJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  writeStorageOrForget(window.sessionStorage, key, () => JSON.stringify(value));
}

/**
 * يكتب في التخزين؛ لو فشلت الكتابة (امتلاء…) يحذف النسخة القديمة بنفس المفتاح
 * حتى لا تُقرأ لاحقًا على أنها الحالية. يرجّع ‎true‎ عند النجاح.
 */
export function writeStorageOrForget(storage: Storage, key: string, raw: string | (() => string)): boolean {
  try {
    storage.setItem(key, typeof raw === "function" ? raw() : raw);
    return true;
  } catch {
    try {
      storage.removeItem(key);
    } catch {
      /* ignore */
    }
    return false;
  }
}

export function clearMvWorkflowSessionKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}
