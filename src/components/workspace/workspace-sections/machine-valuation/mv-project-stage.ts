import type { MvProject, MvProjectStage, MvProjectWorkflowStatus } from "./types";
import { MV_DEFAULT_REPORT_DATA_MODEL_ID } from "./mv-report-data-models";
import { computeCompletedSimpleReportSteps } from "./mv-simple-project-progress";
import type { MvSimpleReportStepId } from "./mv-simple-project-progress";

/** مراحل المشروع بالترتيب مع لون كل مرحلة. */
export const MV_PROJECT_STAGES: ReadonlyArray<{ value: MvProjectStage; color: string }> = [
  { value: "new", color: "#0ea5e9" },
  { value: "inspection", color: "#8b5cf6" },
  { value: "audit", color: "#6366f1" },
  { value: "valuation", color: "#0d9488" },
  { value: "review", color: "#f59e0b" },
  { value: "client_approval", color: "#d97706" },
  { value: "final_report", color: "#10b981" },
  { value: "qima", color: "#0C447C" },
  { value: "client_received", color: "#15803d" },
];

const STAGE_VALUES = new Set<string>(MV_PROJECT_STAGES.map((stage) => stage.value));

export function isMvProjectStage(value: unknown): value is MvProjectStage {
  return typeof value === "string" && STAGE_VALUES.has(value);
}

export function mvStageColor(stage: MvProjectStage): string {
  return MV_PROJECT_STAGES.find((row) => row.value === stage)?.color ?? "#0ea5e9";
}

/** ألوان الحالات (للشارات وبطاقات «معلق/ملغي» في شريط المراحل). */
export const MV_WORKFLOW_STATUS_COLORS: Record<MvProjectWorkflowStatus, string> = {
  new: "#0284c7",
  in_progress: "#d97706",
  completed: "#15803d",
  on_hold: "#64748b",
  cancelled: "#e11d48",
};

/** ألوان أنواع المشاريع (نماذج بيانات التقرير) حسب ترتيبها. */
export const MV_PROJECT_TYPE_COLORS = [
  "#0C447C",
  "#7c3aed",
  "#0891b2",
  "#c2410c",
  "#be185d",
  "#4d7c0f",
  "#b45309",
  "#475569",
] as const;

export function mvProjectTypeColor(index: number): string {
  return MV_PROJECT_TYPE_COLORS[((index % MV_PROJECT_TYPE_COLORS.length) + MV_PROJECT_TYPE_COLORS.length) % MV_PROJECT_TYPE_COLORS.length]!;
}

/** تطبيع الحالة مع القيم القديمة: `review` ← قيد التنفيذ، `approved` ← مكتمل. */
export function normalizeMvWorkflowStatus(raw: string | undefined | null): MvProjectWorkflowStatus {
  if (
    raw === "new" ||
    raw === "in_progress" ||
    raw === "completed" ||
    raw === "on_hold" ||
    raw === "cancelled"
  ) {
    return raw;
  }
  if (raw === "review") return "in_progress";
  if (raw === "approved") return "completed";
  return "new";
}

/** المرحلة المحفوظة، أو مشتقة من الحالة للمشاريع القديمة. */
export function mvProjectStage(project: Pick<MvProject, "stage" | "workflowStatus">): MvProjectStage {
  if (isMvProjectStage(project.stage)) return project.stage;
  return normalizeMvWorkflowStatus(project.workflowStatus) === "completed" ? "client_received" : "new";
}

/** الحالة التي ترافق اختيار مرحلة: البداية ← جديد، استلام العميل ← مكتمل، غير ذلك ← قيد التنفيذ. */
export function mvStatusForStage(stage: MvProjectStage): MvProjectWorkflowStatus {
  if (stage === "new") return "new";
  if (stage === "client_received") return "completed";
  return "in_progress";
}

