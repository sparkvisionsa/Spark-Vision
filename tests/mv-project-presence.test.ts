import assert from "node:assert/strict";
import test from "node:test";
import { createMvT } from "../src/components/workspace/workspace-sections/machine-valuation/mv-i18n/resolve";
import { mvAr } from "../src/components/workspace/workspace-sections/machine-valuation/mv-i18n/locales/ar";
import { mvEn } from "../src/components/workspace/workspace-sections/machine-valuation/mv-i18n/locales/en";
import {
  MV_PRESENCE_APPROVAL_MS,
  getMvPresenceBrowserId,
  mvPresenceApprovalAfter,
  mvPresenceApprove,
  type MvPresenceApproval,
  mvPresenceBadgeText,
  mvPresenceConfirmLines,
  mvPresenceEntryConfirm,
  mvPresenceStore,
  mvPresenceView,
  mvProjectIdFromPath,
  type MvPresenceUser,
} from "../src/components/workspace/workspace-sections/machine-valuation/mv-project-presence";

const ar = createMvT(mvAr as unknown as Record<string, unknown>);
const en = createMvT(mvEn as unknown as Record<string, unknown>);

const P1 = "6b2a40c545c313e5030199f8";
const P2 = "6b2a40c545c313e5030199f9";
const me = { userId: "userA", browserId: "brw_mine0001" };
const u = (userId: string, name: string, browserId: string): MvPresenceUser => ({ userId, name, browserId });

test("display rules: my browser hidden, my account elsewhere labelled, others by name", () => {
  const view = mvPresenceView([
    u("userA", "أحمد", "brw_mine0001"), // نفس متصفحي (أي تبويب) → يختفي
    u("userA", "أحمد", "brw_other001"), // حسابي من متصفح آخر
    u("userB", "سارة", "brw_b0000001"),
    u("userB", "سارة", "brw_b0000002"), // نفس المستخدم من جهازين → مرة واحدة
    u("userC", "عمر", "brw_c0000001"),
  ], me);
  assert.deepEqual(view, { others: ["سارة", "عمر"], sameAccount: true, sameAccountName: "أحمد" });
  assert.deepEqual(mvPresenceView([u("userA", "أحمد", "brw_mine0001")], me), { others: [], sameAccount: false, sameAccountName: "" });
  // مستخدم آخر سجّل في نفس متصفحي: نفس المتصفح → يختفي أيضًا.
  assert.deepEqual(mvPresenceView([u("userZ", "زائر", "brw_mine0001")], me).others, []);
  assert.deepEqual(mvPresenceView(undefined, me).others, []);
});

test("badge wording: one, two named explicitly, three or more as «و{n} آخرين»", () => {
  const view = (users: MvPresenceUser[]) => mvPresenceView(users, me);
  const sara = u("userB", "سارة", "brw_b0000001");
  const omar = u("userC", "عمر", "brw_c0000001");
  const mine = u("userA", "أحمد", "brw_other001");
  assert.equal(mvPresenceBadgeText(view([]), ar), "");
  // 1
  assert.equal(mvPresenceBadgeText(view([sara]), ar), "يعمل حاليًا: سارة");
  assert.equal(mvPresenceBadgeText(view([mine]), ar), "يعمل حاليًا: حسابك من جهاز آخر");
  // 2 (مستخدمان)
  assert.equal(mvPresenceBadgeText(view([sara, omar]), ar), "يعمل حاليًا: سارة وعمر");
  // 2 (مستخدم + حسابك)
  assert.equal(mvPresenceBadgeText(view([mine, sara]), ar), "يعمل حاليًا: سارة وحسابك من جهاز آخر");
  // 3
  assert.equal(mvPresenceBadgeText(view([sara, omar, mine]), ar), "يعمل حاليًا: سارة و2 آخرين");
  assert.equal(mvPresenceBadgeText(view([sara, omar, u("userD", "ليلى", "brw_d0000001"), mine]), ar), "يعمل حاليًا: سارة و3 آخرين");
  // en: نفس القاعدة
  const saraEn = u("userB", "Sara", "brw_b0000001");
  const omarEn = u("userC", "Omar", "brw_c0000001");
  assert.equal(mvPresenceBadgeText(view([saraEn]), en), "Working now: Sara");
  assert.equal(mvPresenceBadgeText(view([saraEn, omarEn]), en), "Working now: Sara and Omar");
  assert.equal(mvPresenceBadgeText(view([saraEn, mine]), en), "Working now: Sara and your account on another device");
  assert.equal(mvPresenceBadgeText(view([saraEn, omarEn, mine]), en), "Working now: Sara and 2 others");
});

