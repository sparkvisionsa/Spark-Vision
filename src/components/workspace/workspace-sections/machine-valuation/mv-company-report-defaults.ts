import { invalidateMvApiCache, mvFetchJson } from "./mv-api-client";

/**
 * «/api/company/report-defaults» (إعدادات تقرير الشركة: النصوص، القوالب، المعدّون وتواقيعهم — قد يتجاوز ‎1‎ م.ب).
 * يُحمَّل كاملًا في شاشات التقرير وبيانات التقرير فقط، بطلب واحد مشترك بينها، ومع ‎ETag‎: إعادة الجلب ترد ‎304‎
 * بلا جسم إن لم يتغير شيء. لوحة المشاريع تحتاج أسماء «أنواع المشاريع» فقط فتطلب ‎fields=reportDataModels‎.
 */
export const MV_REPORT_DEFAULTS_CACHE_KEY = "machine-valuation:report-preparers";
export const MV_REPORT_DATA_MODELS_CACHE_KEY = "machine-valuation:report-data-models";

const SHARED_OPTIONS = {
  cacheTtlMs: 30_000,
  // لا عرض لنسخة قديمة بعد انتهاء الثلاثين ثانية (قوالب وتواقيع قديمة إن انقطع الاتصال اللحظي)
  staleTtlMs: 0,
  retries: 1,
  timeoutMs: 30_000,
  trackLoading: false,
  etag: true,
} as const;

export function loadMvCompanyReportDefaults<T>(options: { forceRefresh?: boolean; signal?: AbortSignal } = {}) {
  return mvFetchJson<T>(
    "/api/company/report-defaults",
    options.signal ? { signal: options.signal } : {},
    { ...SHARED_OPTIONS, cacheKey: MV_REPORT_DEFAULTS_CACHE_KEY, forceRefresh: options.forceRefresh },
  );
}

/** بعد حفظ إعدادات تقرير الشركة: الطلب التالي يجلبها من الخادم. */
export function invalidateMvCompanyReportDefaults() {
  invalidateMvApiCache(MV_REPORT_DEFAULTS_CACHE_KEY);
  invalidateMvApiCache(MV_REPORT_DATA_MODELS_CACHE_KEY);
}

/** نماذج بيانات التقرير فقط (لوحة المشاريع). */
export function loadMvReportDataModelsOnly<T>() {
  return mvFetchJson<T>(
    "/api/company/report-defaults?fields=reportDataModels",
    {},
    { ...SHARED_OPTIONS, cacheKey: MV_REPORT_DATA_MODELS_CACHE_KEY },
  );
}
