/** ملاحظة صوتية من تبويب الأصول (تُشغَّل في بطاقة «الملاحظة الصوتية»). */
export interface AssetValuationVoice {
  /** مفتاح ثابت للملاحظة (fileId أو الرابط) — يربط نص المقطع بها. */
  key: string;
  src: string;
}

/** صورة من صور الأصل في تبويب الأصول. */
export interface AssetValuationImage {
  /** مفتاح ثابت للصورة (fileId أو ‎_id‎ أو الرابط). */
  key: string;
  src: string;
  name?: string;
  /** محددة للتقرير (‎includeInReport‎). */
  report: boolean;
}

export interface AssetValuationDetail {
  images: AssetValuationImage[];
  /** الصورة الرئيسية الملتقطة في تطبيق المعاينة (إن وُجدت). */
  mainKey: string | null;
  voice: AssetValuationVoice[];
}

/** أصل من تبويب الأصول بالشكل الذي يحتاجه المحرّك. */
export interface AssetValuationHostAsset {
  /** معرّف مجلد الأصل (يُستخدم في ‎PATCH /subprojects/:id‎). */
  id: string;
  name: string;
  /** مسار مجلد الأصل في تبويب الأصول. */
  city: string;
  /** عدد صور الأصل. */
  n: number;
  /** عدد الصور المحددة للتقرير. */
  sel: number;
  desc: string | null;
  notes: string | null;
  qty: number | string | null;
  cond: string | null;
  brand: string | null;
  model: string | null;
  year: number | string | null;
  km: number | string | null;
  loc: string | null;
  assetType: string | null;
  voice: AssetValuationVoice[];
  valuation: Record<string, unknown> | null;
}

/** نتيجة قراءة صورة لوحة البيانات. */
export interface AssetValuationPlateRead {
  key: string;
  at: string;
  engine: "ai" | "ocr";
  isNameplate: boolean;
  fields: Array<{ key: string; value: string }>;
  extra: Array<{ label: string; value: string }>;
  text: string;
}

/** نتيجة تحويل ملاحظة صوتية إلى نص. */
export interface AssetValuationVoiceTranscript {
  key: string;
  at: string;
  engine: "ai";
  model: string;
  /** هل في المقطع كلام مفهوم. */
  hasSpeech: boolean;
  text: string;
}