test("confirmation wording: another user, my account, both on two lines", () => {
  const other = mvPresenceView([u("userB", "سارة", "brw_b0000001")], me);
  assert.deepEqual(mvPresenceConfirmLines(other, ar), ["سارة يعمل حاليًا على هذا المشروع. هل تريد الاستمرار؟"]);

  const mine = mvPresenceView([u("userA", "أحمد", "brw_other001")], me);
  assert.deepEqual(mvPresenceConfirmLines(mine, ar), [
    "حسابك (أحمد) يعمل حاليًا على هذا المشروع من جهاز أو متصفح آخر. هل تريد الاستمرار؟",
  ]);

  const both = mvPresenceView([u("userB", "سارة", "brw_b0000001"), u("userA", "أحمد", "brw_other001")], me);
  assert.deepEqual(mvPresenceConfirmLines(both, ar), [
    "سارة يعمل حاليًا على هذا المشروع.",
    "حسابك (أحمد) يعمل حاليًا على هذا المشروع من جهاز أو متصفح آخر. هل تريد الاستمرار؟",
  ]);

  const many = mvPresenceView([u("userB", "سارة", "brw_b0000001"), u("userC", "عمر", "brw_c0000001")], me);
  assert.deepEqual(mvPresenceConfirmLines(many, ar), ["سارة وعمر يعملون حاليًا على هذا المشروع. هل تريد الاستمرار؟"]);
  assert.deepEqual(mvPresenceConfirmLines(mvPresenceView([], me), ar), []);
});

test("show the confirmation or not", () => {
  const users = new Map<string, MvPresenceUser[]>([
    [P1, [u("userB", "سارة", "brw_b0000001")]],
    [P2, [u("userA", "أحمد", "brw_mine0001")]],
  ]);
  const decide = (currentPath: string, nextPath: string, loaded = true) =>
    mvPresenceEntryConfirm({ currentPath, nextPath, loaded, usersOf: (id) => users.get(id), me });

  // من القائمة إلى المشروع (أي تبويب أو مرحلة)
  assert.equal(decide("/machine-valuation/projects", `/machine-valuation/${P1}/workflow/report-data`)?.projectId, P1);
  assert.equal(decide("/machine-valuation/projects", `/machine-valuation/${P1}/workflow/asset-valuation`)?.view.others[0], "سارة");
  assert.ok(decide("/machine-valuation/settings", `/machine-valuation/${P1}`));
  // من مشروع آخر إلى هذا المشروع
  assert.ok(decide(`/machine-valuation/${P2}/workflow/report-data`, `/machine-valuation/${P1}/workflow/report-data`));
  // بين تبويبات نفس المشروع: ليس دخولًا
  assert.equal(decide(`/machine-valuation/${P1}/workflow/report-data`, `/machine-valuation/${P1}/workflow/asset-valuation`), null);
  // حالة المؤشر لم تُحمَّل بعد: بلا رسالة
  assert.equal(decide("/machine-valuation/projects", `/machine-valuation/${P1}/workflow/report-data`, false), null);
  // لا يظهر أحد (متصفحي فقط)، أو الوجهة ليست مشروعًا
  assert.equal(decide("/machine-valuation/projects", `/machine-valuation/${P2}/workflow/report-data`), null);
  assert.equal(decide(`/machine-valuation/${P1}/workflow/report-data`, "/machine-valuation/projects"), null);
  assert.equal(decide("/machine-valuation/projects", "/machine-valuation/settings/company"), null);
});

test("an approved destination is not asked again when another blocker repeats the same navigation", () => {
  const users = new Map<string, MvPresenceUser[]>([[P1, [u("userB", "سارة", "brw_b0000001")]], [P2, [u("userC", "عمر", "brw_c0000001")]]]);
  const target = `/machine-valuation/${P1}/workflow/report-data`;
  let now = 1_000_000;
  let currentPath = `/machine-valuation/${P2}/workflow/report-data`; // مشروع آخر فيه «تعديلات غير محفوظة»
  let approval: MvPresenceApproval = null;
  let presencePrompts = 0;
  let unsavedPending: string | null = null;
  let unsavedApproved = false;

  // نفس ترتيب ‎MvInPageNavigationProvider‎: مانع «يعمل حاليًا» (في الغلاف) أولًا، ثم مانع الصفحة.
  const presenceBlocker = (nextPath: string) => {
    const decision = mvPresenceEntryConfirm({ currentPath, nextPath, loaded: true, usersOf: (id) => users.get(id), me, approval, now });
    if (!decision) return true;
    presencePrompts += 1;
    return false;
  };
  const unsavedBlocker = (nextPath: string) => {
    if (unsavedApproved) return true;
    unsavedPending = nextPath; // مثل ‎revealUnsavedCoach(nextPath)‎ ثم ‎navigate(nextPath)‎ بعد الموافقة
    return false;
  };
  const navigate = (nextPath: string) => {
    if (![presenceBlocker, unsavedBlocker].every((blocker) => blocker(nextPath))) return false;
    currentPath = nextPath;
    approval = mvPresenceApprovalAfter(approval, currentPath, now); // ‎useEffect([currentPath])‎
    return true;
  };

  assert.equal(navigate(target), false);
  assert.equal(presencePrompts, 1, "first attempt: the presence message");
  // «استمرار» → تذكّر الوجهة ثم ‎navigate‎ → مانع التعديلات غير المحفوظة يوقفه
  approval = mvPresenceApprove(target, now);
  assert.equal(navigate(target), false);
  assert.equal(unsavedPending, target);
  // بعد 5 ثوانٍ يوافق المستخدم على مغادرة التعديلات → نفس الانتقال يُعاد
  now += 5_000;
  unsavedApproved = true;
  assert.equal(navigate(unsavedPending!), true);
  assert.equal(presencePrompts, 1, "no second presence message for the same destination");
  assert.equal(currentPath, target);
  assert.equal(approval, null, "arrival ends the approval");

  // العودة لاحقًا لنفس المشروع تسأل من جديد
  currentPath = "/machine-valuation/projects";
  assert.equal(navigate(target), false);
  assert.equal(presencePrompts, 2);
});

