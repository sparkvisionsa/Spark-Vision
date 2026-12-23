import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { foreignOriginResponse } from "@/lib/mv-origin-guard";

/**
 * يعيد كتابة مسارات فاليو تك العامة إلى مسار Next واحد (`/w/...`) حتى يُجمَّع مسار واحد فقط
 * ويُحمَّل كل قسم كوحدة (dynamic import) دون إعادة تجميع صفحة كاملة لكل رابط.
 * عنوان المتصفح يبقى كما هو (مثل /clients) — إعادة كتابة داخلية فقط.
 */
const EXACT_REWRITES: [string, string][] = [
  ["/support", "/w/support"],
  ["/developer-requests", "/w/developer-requests"],
  ["/value-tech", "/w/vt"],
  ["/value-tech-app", "/w/value-tech-app"],
  ["/real-estate-valuation", "/w/real-estate-valuation"],
  ["/asset-inventory", "/w/asset-inventory"],
  ["/asset-inspection", "/w/asset-inspection"],
  ["/helper-tools", "/w/helper-tools"],
  ["/clients", "/w/clients"],
  ["/settings", "/w/settings"],
  ["/settings/report", "/w/settings/report"]
];

const PREFIX_REWRITES = ["/machine-valuation", "/evaluation-source", "/real-estate-valuation", "/helper-tools", "/value-tech-app", "/asset-inventory", "/asset-inspection"];
const MV_STATIC_SEGMENTS = new Set(["projects", "settings", "company", "report-settings", "clients", "data-extraction", "support", "developer-requests"]);

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  /** إعادة توجيه لمسار آخر مع الحفاظ على معاملات الرابط (‎?...‎). */
  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    return NextResponse.redirect(url);
  };

  if (pathname === "/favicon.ico") {
    return NextResponse.rewrite(new URL("/icon.png", request.url));
  }

  // كل ‎/api‎ (الوكيل العام وكل route handler له كود خاص): كتابة من موقع آخر تُرفض قبل أن تصل للـ handler.
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return foreignOriginResponse(request) ?? NextResponse.next();
  }

  if (pathname.startsWith("/api") || pathname.startsWith("/_next") || pathname.startsWith("/favicon")) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/w")) {
    return NextResponse.next();
  }

  if (pathname === "/machine-valuation") {
    return redirectTo("/machine-valuation/projects");
  }

  if (pathname === "/machine-valuation/dashboard") {
    return redirectTo("/machine-valuation/projects");
  }

  const mvSegments = pathname.split("/").filter(Boolean);
  if (
    mvSegments.length === 4 &&
    mvSegments[0] === "machine-valuation" &&
    mvSegments[2] === "workflow" &&
    mvSegments[3] === "folders"
  ) {
    return redirectTo(`/machine-valuation/${mvSegments[1]}/workflow/asset-images`);
  }

  if (
    mvSegments.length >= 4 &&
    mvSegments[0] === "machine-valuation" &&
    mvSegments[2] === "workflow" &&
    mvSegments[3] === "process"
  ) {
    return redirectTo(`/machine-valuation/${mvSegments[1]}/workflow/import`);
  }

  if (
    mvSegments.length >= 4 &&
    mvSegments[0] === "machine-valuation" &&
    mvSegments[2] === "workflow" &&
    mvSegments[3] === "images"
  ) {
    return redirectTo(`/machine-valuation/${mvSegments[1]}/workflow/asset-images`);
  }

  if (
    mvSegments.length >= 5 &&
    mvSegments[0] === "machine-valuation" &&
    mvSegments[2] === "workflow" &&
    mvSegments[3] === "valuation"
  ) {
    return redirectTo(`/machine-valuation/${mvSegments[1]}/workflow/valuation`);
  }

  if (
    mvSegments.length === 3 &&
    mvSegments[0] === "machine-valuation" &&
    mvSegments[2] === "legacy"
  ) {
    return redirectTo(`/machine-valuation/${mvSegments[1]}/workflow/report-data`);
  }

  if (
    mvSegments.length === 3 &&
    mvSegments[0] === "machine-valuation" &&
    mvSegments[2] === "workflow"
  ) {
    return redirectTo(`/machine-valuation/${mvSegments[1]}/workflow/report-data`);
  }

  if (
    mvSegments.length === 2 &&
    mvSegments[0] === "machine-valuation" &&
    !MV_STATIC_SEGMENTS.has(mvSegments[1] ?? "")
  ) {
    return redirectTo(`/machine-valuation/${mvSegments[1]}/workflow/report-data`);
  }

  for (const prefix of PREFIX_REWRITES) {
    if (pathname === prefix || pathname.startsWith(prefix + "/")) {
      return NextResponse.rewrite(new URL(`/w${pathname}`, request.url));
    }
  }

  for (const [from, to] of EXACT_REWRITES) {
    if (pathname === from) {
      return NextResponse.rewrite(new URL(to, request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/:path*",
    "/support",
    "/developer-requests",
    "/value-tech",
    "/value-tech-app",
    "/value-tech-app/:path*",
    "/real-estate-valuation",
    "/real-estate-valuation/:path*",
    "/machine-valuation",
    "/machine-valuation/:path*",
    "/asset-inventory",
    "/asset-inventory/:path*",
    "/asset-inspection",
    "/asset-inspection/:path*",
    "/helper-tools",
    "/helper-tools/:path*",
    "/clients",
    "/settings",
    "/settings/report",
    "/evaluation-source",
    "/evaluation-source/:path*",
    "/favicon.ico",
  ],
};
