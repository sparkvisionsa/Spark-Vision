/**
 * Identity of this browser tab for realtime updates.
 *
 * Every write the tab sends carries this id; the server copies it into the
 * `resource:changed` event it broadcasts. A tab that receives an event with its
 * own id knows the change is its own echo and does not need to reload anything,
 * while the same user's other tabs and devices still do.
 */
export const REALTIME_CLIENT_HEADER = "x-sv-client-id";

function createClientId() {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return `tab_${random}`.slice(0, 40);
}

/** Stable for the lifetime of the page load; a reload is a new tab identity. */
export const realtimeClientId = createClientId();

function isOwnApiUrl(input: RequestInfo | URL): boolean {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (raw.startsWith("/api/")) return true;
  if (typeof window === "undefined") return false;
  try {
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin && url.pathname.startsWith("/api/");
  } catch {
    return false;
  }
}

/**
 * Adds the tab id to writes sent to our own API. Reads are left untouched, and
 * so is anything sent to another origin (a custom header there would force a
 * CORS preflight the other server never agreed to).
 */
export function withRealtimeClientHeader(input: RequestInfo | URL, init?: RequestInit): RequestInit | undefined {
  const requestInput = typeof Request !== "undefined" && input instanceof Request ? input : null;
  const method = (init?.method ?? requestInput?.method ?? "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return init;
  if (!isOwnApiUrl(input)) return init;
  const headers = new Headers(init?.headers ?? requestInput?.headers);
  if (headers.has(REALTIME_CLIENT_HEADER)) return init;
  headers.set(REALTIME_CLIENT_HEADER, realtimeClientId);
  return { ...init, headers };
}