test("approval: only the same destination, only for a short time", () => {
  const users = new Map<string, MvPresenceUser[]>([[P1, [u("userB", "سارة", "brw_b0000001")]], [P2, [u("userC", "عمر", "brw_c0000001")]]]);
  const target = `/machine-valuation/${P1}/workflow/report-data`;
  const t0 = 1_000_000;
  const approval = mvPresenceApprove(target, t0);
  const decide = (nextPath: string, now: number) => mvPresenceEntryConfirm({
    currentPath: "/machine-valuation/projects", nextPath, loaded: true, usersOf: (id) => users.get(id), me, approval, now,
  });
  assert.equal(decide(target, t0 + 1_000), null);
  assert.ok(decide(`/machine-valuation/${P1}/workflow/asset-valuation`, t0 + 1_000), "another destination still asks");
  assert.ok(decide(`/machine-valuation/${P2}/workflow/report-data`, t0 + 1_000), "another project still asks");
  assert.ok(decide(target, t0 + MV_PRESENCE_APPROVAL_MS), "after 30 seconds it asks again");
  assert.equal(mvPresenceApprovalAfter(approval, "/machine-valuation/projects", t0 + 1_000), approval, "kept while the navigation is held");
  assert.equal(mvPresenceApprovalAfter(approval, target, t0 + 1_000), null, "cleared on arrival");
  assert.equal(mvPresenceApprovalAfter(approval, "/machine-valuation/projects", t0 + MV_PRESENCE_APPROVAL_MS), null, "cleared when expired");
});

test("project id from a path", () => {
  assert.equal(mvProjectIdFromPath(`/machine-valuation/${P1}`), P1);
  assert.equal(mvProjectIdFromPath(`/machine-valuation/${P1.toUpperCase()}/files?x=1`), P1);
  assert.equal(mvProjectIdFromPath(`/machine-valuation/${P1}?tab=1`), P1);
  assert.equal(mvProjectIdFromPath("/machine-valuation/projects"), null);
  assert.equal(mvProjectIdFromPath(`/machine-valuation/projects/${P1}`), null);
});

test("store: snapshot, live updates, reset on disconnect", () => {
  mvPresenceStore.reset();
  assert.equal(mvPresenceStore.getState().loaded, false);
  let calls = 0;
  const off = mvPresenceStore.subscribe(() => { calls += 1; });
  mvPresenceStore.replace([{ projectId: P1, users: [u("userB", "سارة", "brw_b0000001")] }, { projectId: P2, users: [] }]);
  assert.equal(mvPresenceStore.getState().loaded, true);
  assert.deepEqual(mvPresenceStore.usersOf(P1)?.map((x) => x.name), ["سارة"]);
  assert.equal(mvPresenceStore.usersOf(P2), undefined);
  mvPresenceStore.update({ projectId: P2, users: [u("userC", "عمر", "brw_c0000001")] });
  mvPresenceStore.update({ projectId: P1, users: [] });
  assert.equal(mvPresenceStore.usersOf(P1), undefined);
  assert.deepEqual(mvPresenceStore.usersOf(P2)?.map((x) => x.name), ["عمر"]);
  mvPresenceStore.reset();
  assert.equal(mvPresenceStore.getState().loaded, false);
  assert.equal(mvPresenceStore.usersOf(P2), undefined);
  assert.equal(calls, 4);
  off();
});

test("browser id: created once, kept in localStorage, shared by the browser's tabs", () => {
  const storage = new Map<string, string>();
  const g = globalThis as unknown as { window?: unknown };
  const previous = g.window;
  g.window = {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => { storage.set(key, value); },
    },
  };
  try {
    const id = getMvPresenceBrowserId();
    assert.match(id, /^brw_[A-Za-z0-9_-]{8,}$/);
    assert.equal(storage.get("sv:presence-browser-id"), id);
    assert.equal(getMvPresenceBrowserId(), id);
  } finally {
    g.window = previous;
  }
});
