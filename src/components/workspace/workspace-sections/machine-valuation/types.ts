import type { MvColumnFormatKind } from "@/lib/mv-hyperformula";
import type { MvValuationAccountingStore } from "./mv-valuation-accounting-store";
import type { MvClientDocumentsStore } from "./mv-client-documents-store";
import type { MvReportCustomField, MvReportCustomSection } from "./mv-report-custom-fields";
import type { MvReportDataModel } from "./mv-report-data-models";
import type { MvTaqeemListSummary } from "./mv-taqeem-status";

export type { MvReportCustomField, MvReportCustomFieldType, MvReportCustomSection } from "./mv-report-custom-fields";

export type MvCellFontFamily =
  | "default"
  | "sans"
  | "display"
  | "serif"
  | "mono";

export type MvCellTextAlign = "start" | "center" | "end";

/** قسم نطاق العمل ضمن قوالب التقرير الافتراضية للشركة. */
export interface MvCompanyReportScopeDefaults {
  complianceStatement?: string;
  independenceStatement?: string;
  intendedUseStatement?: string;
  scopeOfWorkDetails?: string;
  valuationBasisDefinition?: string;
  valuePremiseDefinition?: string;
  useRestriction?: string;
  externalSpecialistUse?: string;
  esgConsiderations?: string;
  informationSources?: string;
}

/** قسم الأصل والمنهجية والمعاينة ضمن قوالب التقرير الافتراضية للشركة. */
export interface MvCompanyReportMethodologyDefaults {
  assetSubjectDescription?: string;
  assetDetailedDescription?: string;
  methodologyRationale?: string;
  costApproachDetails?: string;
  salvageValueDescription?: string;
  physicalDepreciationDescription?: string;
  functionalObsolescenceDescription?: string;
  economicObsolescenceDescription?: string;
}

/** قسم الافتراضات ضمن قوالب التقرير الافتراضية للشركة. */
export interface MvCompanyReportAssumptionsDefaults {
  generalAssumptions?: string;
  specialAssumptions?: string;
}

export interface MvCompanyReportCustomSection {
  id: string;
  sectionNumber?: string;
  title: string;
  body: string;
}

/**
 * A company-owned final-report model.  It is intentionally separate from the
 * report-data model: the latter controls form fields, while this one controls
 * the sections and definitions that are rendered in the finished report.
 */
export interface MvCompanyReportSectionModelItem {
  id: string;
  title: string;
  body: string;
  visibleInReport?: boolean;
  /** True only after an administrator intentionally replaces system text. */
  overrideSystemContent?: boolean;
}

export interface MvCompanyReportSectionModelSection {
  id: string;
  title: string;
  sectionNumber?: string;
  visibleInReport?: boolean;
  /** Existing system-report anchor used by the built-in detailed model. */
  systemAnchor?: string;
  items: MvCompanyReportSectionModelItem[];
}

export interface MvCompanyReportSectionModel {
  id: string;
  name: string;
  visibleInReport?: boolean;
  isDefault?: boolean;
  sections: MvCompanyReportSectionModelSection[];
}

export interface MvCompanyReportSystemTemplate {
  templateId?: string | null;
  outputFormat?: "pdf" | "pptx" | null;
  customTemplates?: MvCompanyReportSystemTemplateDefinition[];
}

/** One row of the executive-summary table: a report-data field and its label. */
export interface MvCompanyReportSummaryTableField {
  id: string;
  /** Report-data source key (system key such as `clientName`, or `field:<id>`). */
  sourceKey: string;
  label: string;
  type?: "text" | "textarea" | "number" | "date";
  /** Own value text for the row; may contain `{{variables}}`. Overrides the field value. */
  valueTemplate?: string;
}

/** Two-column table (field name | value) shown in the report's executive summary. */
export interface MvCompanyReportSummaryTable {
  enabled: boolean;
  title?: string;
  /** Width of the field-name column, in percent of the table width. */
  labelColumnPct?: number;
  fields: MvCompanyReportSummaryTableField[];
}