export interface AssetValuationHost {
  /** مفتاح التخزين المحلي للمسودات غير المحفوظة وحالة الواجهة. */
  draftKey: string;
  settings: Record<string, unknown> | null;
  folders: string[];
  assets: AssetValuationHostAsset[];
  /** وضع «تمديد الصفحة» عند التركيب. */
  expanded: boolean;
  setExpanded(on: boolean): void;
  saveAsset(id: string, body: Record<string, unknown>): Promise<unknown>;
  saveSettings(settings: Record<string, unknown>): Promise<unknown>;
  loadDetail(id: string): Promise<AssetValuationDetail>;
  saveSelection(id: string, changes: Array<{ key: string; include: boolean }>): Promise<unknown>;
  deleteImage(id: string, key: string): Promise<unknown>;
  /** يرفع الصور إلى الأصل ويُحلّ عند اكتمال الرفع. */
  uploadImages(id: string, files: File[]): Promise<unknown>;
  /** يقرأ صورة اللوحة؛ ‎src‎ مصدر الصورة المعروضة ليُرسل منها نسخة مصغّرة بدل تنزيل الأصل على الخادم. */
  readPlate(id: string, key: string, src?: string): Promise<AssetValuationPlateRead>;
  /** اسم المشروع — يُضاف لاسم ملف «تصدير إكسل» بعد اسم الخيار المختار. */
  projectName?: string;
  /** يقرأ رقمًا مكتوبًا بأي لوحة مفاتيح («12٫5»، «١٬٢٠٠»، «۱۲»)؛ بدونه القراءة القديمة. */
  parseNumber?(value: unknown): number | null;
  /** القيمة النهائية للأصل (‎mv-asset-final-value.ts‎): نفس معادلة الرأي والإكسل وحزمة «قيمة». */
  assetFinalValue?(input: { opinion: number | null; quantity: number | null; removeDecimals: boolean }): { unit: number; total: number } | null;
  /** نسبة الحالة للمقارن (‎mv-asset-condition-adjustment.ts‎): (درجة المقارن − درجة الأصل) × 10، أو ‎null‎ بلا حساب. بدونها لا حساب تلقائي. */
  conditionAdjustment?(assetCondition: string, comparableCondition: string): number | null;
  /** يملك المستخدم تعديل بيانات الأصول (‎asset_data.edit‎)؛ ‎false‎ = صفحة للعرض فقط فلا تُنشأ المقارنات التلقائية. بدونها يُعدّ قابلًا للتعديل. */
  canEdit?(): boolean;
  /** تحديث المقارنات من بيانات الأصل (‎mv-asset-comp-sync.ts‎): لقطة الخانات المشتركة ← المقارنات التي ما زالت بقيمتها تأخذ قيمة الأصل الجديدة. بدونها لا تحديث. */
  compSyncPlan?(
    base: Record<string, unknown> | null | undefined,
    current: Record<string, unknown>,
    rows: ReadonlyArray<{ id: string; values: Record<string, string | null | undefined> }>,
  ): { changes: Array<{ row: string; field: string; from: string; to: string }>; base: Record<string, string>; fields: string[] };
  /** سنة «تاريخ التقييم» في بيانات التقرير: سنة التقييم الافتراضية في أسلوب التكلفة. بدونها سنة الجهاز. */
  valuationYear?: number | null;
  /** يحوّل ملاحظة صوتية إلى نص (Gemini على الخادم). بدونها لا يظهر التحويل في بطاقة الملاحظة الصوتية. */
  transcribeVoice?(id: string, clip: { key: string; src: string }): Promise<AssetValuationVoiceTranscript>;
  updateAsset(id: string, change: { name?: string; folder?: string }): Promise<unknown>;
  deleteAsset(id: string): Promise<unknown>;
  createFolder(path: string): Promise<unknown>;
  createAsset(name: string, folder: string): Promise<AssetValuationHostAsset>;
  /** يعيد تسمية المجلد ويعيد مساره الجديد. */
  renameFolder(path: string, name: string): Promise<string>;
  deleteFolder(path: string): Promise<unknown>;
  /** يعيد جلب البيانات وتركيب الصفحة. */
  reload(): void;
  /** إعدادات التقييم الافتراضية المحفوظة للمستخدم (أو null). */
  template: { updatedAt: string | null; source: string | null } | null;
  /** يحفظ قوائم وجداول المشروع (وشكل الجداول) كإعدادات المستخدم الافتراضية. */
  saveTemplate(settings: Record<string, unknown>): Promise<unknown>;
  /** يستبدل إعدادات المشروع بإعدادات المستخدم الافتراضية ثم يعيد تركيب الصفحة. */
  applyTemplate(): Promise<unknown>;
  /** يفتح صفحة «إعدادات التقييم». */
  openSettings(): void;
  /** يستلم من الصفحة مصدر بيانات «صورة للتقرير» عند التركيب. */
  reportSource?(source: AssetReportSource): void;
  /** زر «صورة للتقرير» في رأس الصفحة. */
  openReportImage?(): void;
  /** ترجمة نصوص الصفحة (عربي ← إنجليزي في الواجهة الإنجليزية؛ بدونها تبقى عربية). */
  tr?(text: string): string;
  /** اتجاه الصفحة؛ «ltr» يعكس السحب والأسهم ومواضع القوائم. الافتراضي «rtl». */
  dir?: "rtl" | "ltr";
  /**
   * تضعه الصفحة عند التركيب: يدمج أصول الخادم (تحديث زميل) دون هدم الصفحة.
   * ‎changedMedia‎: معرّفات أصول تغيّرت صورها أو ملاحظاتها الصوتية فتُعاد للتحميل.
   * يرجع ‎false‎ إن تعذّر الدمج (تعديل غير محفوظ أو طلب جارٍ) فيعيد المضيف بناء الصفحة.
   */
  applyRemote?(assets: AssetValuationHostAsset[], folders: string[], changedMedia: Set<string>): boolean;
}

