/**
 * «يعمل حاليًا» على مشروع: منطق بلا React (قواعد العرض، والنصوص، وقرار رسالة التأكيد)
 * ومخزن صغير لحالة المؤشر في الصفحة. الحدث من الخادم (‎mv:presence‎) لا يحمل من
 * المشروع إلا معرّفه.
 */

export type MvPresenceUser = { userId: string; name: string; browserId: string };
export type MvPresenceUpdate = { projectId: string; users: MvPresenceUser[] };

/** ما يظهر لي من قائمة مشروع واحد بعد قواعد العرض. */
export type MvPresenceView = {
  /** أسماء المستخدمين الآخرين (مرة لكل مستخدم). */
  others: string[];
  /** حسابي نفسه يعمل من متصفح أو جهاز آخر. */
  sameAccount: boolean;
  /** اسم حسابي كما يظهر لغيري (لرسالة التأكيد). */
  sameAccountName: string;
};

type Translate = (key: string, vars?: Record<string, string | number>) => string;

const BROWSER_ID_KEY = "sv:presence-browser-id";
const PRESENCE_ID = /^[A-Za-z0-9_-]{8,64}$/;
const PROJECT_PATH = /^\/machine-valuation\/([a-f\d]{24})(?:[/?#]|$)/i;

function randomId(prefix: string) {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${random}`.slice(0, 40);
}

let memoryBrowserId: string | null = null;

/**
 * معرّف المتصفح: يُنشأ مرة واحدة ويُحفظ في ‎localStorage‎، فتشترك فيه كل تبويبات
 * المتصفح (تبويبات المتصفح الواحد تُحسب واحدًا ولا تنبّه بعضها).
 */
export function getMvPresenceBrowserId(): string {
  if (memoryBrowserId) return memoryBrowserId;
  try {
    const stored = window.localStorage.getItem(BROWSER_ID_KEY);
    if (stored && PRESENCE_ID.test(stored)) return (memoryBrowserId = stored);
    const created = randomId("brw");
    window.localStorage.setItem(BROWSER_ID_KEY, created);
    return (memoryBrowserId = created);
  } catch {
    // تخزين ممنوع (وضع خاص صارم): معرّف لهذه الصفحة فقط.
    return (memoryBrowserId = randomId("brw"));
  }
}

/** معرّف المشروع إن كان المسار داخل مشروع (أي تبويب أو مرحلة فيه). */
export function mvProjectIdFromPath(path: string): string | null {
  const match = PROJECT_PATH.exec(path.trim());
  return match ? match[1].toLowerCase() : null;
}

/**
 * قواعد العرض لكل عنصر:
 *  - نفس معرّف متصفحي → يختفي؛
 *  - نفس حسابي من متصفح آخر → «حسابك من جهاز آخر»؛
 *  - مستخدم آخر → اسمه.
 */
export function mvPresenceView(
  users: readonly MvPresenceUser[] | undefined,
  me: { userId: string | null | undefined; browserId: string },
): MvPresenceView {
  const others: string[] = [];
  const seen = new Set<string>();
  let sameAccount = false;
  let sameAccountName = "";
  for (const user of users ?? []) {
    if (user.browserId === me.browserId) continue;
    if (me.userId && user.userId === me.userId) {
      sameAccount = true;
      sameAccountName ||= user.name;
      continue;
    }
    if (seen.has(user.userId)) continue;
    seen.add(user.userId);
    others.push(user.name);
  }
  return { others, sameAccount, sameAccountName };
}

export function mvPresenceIsEmpty(view: MvPresenceView) {
  return view.others.length === 0 && !view.sameAccount;
}

/**
 * نص العلامة؛ فارغ إن لم يظهر أحد:
 *  - عنصر واحد: «يعمل حاليًا: سارة»؛
 *  - عنصران صراحةً: «يعمل حاليًا: سارة وعمر» / «يعمل حاليًا: سارة وحسابك من جهاز آخر»؛
 *  - ثلاثة فأكثر: «يعمل حاليًا: {الأول} و{n} آخرين» (‎n ≥ 2‎).
 */
export function mvPresenceBadgeText(view: MvPresenceView, t: Translate): string {
  const labels = [...view.others, ...(view.sameAccount ? [t("presence.sameAccountLabel")] : [])];
  if (labels.length === 0) return "";
  const who =
    labels.length === 1
      ? labels[0]
      : labels.length === 2
        ? t("presence.pair", { first: labels[0], second: labels[1] })
        : t("presence.andOthers", { first: labels[0], count: labels.length - 1 });
  return t("presence.badge", { who });
}

/**
 * سطور رسالة التأكيد: سطر للمستخدمين الآخرين، وسطر لحسابي من جهاز آخر،
 * والسؤال في آخر سطر (سطران عند الاثنين).
 */
export function mvPresenceConfirmLines(view: MvPresenceView, t: Translate): string[] {
  const lines: string[] = [];
  if (view.others.length === 1) lines.push(t("presence.confirmOther", { name: view.others[0] }));
  else if (view.others.length > 1) lines.push(t("presence.confirmOthers", { names: view.others.join(t("presence.namesSeparator")) }));
  if (view.sameAccount) lines.push(t("presence.confirmSameAccount", { name: view.sameAccountName }));
  if (lines.length === 0) return lines;
  lines[lines.length - 1] = `${lines[lines.length - 1]} ${t("presence.confirmQuestion")}`;
  return lines;
}

/**
 * وجهة وافق عليها المستخدم بـ«استمرار». مانع آخر (مثل «تعديلات غير محفوظة» في بيانات
 * التقرير) قد يوقف الانتقال ثم يعيد ‎navigate‎ لنفس الوجهة بعد موافقته، فتمر الموانع كلها
 * من جديد: لا نسأل عن نفس الوجهة مرة ثانية خلال هذه المدة أو حتى يصل الانتقال.
 */
export const MV_PRESENCE_APPROVAL_MS = 30_000;
export type MvPresenceApproval = { path: string; until: number } | null;

export function mvPresenceApprove(path: string, now: number, ttl = MV_PRESENCE_APPROVAL_MS): MvPresenceApproval {
  return { path, until: now + ttl };
}

export function mvPresenceIsApproved(approval: MvPresenceApproval, path: string, now: number): boolean {
  return Boolean(approval && approval.path === path && now < approval.until);
}

/** وصل الانتقال إلى الوجهة أو انتهت المدة: ينتهي التذكّر (العودة لاحقًا تسأل من جديد). */
export function mvPresenceApprovalAfter(approval: MvPresenceApproval, currentPath: string, now: number): MvPresenceApproval {
  if (!approval || approval.path === currentPath || now >= approval.until) return null;
  return approval;
}

/**
 * هل تظهر رسالة التأكيد قبل هذا الانتقال؟ فقط عند الدخول من خارج المشروع إلى داخله،
 * وحالة المؤشر محمّلة، وفيه من يظهر لي، والوجهة لم يُوافَق عليها للتو.
 * أثناء التحميل: انتقال بلا رسالة.
 */
export function mvPresenceEntryConfirm(args: {
  currentPath: string;
  nextPath: string;
  loaded: boolean;
  usersOf: (projectId: string) => readonly MvPresenceUser[] | undefined;
  me: { userId: string | null | undefined; browserId: string };
  approval?: MvPresenceApproval;
  now?: number;
}): { projectId: string; view: MvPresenceView } | null {
  const projectId = mvProjectIdFromPath(args.nextPath);
  if (!projectId || !args.loaded) return null;
  if (mvPresenceIsApproved(args.approval ?? null, args.nextPath, args.now ?? Date.now())) return null;
  if (mvProjectIdFromPath(args.currentPath) === projectId) return null;
  const view = mvPresenceView(args.usersOf(projectId), args.me);
  return mvPresenceIsEmpty(view) ? null : { projectId, view };
}

/* ───────────── مخزن حالة المؤشر (لكل الصفحة) ───────────── */

type PresenceState = { loaded: boolean; projects: ReadonlyMap<string, readonly MvPresenceUser[]> };

let state: PresenceState = { loaded: false, projects: new Map() };
const listeners = new Set<() => void>();

function setState(next: PresenceState) {
  state = next;
  for (const listener of listeners) listener();
}

function cleanUsers(value: unknown): MvPresenceUser[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const { userId, name, browserId } = row as Record<string, unknown>;
    return typeof userId === "string" && typeof browserId === "string"
      ? [{ userId, browserId, name: typeof name === "string" ? name : "" }]
      : [];
  });
}

export const mvPresenceStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  getState: () => state,
  /** لقطة الشركة عند فتح الصفحة أو بعد إعادة الاتصال. */
  replace(projects: unknown) {
    const map = new Map<string, MvPresenceUser[]>();
    for (const row of Array.isArray(projects) ? projects : []) {
      const projectId = row && typeof row === "object" ? (row as { projectId?: unknown }).projectId : null;
      const users = cleanUsers((row as { users?: unknown } | null)?.users);
      if (typeof projectId === "string" && users.length) map.set(projectId.toLowerCase(), users);
    }
    setState({ loaded: true, projects: map });
  },
  /** حدث ‎mv:presence‎ لمشروع واحد. */
  update(payload: unknown) {
    const projectId = payload && typeof payload === "object" ? (payload as { projectId?: unknown }).projectId : null;
    if (typeof projectId !== "string") return;
    const users = cleanUsers((payload as { users?: unknown }).users);
    const map = new Map(state.projects);
    if (users.length) map.set(projectId.toLowerCase(), users);
    else map.delete(projectId.toLowerCase());
    setState({ ...state, projects: map });
  },
  /** انقطع الاتصال: لا نعرف الحالة الآن، فلا مؤشر ولا رسالة حتى لقطة جديدة. */
  reset() {
    if (!state.loaded && state.projects.size === 0) return;
    setState({ loaded: false, projects: new Map() });
  },
  usersOf: (projectId: string) => state.projects.get(projectId.toLowerCase()),
};
