"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { useAuthTracking } from "@/components/auth-tracking-provider";
import { realtimeClientId } from "@/lib/realtime-client";

/** One `resource:changed` message as the server sends it: a hint to refetch, never a record. */
type ServerResourceChange = {
  resource: string;
  projectId?: string;
  /** Part of the resource the write touched ("project", "files", "trash", …). */
  scope?: string;
  /** HTTP method of the write; absent for changes detected in the database itself. */
  method?: string;
  /** Browser tab that sent the write. */
  origin?: string;
  actorId?: string;
  at: string;
};

/**
 * What screens receive (`sv:resource-changed`): the server messages of a short
 * window merged per resource/project. Own echoes and other people's changes are
 * never merged together, so a screen can ignore the first and act on the second.
 */
export type ResourceChange = {
  resource: string;
  projectId?: string;
  at: string;
  /** Parts that changed. Empty means "unknown": treat it as possibly anything. */
  scopes: string[];
  methods: string[];
  /** Every write in this batch was sent by this very tab. */
  self: boolean;
  actorIds: string[];
};

export type RealtimeTransport = "polling" | "websocket" | null;

/** Reads the detail of a `sv:resource-changed` event, tolerating locally dispatched partial ones. */
export function readResourceChange(event: Event): ResourceChange | null {
  const detail = (event as CustomEvent<Partial<ResourceChange> | undefined>).detail;
  if (!detail || typeof detail.resource !== "string") return null;
  return {
    resource: detail.resource,
    projectId: typeof detail.projectId === "string" && detail.projectId ? detail.projectId : undefined,
    at: typeof detail.at === "string" ? detail.at : new Date().toISOString(),
    scopes: Array.isArray(detail.scopes) ? detail.scopes : [],
    methods: Array.isArray(detail.methods) ? detail.methods : [],
    self: detail.self === true,
    actorIds: Array.isArray(detail.actorIds) ? detail.actorIds : [],
  };
}

type RealtimeEndpoint = {
  /** Origin of the realtime server; undefined = this page's own origin (through the Next proxy). */
  url: string | undefined;
  transports: Array<"polling" | "websocket">;
  /** A dev-only direct connection that may fall back to the proxied route. */
  direct: boolean;
};

/**
 * In `next dev` the socket goes straight to the backend instead of through the
 * Next rewrite proxy: held long-polls through the dev proxy are cut on every
 * rebuild/restart ("xhr poll error", "socket hang up") and each one occupies
 * one of the browser's six connections to the dev server, slowing page loads.
 * The page's own hostname is reused (localhost ↔ 127.0.0.1 are different
 * cookie sites) so the session cookie travels with the handshake.
 */
function devBackendOrigin(): string | undefined {
  if (process.env.NODE_ENV !== "development" || typeof window === "undefined") return undefined;
  if (process.env.NEXT_PUBLIC_REALTIME_DIRECT?.trim().toLowerCase() === "false") return undefined;
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  let port = "5000";
  try { if (configured) port = new URL(configured).port || port; } catch { /* keep default */ }
  const { protocol, hostname, port: pagePort } = window.location;
  if (pagePort === port) return undefined; // the page is already served by the backend
  return `${protocol}//${hostname}:${port}`;
}

/**
 * - `NEXT_PUBLIC_REALTIME_URL` set: direct connection to that server.
 * - development: direct connection to the local backend (see `devBackendOrigin`).
 * - otherwise: same origin through the deployment's proxy. Polling only, unless
 *   the deployment says its proxy carries upgrades
 *   (`NEXT_PUBLIC_REALTIME_TRANSPORT=websocket`). Vercel's proxy rejects them.
 * A direct connection opens the WebSocket first and falls back to polling
 * (`tryAllTransports`) when something in between refuses the upgrade.
 */
function resolveRealtimeEndpoint(): RealtimeEndpoint {
  const preference = process.env.NEXT_PUBLIC_REALTIME_TRANSPORT?.trim().toLowerCase();
  const configured = process.env.NEXT_PUBLIC_REALTIME_URL?.trim() || undefined;
  const devDirect = configured ? undefined : devBackendOrigin();
  const url = configured ?? devDirect;
  if (preference === "polling") return { url, transports: ["polling"], direct: Boolean(devDirect) };
  if (url) return { url, transports: ["websocket", "polling"], direct: Boolean(devDirect) };
  if (preference === "websocket") return { url, transports: ["polling", "websocket"], direct: false };
  return { url, transports: ["polling"], direct: false };
}