export interface MvCompanyReportSystemTemplateDefinition {
  id: string;
  name: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
  canvasElements?: MvCompanyReportTemplateCanvasElement[];
  summaryTable?: MvCompanyReportSummaryTable;
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    coverText: string;
    text: string;
    mutedText: string;
    pageBackground: string;
    headerBackground: string;
    footerBackground: string;
    closingPrimary?: string;
    closingSecondary?: string;
    closingText?: string;
  };
  typography: {
    fontFamily: string;
    headingFontFamily: string;
    baseFontSize: number;
    headingScale: number;
    lineHeight: number;
    fontWeight: number;
    googleFontUrl?: string;
  };
  assets: {
    coverBackgroundImage?: string | null;
    closingBackgroundImage?: string | null;
    portraitPageBackgroundImage?: string | null;
    landscapePageBackgroundImage?: string | null;
    headerImage?: string | null;
    footerImage?: string | null;
  };
  layout: {
    backgroundFit: "cover" | "fill";
    contentAlign: "right" | "center" | "left";
    logoPosition: "right" | "center" | "left";
    pageMarginMm: number;
    headerHeightMm: number;
    footerHeightMm: number;
    coverOverlayOpacity: number;
    borderRadiusPx: number;
    showHeader: boolean;
    showFooter: boolean;
    showLogo: boolean;
    showWatermark: boolean;
    coverColorMode?: "solid" | "gradient";
    coverGradientAngle?: number;
    closingColorMode?: "solid" | "gradient";
    closingGradientAngle?: number;
    closingOverlayOpacity?: number;
  };
}

export type MvCompanyReportTemplateCanvasPage = "cover" | "interior" | "closing";
export type MvCompanyReportTemplateCanvasElementKind = "text" | "logo" | "shape" | "image" | "binding";
export type MvCompanyReportTemplateCanvasBinding =
  | "companyName"
  | "reportContent"
  | "footerContent"
  | "reportTitle"
  | "clientName"
  | "commercialRegistration"
  | "companyManagerName"
  | "companyManagerMembership"
  | "reportReference"
  | "reportDate";
export type MvCompanyReportTemplateCanvasShape =
  | "rectangle"
  | "rounded"
  | "circle"
  | "pill"
  | "line"
  | "triangle"
  | "diamond"
  | "hexagon"
  | "star"
  | "arrow"
  | "chevron"
  | "speech";

export interface MvCompanyReportTemplateCanvasElement {
  id: string;
  name: string;
  page: MvCompanyReportTemplateCanvasPage;
  kind: MvCompanyReportTemplateCanvasElementKind;
  binding?: MvCompanyReportTemplateCanvasBinding;
  shapeType?: MvCompanyReportTemplateCanvasShape;
  text?: string;
  imageDataUrl?: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  zIndex: number;
  opacity: number;
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  textAlign?: "right" | "center" | "left";
  locked?: boolean;
  hidden?: boolean;
}

/** قوالب التقرير النهائي الافتراضية على مستوى الشركة. */
export interface MvCompanyReportDefaults {
  scope?: MvCompanyReportScopeDefaults;
  methodology?: MvCompanyReportMethodologyDefaults;
  assumptions?: MvCompanyReportAssumptionsDefaults;
  customSections?: MvCompanyReportCustomSection[];
  reportSectionModels?: MvCompanyReportSectionModel[];
  letterhead?: MvCompanyReportSystemTemplate;
}

/** قسم واحد ضمن بنية قالب الذكاء الاصطناعي المستخرجة من PDF مرفوع. */
export interface MvCompanyAiReportTemplateSection {
  id?: string;
  title?: string;
  order?: number;
  description?: string;
  /** مفاتيح تشير إلى عناصر `MvCompanyAiReportTemplate.dynamicVariables`. */
  dynamicVariables?: string[];
}

