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
  readPlate(id: string, key: string): Promise<AssetValuationPlateRead>;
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
  /** ترجمة نصوص الصفحة (عربي ← إنجليزي في الواجهة الإنجليزية؛ بدونها تبقى عربية). */
  tr?(text: string): string;
  /** اتجاه الصفحة؛ «ltr» يعكس السحب والأسهم ومواضع القوائم. الافتراضي «rtl». */
  dir?: "rtl" | "ltr";
}

/** يركّب صفحة «تقييم الأصول» داخل ‎shadowRoot‎ ويعيد دالة الإزالة. */
export function mountAssetValuation(root: ShadowRoot, host: AssetValuationHost): () => void;