/** المرحلة التي ترافق اختيار حالة (فقط للحالتين اللتين تحددان المرحلة). */
export function mvStageForStatus(status: MvProjectWorkflowStatus): MvProjectStage | null {
  if (status === "new") return "new";
  if (status === "completed") return "client_received";
  return null;
}

/**
 * مفتاح بطاقة شريط المراحل: مرحلة (`inspection`…) أو حالة (`s:on_hold` / `s:cancelled`).
 * بطاقات المراحل تستثني المشاريع المعلقة والملغاة حتى تظهر في بطاقاتها فقط.
 */
export type MvStageCardKey = MvProjectStage | "s:on_hold" | "s:cancelled";

export function isMvStageCardKey(value: unknown): value is MvStageCardKey {
  return value === "s:on_hold" || value === "s:cancelled" || isMvProjectStage(value);
}

export function mvProjectMatchesStageCard(
  project: Pick<MvProject, "stage" | "workflowStatus">,
  key: MvStageCardKey,
): boolean {
  const status = normalizeMvWorkflowStatus(project.workflowStatus);
  if (key === "s:on_hold") return status === "on_hold";
  if (key === "s:cancelled") return status === "cancelled";
  return status !== "on_hold" && status !== "cancelled" && mvProjectStage(project) === key;
}

/** نوع المشروع = نموذج بيانات التقرير المختار. */
export function mvProjectTypeId(project: Pick<MvProject, "reportData">): string {
  return project.reportData?.reportDataModelId?.trim() || MV_DEFAULT_REPORT_DATA_MODEL_ID;
}

/**
 * خطوات الوصول السريع في عمود «التقدم» — تبويبات المشروع الخمسة بنفس ترتيبها،
 * ونفس الخطوات التي تُحسب منها النسبة في الخادم.
 */
export const MV_PROJECT_QUICK_STEPS = [
  { id: "report-data", labelKey: "projects.steps.reportData" },
  { id: "asset-images", labelKey: "projects.steps.assets" },
  { id: "asset-valuation", labelKey: "projects.steps.assetValuation" },
  { id: "report-files", labelKey: "projects.steps.attachments" },
  { id: "final-report", labelKey: "projects.steps.finalReport" },
] as const satisfies ReadonlyArray<{ id: MvSimpleReportStepId; labelKey: string }>;

export type MvProjectQuickStepId = (typeof MV_PROJECT_QUICK_STEPS)[number]["id"];

/** نفس روابط `mvSimpleReportStepHref` دون استيراد مكوّنات التنقل الثقيلة إلى صفحة المشاريع. */
export function mvQuickStepHref(projectId: string, stepId: MvProjectQuickStepId): string {
  const base = `/machine-valuation/${projectId}/workflow`;
  if (stepId === "asset-images") return `${base}/asset-images`;
  if (stepId === "asset-valuation") return `${base}/asset-valuation`;
  if (stepId === "report-files") return `${base}/files`;
  if (stepId === "final-report") return `${base}/final-report`;
  return `${base}/report-data`;
}

/** نفس قواعد اكتمال التبويبات في شريط الخطوات داخل المشروع (`computeCompletedSimpleReportSteps`). */
export function mvCompletedQuickSteps(project: MvProject): Set<MvProjectQuickStepId> {
  const done = computeCompletedSimpleReportSteps({
    reportData: project.reportData,
    assetImageCount: project.assetImageCount ?? 0,
    assetCount: project.picAssetCount ?? 0,
    valuedAssetCount: project.valuedAssetCount ?? 0,
    valuationAccountImageCount: project.valuationAccountImageCount ?? 0,
    clientDocumentImageCount: project.clientDocumentImageCount ?? 0,
    sceCertificateImageCount: project.sceCertificateImageCount ?? 0,
  });
  return new Set(done.filter((id): id is MvProjectQuickStepId =>
    MV_PROJECT_QUICK_STEPS.some((step) => step.id === id),
  ));
}
