"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { toApiUrl } from "@/lib/api-url";
import { withRealtimeClientHeader } from "@/lib/realtime-client";
import { trackMvMediaRequest } from "@/lib/mv-media-writes";
import {
  getAuthSessionEpoch,
  isCurrentAuthSessionEpoch,
  resetAuthBoundClientState,
} from "@/lib/auth-session-state";

type AuthUser = {
  id: string;
  username: string;
  email?: string | null;
  phone?: string | null;
  valuationReportJobTitle?: string | null;
  valuationReportMembershipNo?: string | null;
  role:
    | "user"
    | "super_admin"
    | "company_admin"
    | "department_head"
    | "valuer"
    | "associate_valuer"
    | "accredited_valuer"
    | "data_entry"
    | "reviewer"
    | "inspector";
  companyId?: string | null;
  /** كل الشركات التي يملك المستخدم عضوية فيها (الشركة النشطة في `companyId`). */
  companyIds?: string[];
  companyName?: string | null;
  /** null = all Value Tech products allowed (super admin / legacy user). */
  valueTechProductIds: string[] | null;
  createdAt: string;
  lastLoginAt?: string | null;
};

type Profile = {
  userId: string;
  email?: string | null;
  phone?: string | null;
  additionalInfo?: Record<string, unknown> | null;
  updatedAt: string;
};

type GuestAccess = {
  limit: number;
  attemptsUsed: number;
  attemptsRemaining: number;
  registrationRequired: boolean;
  isBlocked: boolean;
};

type SessionPayload = {
  session: {
    id: string;
    startedAt: string;
    lastSeenAt: string;
    isActive: boolean;
  };
  user: AuthUser | null;
  profile: Profile | null;
  guestAccess: GuestAccess;
  config: {
    guestAttemptLimit: number;
    registrationRequired: boolean;
    sessionTimeoutMinutes: number;
    dataRetentionDays: number;
    enableTracking: boolean;
  };
  csrfToken?: string;
};

type TrackingAction = {
  actionType: string;
  actionDetails?: Record<string, unknown>;
  pageUrl?: string;
  route?: string;
  timestamp?: string;
};

