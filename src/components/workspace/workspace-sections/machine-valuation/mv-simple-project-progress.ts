import type { MvProjectReportData } from "./types";

export type MvSimpleReportStepId =
  | "report-data"
  | "asset-images"
  | "asset-valuation"
  /** خطوة «القيمة» القديمة — صارت «حسابات القيمة» داخل المرفقات. */
  | "valuation-accounting"
  | "report-files"
  | "final-report";

export const MV_SIMPLE_REPORT_STEP_COUNT = 5;

/** حقول «بيانات التقرير» الأساسية — يجب اكتمالها لاعتبار الخطوة منتهية (✓). */
const SIMPLE_REPORT_DATA_REQUIRED_FIELDS = [
  "valuationMethod",
  "valuationPurpose",
  "valuePremise",
  "valuationBasis",
  "reportTitle",
  "reportIssueDate",
  "inspectionDate",
  "valuationDate",
  "inspectionLocation",
  "clientName",
] as const satisfies readonly (keyof MvProjectReportData)[];

function isReportFieldFilled(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string") return value.trim().length > 0;
  return true;
}

export function hasMeaningfulSimpleReportData(
  data: MvProjectReportData | undefined | null,
): boolean {
  if (!data) return false;
  return Boolean(
    data.valuationMethod ||
      data.reportReference ||
      data.reportTitle ||
      data.valuationPurpose ||
      data.valuePremise ||
      data.valuationBasis ||
      data.reportIssueDate ||
      data.agreementDate ||
      data.inspectionDate ||
      data.valuationDate ||
      data.clientName ||
      data.clientEmail ||
      data.clientPhone ||
      data.clientLegalType ||
      data.clientActivity ||
      data.clientRepresentativeName ||
      data.intendedUsers ||
      data.intendedUse ||
      data.inspectionLocation ||
      data.inspectionMapUrl ||
      data.finalValue != null,
  );
}

/** بيانات التقرير: الحقول الأساسية مكتملة. */
export function isSimpleReportDataStepComplete(
  data: MvProjectReportData | undefined | null,
): boolean {
  if (!data) return false;
  return SIMPLE_REPORT_DATA_REQUIRED_FIELDS.every((key) => isReportFieldFilled(data[key]));
}

/** صور الأصول: توجد صور في مجلدات/أصول المشروع. */
export function isAssetImagesStepComplete(assetImageCount: number): boolean {
  return assetImageCount > 0;
}

/** تقييم الأصول: كل أصول المشروع محدّدة «التقييم مكتمل». */
export function isAssetValuationStepComplete(assetCount: number, valuedAssetCount: number): boolean {
  return assetCount > 0 && valuedAssetCount >= assetCount;
}

/** يعدّ أصول المشروع وما اكتمل تقييمه منها في صفحة «تقييم الأصول». */
export function countAssetValuationProgress(
  picAssets: Array<{ valuation?: Record<string, unknown> | null } | null | undefined>,
): { assetCount: number; valuedAssetCount: number } {
  let assetCount = 0;
  let valuedAssetCount = 0;
  for (const pic of picAssets) {
    if (!pic) continue;
    assetCount += 1;
    const x = (pic.valuation as { x?: { val?: { done?: unknown } } } | null | undefined)?.x;
    if (x?.val?.done === true) valuedAssetCount += 1;
  }
  return { assetCount, valuedAssetCount };
}

/** حسابات القيمة (ضمن المرفقات): صورة حسابات قيمة واحدة على الأقل. */
export function isValuationActionsStepComplete(valuationAccountImageCount: number): boolean {
  return valuationAccountImageCount > 0;
}

/** ملفات العميل: صورة مستند واحدة على الأقل. */
export function isClientFilesStepComplete(clientDocumentImageCount: number): boolean {
  return clientDocumentImageCount > 0;
}

/** التقرير النهائي: زيارة الخطوة مع بيانات مكتملة، أو قيمة نهائية محفوظة. */
export function isFinalReportStepComplete(
  data: MvProjectReportData | undefined | null,
  options?: { visitedFinalReport?: boolean },
): boolean {
  if (data?.finalValue != null && Number.isFinite(Number(data.finalValue))) return true;
  if (isReportFieldFilled(data?.reportTemplateId)) return true;
  if (options?.visitedFinalReport && isSimpleReportDataStepComplete(data)) return true;
  return false;
}

