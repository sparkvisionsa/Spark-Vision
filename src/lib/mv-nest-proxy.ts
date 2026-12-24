import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { Agent, fetch as undiciFetch } from "undici";
import { mvBackendOriginForProxy } from "@/lib/mv-backend-origin";
import { trustedForwardedFor } from "@/lib/mv-forwarded-for";
import { foreignOriginResponse } from "@/lib/mv-origin-guard";

/**
 * ‎fetch‎ المدمج في Node (عبر undici داخلياً) له مهلة افتراضية لرؤوس/جسم الاستجابة تُقارب
 * 300 ثانية (‎UND_ERR_HEADERS_TIMEOUT‎) — عمليات مثل دمج Word لمشروع بمئات الصور أو تنزيل
 * أرشيف صور ضخم قد تستغرق أطول من ذلك على خادم مُحمَّل، فيُفشلها الوكيل بـ502 رغم أن Nest
 * لا يزال يعالجها فعلياً. نستخدم هنا ‎undici‎ صريحاً (بدل الكائن العام) مع ‎Agent‎ بمهلة
 * أطول بكثير، مخصّص لهذا الوكيل وحده.
 */
/** مشاريع بآلاف الصور قد تحتاج دمج Word أطول من ربع ساعة على خوادم صغيرة. */
const MV_PROXY_TIMEOUT_MS = 45 * 60_000;
const mvProxyAgent = new Agent({
  headersTimeout: MV_PROXY_TIMEOUT_MS,
  bodyTimeout: MV_PROXY_TIMEOUT_MS,
  connectTimeout: 30_000,
});

const FORWARD_HEADERS = [
  "cookie",
  "authorization",
  "content-type",
  "range",
  "x-csrf-token",
  "x-request-id", "x-sv-client-id",
  "idempotency-key",
  // رفع اعتماد PDF على أجزاء (‎approveTaqeemReportPdf‎): موضع الجزء وطوله، كما في الوكيل العام ‎api/[...path]‎
  "x-upload-offset",
  "x-upload-length",
  "user-agent",
] as const;

/**
 * يمرّر طلبًا إلى Nest على ‎`/api/mv/${pathSegments.join("/")}`‎ مع نفس ترويسات الوكيل.
 * يُستعمل من ‎`[...path]‎` ومن مسارات ‎`projects/[pid]/inspectorFiles/...`‎ الصريحة.
 */
export async function proxyMvPathToNest(request: NextRequest, pathSegments: string[]) {
  const forbidden = foreignOriginResponse(request);
  if (forbidden) return forbidden;
  const joined = pathSegments.map((s) => encodeURIComponent(s)).join("/");
  const url = new URL(request.url);
  const target = `${mvBackendOriginForProxy()}/api/mv/${joined}${url.search}`;

  const headers = new Headers();
  for (const name of FORWARD_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // ‎X-Forwarded-For‎ من العميل قابل للتزوير: لا يُمرَّر إلا خلف بروكسي موثوق، وآخر قيمة فقط (التي أضافها البروكسي).
  const trustedClientIp = trustedForwardedFor(request.headers.get("x-forwarded-for"));
  if (trustedClientIp) headers.set("x-forwarded-for", trustedClientIp);

  const method = request.method.toUpperCase();
  const init: RequestInit & { duplex?: "half"; dispatcher?: Agent } = {
    method,
    headers,
    redirect: "manual",
    dispatcher: mvProxyAgent,
  };

  if (method !== "GET" && method !== "HEAD") {
    const body = request.body;
    if (body) {
      init.body = body;
      init.duplex = "half";
    }
  }

  try {
    const upstream = await undiciFetch(target, init as never);
    const outHeaders = new Headers();
    const passthrough = [
      "content-type",
      "content-disposition",
      "cache-control",
      "content-range",
      "accept-ranges",
      "location",
      "etag",
      "x-accel-buffering",
      "x-asset-folder-count",
      "x-asset-image-count",
      "x-word-merge-stats",
      "x-word-merge-warnings",
      // تنزيل PDF بجانب Word — بدونها الواجهة لا تعرف رمز PDF ولا سبب الفشل
      "x-word-merge-pdf",
      "x-word-merge-pdf-token",
      "x-word-merge-pdf-error",
      "x-word-merge-pdf-available",
      "x-pptx-merge-stats",
      "x-pptx-merge-warnings",
      "x-pptx-merge-pdf",
      "x-pptx-merge-pdf-token",
      "x-pptx-merge-pdf-error",
      "x-pptx-merge-pdf-available",
    ] as const;
    for (const name of passthrough) {
      const v = upstream.headers.get(name);
      if (v) outHeaders.set(name, v);
    }
    if (!upstream.ok) {
      const contentLength = upstream.headers.get("content-length");
      if (contentLength) outHeaders.set("content-length", contentLength);
      const body = await upstream.arrayBuffer();
      return new NextResponse(body.byteLength > 0 ? body : null, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: outHeaders,
      });
    }
    // Keep generated Office/PDF documents as a real stream. In particular, do
    // not forward Content-Length here: hosting platforms may otherwise buffer
    // the entire response and reject reports larger than their function payload
    // limit before the browser receives the first byte.
    outHeaders.delete("content-length");
    const storedImage = request.method === "GET" &&
      /^projects\/[^/]+\/files\/[^/]+\/download$/.test(joined) &&
      /^image\//i.test(upstream.headers.get("content-type") ?? "");
    // Stored file IDs identify immutable bytes. Reusing a private image response
    // avoids downloading every converted page again on each attachment tab visit,
    // and keeps asset photos (asset valuation, asset tabs) in the browser cache across
    // page visits and live-refresh remounts instead of re-downloading them every time.
    outHeaders.set("cache-control", storedImage ? "private, max-age=604800" : "private, no-store, max-age=0");
    outHeaders.set("x-accel-buffering", "no");
    // نوع ‎ReadableStream‎ في undici (‎stream/web‎) وDOM lib متطابقان بنيوياً وقت التشغيل
    // لكن من مصدرين مختلفين في تعريفات TypeScript — تحويل صريح آمن هنا.
    return new NextResponse(upstream.body as unknown as BodyInit | null, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: outHeaders,
    });
  } catch (err) {
    console.error("[mv-nest-proxy] upstream failed", err);
    return NextResponse.json(
      {
        error: "upstream_unreachable",
        message:
          "تعذر الاتصال بخادم التقييم (Nest). محلياً شغّل الخلفية على المنفذ المتوقع؛ على السحابة عيّن MV_INTERNAL_API_ORIGIN أو BACKEND_URL لعنوان Nest (ليس 127.0.0.1 إن كان في حاوية أخرى).",
      },
      { status: 502 },
    );
  }
}
