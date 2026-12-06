import { toApiUrl } from "@/lib/api-url";
import {
  normalizeValuationSettings,
  type ValuationSettings,
  type ValuationTableLook,
} from "./asset-valuation/asset-valuation-defaults";

/** «إعدادات التقييم» المحفوظة للمستخدم الحالي (أو لا شيء = إعدادات النظام الافتراضية). */
export interface ValuationSettingsRecord {
  settings: ValuationSettings | null;
  /** من أين حُفظت آخر مرة: اسم المشروع أو «صفحة الإعدادات». */
  source: string | null;
  updatedAt: string | null;
}

const URL_PATH = "/api/mv/valuation-settings";

async function request(init?: RequestInit): Promise<ValuationSettingsRecord> {
  const response = await fetch(toApiUrl(URL_PATH), {
    credentials: "include",
    cache: "no-store",
    ...init,
    headers: init?.body ? { "Content-Type": "application/json", ...(init.headers ?? {}) } : init?.headers,
  });
  const body = (await response.json().catch(() => ({}))) as Partial<ValuationSettingsRecord> & {
    message?: string | string[];
    error?: string;
  };
  if (!response.ok) {
    const message = Array.isArray(body.message) ? body.message.join("، ") : body.message || body.error;
    throw new Error(message || "تعذّر الوصول إلى إعدادات التقييم.");
  }
  const raw = body.settings && typeof body.settings === "object" ? body.settings : null;
  return {
    settings: raw ? { ...normalizeValuationSettings(raw), ...(raw.UI ? { UI: lookOf(raw.UI) } : {}) } : null,
    source: typeof body.source === "string" ? body.source : null,
    updatedAt: typeof body.updatedAt === "string" ? body.updatedAt : null,
  };
}

/** شكل الجداول بقيم صالحة فقط. */
export function lookOf(raw: unknown): ValuationTableLook {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const num = (v: unknown, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 100) / 100)) : undefined;
  const widths = (v: unknown) => {
    if (!v || typeof v !== "object") return undefined;
    const out: Record<string, number> = {};
    for (const [k, w] of Object.entries(v as Record<string, unknown>)) {
      if (typeof w === "number" && Number.isFinite(w) && w > 0) out[k] = Math.round(w);
    }
    return out;
  };
  const spt = o.spt && typeof o.spt === "object" ? (o.spt as Record<string, unknown>) : {};
  const fits = o.fits && typeof o.fits === "object" ? (o.fits as Record<string, unknown>) : {};
  const colw = o.colw && typeof o.colw === "object" ? (o.colw as Record<string, unknown>) : {};
  return {
    spt: { z: num(spt.z, 0.4, 1.4) ?? 1, two: !!spt.two },
    mcz: num(o.mcz, 0.4, 1.4) ?? 1,
    csz: num(o.csz, 0.4, 1.4) ?? 1,
    fits: { sp: !!fits.sp, mc: !!fits.mc, cs: !!fits.cs },
    colw: { sp: widths(colw.sp) ?? {}, mc: widths(colw.mc) ?? {}, cs: widths(colw.cs) ?? {} },
  };
}

export function fetchValuationSettings() {
  return request();
}

export function saveValuationSettings(settings: ValuationSettings, source: string) {
  return request({ method: "PUT", body: JSON.stringify({ settings, source }) });
}

export function resetValuationSettings() {
  return request({ method: "DELETE" });
}

/** يكتب شكل الجداول حيث تقرؤه صفحة «تقييم الأصول» عند فتحها (نفس مفاتيح الصفحة الأصلية في هذا المتصفح). */
export function applyValuationLook(raw: ValuationTableLook | undefined | null) {
  if (!raw || typeof window === "undefined") return;
  const look = lookOf(raw);
  try {
    localStorage.setItem("assetReview.specTable", JSON.stringify(look.spt));
    localStorage.setItem("assetReview.mcZ", String(look.mcz));
    localStorage.setItem("assetReview.csZ", String(look.csz));
    localStorage.setItem("assetReview.fits", JSON.stringify(look.fits));
    localStorage.setItem("assetReview.colw", JSON.stringify(look.colw));
  } catch {
    /* التخزين المحلي غير متاح: تبقى الصفحة بشكلها الحالي */
  }
}

/** إعدادات المشروع فقط (بدون شكل الجداول الخاص بالمتصفح). */
export function projectPartOf(settings: ValuationSettings): Record<string, unknown> {
  const { UI: _look, ...rest } = settings;
  void _look;
  return rest as Record<string, unknown>;
}