/** متغير ديناميكي واحد ضمن قالب الذكاء الاصطناعي — يربط مفتاحاً بمصدر بيانات المشروع. */
export interface MvCompanyAiReportTemplateVariable {
  key?: string;
  label?: string;
  source?: string;
}

/**
 * قالب تقرير مُستخرج بالذكاء الاصطناعي من ملف PDF مرفوع (لوحة إدارة الشركة).
 * `sections`/`dynamicVariables` تصف بنية القالب المصدر لاستخدامها في تركيب
 * صفحات التقرير النهائي ديناميكياً — وليست بيانات وصفية فقط.
 */
export interface MvCompanyAiReportTemplate {
  id: string;
  name: string;
  analysisSummary?: string;
  sourceFileName?: string;
  coverImageDataUrl?: string | null;
  pageImageDataUrl?: string | null;
  landscapePageImageDataUrl?: string | null;
  theme?: Record<string, unknown>;
  layout?: Record<string, unknown>;
  sections?: MvCompanyAiReportTemplateSection[];
  dynamicVariables?: MvCompanyAiReportTemplateVariable[];
}

export interface MvCellStyle {
  backgroundColor?: string;
  textColor?: string;
  fontSize?: number;
  fontFamily?: MvCellFontFamily;
  fontWeight?: "normal" | "bold";
  textAlign?: MvCellTextAlign;
}

/** حالة المشروع (تحديث يدوي): جديد → مراجعة → معتمدة */
/** حالة المشروع. القيم القديمة `review`/`approved` تُطبَّع إلى `in_progress`/`completed`. */
export type MvProjectWorkflowStatus = "new" | "in_progress" | "completed" | "on_hold" | "cancelled";

/** مرحلة المشروع في دورة العمل. */
export type MvProjectStage =
  | "new"
  | "inspection"
  | "audit"
  | "valuation"
  | "review"
  | "client_approval"
  | "final_report"
  | "qima"
  | "client_received";

export type MvProjectReportType = "simple" | "advanced";

export interface MvReportTeamMember {
  id: string;
  name: string;
  title?: string;
  membershipNo?: string;
  role?: string;
}

export interface MvReportEditableSection {
  id: string;
  sectionNumber?: string;
  title: string;
  body: string;
  /**
   * مرتكز يتم بعده إدراج هذا القسم المخصّص (مثل `mv-toc-9` لإدراجه بعد الغرض،
   * أو `report-cover` للإدراج بعد الغلاف). عند عدم التحديد، يُلحَق في النهاية
   * قبل المرفقات للحفاظ على التوافق مع المشاريع القديمة.
   */
  insertAfterAnchorId?: string;
  companyDefaultSectionId?: string;
  /** Source identity for a section hydrated from the selected company model. */
  reportSectionModelId?: string;
  reportSectionModelSectionId?: string;
}

export type MvReportInsertedBlockKind = "heading" | "paragraph" | "image";

export interface MvReportInsertedBlock {
  id: string;
  anchorId: string;
  kind: MvReportInsertedBlockKind;
  content?: string;
  imageDataUrl?: string;
  caption?: string;
  /**
   * Determines whether the block renders BEFORE the section's main narrative
   * or AFTER it. Inferred at insert time from the click position relative to
   * the section's body so the block lands roughly where the user clicked.
   * Defaults to "after" for backwards compatibility.
   */
  position?: "before" | "after";
  /**
   * صورة: محاذاة على الصفحة. تتيح للمستخدم وضع الصورة في اليمين/المنتصف/اليسار
   * بدون الحاجة لتغيير ترتيب الكتل.
   */
  align?: "start" | "center" | "end";
  /** صورة: عرض الصورة بالمئة من عرض القسم. */
  widthPercent?: number;
}

export type MvReportPageOrientationPreference = "portrait" | "landscape";

