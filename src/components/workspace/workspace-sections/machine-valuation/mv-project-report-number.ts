import type { MvProject } from "./types";

function cleanReportNumberText(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).replace(/\u0000/g, "").replace(/\s+/g, " ").trim();
}

/**
 * رقم التقرير المعتمد للرفع: رقم التقرير في بيانات التقرير، ولو فاضي رقم المشروع.
 * نفس قاعدة ‎taqeemReportNumber‎ في الخادم (‎taqeem-package.ts‎)، أي نفس الرقم الذي يُرفع إلى «قيمة».
 * للعرض فقط؛ لا يُكتب في القاعدة.
 */
export function mvProjectReportNumber(
  project: Pick<MvProject, "referenceNumber" | "reportData">,
): string {
  return cleanReportNumberText(project.reportData?.reportReference) || cleanReportNumberText(project.referenceNumber);
}
