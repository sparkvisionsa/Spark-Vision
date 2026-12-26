/** عمود في جدول الأصل (المواصفات) لفئة ما. */
export interface ValuationSpecColumn {
  id: string;
  label: string;
  kl?: string | null;
  /** عمود أساسي: لا يُحذف. */
  base: boolean;
  /** مخفي من جدول الأصل. */
  hidden: boolean;
  cmp?: boolean;
  /** بدون معامل تسوية (%) في المقارنات. */
  nok?: boolean;
  /** مخفي من جدول المقارنات فقط. */
  mch?: boolean;
  /** عمود في المقارنات فقط (لا يظهر في جدول الأصل). */
  mco?: boolean;
  kind?: "cond" | "qty" | string;
}

/** عنصر في قائمة الأعمدة المتاحة للفئة. */
export interface ValuationCatalogItem {
  id: string;
  label: string;
  hidden: boolean;
  kind?: string;
}

/** فئة الأصول: أعمدة جدولها وقائمة «نوع الأصل». */
export interface ValuationType {
  id: string;
  name: string;
  tpl: string;
  alist: string[];
  cols: ValuationSpecColumn[];
  cat: ValuationCatalogItem[];
  trash: ValuationSpecColumn[];
}

/** عمود في جدول أسلوب التكلفة. */
export interface ValuationCostColumn {
  id: string;
  label: string;
  t: string;
  k?: string | null;
  /** ثابت: لا يُخفى. */
  lock?: boolean;
  /** يظهر فقط عند تفعيل الخيار (معامل الخردة، التقادم…). */
  g?: string | null;
  hidden: boolean;
  custom?: boolean;
}

/** ارتفاع صفوف الجدول: مضغوط / عادي (الشكل الحالي) / مريح. */
export type ValuationRowHeight = "c" | "n" | "r";

/** شكل الجداول في الصفحة (حجم العرض، الاحتواء، عروض الأعمدة، ارتفاع الصفوف، وخيارات جدول المقارنات). */
export interface ValuationTableLook {
  spt?: { z?: number; two?: boolean };
  mcz?: number;
  csz?: number;
  fits?: { sp?: boolean; mc?: boolean; cs?: boolean };
  colw?: { sp?: Record<string, number>; mc?: Record<string, number>; cs?: Record<string, number> };
  /** غيابه = «عادي» لكل الجداول (الشكل الحالي). */
  rows?: { sp?: ValuationRowHeight; mc?: ValuationRowHeight; cs?: ValuationRowHeight };
  /** جدول المقارنات: العناوين على سطرين، تلوين الصفوف بالتناوب، تثبيت عمود «الوصف». غيابها = متوقفة. */
  mct?: { two?: boolean; zebra?: boolean; pin?: boolean };
}

/** إعدادات التقييم (بدون أي قيم للأصول): القوائم والجداول والأعمدة. */
export interface ValuationSettings {
  v: 1;
  T2: 1;
  TV: number;
  CCV: number;
  /** قائمة «الحالة»: [الاسم، لون العرض]. */
  CONDS: Array<[string, string]>;
  TYPES: ValuationType[];
  /** أعمدة المقارنات الثابتة المخفية: السعر المطلوب، السوم، الوصف، المصدر، الرابط. */
  MCO: { hp: boolean; hb: boolean; hd: boolean; hs: boolean; hu: boolean };
  CATS: ValuationCatalogItem[];
  CCOLS: ValuationCostColumn[];
  /** عناوين أعمدة معدّلة (مفتاح ← عنوان). */
  HL: Record<string, string>;
  /** أعمدة رأي القيمة المخفية في جدول الأصل. */
  XH: { opr?: boolean; tot?: boolean };
  /** شكل الجداول (يُحفظ في إعدادات المستخدم فقط). */
  UI?: ValuationTableLook;
}

export function valuationDefaults(): ValuationSettings;
export function normalizeValuationSettings(settings: unknown): ValuationSettings;
export function newValuationType(template: string, id?: string, name?: string): ValuationType;
export function valuationCatalog(): Array<{ id: string; label: string; kind: string | null }>;
export function valuationTemplates(): Array<{ id: string; name: string }>;
export function valuationCostDefaults(): ValuationCostColumn[];
export function valuationCostGroups(): Array<{ id: string; label: string }>;
