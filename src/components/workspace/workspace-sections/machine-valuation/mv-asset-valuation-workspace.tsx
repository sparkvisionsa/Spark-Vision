"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Boxes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuthTracking } from "@/components/auth-tracking-provider";
import { useProductPermissions } from "@/hooks/use-product-permissions";
import { MvProjectReportHeader, mvSimpleReportStepHref } from "./mv-simple-report-navigation";
import { MvWorkflowPageFrame } from "./mv-workflow-page-frame";
import { MvEmptyState, MvErrorState, MvPageLoading } from "./mv-ui";
import { useMvI18n } from "./mv-i18n";
import { useMvInPageNavigation } from "./mv-inpage-navigation";
import { useMvLiveRefresh } from "./mv-realtime";
import { buildPhotosRootAssetEntries } from "./mv-pic-asset-progressive-load";
import type { MvProject, MvSubProject } from "./types";
import { ASSET_VALUATION_MARKUP } from "./asset-valuation/asset-valuation-markup";
import { ASSET_VALUATION_CSS } from "./asset-valuation/asset-valuation-styles";
import {
  mountAssetValuation,
  type AssetReportSource,
  type AssetValuationHost,
  type AssetValuationHostAsset,
} from "./asset-valuation/asset-valuation-engine";
import MvAssetReportImageDialog from "./mv-asset-report-image-dialog";
import { MvAssetFinalValueDialog, useAssetFinalValueSync } from "./mv-asset-final-value-sync";
import { removeReportImagesOfIncompleteAsset } from "./mv-asset-report-image-publish";
import { takeGatedProjectSummary } from "./mv-project-summary-loader";
import {
  NO_FOLDER,
  createAssetValuationApi,
  createAssetValuationRegistry,
  hostAssetFromPic,
  readResponseError,
  type AssetValuationRegistry,
} from "./asset-valuation/asset-valuation-host";
import { normalizeValuationSettings } from "./asset-valuation/asset-valuation-defaults";
import { parseLocalizedNumber, parseStrictLocalizedNumber } from "@/lib/normalize-arabic-search";
import { assetFinalValue } from "./mv-asset-final-value";
import { assetConditionAdjustment } from "./mv-asset-condition-adjustment";
import { planCompSync } from "./mv-asset-comp-sync";
import { ASSET_CONDITION_AR, dedupeAssetConditionList, matchAssetConditionOption } from "./mv-asset-condition";
import {
  avMarkup,
  avStyles,
  createAvTranslator,
  createAvVocab,
  type AvLang,
} from "./asset-valuation/asset-valuation-i18n";
import {
  applyValuationLook,
  fetchValuationSettings,
  lookOf,
  projectPartOf,
  saveValuationSettings,
  type ValuationSettingsRecord,
} from "./mv-valuation-settings-api";

const FONT_LINK_ID = "mv-asset-valuation-font";
/** شريط التقدم في رأس الصفحة: النص ينزل سطرًا بدل أن يُقص (العرض كما هو). */
const PAGE_TEXT_FIT_CSS =
  ".top .progress .row{white-space:normal;align-items:flex-start;gap:4px}.top .progress .row span{min-width:0;line-height:1.3;overflow-wrap:anywhere}";
const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap";

interface AssetValuationData {
  project: MvProject | null;
  settings: Record<string, unknown> | null;
  folders: string[];
  assets: AssetValuationHostAsset[];
  registry: AssetValuationRegistry;
  /** «إعدادات التقييم» الافتراضية للمستخدم (إن حُفظت). */
  template: ValuationSettingsRecord | null;
  /** مشروع بلا إعدادات بعد: يبدأ بإعدادات المستخدم الافتراضية. */
  seeded: boolean;
  /** حُذفت من قائمة «الحالة» خيارات مكررة؛ تُحفظ القائمة النظيفة في المشروع مرة واحدة. */
  conditionsCleaned: boolean;
  /** بصمة صور وملاحظات كل أصل كما وصلت في الملخص: تغيّرها يعيد تحميل صور الأصل. */
  mediaKeys: Record<string, string>;
}

type SummaryPicAsset = Parameters<typeof hostAssetFromPic>[3];

