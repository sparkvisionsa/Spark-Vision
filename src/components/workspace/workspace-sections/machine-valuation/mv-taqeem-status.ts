/** حالة المشروع في «قيمة» كما يحسبها الباك اند (‎taqeemStatus‎). */
export type MvTaqeemStatus =
  | "incomplete"
  | "eligible"
  | "ready"
  | "outdated"
  | "uploading"
  | "submitted"
  | "failed";

export const MV_TAQEEM_STATUS_COLORS: Record<MvTaqeemStatus, string> = {
  incomplete: "#b45309",
  eligible: "#0369a1",
  ready: "#047857",
  outdated: "#c2410c",
  uploading: "#7c3aed",
  submitted: "#0f766e",
  failed: "#be123c",
};

export const MV_TAQEEM_STATUSES = Object.keys(MV_TAQEEM_STATUS_COLORS) as MvTaqeemStatus[];

/** ملخص آخر فحص مخزّن، كما تعيده قائمة المشاريع. */
export interface MvTaqeemListSummary {
  status: MvTaqeemStatus;
  blockerCount: number;
  warningCount: number;
  assetCount: number;
  total: number;
  checkedAt: string | null;
  readyAt: string | null;
  taqeemReportId: string | null;
}

