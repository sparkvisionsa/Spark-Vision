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

/**
 * WebSocket is used whenever the browser reaches the realtime server directly
 * (`NEXT_PUBLIC_REALTIME_URL`), or when the deployment says its own proxy can
 * carry upgrades (`NEXT_PUBLIC_REALTIME_TRANSPORT=websocket`). The connection
 * always starts on HTTP long-polling and upgrades, so a refused upgrade simply
 * leaves it on polling. Vercel's API proxy rejects upgrades: polling only there.
 */
function realtimeTransports(realtimeUrl: string | undefined): Array<"polling" | "websocket"> {
  const preference = process.env.NEXT_PUBLIC_REALTIME_TRANSPORT?.trim().toLowerCase();
  if (preference === "polling") return ["polling"];
  if (preference === "websocket" || realtimeUrl) return ["polling", "websocket"];
  return ["polling"];
}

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
    const realtimeUrl = process.env.NEXT_PUBLIC_REALTIME_URL?.trim() || undefined;
    const connection = io(realtimeUrl, {
      path: "/api/realtime/socket.io", addTrailingSlash: false, withCredentials: true,
      transports: realtimeTransports(realtimeUrl),
      reconnectionDelay: 1000, reconnectionDelayMax: 10_000,
    });
    setSocket(connection);
    const readTransport = () => {
      const name = connection.io.engine?.transport?.name;
      setTransport(name === "websocket" ? "websocket" : name === "polling" ? "polling" : null);
    };
    let everConnected = false;
    const reconnect = () => {
      setConnected(true);
      readTransport();
      connection.io.engine?.once("upgrade", readTransport);
      // `first` lets listeners tell the page-load connection from a real reconnection
      // (after which changes may have been missed).
      window.dispatchEvent(new CustomEvent("sv:realtime-reconnected", { detail: { first: !everConnected } }));
      everConnected = true;
    };
    const disconnect = (reason?: string) => {
      setConnected(false);
      setTransport(null);
      if (reason === "io server disconnect") void authRefresh.current();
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
    connection.on("connect", reconnect).on("disconnect", disconnect).on("connect_error", () => setConnected(false)).on("resource:changed", changed);
    const retry = () => { if (!connection.connected) connection.connect(); };
    window.addEventListener("online", retry);
    const visibility = () => { if (document.visibilityState === "visible") retry(); };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      connection.disconnect(); setSocket(null); setConnected(false); setTransport(null);
      if (timer) clearTimeout(timer);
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
    const reconnected = () => run();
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
