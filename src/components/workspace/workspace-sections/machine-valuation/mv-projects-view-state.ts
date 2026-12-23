import { MV_TAQEEM_STATUSES, type MvTaqeemStatus } from "./mv-taqeem-status";

export const MV_PROJECTS_PAGE_SIZES = [5, 10, 50, 100] as const;
export type MvProjectsPageSize = (typeof MV_PROJECTS_PAGE_SIZES)[number];
export type MvProjectsStoredStatusFilter =
  | "all"
  | "new"
  | "in_progress"
  | "completed"
  | "on_hold"
  | "cancelled";

/** حالة «قيمة» المخزنة، أو ‎none‎ لمشروع لم يُفحص. */
export type MvProjectsTaqeemFilter = "all" | "none" | MvTaqeemStatus;

export type MvProjectsViewState = {
  currentPage: number;
  pageSize: MvProjectsPageSize;
  projectQuery: string;
  statusFilter: MvProjectsStoredStatusFilter;
  sortRecentlyWorked: boolean;
  /** بطاقة شريط المراحل المختارة (`inspection`… أو `s:on_hold`/`s:cancelled`)، أو null. */
  stageCard: string | null;
  /** نوع المشروع (معرّف نموذج بيانات التقرير) أو "all". */
  projectType: string;
  taqeemFilter: MvProjectsTaqeemFilter;
};

export const DEFAULT_MV_PROJECTS_VIEW_STATE: MvProjectsViewState = {
  currentPage: 1,
  pageSize: 10,
  projectQuery: "",
  statusFilter: "all",
  sortRecentlyWorked: false,
  stageCard: null,
  projectType: "all",
  taqeemFilter: "all",
};

const MV_PROJECTS_VIEW_STATE_KEY = "mv:projects:view:v1";
const STATUS_FILTERS = new Set<MvProjectsStoredStatusFilter>([
  "all",
  "new",
  "in_progress",
  "completed",
  "on_hold",
  "cancelled",
]);
const TAQEEM_FILTERS = new Set<MvProjectsTaqeemFilter>(["all", "none", ...MV_TAQEEM_STATUSES]);
const LEGACY_STATUS_FILTERS: Record<string, MvProjectsStoredStatusFilter> = {
  review: "in_progress",
  approved: "completed",
};

export function normalizeMvProjectsViewState(value: unknown): MvProjectsViewState {
  if (!value || typeof value !== "object") return { ...DEFAULT_MV_PROJECTS_VIEW_STATE };
  const raw = value as Partial<Record<keyof MvProjectsViewState, unknown>>;
  const currentPage = typeof raw.currentPage === "number" && Number.isInteger(raw.currentPage) && raw.currentPage > 0
    ? raw.currentPage
    : DEFAULT_MV_PROJECTS_VIEW_STATE.currentPage;
  const pageSize = typeof raw.pageSize === "number" &&
    MV_PROJECTS_PAGE_SIZES.includes(raw.pageSize as MvProjectsPageSize)
    ? raw.pageSize as MvProjectsPageSize
    : DEFAULT_MV_PROJECTS_VIEW_STATE.pageSize;
  const statusFilter = typeof raw.statusFilter === "string" &&
    STATUS_FILTERS.has(raw.statusFilter as MvProjectsStoredStatusFilter)
    ? raw.statusFilter as MvProjectsStoredStatusFilter
    : typeof raw.statusFilter === "string" && LEGACY_STATUS_FILTERS[raw.statusFilter]
      ? LEGACY_STATUS_FILTERS[raw.statusFilter]!
      : DEFAULT_MV_PROJECTS_VIEW_STATE.statusFilter;

  return {
    currentPage,
    pageSize,
    projectQuery: typeof raw.projectQuery === "string" ? raw.projectQuery.slice(0, 200) : "",
    statusFilter,
    sortRecentlyWorked: raw.sortRecentlyWorked === true,
    stageCard: typeof raw.stageCard === "string" && raw.stageCard.trim()
      ? raw.stageCard.trim().slice(0, 40)
      : null,
    projectType: typeof raw.projectType === "string" && raw.projectType.trim()
      ? raw.projectType.trim().slice(0, 120)
      : "all",
    taqeemFilter: TAQEEM_FILTERS.has(raw.taqeemFilter as MvProjectsTaqeemFilter)
      ? raw.taqeemFilter as MvProjectsTaqeemFilter
      : "all",
  };
}

export function readMvProjectsViewState(): MvProjectsViewState {
  if (typeof sessionStorage === "undefined") return { ...DEFAULT_MV_PROJECTS_VIEW_STATE };
  try {
    const raw = sessionStorage.getItem(MV_PROJECTS_VIEW_STATE_KEY);
    return raw ? normalizeMvProjectsViewState(JSON.parse(raw)) : { ...DEFAULT_MV_PROJECTS_VIEW_STATE };
  } catch {
    return { ...DEFAULT_MV_PROJECTS_VIEW_STATE };
  }
}

export function writeMvProjectsViewState(state: MvProjectsViewState) {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(MV_PROJECTS_VIEW_STATE_KEY, JSON.stringify(normalizeMvProjectsViewState(state)));
  } catch {
    /* quota/private mode */
  }
}

export function clearMvProjectsViewState() {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(MV_PROJECTS_VIEW_STATE_KEY);
  } catch {
    /* ignore */
  }
}
