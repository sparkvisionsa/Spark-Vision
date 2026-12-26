"use client";

/**
 * «يعمل حاليًا» في الواجهة: عرض وتنبيه فقط، بلا أي أثر على الحفظ أو دمج التعديلات.
 *  - ‎MvProjectPresenceFeed‎: لقطة الشركة عند الاتصال + حدث ‎mv:presence‎ → المخزن.
 *  - ‎MvProjectPresenceGuard‎: رسالة تأكيد قبل أي انتقال داخل الصفحة من خارج مشروع إلى داخله
 *    (كل الروابط والانتقالات تمر بـ ‎navigate‎ وموانعها، فتغطي البطاقة والسطر والاسم
 *    وروابط المراحل والتبويبات وأي مدخل آخر).
 *  - ‎useMvProjectPresenceEnter‎: التبويب داخل المشروع (بعد ‎MvProjectAccessGate‎).
 *  - ‎MvProjectPresenceBadge‎: «يعمل حاليًا: …» في قائمة المشاريع.
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Users } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuthTracking } from "@/components/auth-tracking-provider";
import { useRealtime } from "@/components/support/realtime-provider";
import { realtimeClientId } from "@/lib/realtime-client";
import { cn } from "@/lib/utils";
import { useMvI18n } from "./mv-i18n";
import { useMvInPageNavigation } from "./mv-inpage-navigation";
import {
  getMvPresenceBrowserId,
  mvPresenceApprovalAfter,
  mvPresenceApprove,
  mvPresenceBadgeText,
  mvPresenceConfirmLines,
  mvPresenceEntryConfirm,
  mvPresenceStore,
  mvPresenceView,
  type MvPresenceApproval,
} from "./mv-project-presence";

function usePresenceState() {
  return useSyncExternalStore(mvPresenceStore.subscribe, mvPresenceStore.getState, mvPresenceStore.getState);
}

function usePresenceMe() {
  const { user } = useAuthTracking();
  const [browserId, setBrowserId] = useState("");
  useEffect(() => { setBrowserId(getMvPresenceBrowserId()); }, []);
  return { userId: user?.id ?? null, browserId };
}

/** يملأ المخزن من الخادم: لقطة عند كل اتصال، ثم تحديث لكل مشروع يتغيّر. */
export function MvProjectPresenceFeed() {
  const { socket, connected } = useRealtime();
  useEffect(() => {
    if (!socket || !connected) {
      mvPresenceStore.reset();
      return;
    }
    let active = true;
    const onUpdate = (payload: unknown) => mvPresenceStore.update(payload);
    socket.on("mv:presence", onUpdate);
    socket.emit("mv:presence:snapshot", (result: { ok?: boolean; projects?: unknown } | undefined) => {
      if (active && result?.ok) mvPresenceStore.replace(result.projects);
    });
    return () => {
      active = false;
      socket.off("mv:presence", onUpdate);
    };
  }, [socket, connected]);
  return null;
}

/** خروج مؤجّل قليلًا: إعادة تركيب البوابة لنفس المشروع لا تُحسب خروجًا. */
let pendingLeave: { projectId: string; timer: ReturnType<typeof setTimeout> } | null = null;

/** يعلن أن هذا التبويب داخل المشروع، ويعيد الإعلان بعد كل إعادة اتصال. */
export function useMvProjectPresenceEnter(projectId: string, enabled: boolean) {
  const { socket, connected } = useRealtime();
  useEffect(() => {
    if (!enabled || !socket || !connected || !projectId) return;
    if (pendingLeave) {
      clearTimeout(pendingLeave.timer);
      pendingLeave = null;
    }
    socket.emit("mv:presence:enter", { projectId, tabId: realtimeClientId, browserId: getMvPresenceBrowserId() }, () => {});
    const leaveNow = () => { if (socket.connected) socket.emit("mv:presence:leave", { projectId }); };
    // إغلاق الصفحة: محاولة سريعة؛ انقطاع الاتصال يُخرج التبويب في الخادم على أي حال.
    window.addEventListener("pagehide", leaveNow);
    return () => {
      window.removeEventListener("pagehide", leaveNow);
      if (pendingLeave) {
        clearTimeout(pendingLeave.timer);
        pendingLeave = null;
      }
      const timer = setTimeout(() => {
        if (pendingLeave?.timer === timer) pendingLeave = null;
        leaveNow();
      }, 1500);
      pendingLeave = { projectId, timer };
    };
  }, [enabled, socket, connected, projectId]);
}

