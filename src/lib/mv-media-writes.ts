/**
 * Writes this tab sends that can change a project's asset images.
 *
 * Deleting or selecting an image is optimistic: the screen updates at once and the
 * request finishes in the background. A report opened meanwhile would read the
 * server *before* the change and keep showing the old images and counts. Screens
 * that read images therefore wait here for running writes (`settleMvMediaWrites`)
 * and are told the moment one finishes (`MV_MEDIA_WRITTEN_EVENT`) — in this tab
 * immediately, without depending on the realtime connection.
 *
 * The global fetch wrapper reports every request, so a new screen is covered
 * without doing anything; `runMvMediaWrite` covers operations made of several steps.
 */

export const MV_MEDIA_WRITTEN_EVENT = "sv:mv-media-written";

export type MvMediaWritten = {
  /** Absent when the write may concern any project (trash restore). */
  projectId?: string;
};

/** Parts of a project whose writes never change its asset images. */
const NON_MEDIA_PARTS = new Set([
  "attachment-jobs",
  "attachment-workspaces",
  "valuation-excel-files",
  "inspectorfiles",
  "workflow",
  "locations",
  "data-extraction",
  "word-template",
  "pptx-template",
  "sheets",
]);

const ANY_PROJECT = "*";

type ProjectWrites = {
  /** Grows with every write (uploads aside) started or finished. */
  version: number;
  /** Version the last server-confirmed count belongs to. */
  confirmed: number;
  running: Set<Promise<unknown>>;
};

const projects = new Map<string, ProjectWrites>();

function writesOf(projectId: string): ProjectWrites {
  let row = projects.get(projectId);
  if (!row) {
    row = { version: 0, confirmed: 0, running: new Set() };
    projects.set(projectId, row);
  }
  return row;
}

type WriteTarget = { projectId?: string; blocking: boolean };

/** What a request changes, or null when it cannot change asset images. */
export function mvMediaWriteTarget(url: string, methodRaw: string): WriteTarget | null {
  const method = methodRaw.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return null;
  let path: string;
  try {
    path = new URL(url, "http://local").pathname;
  } catch {
    return null;
  }
  const project = /\/api\/mv\/projects\/([a-f\d]{24})\/([^/]+)/i.exec(path);
  if (project) {
    const part = project[2]!.toLowerCase();
    if (NON_MEDIA_PARTS.has(part)) return null;
    // Uploads run for minutes and add images one by one: announced, never waited for.
    const upload = method === "POST" && /\/(?:files|asset-image-files)\/?$/i.test(path);
    return { projectId: project[1]!.toLowerCase(), blocking: !upload };
  }
  if (/\/api\/mv\/trash(?:\/|$)/i.test(path)) return { blocking: true };
  if (/\/api\/mv\/upload$/i.test(path)) return { blocking: false };
  return null;
}

function announce(projectId: string | undefined) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<MvMediaWritten>(MV_MEDIA_WRITTEN_EVENT, { detail: { projectId } }));
}

function track(target: WriteTarget, operation: Promise<unknown>) {
  const row = writesOf(target.projectId ?? ANY_PROJECT);
  // An upload only adds images: the count shown meanwhile is right until it is refreshed.
  if (target.blocking) {
    row.version += 1;
    row.running.add(operation);
  }
  const finished = () => {
    if (target.blocking) {
      row.running.delete(operation);
      row.version += 1;
    }
    announce(target.projectId);
  };
  operation.then(finished, finished);
}

/** Called by the global fetch wrapper for every request. */
export function trackMvMediaRequest(input: RequestInfo | URL, init: RequestInit | undefined, response: Promise<Response>) {
  const request = typeof Request !== "undefined" && input instanceof Request ? input : null;
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const target = mvMediaWriteTarget(url, init?.method ?? request?.method ?? "GET");
  if (target) track(target, response);
}

/** Runs a change made of several requests as one write, from its first step to its last. */
export function runMvMediaWrite<T>(projectId: string, operation: () => Promise<T>): Promise<T> {
  const running = operation();
  track({ projectId: projectId.toLowerCase(), blocking: true }, running);
  return running;
}

/** Grows whenever an image of this project may have changed. */
export function mvMediaVersion(projectId: string): number {
  return writesOf(projectId.toLowerCase()).version + writesOf(ANY_PROJECT).version;
}

/** True when images may have changed since the server last confirmed the counts. */
export function mvMediaCountsOutdated(projectId: string): boolean {
  return mvMediaVersion(projectId) > writesOf(projectId.toLowerCase()).confirmed;
}

/** `version` is the value of `mvMediaVersion` taken before the confirming request was sent. */
export function confirmMvMediaCounts(projectId: string, version: number) {
  const row = writesOf(projectId.toLowerCase());
  row.confirmed = Math.max(row.confirmed, version);
}

/**
 * Waits until no write of this project is running (or the time is up, so a hung
 * request never blocks a screen: its end is announced and the screen refreshes then).
 */
export async function settleMvMediaWrites(projectId: string, timeoutMs = 12_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const running = [...writesOf(projectId.toLowerCase()).running, ...writesOf(ANY_PROJECT).running];
    const left = deadline - Date.now();
    if (running.length === 0 || left <= 0) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      Promise.allSettled(running),
      new Promise<void>((resolve) => { timer = setTimeout(resolve, left); }),
    ]);
    if (timer) clearTimeout(timer);
    // A finished step may start the next one of the same operation.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

/** Calls `listener` whenever a write that may change this project's images has finished. */
export function onMvMediaWritten(projectId: string | undefined, listener: (detail: MvMediaWritten) => void) {
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<MvMediaWritten | undefined>).detail ?? {};
    if (projectId && detail.projectId && detail.projectId !== projectId.toLowerCase()) return;
    listener(detail);
  };
  window.addEventListener(MV_MEDIA_WRITTEN_EVENT, handler);
  return () => window.removeEventListener(MV_MEDIA_WRITTEN_EVENT, handler);
}
