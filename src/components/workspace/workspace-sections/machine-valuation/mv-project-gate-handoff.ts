import type { MvProject, MvSubProject } from "./types";

/**
 * رد بوابة المشروع (‎?picAssetMode=summary‎) الذي تسلّمه للشاشة ورأس الصفحة بعدها مباشرة.
 * بلا أي استيراد آخر: تمسحه ‎resetAuthBoundClientState()‎ عند خروج المستخدم أو تغيّره دون حلقة استيراد.
 */
export const GATE_HANDOFF_MS = 10_000;

export const gateHandoff = new Map<string, { at: number; data: { project: MvProject; subProjects?: MvSubProject[] } }>();

export function clearGatedProjectSummaries() {
  gateHandoff.clear();
}
