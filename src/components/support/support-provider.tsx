"use client";

import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuthTracking } from "@/components/auth-tracking-provider";
import { useSupportApi } from "./support-api";
import { useRealtime } from "./realtime-provider";
import type { SupportProduct, SupportSummary } from "./support-types";

const SupportDock = dynamic(() => import("./support-dock"), { ssr: false });
const SupportCenterModal = dynamic(() => import("./support-center-modal"), { ssr: false });
const empty: SupportSummary = { staff: false, superAdmin: false, online: false, unread: 0, notificationUnread: 0, counts: {} };
type Center = { mode: "support" | "developer"; product: SupportProduct; compose?: boolean };
type SupportContextValue = {
  summary: SupportSummary;
  refresh: () => void;
  openRecorder: () => void;
  openTicketRecorder: (ticketId: string) => void;
  closeSupportCenter: () => void;
  openAssistant: () => void;
  openSupport: (product?: SupportProduct, options?: { compose?: boolean }) => void;
  openDeveloperRequests: (product?: SupportProduct) => void;
};
const SupportContext = createContext<SupportContextValue>({ summary: empty, refresh: () => {}, openRecorder: () => {}, openTicketRecorder: () => {}, closeSupportCenter: () => {}, openAssistant: () => {}, openSupport: () => {}, openDeveloperRequests: () => {} });
export const useSupport = () => useContext(SupportContext);

export function SupportProvider({ children }: { children: ReactNode }) {
  const { user } = useAuthTracking();
  const api = useSupportApi();
  const { socket } = useRealtime();
  const [summary, setSummary] = useState<SupportSummary>(empty);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [recordingTicketId, setRecordingTicketId] = useState<string | null>(null);
  const [center, setCenter] = useState<Center | null>(null);
  const scope = `${user?.id ?? ""}:${user?.companyId ?? ""}`;
  const [summaryScope, setSummaryScope] = useState("");
  // طلب واحد في كل مرة لكل حساب: نداءات متقاربة (التحميل، اتصال الـ socket، إعادة تشغيل التأثير) تُدمج،
  // وتغيير وصل أثناء طلب جارٍ يعيد الطلب مرة واحدة بعده. ‎ok‎: نجح آخر طلب (للاستطلاع المتباعد عند الخطأ).
  const summaryRequest = useRef<{ scope: string; inflight: boolean; again: boolean; at: number; ok: boolean }>({ scope: "", inflight: false, again: false, at: 0, ok: true });
  /** أي رد ناجح (ومنه التحديث عبر الـ socket) يعيد الاستطلاع إلى ‎45‎ ثانية. */
  const summarySucceeded = useRef<(() => void) | null>(null);
  const fetchSummary = useCallback((force: boolean): Promise<boolean> => {
    if (!user) return Promise.resolve(true);
    if (summaryRequest.current.scope !== scope) summaryRequest.current = { scope, inflight: false, again: false, at: 0, ok: true };
    const current = summaryRequest.current;
    if (current.inflight) { if (force) current.again = true; return Promise.resolve(current.ok); }
    if (!force && Date.now() - current.at < 2_000) return Promise.resolve(current.ok);
    current.inflight = true;
    return api<SupportSummary>("/summary")
      .then(data => { if (summaryRequest.current === current) { setSummary(data); setSummaryScope(scope); } return true; }, () => false)
      .then(ok => {
        current.inflight = false; current.at = Date.now(); current.ok = ok;
        if (ok) summarySucceeded.current?.();
        if (current.again && summaryRequest.current === current) { current.again = false; void fetchSummary(true); }
        return ok;
      });
  }, [api, user?.id, scope]);
  const refresh = useCallback(() => { void fetchSummary(true); }, [fetchSummary]);
  useEffect(() => {
    setAssistantOpen(false); setRecorderOpen(false); setRecordingTicketId(null); setCenter(null);
    if (scope === ":") setSummary(empty);
  }, [scope]);
  useEffect(() => {
    if (!user) return;
    void fetchSummary(false);
    let pending: ReturnType<typeof setTimeout> | undefined;
    const changed = () => { if (pending) clearTimeout(pending); pending = setTimeout(refresh, 300); };
    const connected = () => { void fetchSummary(false); };
    socket?.on("support:changed", changed).on("support:notifications", changed).on("connect", connected).on("support:presence", changed);
    // استطلاع كل ‎45‎ ثانية والتبويب ظاهر فقط؛ عند الخطأ يتباعد (‎×2‎ حتى ‎10‎ دقائق) ويعود لـ ‎45‎ ثانية بعد أول نجاح.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let stopped = false;
    const afterPoll = (ok: boolean) => { failures = ok ? 0 : failures + 1; schedule(); };
    summarySucceeded.current = () => { if (failures) { failures = 0; schedule(); } };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = undefined;
      if (stopped || document.visibilityState !== "visible") return;
      timer = setTimeout(() => { void fetchSummary(false).then(afterPoll); }, Math.min(600_000, 45_000 * 2 ** failures));
    };
    const visibility = () => {
      if (document.visibilityState === "visible") void fetchSummary(false).then(afterPoll);
      else if (timer) { clearTimeout(timer); timer = undefined; }
    };
    document.addEventListener("visibilitychange", visibility);
    schedule();
    return () => { stopped = true; summarySucceeded.current = null; if (pending) clearTimeout(pending); if (timer) clearTimeout(timer); socket?.off("support:changed", changed).off("support:notifications", changed).off("connect", connected).off("support:presence", changed); document.removeEventListener("visibilitychange", visibility); };
  }, [scope, socket, refresh, fetchSummary]);
  const openRecorder = useCallback(() => { if (user) { setRecordingTicketId(null); setRecorderOpen(true); } else window.dispatchEvent(new CustomEvent("sv:open-auth-modal")); }, [user?.id]);
  const openTicketRecorder = useCallback((ticketId: string) => { if (user) { setRecordingTicketId(ticketId); setRecorderOpen(true); } else window.dispatchEvent(new CustomEvent("sv:open-auth-modal")); }, [user?.id]);
  const closeSupportCenter = useCallback(() => setCenter(null), []);
  const openCenter = useCallback((mode: Center["mode"], product: SupportProduct = "general", compose = false) => {
    if (!user) { window.dispatchEvent(new CustomEvent("sv:open-auth-modal")); return; }
    setAssistantOpen(false); setRecorderOpen(false); setCenter({ mode, product, compose });
  }, [user?.id]);
  const openSupport = useCallback((product: SupportProduct = "general", options?: { compose?: boolean }) => openCenter("support", product, options?.compose), [openCenter]);
  const openDeveloperRequests = useCallback((product: SupportProduct = "general") => openCenter("developer", product), [openCenter]);
  const value = useMemo(() => ({ summary: summaryScope === scope ? summary : empty, refresh, openRecorder, openTicketRecorder, closeSupportCenter, openAssistant: () => setAssistantOpen(true), openSupport, openDeveloperRequests }), [summary, summaryScope, scope, refresh, openRecorder, openTicketRecorder, closeSupportCenter, openSupport, openDeveloperRequests]);
  return <SupportContext.Provider value={value}>
    {children}
    {user && <SupportDock key={scope} assistantOpen={assistantOpen} onAssistantOpen={setAssistantOpen} recorderOpen={recorderOpen} onRecorderOpen={setRecorderOpen} recordingTicketId={recordingTicketId} />}
    {user && center && <SupportCenterModal open onOpenChange={open => { if (!open) setCenter(null); }} mode={center.mode} product={center.product} compose={center.compose} />}
  </SupportContext.Provider>;
}