/** «يعمل حاليًا: {الاسم}» لمشروع في القائمة؛ لا شيء إن لم يظهر أحد. */
export function MvProjectPresenceBadge({ projectId, className }: { projectId: string; className?: string }) {
  const { t } = useMvI18n();
  const state = usePresenceState();
  const me = usePresenceMe();
  if (!me.browserId) return null;
  const text = mvPresenceBadgeText(mvPresenceView(state.projects.get(projectId.toLowerCase()), me), t);
  if (!text) return null;
  return (
    <span
      data-mv-presence-badge={projectId}
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold leading-5 text-emerald-800",
        className,
      )}
      title={text}
    >
      <span className="relative flex h-1.5 w-1.5 shrink-0" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
      </span>
      <Users className="h-3 w-3 shrink-0" aria-hidden />
      <span className="truncate">{text}</span>
    </span>
  );
}

/** رسالة التأكيد قبل الدخول إلى مشروع يعمل عليه أحد. */
export function MvProjectPresenceGuard() {
  const { t, dir } = useMvI18n();
  const { currentPath, navigate, registerNavigationBlocker } = useMvInPageNavigation();
  const me = usePresenceMe();
  const meRef = useRef(me);
  meRef.current = me;
  // الوجهة التي وافق عليها المستخدم: مانع آخر قد يعيد نفس الانتقال بعد موافقته، فلا نسأل مرتين.
  const approvalRef = useRef<MvPresenceApproval>(null);
  useEffect(() => {
    approvalRef.current = mvPresenceApprovalAfter(approvalRef.current, currentPath, Date.now());
  }, [currentPath]);
  const [pending, setPending] = useState<{ path: string; lines: string[] } | null>(null);
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(
    () =>
      registerNavigationBlocker(({ nextPath, currentPath }) => {
        if (!meRef.current.browserId) return true;
        const state = mvPresenceStore.getState();
        const decision = mvPresenceEntryConfirm({
          currentPath,
          nextPath,
          loaded: state.loaded,
          usersOf: mvPresenceStore.usersOf,
          me: meRef.current,
          approval: approvalRef.current,
          now: Date.now(),
        });
        if (!decision) return true;
        setPending({ path: nextPath, lines: mvPresenceConfirmLines(decision.view, tRef.current) });
        return false;
      }),
    [registerNavigationBlocker],
  );

  const proceed = useCallback(() => {
    const path = pending?.path;
    setPending(null);
    if (!path) return;
    approvalRef.current = mvPresenceApprove(path, Date.now());
    navigate(path);
  }, [navigate, pending]);

  return (
    <AlertDialog open={Boolean(pending)} onOpenChange={(open) => { if (!open) setPending(null); }}>
      <AlertDialogContent
        data-mv-presence-confirm
        overlayClassName="bg-slate-950/35 backdrop-blur-md"
        className="w-[calc(100%-2rem)] max-w-[26rem] gap-0 overflow-hidden rounded-3xl border border-white/80 bg-white/95 p-0 shadow-[0_24px_80px_-20px_rgba(15,23,42,0.45)] backdrop-blur-xl sm:rounded-3xl"
        dir={dir}
      >
        <div className="h-1 bg-gradient-to-r from-emerald-400 via-cyan-500 to-sky-500" />
        <div className="p-5 sm:p-6">
          <AlertDialogHeader className="space-y-2 text-center sm:text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-cyan-100 text-cyan-700 ring-1 ring-cyan-100 shadow-sm">
              <Users className="h-5 w-5" aria-hidden />
            </div>
            <AlertDialogTitle className="text-[17px] font-black text-slate-950">{t("presence.confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-1 text-[13px] font-semibold leading-6 text-slate-600">
                {(pending?.lines ?? []).map((line, index) => (
                  <p key={index} data-mv-presence-line>{line}</p>
                ))}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-5 grid grid-cols-2 gap-2 sm:grid sm:space-x-0">
            <AlertDialogAction
              data-mv-presence-continue
              className="h-10 rounded-xl border-transparent bg-cyan-600 text-xs font-extrabold text-white shadow-lg shadow-cyan-600/20 hover:bg-cyan-700"
              onClick={proceed}
            >
              {t("presence.continue")}
            </AlertDialogAction>
            <AlertDialogCancel
              data-mv-presence-cancel
              className="mt-0 h-10 rounded-xl border border-slate-200 bg-white text-xs font-extrabold text-slate-600 shadow-none hover:bg-slate-50"
            >
              {t("presence.cancel")}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
