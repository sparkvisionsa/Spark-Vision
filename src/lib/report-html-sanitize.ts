import DOMPurify from "dompurify";

/**
 * تنظيف النص المنسّق في التقرير قبل عرضه أو لصقه، بنفس قواعد الخادم
 * (‎SparkVision-Backend/src/machine-valuation/report-html-sanitize.ts‎): إعدادات ‎DOMPurify‎ الافتراضية،
 * فيبقى التنسيق (عريض، مائل، قوائم، جداول، ألوان، محاذاة، صور) ويُحذف السكربت ومعالجات الأحداث
 * وروابط ‎javascript:‎. في الخادم (‎SSR‎) يُعاد النص كما هو: لا يُكتب ‎innerHTML‎ هناك.
 */
export function sanitizeReportHtml(html: string): string {
  if (!html || typeof window === "undefined" || !DOMPurify.isSupported) return html;
  return DOMPurify.sanitize(html);
}
