import { toApiUrl } from "@/lib/api-url";
import {
  normalizeValuationSettings,
  type ValuationSettings,
  type ValuationRowHeight,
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
    if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
    const out: Record<string, number> = {};
    for (const [k, w] of Object.entries(v as Record<string, unknown>)) {
      if (typeof w === "number" && Number.isFinite(w) && w > 0) out[k] = Math.round(w);
    }
    return out;
  };
  const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const spt = obj(o.spt);
  const fits = obj(o.fits);
  const colw = obj(o.colw);
  const rows = obj(o.rows);
  const mct = obj(o.mct);
  const rh = (v: unknown): ValuationRowHeight => (v === "c" || v === "r" ? v : "n");
  return {
    spt: { z: num(spt.z, 0.4, 1.4) ?? 1, two: !!spt.two },
    mcz: num(o.mcz, 0.4, 1.4) ?? 1,
    csz: num(o.csz, 0.4, 1.4) ?? 1,
    fits: { sp: !!fits.sp, mc: !!fits.mc, cs: !!fits.cs },
    colw: { sp: widths(colw.sp) ?? {}, mc: widths(colw.mc) ?? {}, cs: widths(colw.cs) ?? {} },
    rows: { sp: rh(rows.sp), mc: rh(rows.mc), cs: rh(rows.cs) },
    mct: { two: mct.two === true, zebra: mct.zebra === true, pin: mct.pin === true },
  };
}

/** مفتاح المتصفح الذي تقرأ منه صفحة «تقييم الأصول» ارتفاع الصفوف وخيارات جدول المقارنات (table_look_patch). */
export const TABLE_LOOK_KEY = "assetReview.tableLook";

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
    localStorage.setItem(TABLE_LOOK_KEY, JSON.stringify({ rows: look.rows, mct: look.mct }));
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

/** اقتراح أشهر 5 أنواع لفئة جديدة بالذكاء الاصطناعي، مع أقرب قالب أعمدة لها. */
export interface ValuationTypeSuggestion {
  engine: "ai" | "none";
  types: string[];
  template: string | null;
}

export async function suggestValuationTypes(
  category: string,
  templates: Array<{ id: string; name: string }>,
  signal?: AbortSignal,
): Promise<ValuationTypeSuggestion> {
  const response = await fetch(toApiUrl(`${URL_PATH}/suggest-types`), {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category, templates }),
    signal,
  });
  const body = (await response.json().catch(() => ({}))) as Partial<ValuationTypeSuggestion> & { message?: string };
  if (!response.ok) throw new Error(body.message || "تعذّر اقتراح الأنواع الآن.");
  return {
    engine: body.engine === "ai" ? "ai" : "none",
    types: Array.isArray(body.types) ? body.types.filter((t): t is string => typeof t === "string" && !!t.trim()) : [],
    template: typeof body.template === "string" ? body.template : null,
  };
}

/** اقتراح أشهر 5 فئات غير موجودة، وفي كل منها أشهر 5 أنواع، مع أقرب قالب أعمدة لكل فئة. */
export interface ValuationCategorySuggestion {
  engine: "ai" | "none";
  categories: Array<{ name: string; types: string[]; template: string | null }>;
}

export async function suggestValuationCategories(
  existing: Array<{ name: string; types: string[] }>,
  templates: Array<{ id: string; name: string }>,
): Promise<ValuationCategorySuggestion> {
  const response = await fetch(toApiUrl(`${URL_PATH}/suggest-categories`), {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ existing, templates }),
  });
  const body = (await response.json().catch(() => ({}))) as Partial<ValuationCategorySuggestion> & { message?: string };
  if (!response.ok) throw new Error(body.message || "تعذّر اقتراح الفئات الآن.");
  const categories = (Array.isArray(body.categories) ? body.categories : [])
    .map((c) => ({
      name: typeof c?.name === "string" ? c.name.trim() : "",
      types: Array.isArray(c?.types) ? c.types.filter((t): t is string => typeof t === "string" && !!t.trim()) : [],
      template: typeof c?.template === "string" ? c.template : null,
    }))
    .filter((c) => c.name && c.types.length);
  return { engine: body.engine === "ai" && categories.length ? "ai" : "none", categories };
}