/** Direct dev attempts that may fail before switching to the proxied route for this page load. */
const DIRECT_FAILURES_BEFORE_FALLBACK = 3;

const RealtimeContext = createContext<{
  socket: Socket | null;
  connected: boolean;
  transport: RealtimeTransport;
}>({ socket: null, connected: false, transport: null });

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, refresh } = useAuthTracking();
  const authRefresh = useRef(refresh);
  authRefresh.current = refresh;
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState<RealtimeTransport>(null);
  useEffect(() => {
    if (!user) return;
    let disposed = false;
    let everConnected = false;
    let endpoint = resolveRealtimeEndpoint();
    let directFailures = 0;
    let connection: Socket;
    // Rejections by the server (expired session, kicked socket) are not retried by
    // socket.io itself: refresh the session, then retry with a growing delay.
    let rejoinAttempts = 0;
    let rejoinTimer: ReturnType<typeof setTimeout> | undefined;

    const readTransport = () => {
      const name = connection.io.engine?.transport?.name;
      setTransport(name === "websocket" ? "websocket" : name === "polling" ? "polling" : null);
    };
    const onConnect = () => {
      directFailures = 0;
      rejoinAttempts = 0;
      setConnected(true);
      readTransport();
      connection.io.engine?.once("upgrade", readTransport);
      // A recovered session got every missed event replayed by the server:
      // nothing to refetch. Otherwise `first` lets listeners tell the page-load
      // connection from a real reconnection (after which changes may have been missed).
      if (!connection.recovered) {
        window.dispatchEvent(new CustomEvent("sv:realtime-reconnected", { detail: { first: !everConnected } }));
      }
      everConnected = true;
    };
    const scheduleRejoin = () => {
      if (disposed || rejoinTimer) return;
      const delay = Math.min(30_000, 1000 * 2 ** rejoinAttempts) * (0.75 + Math.random() * 0.5);
      rejoinAttempts += 1;
      rejoinTimer = setTimeout(async () => {
        rejoinTimer = undefined;
        try { await authRefresh.current(); } catch { /* the next attempt retries */ }
        if (!disposed && !connection.connected) connection.connect();
      }, delay);
    };
    const onDisconnect = (reason: Socket.DisconnectReason) => {
      setConnected(false);
      setTransport(null);
      if (reason === "io server disconnect") scheduleRejoin();
    };
    const onConnectError = () => {
      setConnected(false);
      // `active` is false when the server's middleware refused the handshake
      // (e.g. session expired); transport errors keep auto-reconnecting.
      if (!connection.active) { scheduleRejoin(); return; }
      if (endpoint.direct && !everConnected && ++directFailures === DIRECT_FAILURES_BEFORE_FALLBACK) {
        void fallBackIfProxyWorks();
      }
    };
    // A failing direct connection means either the backend is down (keep retrying
    // it: it is the better route once up) or the browser cannot reach it directly
    // (other host/port, CORS). Only in the second case does the proxied route answer.
    const fallBackIfProxyWorks = async () => {
      try {
        const probe = await fetch(`/api/realtime/socket.io/?EIO=4&transport=polling&t=probe${Date.now()}`, {
          credentials: "include", cache: "no-store",
        });
        if (disposed || connection.connected || !probe.ok) return;
      } catch {
        return;
      }
      console.info("[realtime] direct backend connection unavailable, using the proxied route");
      endpoint = { url: undefined, transports: ["polling"], direct: false };
      connection.removeAllListeners();
      connection.disconnect();
      open();
    };

    // Bursts (an autosave, a batch upload) become one event per resource/project,
    // with this tab's own echoes kept apart from everybody else's changes.
    const changes = new Map<string, ResourceChange>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const changed = (event: ServerResourceChange) => {
      if (!event || typeof event.resource !== "string") return;
      const self = event.origin === realtimeClientId;
      const key = `${event.resource}:${event.projectId ?? ""}:${self ? "self" : "remote"}`;
      const batch = changes.get(key) ?? {
        resource: event.resource, projectId: event.projectId, at: event.at,
        scopes: [], methods: [], self, actorIds: [],
      };
      batch.at = event.at;
      if (event.scope && !batch.scopes.includes(event.scope)) batch.scopes.push(event.scope);
      if (event.method && !batch.methods.includes(event.method)) batch.methods.push(event.method);
      if (event.actorId && !batch.actorIds.includes(event.actorId)) batch.actorIds.push(event.actorId);
      changes.set(key, batch);
      if (timer) return;
      timer = setTimeout(() => {
        for (const detail of changes.values()) window.dispatchEvent(new CustomEvent("sv:resource-changed", { detail }));
        changes.clear(); timer = undefined;
      }, 400);
    };
    const open = () => {
      connection = io(endpoint.url, {
        path: "/api/realtime/socket.io", addTrailingSlash: false, withCredentials: true,
        transports: endpoint.transports,
        // With WebSocket first, fall back to polling when a proxy/firewall refuses it.
        tryAllTransports: endpoint.transports.length > 1,
        reconnectionDelay: 1000, reconnectionDelayMax: 10_000, randomizationFactor: 0.5,
        timeout: 15_000,
      });
      connection.on("connect", onConnect).on("disconnect", onDisconnect).on("connect_error", onConnectError).on("resource:changed", changed);
      setSocket(connection);
    };
    open();

    const retry = () => { if (!connection.connected) connection.connect(); };
    window.addEventListener("online", retry);
    const visibility = () => { if (document.visibilityState === "visible") retry(); };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      disposed = true;
      connection.removeAllListeners();
      connection.disconnect(); setSocket(null); setConnected(false); setTransport(null);
      if (timer) clearTimeout(timer);
      if (rejoinTimer) clearTimeout(rejoinTimer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [user?.id, user?.companyId]);
  return <RealtimeContext.Provider value={{ socket, connected, transport }}>{children}</RealtimeContext.Provider>;
}
export const useRealtime = () => useContext(RealtimeContext);

export type ResourceRefreshOptions = {
  /** False skips changes this very tab sent (it already shows them). Default: true. */
  includeSelf?: boolean;
  /** Only react when one of these parts changed; a change of unknown scope always counts. */
  scopes?: readonly string[];
  /** Never react when nothing but these parts changed. */
  ignoreScopes?: readonly string[];
  /** Also refresh when the tab becomes visible again. Default: true. */
  onVisible?: boolean;
  /** Turns the subscription off without unmounting the caller. Default: true. */
  enabled?: boolean;
};

/** Whether a change concerns a listener, given its scope filters. */
export function resourceChangeMatches(change: ResourceChange, options: ResourceRefreshOptions = {}): boolean {
  if (options.includeSelf === false && change.self) return false;
  if (change.scopes.length === 0) return true;
  if (options.scopes && !change.scopes.some((scope) => options.scopes!.includes(scope))) return false;
  if (options.ignoreScopes && change.scopes.every((scope) => options.ignoreScopes!.includes(scope))) return false;
  return true;
}

/** Subscribe list/readonly views; editable report forms keep their unsaved values. */
export function useResourceRefresh(
  resource: string,
  refresh: (change?: ResourceChange) => void,
  projectId?: string,
  options: ResourceRefreshOptions = {},
) {
  const callback = useRef(refresh);
  callback.current = refresh;
  const settings = useRef(options);
  settings.current = options;
  const enabled = options.enabled !== false;
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let latest: ResourceChange | undefined;
    const run = (change?: ResourceChange) => {
      latest = change;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => callback.current(latest), 350);
    };
    const changed = (event: Event) => {
      const detail = readResourceChange(event);
      if (!detail || detail.resource !== resource) return;
      if (projectId && detail.projectId && detail.projectId !== projectId) return;
      if (!resourceChangeMatches(detail, settings.current)) return;
      run(detail);
    };
    // The page-load connection follows the screen's own first load: nothing was missed.
    const reconnected = (event: Event) => {
      if ((event as CustomEvent<{ first?: boolean } | undefined>).detail?.first !== true) run();
    };
    const visible = () => {
      if (document.visibilityState === "visible" && settings.current.onVisible !== false) run();
    };
    window.addEventListener("sv:resource-changed", changed);
    window.addEventListener("sv:realtime-reconnected", reconnected);
    document.addEventListener("visibilitychange", visible);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("sv:resource-changed", changed);
      window.removeEventListener("sv:realtime-reconnected", reconnected);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [resource, projectId, enabled]);
}
