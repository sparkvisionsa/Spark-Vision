"use client";

/**
 * Live updates for the Machine Valuation screens.
 *
 * The server broadcasts a data-free `resource:changed` hint over Socket.IO for
 * every write (see `RealtimeProvider`). This module turns those hints into three
 * things every MV screen shares:
 *  1. `useMvRealtimeCacheSync`  — drops cached copies the change made stale;
 *  2. `useMvLiveRefresh`        — reloads a screen's data, safely (never while it
 *     is saving, never for the screen's own echo, never twice at once);
 *  3. `MvLiveStatus`            — tells the user whether the live link is up.
 */

import { useEffect, useRef, useState } from "react";
import {
  readResourceChange,
  resourceChangeMatches,
  useRealtime,
  type ResourceChange,
  type ResourceRefreshOptions,
} from "@/components/support/realtime-provider";
import { onMvMediaWritten } from "@/lib/mv-media-writes";
import { cn } from "@/lib/utils";
import { invalidateMvApiCache } from "./mv-api-client";
import { useMvI18n } from "./mv-i18n";
import { invalidateProjectSummaryCache } from "./mv-project-summary-loader";
import { MV_WORKFLOW_SESSION, clearMvWorkflowSessionKey } from "./mv-workflow-session-cache";

/** `mv` = writes through the MV API; `assets` = asset media changed in the database (inspection app included). */
export const MV_LIVE_RESOURCES = ["mv", "assets"] as const;

/** True for the connection made on page load, false for a reconnection after a drop. */
function isFirstConnection(event: Event) {
  return (event as CustomEvent<{ first?: boolean } | undefined>).detail?.first === true;
}

/** Session copy of the report-data payload (see `mv-project-summary-loader`). */
const reportDataSessionKey = (projectId: string) => `sv:mv:report-data:${projectId}`;

/**
 * Forgets what a change made stale, so the next read goes to the server.
 * In-memory API responses are dropped for every change. The session copies that
 * paint a screen instantly are dropped only when somebody else wrote: the tab
 * that made a change keeps its own copies up to date itself.
 */
export function invalidateMvCachesForChange(change: ResourceChange) {
  if (change.resource === "clients") {
    invalidateMvApiCache("machine-valuation:clients");
    return;
  }
  if (change.resource === "organization" || change.resource === "company") {
    // Signatories and report-data models come from the company settings.
    invalidateMvApiCache("machine-valuation:report-preparers");
    invalidateMvApiCache("machine-valuation:report-data-models");
    return;
  }
  if (change.resource !== "mv" && change.resource !== "assets") return;
  const { projectId } = change;
  invalidateMvApiCache("projects:list");
  if (!projectId) {
    // A write outside a project path (trash restore, bulk actions) may concern any project.
    invalidateProjectSummaryCache();
    invalidateMvApiCache("asset-");
    return;
  }
  invalidateProjectSummaryCache(projectId);
  invalidateMvApiCache(`asset-import-summary:${projectId}`);
  invalidateMvApiCache(`asset-image-files-page:${projectId}:`);
  if (change.resource === "mv" && !change.self) {
    clearMvWorkflowSessionKey(MV_WORKFLOW_SESSION.projectSummary(projectId));
    clearMvWorkflowSessionKey(reportDataSessionKey(projectId));
  }
}

/** Mount once for the whole MV section: keeps every cache honest, whichever screen is open. */
export function useMvRealtimeCacheSync() {
  useEffect(() => {
    const changed = (event: Event) => {
      const change = readResourceChange(event);
      if (change) invalidateMvCachesForChange(change);
    };
    // Events missed while offline cannot be replayed: start from a clean memory cache.
    const reconnected = (event: Event) => {
      if (!isFirstConnection(event)) invalidateMvApiCache();
    };
    window.addEventListener("sv:resource-changed", changed);
    window.addEventListener("sv:realtime-reconnected", reconnected);
    // This tab's own image changes, at the moment they finish: the next screen must not
    // open on an image list cached before them, even while the live link is down.
    const stopMediaWrites = onMvMediaWritten(undefined, ({ projectId }) => {
      invalidateMvCachesForChange({
        resource: "mv", projectId, at: new Date().toISOString(), scopes: [], methods: [], self: true, actorIds: [],
      });
    });
    return () => {
      window.removeEventListener("sv:resource-changed", changed);
      window.removeEventListener("sv:realtime-reconnected", reconnected);
      stopMediaWrites();
    };
  }, []);
}

export type MvLiveRefreshOptions = Pick<ResourceRefreshOptions, "scopes" | "ignoreScopes" | "enabled"> & {
  /** Resources to follow. Default: MV writes and asset media changes. */
  resources?: readonly string[];
  /**
   * React to this tab's own writes too. Default false: the screen that made a
   * change already shows it, and reloading under the user's hands only risks
   * undoing what they are typing.
   */
  includeSelf?: boolean;
  /** Hold refreshes while true (saving, uploading, exporting) and run one when released. */
  paused?: boolean;
  /**
   * Also refresh when an image change sent by this tab finishes — for screens that only
   * show images changed on another screen (a deletion still running when they opened).
   */
  ownMediaWrites?: boolean;
  /** Refresh after the socket reconnects, to catch what was missed. Default: true. */
  onReconnect?: boolean;
  /**
   * Shortest pause between two refreshes, for loaders that cost several requests.
   * A stream of changes (the inspection app uploading photos) then refreshes at
   * this pace instead of continuously; the last change is never lost.
   */
  minIntervalMs?: number;
};