/**
 * مفاتيح الصور الواصلة في الملخص (‎fileId‎ أو الرابط) مع أعدادها.
 * بلا ‎updatedAt‎: التقييم محفوظ في الوثيقة نفسها، فتعديل قيمة كان يعيد تحميل الصور وقراءة اللوحة.
 */
function picAssetMediaKey(pic: SummaryPicAsset): string {
  const imageKeys = (pic.images ?? []).map((image) => image.fileId || image.url || ("_id" in image ? String(image._id ?? "") : ""));
  return JSON.stringify([
    imageKeys,
    pic.imageCount ?? null,
    pic.photoCount ?? null,
    pic.reportImageCount ?? null,
    pic.voiceNoteCount ?? null,
  ]);
}

/** الصور المحمّلة سابقًا (‎loadDetail‎) تبقى لأصل لم تتغيّر صوره؛ الملخص لا يحملها. */
function keepLoadedImages(current: AssetValuationData, next: AssetValuationData) {
  for (const [id, images] of current.registry.images) {
    if (next.registry.assets.has(id) && current.mediaKeys[id] === next.mediaKeys[id]) {
      next.registry.images.set(id, images);
    }
  }
}

/** ما لا يدمجه المحرّك أثناء التشغيل (الإعدادات واسم المشروع وسنة التقييم والقالب). */
function engineShellKey(data: AssetValuationData): string {
  return JSON.stringify([
    data.project?.name ?? null,
    data.project?.reportData?.valuationDate ?? null,
    data.settings,
    data.template ? [data.template.updatedAt ?? null, data.template.source ?? null] : null,
  ]);
}

/** سنة تاريخ التقييم المحفوظ (‎YYYY-MM-DD‎ ولو بعده وقت، مثل الخادم)، أو ‎null‎ إن لم يُكتب. */
function valuationYearOf(date: unknown): number | null {
  const match = /^(\d{4})-\d{2}-\d{2}/.exec(String(date ?? "").trim());
  return match ? Number(match[1]) : null;
}

/**
 * ما تعرضه صفحة التقييم من البيانات: إن لم يتغيّر بعد تحديث لحظي لا تُعاد بناء الصفحة
 * (تبقى حالة التمرير والجداول المفتوحة كما هي).
 */
function engineViewKey(data: AssetValuationData): string {
  return JSON.stringify([
    data.project?.name ?? null,
    data.project?.reportData?.valuationDate ?? null,
    data.settings,
    data.folders,
    data.assets,
    data.mediaKeys,
    data.template ? [data.template.updatedAt ?? null, data.template.source ?? null] : null,
  ]);
}

/** «✓ التقييم مكتمل» في قيمة ‎valuation‎ المرسلة للحفظ. */
function isValuationDone(valuation: unknown): boolean {
  const x = (valuation as { x?: { val?: { done?: unknown } } } | null | undefined)?.x;
  return x?.val?.done === true;
}

function ensureFontLoaded() {
  if (typeof document === "undefined" || document.getElementById(FONT_LINK_ID)) return;
  const link = document.createElement("link");
  link.id = FONT_LINK_ID;
  link.rel = "stylesheet";
  link.href = FONT_HREF;
  document.head.appendChild(link);
}