/* ───────── «صورة للتقرير»: بيانات الأصل وحساباته كما تعرضها الصفحة ───────── */

export type AssetReportMethod = "market" | "cost";

export interface AssetReportOpinion {
  /** قيمة الوحدة قبل التصفية (المقارن المعتمد بعد التسويات، أو قيمة الوحدة بأسلوب التكلفة). */
  base: number | null;
  /** نسبة التصفية % عند تفعيلها. */
  factor: number | null;
  /** رأي قيمة الوحدة (بعد التصفية وإزالة الكسر العشري إن فُعّلت). */
  unit: number | null;
  qty: number;
  total: number | null;
}

export interface AssetReportCompRow {
  n: number;
  adopted: boolean;
  desc: string;
  price: number | null;
  bid: number | null;
  basis: "price" | "bid";
  /** قيمة كل عمود مواصفات في المقارن ونسبة تعديله. */
  f: Record<string, { v: string; k: number | null }>;
  sum: number;
  after: number | null;
  src: string;
  url: string;
}

export interface AssetReportCostCell {
  id: string;
  label: string;
  /** يظهر فقط عند تفعيل خيار في الأصل (الخردة، التقادم…). */
  group: string | null;
  lock: boolean;
  v: number | string | null;
  f: "money" | "pct" | "num" | "year" | "text";
  /** قيمة معدّلة يدويًا بدل المحسوبة. */
  manual?: boolean;
}

export interface AssetReportAsset {
  id: string;
  name: string;
  folder: string;
  category: string;
  atype: string;
  desc: string;
  notes: string;
  method: AssetReportMethod;
  done: boolean;
  /** «✓ التقييم مكتمل» محفوظ — وحده يسمح بإنتاج صورة حسابات القيمة للتقرير. */
  complete: boolean;
  /** تعديلات غير محفوظة في الصفحة. */
  dirty: boolean;
  useF: boolean;
  round: boolean;
  /** أعمدة جدول الأصل الظاهرة وقيمها. */
  spec: Array<{ id: string; label: string; kind: string; value: string }>;
  market: {
    cols: Array<{ id: string; label: string; pct: boolean; pctLabel: string }>;
    subject: Record<string, string>;
    rows: AssetReportCompRow[];
    avg: number | null;
    adopted: number | null;
    opinion: AssetReportOpinion;
  };
  cost: { has: boolean; cols: AssetReportCostCell[]; opinion: AssetReportOpinion };
}

export interface AssetReportModel {
  assets: AssetReportAsset[];
  currency: string;
  /** عناوين الأعمدة الثابتة كما سمّاها المستخدم. */
  headers: Record<"n" | "adopt" | "desc" | "price" | "bid" | "sum" | "after" | "src" | "url" | "f" | "opr" | "tot", string>;
  /** ظهور الأعمدة الثابتة في الصفحة. */
  show: Record<"desc" | "price" | "bid" | "src" | "url" | "opr" | "tot", boolean>;
}

export interface AssetReportSource {
  model(ids?: string[]): AssetReportModel;
  current(): string | null;
  /** المجلد المحدد في قائمة الأصول (null = كل المجلدات). */
  folder(): string | null;
  inFolder(): string[];
  all(): string[];
}

/** يركّب صفحة «تقييم الأصول» داخل ‎shadowRoot‎ ويعيد دالة الإزالة. */
export function mountAssetValuation(root: ShadowRoot, host: AssetValuationHost): () => void;