export interface MvProjectReportData {
  /** Company report-data model selected for this simplified project. */
  reportDataModelId?: string;
  /**
   * The project's own copy of its report-data model. Keeps the report's
   * sections, labels and field types intact if the company later edits or
   * deletes the original model.
   */
  reportDataModelSnapshot?: MvReportDataModel;
  /** Company final-report content model selected once for this project. */
  reportSectionModelId?: string;
  reportReference?: string;
  reportTitle?: string;
  assetSingularPlural?: string;
  valuationMethod?: string;
  valuationPurpose?: string;
  valuePremise?: string;
  valuePremiseDefinition?: string;
  valuationBasis?: string;
  valuationBasisDefinition?: string;
  includeAssetImages?: boolean;
  includeValuationAccountImages?: boolean;
  reportIssueDate?: string;
  /** تاريخ اتفاقية نطاق العمل (إن وُجد) — يظهر في «التواريخ المستخدمة». */
  agreementDate?: string;
  inspectionDate?: string;
  valuationDate?: string;
  clientId?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  clientLegalType?: string;
  clientActivity?: string;
  clientRepresentativeName?: string;
  clientRepresentativeRole?: string;
  intendedUsers?: string;
  intendedUse?: string;
  valuationFirmName?: string;
  valuationFirmLicense?: string;
  valuationFirmAddress?: string;
  leadValuerName?: string;
  leadValuerTitle?: string;
  leadValuerMembershipNo?: string;
  reportTypeLabel?: string;
  standardsVersion?: string;
  scopeOfWorkDetails?: string;
  useRestriction?: string;
  externalSpecialistUse?: string;
  esgConsiderations?: string;
  informationSources?: string;
  assetSubjectDescription?: string;
  assetDetailedDescription?: string;
  inspectionLocation?: string;
  inspectionMapUrl?: string;
  currencyLabel?: string;
  methodologyRationale?: string;
  costApproachDetails?: string;
  /**
   * معدّو هذا التقرير بالترتيب الظاهر في «رأي القيمة».
   * الاسم/الوظيفة/العضوية لقطات احتياطية؛ الهوية والتوقيع يُحسمان من إعدادات الشركة عبر `id`.
   */
  valuationTeam?: MvReportTeamMember[];
  /** @deprecated استخدم `generalAssumptions`. يُبقى للتوافق العكسي. */
  importantAssumptions?: string;
  /** افتراضات عامة (سابقاً «افتراضات مهمة») — تُقرأ من لوحة الشركة افتراضياً. */
  generalAssumptions?: string;
  specialAssumptions?: string;
  finalValue?: number | null;
  finalValueWords?: string;
  /** قالب إخراج التقرير المختار داخل خطوات المشروع البسيط. */
  reportTemplateId?: string;
  /** قالب Word المختار لهذا المشروع من قوالب الشركة. */
  wordTemplateId?: string;
  /** قالب PowerPoint المختار لهذا المشروع من قوالب الشركة. */
  pptxTemplateId?: string;
  /**
   * وضع عرض التقرير: مسودة = علامة مائية «مسودة» على كل الصفحات
   * وإخفاء صور التوقيع في جدول 24.0 رأي القيمة.
   */
  reportPresentationDraft?: boolean;
  /** محتوى HTML — مرفق مستندات مستلمة من العميل */
  receivedClientDocumentsHtml?: string;
  /**
   * عدد صور مستندات العميل في الصف (ومثله في الارتفاع): 1 → صفحة بصورة واحدة،
   * 2 → 2×2، 3 → 3×3. يُستخدم في مرفق 3 ودمج Word.
   */
  clientDocumentsImagesPerRow?: 1 | 2 | 3;
  /** عدد صور الأصول في الصف عند دمج قالب Word. */
  wordAssetImagesPerRow?: 1 | 2 | 3 | 4 | 5 | 6;
  /** 0 = automatic by rendered height; otherwise the maximum valuation images on a Word page. */
  wordValuationImagesPerPage?: number;
  /** عدد صور الأصول في صف شريحة PowerPoint. */
  pptxAssetImagesPerRow?: 1 | 2 | 3 | 4 | 5 | 6;
  /** 0 = automatic by rendered height; otherwise the maximum valuation images on a slide. */
  pptxValuationImagesPerSlide?: number;
  /** عدد صور مرفقات العميل في صف شريحة PowerPoint. */
  pptxClientImagesPerRow?: 1 | 2 | 3 | 4 | 5 | 6;
  /** جودة إعادة ترميز الصور داخل تقرير Word كنسبة مئوية. */
  wordImageQuality?: 60 | 70 | 80 | 90 | 95 | 100;
  /** محتوى HTML — شهادة التسجيل في بوابة «تقييم» */
  sceRegistrationCertificateHtml?: string;
  /** تعديلات نصية مباشرة داخل صفحة إعداد التقرير، بما يشمل القيم الديناميكية. */
  reportTextOverrides?: Record<string, string>;
  /** محتوى HTML — نص المقدمة الإضافي داخل صفحة إعداد التقرير. */
  reportIntroExtraHtml?: string;
  /** محتوى HTML — أقسام التقرير المهنية القابلة للتحرير. */
  reportNarrativeB1?: string;
  reportNarrativeB2?: string;
  reportNarrativeB3?: string;
  reportNarrativeB4?: string;
  /** أقسام إضافية يضيفها المستخدم داخل التقرير. */
  reportEditableSections?: MvReportEditableSection[];
  /** كتل مضافة من قائمة النقر داخل صفحات التقرير. */
  reportInsertedBlocks?: MvReportInsertedBlock[];
  /**
   * مرتكزات الأقسام المخفية من التقرير (يستخدمها المستخدم لحذف قسم كامل
   * بدلاً من تصفير قيمه). الترتيب يبقى ثابتاً وما يليها ينزاح للأعلى تلقائياً.
   */
  reportHiddenAnchorIds?: string[];
  /** اتجاهات صفحات التقرير اليدوية، مفاتيحها anchor الصفحة أو معرف الصورة. */
  reportPageOrientations?: Record<string, MvReportPageOrientationPreference>;
  /** حقول يضيفها المستخدم داخل أقسام بيانات التقرير. */
  customFields?: MvReportCustomField[];
  /** أقسام إضافية يضيفها المستخدم في نهاية صفحة بيانات التقرير. */
  customSections?: MvReportCustomSection[];
}