/** @deprecated استخدم isFinalReportStepComplete */
export const isReportPreviewStepComplete = isFinalReportStepComplete;

export type MvSimpleStepCompletionInput = {
  reportData?: MvProjectReportData | null;
  assetImageCount?: number;
  valuationAccountImageCount?: number;
  clientDocumentImageCount?: number;
  sceCertificateImageCount?: number;
  /** عدد أصول المشروع وعدد ما اكتمل تقييمه في «تقييم الأصول». */
  assetCount?: number;
  valuedAssetCount?: number;
  visitedFinalReport?: boolean;
  /** توافق مع الاستدعاءات القديمة */
  visitedReportPreview?: boolean;
};

export function computeCompletedSimpleReportSteps(
  input: MvSimpleStepCompletionInput,
): MvSimpleReportStepId[] {
  const done: MvSimpleReportStepId[] = [];

  if (isSimpleReportDataStepComplete(input.reportData)) {
    done.push("report-data");
  }
  if (isAssetImagesStepComplete(input.assetImageCount ?? 0)) {
    done.push("asset-images");
  }
  if (isAssetValuationStepComplete(input.assetCount ?? 0, input.valuedAssetCount ?? 0)) {
    done.push("asset-valuation");
  }
  if (
    isClientFilesStepComplete(input.clientDocumentImageCount ?? 0) ||
    isClientFilesStepComplete(input.sceCertificateImageCount ?? 0) ||
    isValuationActionsStepComplete(input.valuationAccountImageCount ?? 0)
  ) {
    done.push("report-files");
  }
  if (
    isFinalReportStepComplete(input.reportData, {
      visitedFinalReport: input.visitedFinalReport ?? input.visitedReportPreview,
    })
  ) {
    done.push("final-report");
  }

  return done;
}

export function computeSimpleProjectProgressPct(input: MvSimpleStepCompletionInput): number {
  const completed = computeCompletedSimpleReportSteps(input).length;
  return Math.round((completed / MV_SIMPLE_REPORT_STEP_COUNT) * 100);
}

export function projectProgressPctFromProject(project: {
  progressPct?: number;
  reportData?: MvProjectReportData | null;
  assetImageCount?: number;
  picAssetCount?: number;
  valuedAssetCount?: number;
  valuationAccountImageCount?: number;
  clientDocumentImageCount?: number;
  sceCertificateImageCount?: number;
  valuationAccountingWorkspace?: { images?: unknown[] } | null;
  clientDocumentsWorkspace?: { images?: unknown[] } | null;
  sceCertificateWorkspace?: { images?: unknown[] } | null;
}): number {
  if (typeof project.progressPct === "number" && Number.isFinite(project.progressPct)) {
    return Math.max(0, Math.min(100, Math.round(project.progressPct)));
  }

  const valuationAccountImageCount =
    project.valuationAccountImageCount ??
    (Array.isArray(project.valuationAccountingWorkspace?.images)
      ? project.valuationAccountingWorkspace.images.length
      : 0);
  const clientDocumentImageCount =
    project.clientDocumentImageCount ??
    (Array.isArray(project.clientDocumentsWorkspace?.images)
      ? project.clientDocumentsWorkspace.images.length
      : 0);
  const sceCertificateImageCount =
    project.sceCertificateImageCount ??
    (Array.isArray(project.sceCertificateWorkspace?.images)
      ? project.sceCertificateWorkspace.images.length
      : 0);

  return computeSimpleProjectProgressPct({
    reportData: project.reportData,
    assetImageCount: project.assetImageCount,
    assetCount: project.picAssetCount,
    valuedAssetCount: project.valuedAssetCount,
    valuationAccountImageCount,
    clientDocumentImageCount,
    sceCertificateImageCount,
  });
}

/** عدد مجلدات الأصول داخل «صور الأصول» (pic assets). */
export function projectAssetFolderCount(project: {
  picAssetCount?: number;
}): number {
  const count = project.picAssetCount ?? 0;
  return Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0;
}