/** A tab hidden this long may have missed changes its throttled timers never processed. */
const HIDDEN_REFRESH_MS = 45_000;

/**
 * Reloads a screen when the project it shows changes somewhere else.
 *
 * `refresh` should be the screen's *silent* loader (no full-page spinner) and
 * must itself leave unsaved input alone. Calls never overlap: a change arriving
 * during a refresh schedules exactly one more after it.
 */
export function useMvLiveRefresh(
  projectId: string | undefined,
  refresh: (change?: ResourceChange) => void | Promise<unknown>,
  options: MvLiveRefreshOptions = {},
) {
  const callback = useRef(refresh);
  callback.current = refresh;
  const settings = useRef(options);
  settings.current = options;
  const enabled = options.enabled !== false;
  const paused = options.paused === true;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const stateRef = useRef<{
    running: boolean; queued: boolean; held: boolean; finishedAt: number; latest?: ResourceChange;
  }>({ running: false, queued: false, held: false, finishedAt: 0 });
  const runRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!enabled) return;
    const state = stateRef.current;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let hiddenAt = 0;

    const run = () => {
      if (stopped) return;
      if (pausedRef.current) {
        state.held = true;
        return;
      }
      if (state.running) {
        state.queued = true;
        return;
      }
      state.running = true;
      state.held = false;
      const change = state.latest;
      state.latest = undefined;
      void Promise.resolve()
        .then(() => callback.current(change))
        .catch(() => undefined)
        .finally(() => {
          state.running = false;
          state.finishedAt = Date.now();
          if (state.queued && !stopped) {
            state.queued = false;
            schedule();
          }
        });
    };
    runRef.current = run;
    const schedule = (change?: ResourceChange) => {
      if (change) state.latest = change;
      if (timer) clearTimeout(timer);
      const sinceLast = Date.now() - state.finishedAt;
      const wait = Math.max(400, (settings.current.minIntervalMs ?? 0) - sinceLast);
      timer = setTimeout(run, wait);
    };

    const changed = (event: Event) => {
      const change = readResourceChange(event);
      if (!change) return;
      const current = settings.current;
      if (!(current.resources ?? MV_LIVE_RESOURCES).includes(change.resource)) return;
      if (projectId && change.projectId && change.projectId !== projectId) return;
      if (!resourceChangeMatches(change, { ...current, includeSelf: current.includeSelf === true })) return;
      // The global cache sync may not have run yet for this very event.
      invalidateMvCachesForChange(change);
      schedule(change);
    };
    const reconnected = (event: Event) => {
      // The page-load connection follows the screen's own first load: nothing was missed.
      if (!isFirstConnection(event) && settings.current.onReconnect !== false) schedule();
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt >= HIDDEN_REFRESH_MS) {
        hiddenAt = 0;
        schedule();
      }
    };
    window.addEventListener("sv:resource-changed", changed);
    window.addEventListener("sv:realtime-reconnected", reconnected);
    document.addEventListener("visibilitychange", visibility);
    const stopMediaWrites = onMvMediaWritten(projectId, () => {
      if (settings.current.ownMediaWrites) schedule();
    });
    return () => {
      stopped = true;
      stopMediaWrites();
      if (timer) clearTimeout(timer);
      window.removeEventListener("sv:resource-changed", changed);
      window.removeEventListener("sv:realtime-reconnected", reconnected);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [enabled, projectId]);

  // Whatever arrived while the screen was busy is applied as soon as it is free.
  useEffect(() => {
    if (!paused && stateRef.current.held) runRef.current();
  }, [paused]);
}

/**
 * Small "live" light for the top bar. Stays quiet while connecting on page
 * load; only a link that has really been down for a few seconds is reported.
 */
export function MvLiveStatus({ className }: { className?: string }) {
  const { t } = useMvI18n();
  const { socket, connected, transport } = useRealtime();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (connected || !socket) {
      setOffline(false);
      return;
    }
    const timer = setTimeout(() => setOffline(true), 4000);
    return () => clearTimeout(timer);
  }, [connected, socket]);

  if (!socket || (!connected && !offline)) return null;

  const hint = connected
    ? `${t("realtime.liveHint")}${transport === "websocket" ? " (WebSocket)" : ""}`
    : t("realtime.reconnectingHint");

  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 select-none items-center gap-1.5 rounded-full border px-2 text-[10px] font-bold",
        connected
          ? "border-emerald-200/80 bg-emerald-50/70 text-emerald-800"
          : "border-amber-200 bg-amber-50 text-amber-800",
        className,
      )}
      role="status"
      aria-live="polite"
      title={hint}
    >
      <span className="relative flex h-2 w-2" aria-hidden>
        {!connected ? (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-70" />
        ) : null}
        <span
          className={cn(
            "relative inline-flex h-2 w-2 rounded-full",
            connected ? "bg-emerald-500" : "bg-amber-500",
          )}
        />
      </span>
      <span className={connected ? "hidden md:inline" : undefined}>
        {connected ? t("realtime.live") : t("realtime.reconnecting")}
      </span>
    </span>
  );
}