export interface MvProjectLocation {
  id?: string;
  name?: string;
  region: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  mapUrl?: string;
  primaryPhone?: string;
  secondaryPhone?: string;
  /** ملاحظات حرة على موقع المعاينة (دالة بالواجهة بدل الرقم الاحتياطي) */
  notes?: string;
}

export type MvProjectContactType = "primary" | "secondary";

export interface MvProjectContact {
  type: MvProjectContactType;
  phone: string;
  locationId?: string;
  locationIndex?: number;
  locationName?: string;
}

export interface MvInspectionAssignment {
  id: string;
  inspectorUserId: string;
  inspectorName: string;
  locationIds?: string[];
  assignedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type MvInspectorLogicalFileType =
  | "pdf"
  | "excel"
  | "word"
  | "image"
  | "video"
  | "audio"
  | "other";

/** يطابق عنصر `inspectorFiles` من الـ API بعد الرفع */
export interface MvInspectorFile {
  id: string;
  name: string;
  type: MvInspectorLogicalFileType;
  url: string;
  uploadedBy: string | null;
  createdAt: string;
  storage?: "digitalocean" | "gridfs" | "external";
  mimeType?: string;
  spacesKey?: string;
  gridFsFileId?: string;
  sizeBytes?: number;
  locationIds?: string[];
}

export interface MvProject {
  _id: string;
  name: string;
  /** معرّف الشركة (نفس `companies._id`) */
  companyId?: string | null;
  /**
   * الرقم التسلسلي للتقرير داخل الشركة (1, 2, 3, ...).
   * ثابت بعد الإنشاء؛ يُستخدم كمعرّف مرئي للتقرير.
   */
  displayNumber?: number | null;
  /** الرقم المرجعي المنسّق حسب إعدادات الشركة، مثل SV000001. */
  referenceNumber?: string | null;
  createdAt: string;
  updatedAt: string;
  subProjectCount?: number;
  sheetCount?: number;
  /** إجمالي صور الأصول (يُحسب في قائمة المشاريع). */
  assetImageCount?: number;
  /** عدد صور الأصول المحددة فعلياً للتقرير من قاعدة البيانات. */
  selectedAssetImageCount?: number;
  /** بصمة صور التقرير ومرفقاته؛ تتغير مع أي إضافة أو حذف أو ترتيب أو تحديد. */
  reportMediaStamp?: string;
  /** عدد مجلدات صور الأصول (pic assets). */
  picAssetCount?: number;
  /** عدد الأصول المحدّدة «التقييم مكتمل» في «تقييم الأصول» (يُحسب في قائمة المشاريع). */
  valuedAssetCount?: number;
  /** ملخص آخر فحص «الرفع على قيمة» (قائمة المشاريع فقط)؛ ‎null‎ = لم يُفحص. */
  taqeem?: MvTaqeemListSummary | null;
  /** عدد صور حسابات القيمة في إجراءات التقييم (يُحسب في قائمة المشاريع). */
  valuationAccountImageCount?: number;
  /** نسبة التقدّم المحسوبة من الخادم (0–100). */
  progressPct?: number;
  workflowStatus?: MvProjectWorkflowStatus;
  stage?: MvProjectStage;
  reportType?: MvProjectReportType;
  reportData?: MvProjectReportData;
  locations?: MvProjectLocation[];
  contacts?: MvProjectContact[];
  inspectionAssignments?: MvInspectionAssignment[];
  createdByUserId?: string | null;
  createdByName?: string | null;
  inspectorFiles?: MvInspectorFile[];
  /** يُحمَّل من الخادم — حالة دائمة لإجراءات التقييم (مسار النظام). */
  valuationAccountingWorkspace?: MvValuationAccountingStore;
  /** إعدادات صفحة «تقييم الأصول» على مستوى المشروع (الحالات، فئات الأصول وأعمدتها، أعمدة التكلفة). */
  assetValuationSettings?: Record<string, unknown> | null;
  /** مستندات العميل (PDF/صور) لخطوة «ملفات العميل» ومرفق 3. */
  clientDocumentsWorkspace?: MvClientDocumentsStore;
  /** شهادة التسجيل في نظام الهيئة «قيمة» (PDF/صور) لملحق 4. */
  sceCertificateWorkspace?: MvClientDocumentsStore;
  /** عدد صور مستندات العميل (يُحسب في قائمة المشاريع). */
  clientDocumentImageCount?: number;
  /** عدد صور شهادة قيمة (يُحسب في قائمة المشاريع). */
  sceCertificateImageCount?: number;
}

/** يطابق حقول الأصل في الـ API لمجلدات الأصول تحت «2.صور المعاينة» */
export type MvSubProjectAssetType =
  | "vehicles"
  | "machinery"
  | "electronics"
  | "furniture"
  | "other";

/** صورة مرفوعة عبر GridFS (التطبيق) */
export type PicAssetImageGridFs = { fileId: string; url?: never };

/** صورة أو فيديو من نظام تخزين خارجي (التطبيق) — يُحفظ الهيكل كما يُرسل */
export type PicAssetImageExternal = {
  url: string;
  fileId?: never;
  publicId?: string;
  _id?: string;
  createdAt?: string;
  mediaType?: string;
  mimeType?: string;
  duration?: number | null;
  thumbnailUrl?: string | null;
  /** اختيار إظهار الصورة ضمن التقرير (افتراضي: true) */
  includeInReport?: boolean;
};

export type PicAssetImage = PicAssetImageGridFs | PicAssetImageExternal;

/** ملاحظة صوتية — GridFS أو ملف خارجي */
export type PicAssetVoiceNoteGridFs = { fileId: string; url?: never };
export type PicAssetVoiceNoteExternal = {
  url: string;
  fileId?: never;
  publicId?: string;
  _id?: string;
  createdAt?: string;
  duration?: number;
};
export type PicAssetVoiceNote = PicAssetVoiceNoteGridFs | PicAssetVoiceNoteExternal;

export interface PicAsset {
  /** Image count excluding videos, available on project summaries. */
  photoCount?: number;
  _id: string;
  projectId: string;
  parent: string;
  /** اسم الأصل — يُقرأ ويُحدَّث في ‎assets.name‎. */
  name: string | null;
  /** الاسم الأصلي عند التوليد؛ يبقى ثابتاً بعد الإنشاء. */
  lable: string | null;
  /** كود العميل من عمود Excel. */
  client_code: string | null;
  /** الموظف من عمود Excel المختار عند إنشاء مجلدات الصور. */
  employer: string | null;
  /** يصل كسلسلة لحماية دقة BSON Int64 في JavaScript. */
  val_tech_id: string | null;
  importId?: string | null;
  sheetName?: string | null;
  /** مصدر الأصل: عميل | نظام | تطبيق */
  asset_source?: string | null;
  /** بيانات صف إكسل العميل كما حُفظت في ‎assets.rawData‎. */
  rawData?: Record<string, string | number | boolean | null> | null;
  createdAt: string;
  updatedAt: string;
  isAssetFolder: true;
  writtenDescription: string | null;
  condition: string | null;
  /**
   * ملاحظات نصية حرة على مستوى وثيقة الأصل في كولكشن ‎assets‎
   * (مستقلة عن ‎condition‎ و‎writtenDescription‎، تُقرأ كما هي من قاعدة البيانات).
   */
  notes?: string | null;
  /** يُطبَّع في الـ API (‎vehicle‎ → ‎vehicles‎) */
  assetType: MvSubProjectAssetType | string;
  /** نوع فرعي عند ‎assetType === "other"‎ (مثل ‎sofa‎) */
  subAssetType?: string | null;
  /** الكمية — لأصول ‎other‎ */
  quantity?: number | string | null;
  brand: string | null;
  code: string | null;
  model: string | null;
  manufactureYear: number | string | null;
  kilometersDriven: number | string | null;
  isPresent: boolean;
  createdBy: string | null;
  /** تخزين GridFS (‎fileId‎) و/أو عناوين URL خارجية */
  images: PicAssetImage[];
  /** الصورة الرئيسية في ‎assets.images.main‎ عند وجودها. */
  mainImage?: PicAssetImage | null;
  voiceNotes: PicAssetVoiceNote[];
  isDone: boolean;
  /** وصف الأصل المختار من ‎assets.asset_description‎ (فئة / نوع / اسم). */
  assetDescription?: {
    id: string;
    category: string;
    type: string;
    name: string;
  } | null;
  /** فئة الأصل من ‎assets.category‎. */
  category?: string | null;
  /** نوع الأصل من ‎assets.type‎. */
  type?: string | null;
  /** مكان الأصل كما ورد من Excel أو كما اختاره المستخدم. */
  asset_location?: string | null;
  /** المكان الحالي للأصل بعد نقله، من ‎assets.newAssetLocation‎. */
  newAssetLocation?: string | null;
  /** عند ‎GET project?picAssetMode=summary‎ — عرض أعداد دون جلب المصفوفات */
  imageCount?: number;
  /** عدد صور هذا الأصل المحددة للتقرير، متاح في الملخص قبل تحميل المصفوفة كاملة. */
  reportImageCount?: number;
  voiceNoteCount?: number;
  /** حالة صفحة «تقييم الأصول» لهذا الأصل (المقارنات، أسلوب التكلفة، المواصفات الإضافية). */
  valuation?: Record<string, unknown> | null;
}

export interface MvSubProject {
  _id: string;
  projectId: string;
  /** المجلد الأب؛ ‎`null`‎ في جذر المشروع */
  parent: string | null;
  name: string;
  createdAt: string;
  updatedAt: string;
  sheetCount?: number;
  /** بيانات أصل صور المعاينة (من ‎`assets`‎) عند وجودها */
  picAsset?: PicAsset | null;
}

/** Optional Excel-like extras; backend may persist as opaque JSON */
export interface MvSpreadsheetMeta {
  /** One format per column index, aligned with `headers` */
  columnFormats?: MvColumnFormatKind[];
  /** Pixel width per column, aligned with `headers` */
  columnWidths?: number[];
  /** Number of leading columns kept sticky while scrolling */
  frozenCols?: number;
  /** Optional cell styles aligned with row/column grid */
  cellStyles?: (MvCellStyle | null)[][];
}

export interface MvSheetData {
  _id?: string;
  projectId: string;
  subProjectId?: string;
  name: string;
  headers: string[];
  rows: Record<string, string | number | null>[];
  /** Set when listing sheets without loading full row data */
  rowCount?: number;
  sourceType: "file-import" | "manual";
  sourceFileName?: string;
  createdAt?: string;
  updatedAt?: string;
  /** Column formats, formulas in cells as strings starting with "=" */
  spreadsheetMeta?: MvSpreadsheetMeta;
}

export interface MvDriveFile {
  _id: string;
  projectId: string;
  subProjectId?: string;
  picAssetId?: string;
  name: string;
  scope?: string;
  relativePath?: string;
  folderPath?: string;
  mimeType: string;
  extension?: string;
  sizeBytes: number;
  uploadedAt: string;
  updatedAt: string;
  /** ترتيب العرض داخل المجلد (صور الأصول) */
  displayOrder?: number;
  /** تظهر الصورة في إعداد/تصدير التقرير؛ الافتراضي true للصور القديمة. */
  includeInReport?: boolean;
  /** عند المزامنة من رابط خارجي إلى ‎GridFS‎ — لإخفاء التكرار مع عنصر ‎picAsset‎ */
  sourceUrl?: string;
}

export interface ParsedFileResult {
  sheets: {
    name: string;
    headers: string[];
    rows: Record<string, string | number | null>[];
    spreadsheetMeta?: MvSpreadsheetMeta;
  }[];
  sourceFileName: string;
}

/** Response from POST /api/mv/upload when persist=1 (server saves sheets) */
export interface MvUploadPersistResult {
  persisted: true;
  savedSheets: MvSheetData[];
  saveErrors: string[];
  sourceFileName: string;
  sheetCount: number;
}

export type MvUploadResponse =
  | MvUploadPersistResult
  | (ParsedFileResult & { persisted?: false; saveErrors?: string[] });

export function isMvUploadPersistResult(
  r: MvUploadResponse,
): r is MvUploadPersistResult {
  return "persisted" in r && r.persisted === true;
}

export type MvView =
  | "projects"
  | "sub-project-detail"
  | "workflow"
  | "project-files"
  | "inspector-files"
  | "valuation-workflow"
  | "asset-valuation-workflow"
  | "report-workflow"
  | "report-data-workflow"
  | "client-files-workflow";

export interface MvGeneratedFolderResult {
  photosFolderId: string;
  parentFolderName: string;
  columnName: string;
  totalValues: number;
  createdCount: number;
  existingCount: number;
  folders: MvSubProject[];
}