type AuthTrackingContextType = {
  user: AuthUser | null;
  profile: Profile | null;
  session: SessionPayload["session"] | null;
  guestAccess: GuestAccess | null;
  config: SessionPayload["config"] | null;
  csrfToken: string;
  loading: boolean;
  backendUnavailable: boolean;
  login: (payload: {
    username?: string;
    phone?: string;
    password: string;
    rememberMe?: boolean;
  }) => Promise<void>;
  register: (payload: {
    username: string;
    password: string;
    email?: string;
    phone?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  updateProfile: (payload: {
    email?: string | null;
    phone?: string | null;
    valuationReportJobTitle?: string | null;
    valuationReportMembershipNo?: string | null;
    additionalInfo?: Record<string, unknown> | null;
  }) => Promise<void>;
  trackAction: (action: TrackingAction) => void;
};

const AuthTrackingContext = createContext<AuthTrackingContextType | null>(null);

/**
 * تتبع داخل الموقع: ‎page_view، نبض الجلسة، تمرير، نقرات، ‎api_call، ‎/api/track/*‎.
 * الافتراضي: **معطّل**. للتشغيل مرة أخرى: ‎`NEXT_PUBLIC_SV_BEHAVIOR_TRACKING=1`‎ في ‎.env
 */
const SV_BEHAVIOR_TRACKING_ENABLED =
  typeof process !== "undefined" && process.env.NEXT_PUBLIC_SV_BEHAVIOR_TRACKING === "1";

function nowIso() {
  return new Date().toISOString();
}

class ApiRequestError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

function isBackendUnavailableError(error: unknown) {
  return error instanceof ApiRequestError && error.status >= 500;
}

function getOrCreateLocalBackupId() {
  const key = "sv_local_uid";
  try {
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const created =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    window.localStorage.setItem(key, created);
    return created;
  } catch {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}

function hashString(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return String(hash);
}

async function collectFingerprint() {
  const fingerprint: Record<string, string> = {
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
    platform: navigator.platform || "",
    language: navigator.language || "",
    screenResolution: `${window.screen.width}x${window.screen.height}`,
    deviceMemory: String((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? ""),
    hardwareConcurrency: String(navigator.hardwareConcurrency ?? ""),
  };

  try {
    const canvas = document.createElement("canvas");
    canvas.width = 180;
    canvas.height = 48;
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = "#102030";
      context.font = "12px sans-serif";
      context.fillText("SV", 10, 20);
      context.fillText(navigator.userAgent.slice(0, 12), 10, 36);
      fingerprint.canvas = hashString(canvas.toDataURL());
    }
  } catch {
    fingerprint.canvas = "";
  }

  return fingerprint;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(toApiUrl(url), {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
    };
    throw new ApiRequestError(
      body.message ?? body.error ?? "تعذر تنفيذ الطلب. حاول مرة أخرى.",
      response.status,
      body.error,
    );
  }
  return (await response.json()) as T;
}

const isTrackingUrl = (url: string) =>
  url.includes("/api/track/") || url.includes("/api/auth/me");

async function safeRequestJson<T>(url: string, options?: RequestInit): Promise<T | null> {
  try {
    return await requestJson<T>(url, options);
  } catch (err) {
    if (isTrackingUrl(url)) return null;
    throw err;
  }
}

export default function AuthTrackingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [guestAccess, setGuestAccess] = useState<GuestAccess | null>(null);
  const [session, setSession] = useState<SessionPayload["session"] | null>(null);
  const [config, setConfig] = useState<SessionPayload["config"] | null>(null);
  const [csrfToken, setCsrfToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);

  const actionQueueRef = useRef<TrackingAction[]>([]);
  const flushTimerRef = useRef<number | null>(null);
  const initializedRef = useRef(false);
  const lastInteractionRef = useRef(Date.now());
  const heartbeatStartRef = useRef(Date.now());
  const scrollMilestoneRef = useRef(0);
  const sessionExpiryHandledRef = useRef(false);
  const principalRef = useRef<string | null | undefined>(undefined);

  const clearAuthenticatedState = useCallback((nextUser: AuthUser | null) => {
    const nextPrincipal = nextUser
      ? `${nextUser.id}:${nextUser.companyId ?? ""}:${nextUser.role}`
      : null;
    if (principalRef.current === nextPrincipal) return;
    principalRef.current = nextPrincipal;
    actionQueueRef.current = [];
    resetAuthBoundClientState();
  }, []);

  const applySnapshot = useCallback((snapshot: SessionPayload) => {
    clearAuthenticatedState(snapshot.user ?? null);
    setUser(snapshot.user ?? null);
    setProfile(snapshot.profile ?? null);
    setGuestAccess(snapshot.guestAccess ?? null);
    setSession(snapshot.session ?? null);
    setConfig(snapshot.config ?? null);
    if (snapshot.csrfToken) {
      setCsrfToken(snapshot.csrfToken);
    }
    if (snapshot.user) {
      sessionExpiryHandledRef.current = false;
      setSessionExpiredNotice(false);
    }
  }, [clearAuthenticatedState]);

  const flushActions = useCallback(async () => {
    const batch = actionQueueRef.current.splice(0, 50);
    if (!batch.length) return;
    try {
      const result = await safeRequestJson<{ guestAccess?: GuestAccess }>("/api/track/action", {
        method: "POST",
        headers: csrfToken ? { "x-csrf-token": csrfToken } : undefined,
        body: JSON.stringify({
          actions: batch,
        }),
        keepalive: true,
      });
      if (result?.guestAccess) {
        setGuestAccess(result.guestAccess);
      }
    } catch {
      // tracking failures are non-blocking
    }
  }, [csrfToken]);

  const queueFlush = useCallback(() => {
    if (flushTimerRef.current !== null) return;
    flushTimerRef.current = window.setTimeout(async () => {
      flushTimerRef.current = null;
      await flushActions();
    }, 4000);
  }, [flushActions]);

  const trackAction = useCallback(
    (action: TrackingAction) => {
      if (!SV_BEHAVIOR_TRACKING_ENABLED) return;
      actionQueueRef.current.push({
        ...action,
        timestamp: action.timestamp ?? nowIso(),
        route: action.route ?? pathname ?? undefined,
        pageUrl: action.pageUrl ?? window.location.href,
      });
      if (actionQueueRef.current.length >= 25) {
        void flushActions();
        return;
      }
      queueFlush();
    },
    [flushActions, pathname, queueFlush]
  );

  const sendSessionEvent = useCallback(
    async (
      eventType: "start" | "heartbeat" | "end",
      extra?: Partial<{
        activeMs: number;
        idleMs: number;
        durationMs: number;
      }>
    ) => {
      const payload: Record<string, unknown> = {
        eventType,
        pageUrl: window.location.href,
        referrer: document.referrer,
        localBackupId: getOrCreateLocalBackupId(),
        ...extra,
      };
      if (eventType === "start") {
        payload.fingerprint = await collectFingerprint();
      }
      const response = await safeRequestJson<SessionPayload>("/api/track/session", {
        method: "POST",
        headers: csrfToken ? { "x-csrf-token": csrfToken } : undefined,
        body: JSON.stringify(payload),
        keepalive: eventType === "end",
      });
      if (response) applySnapshot(response);
      return response;
    },
    [applySnapshot, csrfToken]
  );

  const refresh = useCallback(async () => {
    try {
      const response = await requestJson<SessionPayload>("/api/auth/me");
      setBackendUnavailable(false);
      applySnapshot(response);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        clearAuthenticatedState(null);
        setUser(null);
        setProfile(null);
        setSession(null);
        setCsrfToken("");
      }
      setBackendUnavailable(isBackendUnavailableError(err));
    }
  }, [applySnapshot, clearAuthenticatedState]);

  const login = useCallback(
    async (payload: { username?: string; phone?: string; password: string; rememberMe?: boolean }) => {
      // A new credential must never inherit cached data from an earlier account.
      clearAuthenticatedState(null);
      const response = await requestJson<{
        user: AuthUser;
        profile: Profile | null;
        guestAccess: GuestAccess;
      }>("/api/auth/login", {
        method: "POST",
        headers: csrfToken ? { "x-csrf-token": csrfToken } : undefined,
        body: JSON.stringify(payload),
      });
      clearAuthenticatedState(response.user);
      setUser(response.user);
      setProfile(response.profile);
      setGuestAccess(response.guestAccess);
      trackAction({
        actionType: "auth_login",
        actionDetails: {
          phone: payload.phone ?? payload.username,
        },
      });
      await refresh();
    },
    [clearAuthenticatedState, csrfToken, refresh, trackAction]
  );

  const register = useCallback(
    async (payload: {
      username: string;
      password: string;
      email?: string;
      phone?: string;
    }) => {
      const response = await requestJson<{
        user: AuthUser;
        guestAccess: GuestAccess;
      }>("/api/auth/register", {
        method: "POST",
        headers: csrfToken ? { "x-csrf-token": csrfToken } : undefined,
        body: JSON.stringify(payload),
      });
      clearAuthenticatedState(response.user);
      setUser(response.user);
      setGuestAccess(response.guestAccess);
      trackAction({
        actionType: "auth_register",
        actionDetails: {
          username: payload.username,
        },
      });
      await refresh();
    },
    [clearAuthenticatedState, csrfToken, refresh, trackAction]
  );

  const logout = useCallback(async () => {
    // Remove tenant data before waiting for the network. This prevents a slow
    // logout request from leaving the former company's screen visible.
    clearAuthenticatedState(null);
    setUser(null);
    setProfile(null);
    setSession(null);
    setCsrfToken("");
    let logoutConfirmed = false;
    try {
      await requestJson<{ success: boolean }>("/api/auth/logout", {
        method: "POST",
        headers: csrfToken ? { "x-csrf-token": csrfToken } : undefined,
        body: JSON.stringify({}),
      });
      logoutConfirmed = true;
    } finally {
      // If the network request failed, remain signed out locally. Rehydrating
      // the previous user would re-expose their workspace after logout.
      if (logoutConfirmed) await refresh();
    }
  }, [clearAuthenticatedState, csrfToken, refresh]);

  const updateProfile = useCallback(
    async (payload: {
      email?: string | null;
      phone?: string | null;
      valuationReportJobTitle?: string | null;
      valuationReportMembershipNo?: string | null;
      additionalInfo?: Record<string, unknown> | null;
    }) => {
      const response = await requestJson<{
        user: AuthUser;
        profile: Profile;
      }>("/api/user/profile", {
        method: "PATCH",
        headers: csrfToken ? { "x-csrf-token": csrfToken } : undefined,
        body: JSON.stringify(payload),
      });
      setUser(response.user);
      setProfile(response.profile);
      trackAction({
        actionType: "profile_update",
      });
    },
    [csrfToken, trackAction]
  );

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const initialize = async () => {
      setLoading(true);
      try {
        await refresh();
      } catch {
        // ignore bootstrap failures
      } finally {
        setLoading(false);
      }

      if (SV_BEHAVIOR_TRACKING_ENABLED) {
        try {
          await sendSessionEvent("start");
        } catch {
          // ignore start-event failures
        }
      }
    };

    void initialize();
  }, [refresh, sendSessionEvent]);

  useEffect(() => {
    if (!SV_BEHAVIOR_TRACKING_ENABLED) return;
    if (!pathname) return;
    trackAction({
      actionType: "page_view",
      actionDetails: {
        pathname,
      },
      route: pathname,
      pageUrl: window.location.href,
    });
  }, [pathname, trackAction]);

  useEffect(() => {
    if (!SV_BEHAVIOR_TRACKING_ENABLED) return;
    const heartbeat = window.setInterval(async () => {
      const now = Date.now();
      const elapsed = now - heartbeatStartRef.current;
      heartbeatStartRef.current = now;
      const idleFor = now - lastInteractionRef.current;
      const idleMs = idleFor > 60_000 ? elapsed : 0;
      const activeMs = idleFor > 60_000 ? 0 : elapsed;
      try {
        await sendSessionEvent("heartbeat", {
          idleMs,
          activeMs,
          durationMs: elapsed,
        });
      } catch {
        // ignore heartbeat failure
      }
    }, 30_000);
    return () => {
      window.clearInterval(heartbeat);
    };
  }, [sendSessionEvent]);

  useEffect(() => {
    const onInteract = () => {
      lastInteractionRef.current = Date.now();
    };

    const onClick = (event: MouseEvent) => {
      onInteract();
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const button = target.closest("button, a, [role='button']");
      if (!button) return;
      const text = (button.textContent || "").trim().slice(0, 120);
      trackAction({
        actionType: "button_click",
        actionDetails: {
          tagName: button.tagName.toLowerCase(),
          id: button.id || null,
          text,
        },
      });
    };

    const onSubmit = (event: Event) => {
      onInteract();
      const form = event.target as HTMLFormElement | null;
      if (!form) return;
      trackAction({
        actionType: "form_submit",
        actionDetails: {
          id: form.id || null,
          name: form.getAttribute("name"),
          action: form.action || null,
        },
      });
    };

    const onScroll = () => {
      const scrollTop = window.scrollY;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const percent = Math.round((scrollTop / maxScroll) * 100);
      const milestone = Math.floor(percent / 25) * 25;
      if (milestone <= scrollMilestoneRef.current || milestone === 0) return;
      scrollMilestoneRef.current = milestone;
      trackAction({
        actionType: "scroll_depth",
        actionDetails: {
          percent: milestone,
        },
      });
    };

    const onVisibility = () => {
      trackAction({
        actionType: "visibility_change",
        actionDetails: {
          state: document.visibilityState,
        },
      });
      if (document.visibilityState === "hidden") {
        void flushActions();
      }
    };

    const onError = (event: ErrorEvent) => {
      trackAction({
        actionType: "error",
        actionDetails: {
          message: event.message,
          source: event.filename,
          line: event.lineno,
          column: event.colno,
        },
      });
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      trackAction({
        actionType: "error",
        actionDetails: {
          message: String(event.reason ?? "unhandled_rejection"),
        },
      });
    };

    const onBeforeUnload = () => {
      const elapsed = Date.now() - heartbeatStartRef.current;
      const idleFor = Date.now() - lastInteractionRef.current;
      const idleMs = idleFor > 60_000 ? elapsed : 0;
      const activeMs = idleFor > 60_000 ? 0 : elapsed;
      const payload = {
        eventType: "end",
        pageUrl: window.location.href,
        referrer: document.referrer,
        localBackupId: getOrCreateLocalBackupId(),
        idleMs,
        activeMs,
        durationMs: elapsed,
      };
      try {
        navigator.sendBeacon(toApiUrl("/api/track/session"), JSON.stringify(payload));
        const queued = actionQueueRef.current.splice(0, 50);
        if (queued.length > 0) {
          navigator.sendBeacon(toApiUrl("/api/track/action"), JSON.stringify({ actions: queued }));
        }
      } catch {
        // ignore unload failures
      }
    };

    const originalFetch = window.fetch.bind(window);
    window.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> => {
      const url = typeof input === "string" ? input : input.toString();
      const lowerUrl = url.toLowerCase();
      const isApiRequest = lowerUrl.includes("/api/");
      const isTrackingEndpoint =
        lowerUrl.includes("/api/track/action") || lowerUrl.includes("/api/track/session");
      const isHighVolumeListEndpoint =
        lowerUrl.includes("/api/cars-sources") ||
        lowerUrl.includes("/api/haraj-scrape") ||
        lowerUrl.includes("/api/yallamotor-scrape") ||
        lowerUrl.includes("/api/syarah-scrape");
      const method = init?.method ?? "GET";
      const start = performance.now();
      const authEpochAtStart = getAuthSessionEpoch();
      // Writes carry this tab's id so its own realtime echo can be told apart.
      const pendingResponse = originalFetch(input, withRealtimeClientHeader(input, init));
      // Screens showing project images wait for, and follow, the writes that change them.
      trackMvMediaRequest(input, init, pendingResponse);
      const response = await pendingResponse;
      // A response started by the previous user/company must not be consumed
      // after credentials have changed. Returning 401 also stops callers that
      // write fetched data into component or browser caches.
      if (isApiRequest && !isCurrentAuthSessionEpoch(authEpochAtStart)) {
        return new Response(JSON.stringify({ message: "Authentication context changed." }), {
          status: 401,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }
      const isAuthEntryEndpoint =
        lowerUrl.includes("/api/auth/login") ||
        lowerUrl.includes("/api/auth/register") ||
        lowerUrl.includes("/api/auth/logout") ||
        lowerUrl.includes("/api/auth/me");
      if (
        response.status === 401 &&
        isApiRequest &&
        !isTrackingEndpoint &&
        !isAuthEntryEndpoint &&
        user &&
        !sessionExpiryHandledRef.current
      ) {
        sessionExpiryHandledRef.current = true;
        clearAuthenticatedState(null);
        setUser(null);
        setProfile(null);
        setSession(null);
        setCsrfToken("");
        setSessionExpiredNotice(true);
      }
      if (isApiRequest && !isTrackingEndpoint) {
        const durationMs = Math.round(performance.now() - start);
        const sampleRate = isHighVolumeListEndpoint ? 0.03 : 0.15;
        const shouldTrackCall =
          response.status >= 400 || durationMs >= 1200 || Math.random() < sampleRate;
        if (!shouldTrackCall) {
          return response;
        }
        if (SV_BEHAVIOR_TRACKING_ENABLED) {
          trackAction({
            actionType: "api_call",
            actionDetails: {
              url,
              method,
              status: response.status,
              durationMs,
            },
          });
        }
      }
      return response;
    }) as typeof window.fetch;

    const interactionEvents = ["mousemove", "keydown", "touchstart", "click"];
    interactionEvents.forEach((eventName) => {
      window.addEventListener(eventName, onInteract, { passive: true });
    });
    window.addEventListener("click", onClick, { passive: true });
    window.addEventListener("submit", onSubmit, true);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      window.fetch = originalFetch;
      interactionEvents.forEach((eventName) => {
        window.removeEventListener(eventName, onInteract);
      });
      window.removeEventListener("click", onClick);
      window.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [clearAuthenticatedState, flushActions, trackAction, user]);

  useEffect(() => {
    if (!sessionExpiredNotice) return;
    const timeout = window.setTimeout(() => setSessionExpiredNotice(false), 10_000);
    return () => window.clearTimeout(timeout);
  }, [sessionExpiredNotice]);

  const value = useMemo<AuthTrackingContextType>(
    () => ({
      user,
      profile,
      session,
      guestAccess,
      config,
      csrfToken,
      loading,
      backendUnavailable,
      login,
      register,
      logout,
      refresh,
      updateProfile,
      trackAction,
    }),
    [
      config,
      csrfToken,
      backendUnavailable,
      guestAccess,
      loading,
      login,
      logout,
      profile,
      refresh,
      register,
      session,
      trackAction,
      updateProfile,
      user,
    ]
  );

  return (
    <AuthTrackingContext.Provider value={value}>
      {children}
      {sessionExpiredNotice ? (
        <div
          role="alert"
          dir="rtl"
          className="fixed left-1/2 top-6 z-[400] w-[min(92vw,34rem)] -translate-x-1/2 rounded-2xl border-2 border-red-500 bg-white px-5 py-4 text-center shadow-2xl shadow-red-950/25"
        >
          <p className="text-base font-black text-red-800">انتهت جلسة تسجيل الدخول</p>
          <p className="mt-1 text-sm font-semibold leading-6 text-slate-700">
            تم تسجيل خروجك تلقائياً لحماية بياناتك. سجّل الدخول مرة أخرى ثم أعد تنفيذ العملية.
          </p>
        </div>
      ) : null}
    </AuthTrackingContext.Provider>
  );
}

export function useAuthTracking() {
  const context = useContext(AuthTrackingContext);
  if (!context) {
    throw new Error("useAuthTracking must be used within AuthTrackingProvider");
  }
  return context;
}