/** أصول تبويب «الأصول» (تحت مجلد صور المعاينة) بالترتيب نفسه، مع مسار مجلد كل أصل. */
function buildAssetValuationData(
  project: MvProject | null,
  subProjects: MvSubProject[],
  template: ValuationSettingsRecord | null,
): AssetValuationData {
  const { previewRoot, byId, entries } = buildPhotosRootAssetEntries(subProjects);
  const registry = createAssetValuationRegistry();
  registry.photosRootId = previewRoot?._id ?? null;
  const folderPath = (sub: MvSubProject, includeSelf: boolean) => {
    const parts: string[] = includeSelf ? [sub.name.trim()] : [];
    let parentId = sub.parent;
    const seen = new Set<string>();
    while (parentId && parentId.trim() && parentId !== previewRoot?._id && !seen.has(parentId)) {
      seen.add(parentId);
      const parent = byId.get(parentId);
      if (!parent) break;
      parts.unshift(parent.name.trim());
      parentId = parent.parent;
    }
    return parts.filter(Boolean).join(" / ");
  };

  const folders: string[] = [];
  const assets: AssetValuationHostAsset[] = [];
  const mediaKeys: Record<string, string> = {};
  for (const { sub, picAsset } of entries) {
    if (!picAsset) {
      const path = folderPath(sub, true);
      if (path && !folders.includes(path)) folders.push(path);
      if (path) registry.folderIds.set(path, sub._id);
      continue;
    }
    const city = folderPath(sub, false) || NO_FOLDER;
    const asset = hostAssetFromPic(sub._id, sub.name, city, picAsset);
    registry.assets.set(sub._id, { picAssetId: picAsset._id, parentId: sub.parent, name: asset.name });
    mediaKeys[sub._id] = picAssetMediaKey(picAsset);
    assets.push(asset);
  }
  // المجلدات التي تحتوي أصولًا فقط من خلال مجلدات فرعية تبقى ظاهرة بمساراتها الكاملة.
  for (const asset of assets) {
    if (!folders.includes(asset.city)) folders.push(asset.city);
  }
  const own =
    project?.assetValuationSettings && typeof project.assetValuationSettings === "object"
      ? project.assetValuationSettings
      : null;
  // مشروع جديد (لا إعدادات له بعد) يبدأ بإعدادات المستخدم الافتراضية؛ بعدها تبقى نسخة المشروع مستقلة.
  const seeded = !own && Boolean(template?.settings);
  const rawSettings = own ?? (template?.settings ? projectPartOf(template.settings) : null);
  const settings = withCleanConditions(rawSettings);
  const conditionsCleaned = Boolean(own) && settings !== rawSettings;
  // حالة الأصل القادمة من قاعدة البيانات (غالبًا إنجليزية مثل ‎poor‎) تُطابق خيارها الموجود في القائمة (‎رديء‎)
  const condOptions = conditionNames(settings);
  for (const asset of assets) asset.cond = matchAssetConditionOption(asset.cond, condOptions);
  return { project, settings, folders, assets, registry, template, seeded, conditionsCleaned, mediaKeys };
}

/** أسماء قائمة «الحالة» في إعدادات المشروع، أو القائمة الافتراضية. */
function conditionNames(settings: Record<string, unknown> | null): string[] {
  const list = settings?.CONDS;
  const names = Array.isArray(list)
    ? list.map((entry) => (Array.isArray(entry) && typeof entry[0] === "string" ? entry[0].trim() : "")).filter(Boolean)
    : [];
  return names.length ? names : Object.values(ASSET_CONDITION_AR);
}

/** يحذف من قائمة «الحالة» الخيارات المكررة التي أُضيفت سابقًا من قيم إنجليزية (مثل ‎poor‎ بجانب ‎رديء‎). */
function withCleanConditions(settings: Record<string, unknown> | null): Record<string, unknown> | null {
  const list = settings?.CONDS;
  if (!settings || !Array.isArray(list)) return settings;
  const valid = list.filter(
    (entry): entry is [string, ...unknown[]] => Array.isArray(entry) && typeof entry[0] === "string",
  );
  if (valid.length !== list.length) return settings;
  const clean = dedupeAssetConditionList(valid);
  return clean.length === list.length ? settings : { ...settings, CONDS: clean };
}

/**
 * صفحة «تقييم الأصول»: صفحة مراجعة الأصول وتقييمها (asset-review-source) كما هي،
 * مركّبة داخل Shadow DOM ومربوطة بأصول المشروع وصورها في تبويب «الأصول».
 */
