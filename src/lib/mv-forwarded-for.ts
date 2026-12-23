/** آخر عنوان في ‎X-Forwarded-For‎ عند ‎MV_TRUST_UPSTREAM_PROXY=1‎ فقط، وإلا null (لا يُمرَّر الهيدر). */
export function trustedForwardedFor(value: string | null): string | null {
  if (process.env.MV_TRUST_UPSTREAM_PROXY !== "1" || !value) return null;
  const last = value.split(",").map((part) => part.trim()).filter(Boolean).pop();
  return last ?? null;
}
