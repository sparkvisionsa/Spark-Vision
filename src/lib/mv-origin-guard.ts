import { NextResponse } from "next/server";

/**
 * حماية خفيفة من طلبات المواقع الأخرى (CSRF) على كل ‎/api‎ (من ‎src/middleware.ts‎):
 * طلب كتابة (غير ‎GET/HEAD‎) يحمل ‎Origin‎ من موقع آخر يُرفض بـ‎403‎.
 * - بلا ‎Origin‎: يمر (تطبيق ValueTech يرسل من Node بلا ‎Origin‎، وكذلك الأدوات والسكربتات).
 * - ‎Origin: null‎ أو قيمة غير صالحة: يُرفض.
 * - ‎Sec-Fetch-Site: same-origin‎ (يضعه المتصفح ولا تستطيع الصفحة تغييره): يمر.
 * - غير ذلك: يُقارن الـ host فقط (مع المنفذ) بلا البروتوكول، لأن بروكسيًا يفك TLS
 *   بلا ‎X-Forwarded-Proto‎ يجعل العنوان الداخلي ‎http‎ والمتصفح على ‎https‎.
 * الفحص الكامل لرمز ‎x-csrf-token‎ في الخادم مؤجّل لما بعد الإطلاق.
 */
export function isForeignOriginWrite(input: {
  method: string;
  origin: string | null;
  url: string;
  host?: string | null;
  forwardedHost?: string | null;
  secFetchSite?: string | null;
}): boolean {
  const method = input.method.toUpperCase();
  if (method === "GET" || method === "HEAD") return false;
  const origin = input.origin?.trim();
  if (!origin) return false;
  let sentHost: string;
  try {
    const parsed = new URL(origin);
    if (parsed.origin === "null" || !parsed.host) return true; // ‎"null"‎ أو أصل بلا host
    sentHost = parsed.host.toLowerCase();
  } catch {
    return true; // قيمة غير صالحة: ليست الموقع نفسه
  }
  if (input.secFetchSite?.trim().toLowerCase() === "same-origin") return false;
  const own = new Set<string>();
  try {
    own.add(new URL(input.url).host.toLowerCase());
  } catch {
    // عنوان داخلي غير صالح: يبقى الـ host من الهيدرات
  }
  // خلف بروكسي (Vercel، nginx) قد يختلف العنوان الداخلي عن العنوان الذي فتحه المتصفح
  for (const raw of [input.forwardedHost?.split(",")[0], input.host]) {
    const host = raw?.trim().toLowerCase();
    if (host) own.add(host);
  }
  return !own.has(sentHost);
}

/** ‎403‎ لطلب كتابة من موقع آخر، أو ‎null‎ ليكمل الطلب. */
export function foreignOriginResponse(request: Request): NextResponse | null {
  const foreign = isForeignOriginWrite({
    method: request.method,
    origin: request.headers.get("origin"),
    url: request.url,
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    secFetchSite: request.headers.get("sec-fetch-site"),
  });
  if (!foreign) return null;
  return NextResponse.json(
    { error: "forbidden_origin", message: "طلب مرفوض: صدر من موقع آخر." },
    { status: 403 },
  );
}