export default function MvAssetValuationWorkspace({ projectId }: { projectId: string }) {
  const { dir, isArabic } = useMvI18n();
  // الصفحة عربية المصدر: في الواجهة الإنجليزية تُترجم نصوصها ويُعكس اتجاهها، والقيم المحفوظة تبقى عربية
  const lang: AvLang = isArabic ? "ar" : "en";
  const tr = useMemo(() => createAvTranslator(lang), [lang]);
  const vocab = useMemo(() => createAvVocab(lang, tr), [lang, tr]);
  const pageHtml = useMemo(
    () => {
      const markup = ASSET_VALUATION_MARKUP.replace(
        'title="صورة لجداول التقييم تُضاف إلى «حسابات القيمة» في التقرير النهائي"',
        'title="إعداد وإضافة جداول التقييم إلى التقرير النهائي"',
      ).replace("صورة للتقرير</button>", "جداول التقييم للتقرير</button>");
      return `<style>${avStyles(ASSET_VALUATION_CSS, lang, tr)}${PAGE_TEXT_FIT_CSS}</style>${avMarkup(markup, lang, tr)}`;
    },
    [lang, tr],
  );
  const trRef = useRef(tr);
  trRef.current = tr;
  const { navigate } = useMvInPageNavigation();
  const { user } = useAuthTracking();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [data, setData] = useState<AssetValuationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  /** يعيد رسم رأس الصفحة بعد تحديث لحظي لم يغيّر ما تعرضه صفحة التقييم. */
  const [, setProjectRefreshTick] = useState(0);
  /** يضعه تركيب المحرّك: يدمج تحديث زميل في الصفحة دون هدمها (‎false‎ = تعذّر، فتُبنى من جديد). */
  const remoteMergeRef = useRef<((current: AssetValuationData, next: AssetValuationData) => boolean) | null>(null);
  const [pendingWrites, setPendingWrites] = useState(0);
  /** عدد الكتابات الجارية الآن (نسخة متزامنة من ‎pendingWrites‎ تُقرأ عند وصول رد التحديث). */
  const pendingWritesRef = useRef(0);
  /** يزيد عند بدء كل كتابة وعند انتهائها: رد تحديث بدأ قبل تغيّره قد لا يحوي تلك الكتابة. */
  const writeSeqRef = useRef(0);
  /** رد تحديث لم يُطبَّق لأن كتابة كانت جارية؛ يُطلب من جديد بعد انتهاء الكتابات. */
  const refreshAfterWritesRef = useRef(false);
  const [refreshAfterWritesTick, setRefreshAfterWritesTick] = useState(0);
  const [hasLocalDraft, setHasLocalDraft] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const expandedRef = useRef(false);
  const dataRef = useRef<AssetValuationData | null>(null);
  const userRef = useRef(user);
  userRef.current = user;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  // تعديل بيانات الأصول (حفظ التقييم): بدونه لا تُنشأ المقارنات التلقائية في جدول المقارنات
  const { can: canPermission } = useProductPermissions("machine-valuation");
  const canEditRef = useRef(false);
  canEditRef.current = canPermission("asset_data.edit");
  dataRef.current = data;
  /** «صورة للتقرير»: مصدر بيانات الأصول من الصفحة المركّبة حاليًا. */
  const reportSourceRef = useRef<AssetReportSource | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  /** القيمة النهائية في بيانات التقرير = مجموع الأصول. */
  const finalValue = useAssetFinalValueSync(projectId);
  const { assetsLoaded, assetSaved, assetAdded, assetRemoved } = finalValue;
  const assetsLoadedRef = useRef(assetsLoaded);
  assetsLoadedRef.current = assetsLoaded;
  useEffect(() => {
    if (data) assetsLoaded(data.assets.map((asset) => ({ id: asset.id, done: isValuationDone(asset.valuation) })));
  }, [assetsLoaded, data]);

  useEffect(() => {
    ensureFontLoaded();
  }, []);

  const load = useCallback(
    async ({ background = false, signal }: { background?: boolean; signal?: AbortSignal } = {}) => {
      if (!background) {
        setLoading(true);
        setError(null);
      }
      const writeSeqAtStart = writeSeqRef.current;
      const writingAtStart = pendingWritesRef.current > 0;
      try {
        // إعدادات التقييم الافتراضية لا توقف فتح الصفحة إن تعذّر جلبها
        const templateRequest = fetchValuationSettings().catch(() => null);
        // أول تحميل بعد بوابة المشروع: ردها نفسه (قبل ثوانٍ) بدل طلب ثانٍ
        const handedOff = background ? null : takeGatedProjectSummary(projectId);
        let payload: { project?: MvProject; subProjects?: MvSubProject[] };
        if (handedOff) {
          payload = handedOff;
        } else {
          const response = await fetch(
            `/api/mv/projects/${encodeURIComponent(projectId)}?picAssetMode=summary`,
            { credentials: "include", cache: "no-store", signal },
          );
          if (!response.ok) throw new Error(await readResponseError(response, trRef.current));
          payload = (await response.json()) as { project?: MvProject; subProjects?: MvSubProject[] };
        }
        const template = await templateRequest;
        if (signal?.aborted) return;
        if (
          background &&
          dataRef.current &&
          (writingAtStart || pendingWritesRef.current > 0 || writeSeqRef.current !== writeSeqAtStart)
        ) {
          // الرد قد يكون أقدم من حفظ جارٍ أو انتهى أثناء الطلب: تطبيقه يرجّع الشاشة وأساس الحفظ لما قبل الحفظ.
          // لا يُطبَّق، ويُطلب من جديد بعد انتهاء الكتابات.
          refreshAfterWritesRef.current = true;
          setRefreshAfterWritesTick((tick) => tick + 1);
          return;
        }
        const next = buildAssetValuationData(payload.project ?? null, payload.subProjects ?? [], template);
        const current = dataRef.current;
        if (background && current && !next.seeded && !next.conditionsCleaned) {
          if (engineViewKey(current) === engineViewKey(next)) {
            // تحديث زميل لا يمس ما في الصفحة: نحدّث المراجع فقط، والصور المحمّلة تبقى
            keepLoadedImages(current, next);
            current.project = next.project;
            current.registry = next.registry;
            current.template = next.template;
            setProjectRefreshTick((tick) => tick + 1);
            setError(null);
            return;
          }
          if (engineShellKey(current) === engineShellKey(next) && remoteMergeRef.current?.(current, next)) {
            // تغيّرت أصول أو مجلدات فقط: تُدمج في الصفحة المفتوحة بدل هدمها
            setProjectRefreshTick((tick) => tick + 1);
            setError(null);
            return;
          }
        }
        setData(next);
        setError(null);
      } catch (loadError) {
        if (signal?.aborted) return;
        // A live refresh must not replace a usable workspace with an error just
        // because the connection dropped briefly. Reconnect/visibility will retry.
        if (!background || !dataRef.current) {
          setError(loadError instanceof Error ? loadError.message : trRef.current("تعذّر تحميل أصول المشروع."));
        }
      } finally {
        if (!background && !signal?.aborted) setLoading(false);
      }
    },
    [projectId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load({ signal: controller.signal });
    return () => controller.abort();
  }, [load, reloadToken]);

  /** Keep socket refreshes behind local writes; the latest queued event runs on release. */
  const trackWrite = useCallback(async <T,>(write: () => Promise<T>): Promise<T> => {
    pendingWritesRef.current += 1;
    writeSeqRef.current += 1;
    setPendingWrites((count) => count + 1);
    try {
      return await write();
    } finally {
      pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
      writeSeqRef.current += 1;
      setPendingWrites((count) => Math.max(0, count - 1));
    }
  }, []);

  useMvLiveRefresh(projectId, () => load({ background: true }), {
    resources: ["mv", "assets"],
    // These writes cannot change the assets, their valuation, folders, media,
    // or the valuation table settings displayed by this workspace.
    ignoreScopes: [
      "workflow",
      "locations",
      "attachment-jobs",
      "valuation-excel-files",
      "inspectorFiles",
      "valuation-settings",
      "final-value",
    ],
    paused: loading || pendingWrites > 0 || hasLocalDraft || reportOpen,
    minIntervalMs: 1200,
  });

  /** تحديث أُجّل لأن كتابة كانت جارية: يُطلب من جديد عند انتهاء الكتابات (بشروط إيقاف التحديث اللحظي نفسها). */
  useEffect(() => {
    if (!refreshAfterWritesRef.current || loading || pendingWrites > 0 || hasLocalDraft || reportOpen) return;
    refreshAfterWritesRef.current = false;
    void load({ background: true });
  }, [hasLocalDraft, load, loading, pendingWrites, refreshAfterWritesTick, reportOpen]);

  const hostApi = useMemo(
    () =>
      createAssetValuationApi({
        projectId,
        projectName: () => dataRef.current?.project?.name ?? "",
        registry: () => dataRef.current?.registry ?? createAssetValuationRegistry(),
        uploadUser: () => (userRef.current ? { id: userRef.current.id, companyId: userRef.current.companyId ?? null } : null),
        tr,
        noFolder: tr(NO_FOLDER),
      }),
    [projectId, tr],
  );

  const applyExpanded = useCallback((on: boolean) => {
    expandedRef.current = on;
    setExpanded(on);
  }, []);

  const hasAssets = Boolean(data && data.assets.length > 0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !data || data.assets.length === 0) return;
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    if (data.seeded && data.settings) {
      // أول فتح لمشروع جديد: شكل الجداول من الإعدادات الافتراضية، وتُثبَّت نسخة الإعدادات في المشروع
      data.seeded = false;
      applyValuationLook(data.template?.settings?.UI);
      if (data.project) data.project.assetValuationSettings = data.settings;
      void hostApi.saveSettings(data.settings).catch(() => undefined);
    } else if (data.conditionsCleaned && data.settings) {
      // قائمة «الحالة» كانت تحوي تكرارًا إنجليزيًا (مثل ‎poor‎ بجانب ‎رديء‎): تُحفظ القائمة النظيفة
      data.conditionsCleaned = false;
      if (data.project) data.project.assetValuationSettings = data.settings;
      void trackWrite(() => hostApi.saveSettings(data.settings!)).catch(() => undefined);
    }
    shadow.innerHTML = pageHtml;
    // «بدون مجلد» والقيم الافتراضية المحفوظة (الحالة، القوائم، الأعمدة) تُعرض بلغة الواجهة وتُحفظ عربية
    const noFolder = tr(NO_FOLDER);
    const cityOf = (city: string) => (city === NO_FOLDER ? noFolder : city);
    const assetToPage = (asset: AssetValuationHostAsset): AssetValuationHostAsset => ({
      ...asset,
      city: cityOf(asset.city),
      cond: vocab.toEn(asset.cond),
      valuation: vocab.toEn(asset.valuation),
    });
    const bodyToStore = (body: Record<string, unknown>) => {
      const out = { ...body };
      if ("condition" in out) out.condition = vocab.toAr(out.condition);
      if ("valuation" in out) out.valuation = vocab.toAr(out.valuation);
      if ("valuationBase" in out) out.valuationBase = vocab.toAr(out.valuationBase);
      // سنة الصنع والعداد المكتوبان بأرقام عربية أو فارسية («٢٠١٩» ← 2019) يُرسلان رقمًا؛
      // النص اللاتيني يبقى كما كان (الخادم يحوّل «2019» بنفسه، و«120,000» يبقى نصًا كما كُتب)
      for (const key of ["manufactureYear", "kilometersDriven"] as const) {
        const raw = out[key];
        if (typeof raw !== "string" || !/[٠-٩۰-۹٫٬]/.test(raw)) continue;
        const parsed = parseStrictLocalizedNumber(raw);
        if (parsed != null) out[key] = parsed;
      }
      return out;
    };
    const templateInfo = (record: ValuationSettingsRecord | null) =>
      record?.settings ? { updatedAt: record.updatedAt, source: record.source } : null;
    const api: AssetValuationHost = {
      ...hostApi,
      tr,
      dir: lang === "en" ? "ltr" : "rtl",
      // المسودات غير المحفوظة بلغة الواجهة؛ لا تختلط مسودة إنجليزية بالعربية
      draftKey: `mv:asset-valuation:${projectId}${lang === "en" ? ":en" : ""}`,
      // «12٫5» والأرقام العربية والفارسية (نفس جدول البحث)، والقيمة النهائية للأصل من دالة واحدة
      parseNumber: parseLocalizedNumber,
      assetFinalValue,
      // نسبة الحالة في جدول المقارنات = (درجة المقارن − درجة الأصل) × 10
      conditionAdjustment: assetConditionAdjustment,
      // تعديل بيانات الأصل يحدّث خانات المقارنات التي ما زالت بقيمه السابقة
      compSyncPlan: planCompSync,
      // صفحة للعرض فقط: لا مقارنات تلقائية
      canEdit: () => canEditRef.current,
      // اسم ملف «تصدير إكسل» = اسم الخيار + اسم المشروع
      projectName: data.project?.name?.trim() ?? "",
      // سنة التقييم الفارغة في أسلوب التكلفة = سنة تاريخ التقييم (كما في حزمة «قيمة» والقيمة النهائية على الخادم)
      valuationYear: valuationYearOf(data.project?.reportData?.valuationDate),
      settings: vocab.toEn(data.settings),
      folders: data.folders.map(cityOf),
      assets: data.assets.map(assetToPage),
      saveAsset: async (id, body) => {
        const result = await trackWrite(() => hostApi.saveAsset(id, bodyToStore(body)));
        // أصل حُفظ «غير مكتمل»: لا تبقى له صورة حسابات قيمة في التقرير
        if ("valuation" in body && !isValuationDone(body.valuation)) {
          void removeReportImagesOfIncompleteAsset(projectId, id, tr("تقييم الأصول")).catch((cleanupError) =>
            console.warn("asset report image cleanup failed", cleanupError),
          );
        }
        if ("valuation" in body) assetSaved(id, isValuationDone(body.valuation));
        return result;
      },
      saveSettings: (settings) => trackWrite(() => hostApi.saveSettings(vocab.toAr(settings))),
      saveSelection: (id, changes) => trackWrite(() => hostApi.saveSelection(id, changes)),
      deleteImage: (id, key) => trackWrite(() => hostApi.deleteImage(id, key)),
      uploadImages: (id, files) => trackWrite(() => hostApi.uploadImages(id, files)),
      readPlate: (id, key, src) => trackWrite(() => hostApi.readPlate(id, key, src)),
      transcribeVoice: (id, clip) => trackWrite(() => hostApi.transcribeVoice(id, clip)),
      updateAsset: (id, change) => trackWrite(() => hostApi.updateAsset(id, change)),
      deleteAsset: async (id) => {
        const result = await trackWrite(() => hostApi.deleteAsset(id));
        assetRemoved(id);
        return result;
      },
      createFolder: (path) => trackWrite(() => hostApi.createFolder(path)),
      createAsset: async (name, folder) => {
        const asset = await trackWrite(() => hostApi.createAsset(name, folder));
        assetAdded(asset.id);
        return assetToPage(asset);
      },
      renameFolder: (path, name) => trackWrite(() => hostApi.renameFolder(path, name)),
      deleteFolder: (path) => trackWrite(() => hostApi.deleteFolder(path)),
      expanded: expandedRef.current,
      setExpanded: applyExpanded,
      reload: () => setReloadToken((token) => token + 1),
      template: templateInfo(data.template),
      saveTemplate: async (pageSettings) => {
        const settings = vocab.toAr(pageSettings);
        const name = data.project?.name?.trim();
        const record = await saveValuationSettings(
          { ...normalizeValuationSettings(settings), UI: lookOf(settings.UI) },
          name ? `${tr("مشروع: ")}${name}` : tr("صفحة تقييم الأصول"),
        );
        data.template = record;
        api.template = templateInfo(record);
        return record;
      },
      applyTemplate: async () => {
        const record = await fetchValuationSettings();
        const settings = record.settings;
        if (!settings) throw new Error(tr("لا توجد إعدادات افتراضية محفوظة."));
        applyValuationLook(settings.UI);
        await trackWrite(() => hostApi.saveSettings(projectPartOf(settings)));
        setReloadToken((token) => token + 1);
        return record;
      },
      openSettings: () => navigateRef.current("/machine-valuation/settings/valuation/lists"),
      reportSource: (source) => {
        reportSourceRef.current = source;
      },
      openReportImage: () => setReportOpen(true),
    };
    let destroy: (() => void) | null = null;
    try {
      destroy = mountAssetValuation(shadow, api);
      setEngineError(null);
      const body = shadow.querySelector(".arv-body");
      const syncDraftState = () => setHasLocalDraft(body?.classList.contains("is-dirty") === true);
      syncDraftState();
      const draftObserver = body ? new MutationObserver(syncDraftState) : null;
      draftObserver?.observe(body!, { attributes: true, attributeFilter: ["class"] });
      remoteMergeRef.current = (current, next) => {
        if (!api.applyRemote) return false;
        const changedMedia = new Set(
          next.assets.filter((asset) => current.mediaKeys[asset.id] !== next.mediaKeys[asset.id]).map((asset) => asset.id),
        );
        keepLoadedImages(current, next);
        // المحرّك قد يطلب صور أصل فورًا: السجل الجديد (بمعرّفات الأصول الجديدة) قبل الدمج
        const previousRegistry = current.registry;
        current.registry = next.registry;
        const merged = api.applyRemote(next.assets.map(assetToPage), next.folders.map(cityOf), changedMedia) === true;
        if (!merged) {
          current.registry = previousRegistry;
          return false;
        }
        current.project = next.project;
        current.template = next.template;
        current.assets = next.assets;
        current.folders = next.folders;
        current.mediaKeys = next.mediaKeys;
        assetsLoadedRef.current(next.assets.map((asset) => ({ id: asset.id, done: isValuationDone(asset.valuation) })));
        return true;
      };
      const previousDestroy = destroy;
      destroy = () => {
        remoteMergeRef.current = null;
        draftObserver?.disconnect();
        setHasLocalDraft(false);
        previousDestroy?.();
      };
    } catch (mountError) {
      console.error("asset valuation mount failed", mountError);
      setEngineError(mountError instanceof Error ? mountError.message : String(mountError));
    }
    return () => {
      reportSourceRef.current = null;
      setReportOpen(false);
      destroy?.();
      shadow.innerHTML = "";
    };
  }, [applyExpanded, assetAdded, assetRemoved, assetSaved, data, hostApi, lang, pageHtml, projectId, tr, trackWrite, vocab]);

  // يغادر المستخدم الصفحة وهي ممددة: لا نترك الواجهة مغطاة.
  useEffect(() => () => {
    expandedRef.current = false;
  }, []);

  const assetsHref = useMemo(() => mvSimpleReportStepHref(projectId, "asset-images"), [projectId]);

  let body: React.ReactNode = null;
  if (loading && !data) {
    body = <MvPageLoading label={tr("جارٍ تجهيز تقييم الأصول…")} />;
  } else if (error && !data) {
    body = (
      <MvErrorState
        title={tr("تعذّر فتح تقييم الأصول")}
        description={error}
        onRetry={() => setReloadToken((token) => token + 1)}
      />
    );
  } else if (!hasAssets) {
    body = (
      <MvEmptyState
        icon={<Boxes className="h-6 w-6" />}
        title={tr("لا توجد أصول للتقييم بعد")}
        description={tr("أنشئ المجلدات والأصول وأضف صورها من تبويب «الأصول»، ثم ارجع هنا لتقييمها.")}
        action={
          <Button type="button" size="sm" className="bg-[#0C447C] hover:bg-[#0a3a66]" onClick={() => navigate(assetsHref)}>
            {tr("الانتقال إلى الأصول")}
          </Button>
        }
      />
    );
  }

  return (
    <MvWorkflowPageFrame
      className={cn(
        "bg-[var(--color-background-primary)]",
        expanded && "fixed inset-0 z-[1000] h-[100dvh] w-screen bg-[#eef1f3]",
      )}
      dir={dir}
    >
      {!expanded ? (
        <MvProjectReportHeader
          compact
          projectId={projectId}
          project={data?.project ?? undefined}
          activeStep="asset-valuation"
          breadcrumbs={[{ label: tr("تقييم الأصول") }]}
        />
      ) : null}
      <main className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {body}
        {engineError ? (
          <div className="m-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-bold text-red-800">
            {tr("تعذّر تشغيل صفحة التقييم")}: {engineError}
          </div>
        ) : null}
        <div ref={hostRef} className={hasAssets ? "h-full w-full" : "hidden"} />
      </main>
      <MvAssetReportImageDialog
        open={reportOpen && reportSourceRef.current != null}
        onClose={() => setReportOpen(false)}
        projectId={projectId}
        source={reportSourceRef.current}
        loadDetail={hostApi.loadDetail}
        lang={lang}
        onOpenReport={() => {
          setReportOpen(false);
          navigate(mvSimpleReportStepHref(projectId, "final-report"));
        }}
      />
      {!reportOpen ? <MvAssetFinalValueDialog sync={finalValue} /> : null}
    </MvWorkflowPageFrame>
  );
}
