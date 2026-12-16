"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Boxes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuthTracking } from "@/components/auth-tracking-provider";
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
import { removeReportImagesOfIncompleteAsset } from "./mv-asset-report-image-publish";
import {
  NO_FOLDER,
  createAssetValuationApi,
  createAssetValuationRegistry,
  hostAssetFromPic,
  readResponseError,
  type AssetValuationRegistry,
} from "./asset-valuation/asset-valuation-host";
import { normalizeValuationSettings } from "./asset-valuation/asset-valuation-defaults";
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
  return { project, settings, folders, assets, registry, template, seeded, conditionsCleaned };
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
      return `<style>${avStyles(ASSET_VALUATION_CSS, lang, tr)}</style>${avMarkup(markup, lang, tr)}`;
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
  const [pendingWrites, setPendingWrites] = useState(0);
  const [hasLocalDraft, setHasLocalDraft] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const expandedRef = useRef(false);
  const dataRef = useRef<AssetValuationData | null>(null);
  const userRef = useRef(user);
  userRef.current = user;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  dataRef.current = data;
  /** «صورة للتقرير»: مصدر بيانات الأصول من الصفحة المركّبة حاليًا. */
  const reportSourceRef = useRef<AssetReportSource | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    ensureFontLoaded();
  }, []);

  const load = useCallback(
    async ({ background = false, signal }: { background?: boolean; signal?: AbortSignal } = {}) => {
      if (!background) {
        setLoading(true);
        setError(null);
      }
      try {
        // إعدادات التقييم الافتراضية لا توقف فتح الصفحة إن تعذّر جلبها
        const templateRequest = fetchValuationSettings().catch(() => null);
        const response = await fetch(
          `/api/mv/projects/${encodeURIComponent(projectId)}?picAssetMode=summary`,
          { credentials: "include", cache: "no-store", signal },
        );
        if (!response.ok) throw new Error(await readResponseError(response));
        const payload = (await response.json()) as { project?: MvProject; subProjects?: MvSubProject[] };
        const template = await templateRequest;
        if (signal?.aborted) return;
        setData(buildAssetValuationData(payload.project ?? null, payload.subProjects ?? [], template));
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
    setPendingWrites((count) => count + 1);
    try {
      return await write();
    } finally {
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
    ],
    paused: loading || pendingWrites > 0 || hasLocalDraft || reportOpen,
    minIntervalMs: 1200,
  });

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
      // اسم ملف «تصدير إكسل» = اسم الخيار + اسم المشروع
      projectName: data.project?.name?.trim() ?? "",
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
        return result;
      },
      saveSettings: (settings) => trackWrite(() => hostApi.saveSettings(vocab.toAr(settings))),
      saveSelection: (id, changes) => trackWrite(() => hostApi.saveSelection(id, changes)),
      deleteImage: (id, key) => trackWrite(() => hostApi.deleteImage(id, key)),
      uploadImages: (id, files) => trackWrite(() => hostApi.uploadImages(id, files)),
      readPlate: (id, key, src) => trackWrite(() => hostApi.readPlate(id, key, src)),
      transcribeVoice: (id, clip) => trackWrite(() => hostApi.transcribeVoice(id, clip)),
      updateAsset: (id, change) => trackWrite(() => hostApi.updateAsset(id, change)),
      deleteAsset: (id) => trackWrite(() => hostApi.deleteAsset(id)),
      createFolder: (path) => trackWrite(() => hostApi.createFolder(path)),
      createAsset: async (name, folder) => assetToPage(await trackWrite(() => hostApi.createAsset(name, folder))),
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
      const previousDestroy = destroy;
      destroy = () => {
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
  }, [applyExpanded, data, hostApi, lang, pageHtml, projectId, tr, trackWrite, vocab]);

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
    </MvWorkflowPageFrame>
  );
}
