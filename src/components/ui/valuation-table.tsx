"use client";
import {
  useContext,
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
} from "react";

import {
  Eye, Printer, UserCheck, FileDown, Paperclip, Pencil, MessageCircle, MoreVertical,
  History, Copy, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ImageIcon,
  Building2, User, Hash, Calendar, ArrowUpDown, AlertTriangle, X, Upload, File,
  Trash2, CheckCircle2, Send, Download, Reply, Pin, GripVertical, Save, FileText,
  Target, BookOpen, Layers, Users, GitBranch, Loader2,
} from "lucide-react";

import { LanguageContext } from "@/components/layout-provider";
import { cn } from "@/lib/utils";
import { toApiUrl } from "@/lib/api-url";
import { Checkbox } from "@/components/ui/checkbox";
import type { RealEstateSearchValues } from "@/components/ui/real-estate-search";
import { useProductPermissions } from "@/hooks/use-product-permissions";
import { useAuthTracking } from "@/components/auth-tracking-provider";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// ─── types ────────────────────────────────────────────────────────────────────

type Priority = "normal" | "urgent";
type ValuationStatus =
  | "new"
  | "inspection"
  | "review"
  | "audit"
  | "approved"
  | "sent"
  | "cancelled"
  | "pending";

export type ApiTransaction = {
  id: string;
  assignmentNumber: string;
  authorizationNumber?: string;
  assignmentDate: string;
  valuationPurpose: string;
  intendedUse?: string;
  assignedInspectorIds?: string[];
  valuationBasis: string;
  ownershipType: string;
  valuationHypothesis: string;
  clientId: string;
  clientName?: string;
  branch: string;
  templateId?: string;
  templateName?: string;
  status?: string;
  priority?: string;
  finalAssetValue?: number;
  createdAt: string;
  updatedAt: string;
  templateFieldValues?: Record<string, { label: string; value: string }>;
  evalData?: {
    status?: string;
    finalAssetValue?: number | string;
    ownerName?: string;
    clientName?: string;
    deedNumber?: string;
    cityName?: string;
    neighborhoodName?: string;
    [key: string]: any;
  };
  deedNumber?: string;
  ownerName?: string;
  propertyTypeId?: string;
  cityName?: string;
  neighborhoodName?: string;
  imagesCount?: number;
  attachmentsCount?: number;

  reportId?: string;
  taqeemStatus?: string; // "sent-approver" | "approved" (set by backend)
};

export type TaqeemFilter =
  | "new"
  | "submitted"
  | "sent-approver"
  | "approved"
  | null;

export function getTaqeemState(tx: {
  reportId?: string;
  taqeemStatus?: string;
}): Exclude<TaqeemFilter, null> {
  if (tx.taqeemStatus === "approved") return "approved";
  if (tx.taqeemStatus === "sent-approver") return "sent-approver";
  return String(tx.reportId ?? "").trim() ? "submitted" : "new";
}

type ValuationRow = {
  id: string;
  isDraft: boolean;
  priority: Priority;
  clientLogo: string | null;
  assignment: {
    requester: string;
    template: string;
    referenceNumber: string;
    assignmentNumber: string;
    assignmentDate: string;
    authorizationNumber?: string;
  };
  details: {
    deedNumber?: string;
    plotNumber?: string;
    clientName: string;
    ownerName: string;
    propertyType: string;
    address: string;
    contactNumber?: string;
  };
  value: number;
  status: ValuationStatus;
  timerValue: string;
  isOverdue: boolean;
  attachmentsCount: number;
  imagesCount: number;
  hasUnreadNotes: boolean;
  inspector: string;
  workingOn?: string;
  lastUpdate: string;
  lastUpdateBy: string;
  elapsedLabel: string;
  rawData?: Partial<ApiTransaction>;
};

// ─── API attachment/image types ───────────────────────────────────────────────

type ApiAttachment = {
  id: string;
  transactionId: string;
  name: string;
  originalName: string;
  mimeType: string;
  filePath: string;
  size: number;
  uploadedAt: string;
  type: "pdf" | "image" | "other";
};

type ApiImage = {
  id: string;
  transactionId: string;
  name: string;
  originalName: string;
  mimeType: string;
  filePath: string;
  size: number;
  sortIndex: number;
  uploadedAt: string;
};

type AttachmentFile = {
  id: string;
  name: string;
  originalName: string;
  type: "pdf" | "image" | "other";
  previewUrl: string | null;
  size: number;
  uploadedAt: string;
};

type PendingUpload = {
  id: string;
  file: File;
  name: string;
  preview: string | null;
  type: "pdf" | "image" | "other";
};

type ImageFile = {
  id: string;
  name: string;
  originalName: string;
  previewUrl: string;
  size: number;
  uploadedAt: string;
  sortIndex: number;
};

type PendingImageUpload = {
  id: string;
  file: File;
  name: string;
  preview: string;
};

type EditableTransactionData = {
  assignmentNumber: string;
  authorizationNumber: string;
  assignmentDate: string;
  valuationPurpose: string;
  intendedUse: string;
  valuationBasis: string;
  ownershipType: string;
  valuationHypothesis: string;
  clientId: string;
  branch: string;
  priority: string;
  status: string;
};

type NoteAuthor = { id: string; name: string; role: string; color: string };
type NoteMessage = {
  id: string;
  author: NoteAuthor;
  content: string;
  timestamp: string;
  isPinned: boolean;
  replyTo?: { id: string; content: string; authorName: string };
};

// ─── helpers ──────────────────────────────────────────────────────────────────

function apiUrl(path: string) {
  return toApiUrl(`/api${path}`);
}

function filePreviewUrl(filePath: string): string {
  // Already an absolute URL (Cloudinary, S3, etc.) — use as-is.
  if (filePath.startsWith("http://") || filePath.startsWith("https://")) {
    return filePath;
  }
  // Local upload — prepend leading slash.
  return `/${filePath}`;
}

function attachmentFromApi(a: ApiAttachment): AttachmentFile {
  return {
    id: a.id,
    name: a.name,
    originalName: a.originalName,
    type: a.type,
    previewUrl:
      a.type === "image" || a.type === "pdf"
        ? filePreviewUrl(a.filePath)
        : null,
    size: a.size,
    uploadedAt: a.uploadedAt,
  };
}

function imageFromApi(img: ApiImage): ImageFile {
  return {
    id: img.id,
    name: img.name,
    originalName: img.originalName,
    previewUrl: filePreviewUrl(img.filePath),
    size: img.size,
    uploadedAt: img.uploadedAt,
    sortIndex: img.sortIndex,
  };
}

function formatCurrency(v: number) {
  if (v === 0) return "0.00";
  return v.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
function formatBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}
function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("ar-SA", {
    hour: "2-digit",
    minute: "2-digit",
  });
}
function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("ar-SA", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
function elapsedSince(dateStr: string) {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffH = Math.floor(diffMs / 3600000);
  const diffM = Math.floor((diffMs % 3600000) / 60000);
  const isOverdue = diffH >= 24;
  const label =
    diffH < 1
      ? "أقل من ساعة"
      : diffH < 24
        ? `${diffH} ساعة`
        : (() => {
            const d = Math.floor(diffH / 24);
            const r = diffH % 24;
            return r > 0 ? `${d} يوم و ${r} ساعة` : `${d} يوم`;
          })();
  return {
    label,
    isOverdue,
    timer: `${String(diffH).padStart(2, "0")}:${String(diffM).padStart(2, "0")}:00`,
  };
}
function byLabel(tfv?: Record<string, { label: string; value: string }>) {
  const map: Record<string, string> = {};
  if (!tfv) return map;
  Object.values(tfv).forEach((e) => {
    if (e?.label) map[e.label] = e.value ?? "";
  });
  return map;
}
function mapToRow(tx: ApiTransaction): ValuationRow {
  const bl = byLabel(tx.templateFieldValues);
  const elapsed = elapsedSince(tx.createdAt);
  const ed = tx.evalData ?? {};
  const address =
    [
      ed.cityName ?? tx.cityName ?? bl["المدينة"],
      ed.neighborhoodName ?? tx.neighborhoodName ?? bl["الحي"],
    ]
      .filter(Boolean)
      .join(" - ") ||
    bl["العنوان"] ||
    "N/A";
  return {
    id: tx.id,
    isDraft: false,
    priority: (tx.priority as Priority) ?? "normal",
    clientLogo: null,
    assignment: {
      requester: tx.clientName ?? tx.clientId ?? "—",
      template: tx.templateName ?? tx.templateId ?? "—",
      referenceNumber: tx.id.slice(-6).toUpperCase(),
      assignmentNumber: tx.assignmentNumber || "—",
      assignmentDate: tx.assignmentDate || "—",
      authorizationNumber: tx.authorizationNumber,
    },
    details: {
      deedNumber: ed.deedNumber ?? tx.deedNumber ?? bl["رقم الصك"] ?? undefined,
      plotNumber: bl["رقم القطعة"] ?? undefined,
      clientName: ed.clientName ?? tx.clientName ?? bl["اسم العميل"] ?? "—",
      ownerName: ed.ownerName ?? tx.ownerName ?? bl["اسم المالك"] ?? "N/A",
      propertyType: bl["نوع الأصل"] ?? "N/A",
      address,
      contactNumber: bl["رقم التواصل"] ?? undefined,
    },
    value:
      parseFloat(String(ed.finalAssetValue ?? tx.finalAssetValue ?? 0)) || 0,
    status: (tx.status || ed.status || "new") as ValuationStatus,
    timerValue: elapsed.timer,
    isOverdue: elapsed.isOverdue,
    elapsedLabel: elapsed.label,
    attachmentsCount: tx.attachmentsCount ?? 0,
    imagesCount: tx.imagesCount ?? 0,
    hasUnreadNotes: false,
    inspector: bl["المعاين"] ?? "—",
    workingOn: undefined,
    lastUpdate: new Date(tx.updatedAt).toLocaleString("ar-SA"),
    lastUpdateBy: "—",
    rawData: tx,
  };
}

function applyFilters(
  rows: ValuationRow[],
  f: RealEstateSearchValues | null | undefined,
): ValuationRow[] {
  if (!f) return rows;

  return rows.filter((row) => {
    // ── Text query ────────────────────────────────────────────────────────────
    if (f.query) {
      const q = f.query.toLowerCase();
      const searchable = [
        row.assignment.referenceNumber,
        row.assignment.assignmentNumber,
        row.details.deedNumber ?? "",
        row.assignment.requester,
        row.details.ownerName,
        row.details.clientName,
        row.details.address,
      ]
        .join(" ")
        .toLowerCase();
      if (!searchable.includes(q)) return false;
    }

    // ── Date range ────────────────────────────────────────────────────────────
    if (f.dateFrom || f.dateTo) {
      // Use assignmentDate for "created", updatedAt for "complete"
      const rawDate =
        f.dateType === "complete"
          ? row.lastUpdate // already locale-formatted — we stored it from updatedAt
          : row.assignment.assignmentDate;

      const rowDate = rawDate ? new Date(rawDate).getTime() : NaN;

      if (!isNaN(rowDate)) {
        if (f.dateFrom) {
          const from = new Date(f.dateFrom).getTime();
          if (rowDate < from) return false;
        }
        if (f.dateTo) {
          // Include the full "to" day
          const to = new Date(f.dateTo).getTime() + 86_399_999;
          if (rowDate > to) return false;
        }
      }
    }

    // ── Status ────────────────────────────────────────────────────────────────
    // "-1" = all, "-2" = active (everything except cancelled/sent)
    if (f.status === "-2") {
      if (row.status === "cancelled" || row.status === "sent") return false;
    } else if (f.status !== "-1") {
      // Numeric string → status name map
      const STATUS_MAP: Record<string, ValuationStatus> = {
        "1": "new",
        "2": "inspection",
        "3": "review",
        "4": "audit",
        "5": "approved",
        "6": "sent",
        "7": "cancelled",
        "8": "pending",
      };
      const expected = STATUS_MAP[f.status];
      if (expected && row.status !== expected) return false;
    }

    // ── Region — stored in raw templateFieldValues or evalData; skip if "-1" ─
    // Region is not directly mapped to a row field, so we skip server-side
    // region filtering here (would need city→region lookup table). The city/
    // neighborhood text fields below cover geographic narrowing in practice.

    // ── City (text match) ─────────────────────────────────────────────────────
    if (f.city) {
      const city = f.city.toLowerCase();
      if (!row.details.address.toLowerCase().includes(city)) return false;
    }

    // ── Neighborhood (text match) ─────────────────────────────────────────────
    if (f.neighborhood) {
      const hood = f.neighborhood.toLowerCase();
      if (!row.details.address.toLowerCase().includes(hood)) return false;
    }

    // ── Property type (text match against propertyType field) ─────────────────
    if (f.propertyType) {
      const pt = f.propertyType.toLowerCase();
      if (!row.details.propertyType.toLowerCase().includes(pt)) return false;
    }

    // ── Property category (1=lands, 2=buildings) ──────────────────────────────
    // We don't have a direct category field on ValuationRow, so we do a loose
    // keyword match on propertyType.
    if (f.propertyCategory !== "-1" && f.propertyCategory !== "-2") {
      const cat = f.propertyCategory;
      const pt = row.details.propertyType.toLowerCase();
      if (cat === "1") {
        // Lands
        const landKeywords = ["أرض", "land", "قطعة", "plot"];
        if (!landKeywords.some((kw) => pt.includes(kw))) return false;
      } else if (cat === "2") {
        // Buildings
        const buildingKeywords = [
          "مبنى",
          "عمارة",
          "شقة",
          "فيلا",
          "building",
          "villa",
          "apartment",
        ];
        if (!buildingKeywords.some((kw) => pt.includes(kw))) return false;
      }
    }

    // ── Valuation purpose ──────────────────────────────────────────────────────
    // Stored in rawData.valuationPurpose (numeric string from API)
    if (f.valuationPurpose !== "-1") {
      const raw = row.rawData?.valuationPurpose ?? "";
      if (String(raw) !== f.valuationPurpose) return false;
    }

    // ── Valuation basis ────────────────────────────────────────────────────────
    if (f.valuationBasis !== "-1") {
      const raw = row.rawData?.valuationBasis ?? "";
      if (String(raw) !== f.valuationBasis) return false;
    }

    // ── Ownership type ─────────────────────────────────────────────────────────
    if (f.ownershipType !== "-1") {
      const raw = row.rawData?.ownershipType ?? "";
      if (String(raw) !== f.ownershipType) return false;
    }

    // ── Valuation hypothesis ───────────────────────────────────────────────────
    if (f.valuationHypothesis !== "-1") {
      const raw = row.rawData?.valuationHypothesis ?? "";
      if (String(raw) !== f.valuationHypothesis) return false;
    }

    // ── Draft ─────────────────────────────────────────────────────────────────
    if (f.isDraft !== "-1") {
      const wantDraft = f.isDraft === "1";
      if (row.isDraft !== wantDraft) return false;
    }

    // ── Branch ────────────────────────────────────────────────────────────────
    if (f.branch !== "-1") {
      const raw = row.rawData?.branch ?? "";
      if (String(raw) !== f.branch) return false;
    }

    return true;
  });
}

// ─── PDF helpers ──────────────────────────────────────────────────────────────

/** Opens the PDF/DOCX in a new tab for viewing */
function viewPdf(transactionId: string) {
  window.open(
    toApiUrl(`/api/transactions/${transactionId}/pdf?disposition=inline`),
    "_blank",
  );
}

/** Triggers a browser download */
/** Triggers a browser download */
function downloadPdf(transactionId: string, onStarted?: () => void) {
  const a = document.createElement("a");
  a.href = toApiUrl(
    `/api/transactions/${transactionId}/pdf?disposition=attachment`,
  );
  a.download = `valuation-${transactionId}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  onStarted?.();
}

// ─── Duplicate transaction ────────────────────────────────────────────────────

async function duplicateTransaction(
  row: ValuationRow,
): Promise<ApiTransaction> {
  const raw = row.rawData ?? {};

  // Build a FormData body identical to what NewTransactionPage sends on POST.
  // We omit id / createdAt / updatedAt / attachmentsCount / imagesCount so the
  // server treats this as a brand-new document.
  const fd = new FormData();
  const str = (v: unknown) => (typeof v === "string" ? v : "");

  fd.append("assignmentNumber", str(raw.assignmentNumber));
  fd.append("authorizationNumber", str(raw.authorizationNumber));
  fd.append("assignmentDate", str(raw.assignmentDate));
  fd.append("valuationPurpose", str(raw.valuationPurpose));
  fd.append("intendedUse", str(raw.intendedUse));
  fd.append("valuationBasis", str(raw.valuationBasis));
  fd.append("ownershipType", str(raw.ownershipType));
  fd.append("valuationHypothesis", str(raw.valuationHypothesis));
  fd.append("clientId", str(raw.clientId));
  fd.append("branch", str(raw.branch));
  fd.append("priority", str(raw.priority) || "normal");
  if (raw.templateId) fd.append("templateId", raw.templateId);

  // Re-attach template field values keyed by field-id
  if (raw.templateFieldValues) {
    for (const [fieldId, entry] of Object.entries(raw.templateFieldValues)) {
      fd.append(`templateFieldValues[${fieldId}]`, entry.value ?? "");
    }
  }

  const r = await fetch(toApiUrl("/api/transactions"), {
    method: "POST",
    credentials: "include",
    body: fd,
  });
  if (!r.ok) throw new Error(`Duplicate failed: ${r.status}`);
  return r.json();
}

// ─── i18n ─────────────────────────────────────────────────────────────────────

const copy = {
  en: {
    assignment: "Assignment",
    property: "Property",

    details: "Details",
    assignInspectors: "Assign Inspectors",
    inspectorsModal: "Assign Inspectors",
    inspectorsModalDesc: "Select inspectors to assign to this transaction.",
    noInspectors: "No inspectors in this company.",
    saveInspectors: "Save Assignment",
    inspectorsSaved: "Inspectors assigned successfully.",
    inspectorsError: "Failed to assign inspectors.",
    value: "Value",
    status: "Status",
    actions: "Actions",
    requester: "Requester",
    template: "Template",
    refNumber: "Ref #",
    assignmentNo: "Assignment #",
    assignmentDate: "Assignment Date",
    authNo: "Authorization #",
    deedNo: "Deed #",
    plotNo: "Plot #",
    unsavedChanges: "Unsaved changes",
    coreFieldsNote:
      "These are the core transaction fields. Template-specific evaluation data is edited from within the transaction itself.",
    enterPrefix: "Enter",
    clientName: "Client",
    ownerName: "Owner",
    propertyType: "Property Type",
    address: "Address",
    contactNo: "Contact",
    openTransaction: "Open Transaction",
    viewReport: "View Report",
    downloadPdf: "Download PDF",
    attachments: "Attachments",
    editTransaction: "Edit Transaction",
    followUpNotes: "Follow-up Notes",
    editLog: "Edit Log",
    duplicate: "Duplicate Transaction",
    images: "Images",
    inspector: "Inspector",
    workingOn: "Working on",
    lastUpdate: "Last Update",
    normal: "Normal",
    urgent: "Urgent",
    draft: "Draft",
    new: "New",
    inspection: "Inspection",
    review: "Review",
    audit: "Audit",
    approved: "Approved",
    sent: "Sent",
    cancelled: "Cancelled",
    pending: "Pending",
    selectAll: "Select All",
    showing: "Showing",
    of: "of",
    entries: "entries",
    rowsPerPage: "Rows per page",
    noData: "No matching records found",
    sar: "SAR",
    loading: "Loading transactions...",
    error: "Failed to load transactions.",
    attachmentsModal: "Attachments",
    dropFiles: "Drop files here or click to upload",
    supportedFormats: "PDF, JPG, PNG supported",
    noAttachments: "No attachments yet",
    pendingLabel: "Pending",
    enterFileName: "Enter file name...",
    deleteSelected: "Delete Selected",
    downloadSelected: "Download Selected",
    notesModal: "Follow-up Notes",
    notesPlaceholder: "Write a note...",
    sendNote: "Send",
    pinned: "Pinned",
    reply: "Reply",
    pin: "Pin",
    noNotes: "No notes yet. Start the conversation.",
    online: "online",
    participants: "Participants",
    imagesModal: "Property Images",
    dropImages: "Drop images here or click to upload",
    supportedImageFormats: "JPG, PNG, WEBP supported",
    noImages: "No images yet",
    enterImageName: "Enter image name...",
    imageIndex: "Order",
    editTransactionModal: "Edit Transaction",
    saveChanges: "Save Changes",
    cancel: "Cancel",
    assignmentNumberLabel: "Assignment Number",
    authorizationNumberLabel: "Authorization Number",
    assignmentDateLabel: "Assignment Date",
    valuationPurposeLabel: "Valuation Purpose",
    intendedUseLabel: "Intended Use",
    valuationBasisLabel: "Valuation Basis",
    ownershipTypeLabel: "Ownership Type",
    valuationHypothesisLabel: "Valuation Hypothesis",
    clientIdLabel: "Client ID",
    branchLabel: "Branch",
    priorityLabel: "Priority",
    statusLabel: "Status",
    errorSaving: "Failed to save changes.",
    errorLoading: "Failed to load.",
    errorDeleting: "Failed to delete.",
    errorUploading: "Failed to upload.",
    errorReordering: "Failed to reorder.",
    duplicating: "Duplicating...",
    duplicateSuccess: "Transaction duplicated.",
    duplicateError: "Failed to duplicate transaction.",
  },
  ar: {
    assignment: "التكليف",
    property: "العقار",
    details: "التفاصيل",
    value: "القيمة",
    status: "الحالة",
    actions: "الإجراءات",
    requester: "طالب التقييم",
    template: "النموذج",
    assignInspectors: "تعيين المعاينين",
    inspectorsModal: "تعيين المعاينين",
    inspectorsModalDesc: "اختر المعاينين لتعيينهم على هذه المعاملة.",
    noInspectors: "لا يوجد معاينون في الشركة.",
    saveInspectors: "حفظ التعيين",
    inspectorsSaved: "تم تعيين المعاينين بنجاح.",
    inspectorsError: "فشل تعيين المعاينين.",
    unsavedChanges: "تغييرات غير محفوظة",
    coreFieldsNote:
      "هذه البيانات الأساسية للمعاملة. البيانات الإضافية المرتبطة بنموذج التقييم تُعدَّل من داخل المعاملة.",
    enterPrefix: "أدخل",
    refNumber: "الرقم المرجعي",
    assignmentNo: "رقم التكليف",
    assignmentDate: "تاريخ التكليف",
    authNo: "رقم التعميد",
    deedNo: "رقم الصك",
    plotNo: "رقم القطعة",
    clientName: "اسم العميل",
    ownerName: "اسم المالك",
    propertyType: "نوع العقار",
    address: "العنوان",
    contactNo: "رقم التواصل",
    openTransaction: "فتح المعاملة",
    viewReport: "عرض التقرير",
    downloadPdf: "تحميل PDF",
    attachments: "المرفقات",
    editTransaction: "تعديل بيانات المعاملة",
    followUpNotes: "ملاحظات المتابعة",
    editLog: "سجل التعديلات",
    duplicate: "تكرار المعاملة",
    images: "الصور",
    inspector: "المعاين",
    workingOn: "يعمل على المعاملة",
    lastUpdate: "آخر تحديث",
    normal: "عادية",
    urgent: "عاجلة",
    draft: "مسودة",
    new: "جديدة",
    inspection: "المعاينة",
    review: "المراجعة",
    audit: "التدقيق",
    approved: "معتمدة",
    sent: "مرسلة",
    cancelled: "ملغية",
    pending: "معلقة",
    selectAll: "تحديد الكل",
    showing: "عرض",
    of: "من",
    entries: "سجل",
    rowsPerPage: "صفوف في الصفحة",
    noData: "لم يتم العثور على سجلات مطابقة",
    sar: "ر.س",
    loading: "جاري تحميل المعاملات...",
    error: "فشل تحميل المعاملات.",
    attachmentsModal: "المرفقات",
    dropFiles: "اسحب الملفات هنا أو اضغط للرفع",
    supportedFormats: "يدعم PDF و JPG و PNG",
    noAttachments: "لا توجد مرفقات حتى الآن",
    pendingLabel: "قيد الرفع",
    enterFileName: "أدخل اسم الملف...",
    deleteSelected: "حذف المحدد",
    downloadSelected: "تحميل المحدد",
    notesModal: "ملاحظات المتابعة",
    notesPlaceholder: "اكتب ملاحظة...",
    sendNote: "إرسال",
    pinned: "مثبّت",
    reply: "رد",
    pin: "تثبيت",
    noNotes: "لا توجد ملاحظات بعد. ابدأ المحادثة.",
    online: "متصل",
    participants: "المشاركون",
    imagesModal: "صور العقار",
    dropImages: "اسحب الصور هنا أو اضغط للرفع",
    supportedImageFormats: "يدعم JPG و PNG و WEBP",
    noImages: "لا توجد صور حتى الآن",
    enterImageName: "أدخل اسم الصورة...",
    imageIndex: "الترتيب",
    editTransactionModal: "تعديل بيانات المعاملة",
    saveChanges: "حفظ التغييرات",
    cancel: "إلغاء",
    assignmentNumberLabel: "رقم التكليف",
    authorizationNumberLabel: "رقم التعميد",
    assignmentDateLabel: "تاريخ التكليف",
    valuationPurposeLabel: "الغرض من التقييم",
    intendedUseLabel: "الاستخدام المقصود",
    valuationBasisLabel: "أساس التقييم",
    ownershipTypeLabel: "نوع الملكية",
    valuationHypothesisLabel: "فرضية التقييم",
    clientIdLabel: "معرّف العميل",
    branchLabel: "الفرع",
    priorityLabel: "الأولوية",
    statusLabel: "الحالة",
    errorSaving: "فشل حفظ التغييرات.",
    errorLoading: "فشل التحميل.",
    errorDeleting: "فشل الحذف.",
    errorUploading: "فشل الرفع.",
    errorReordering: "فشل إعادة الترتيب.",
    duplicating: "جاري التكرار...",
    duplicateSuccess: "تم تكرار المعاملة.",
    duplicateError: "فشل تكرار المعاملة.",
  },
} as const;

type Copy = (typeof copy)[keyof typeof copy];

export const AR_COPY = copy.ar;
export const EN_COPY = copy.en;
export type { Copy };

// ─── status config ────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<
  ValuationStatus,
  { bg: string; text: string; dot: string }
> = {
  new: { bg: "bg-[#fff3e6]", text: "text-[#d87816]", dot: "bg-[#d87816]" },
  inspection: { bg: "bg-[#eaf0ff]", text: "text-[#2f66f6]", dot: "bg-[#2f66f6]" },
  review: { bg: "bg-[#f1ecff]", text: "text-[#7a56d8]", dot: "bg-[#7a56d8]" },
  audit: { bg: "bg-[#e9f9fc]", text: "text-[#0e8fa8]", dot: "bg-[#0e8fa8]" },
  approved: { bg: "bg-[#eaf9f1]", text: "text-[#158a52]", dot: "bg-[#158a52]" },
  sent: { bg: "bg-[#f4ecdd]", text: "text-[#c8873d]", dot: "bg-[#c8873d]" },
  cancelled: { bg: "bg-[#fff0f2]", text: "text-[#c62e41]", dot: "bg-[#c62e41]" },
  pending: { bg: "bg-[#eef1f5]", text: "text-[#6f7f95]", dot: "bg-[#6f7f95]" },
};

// ─── note author colour ───────────────────────────────────────────────────────
// The backend takes the author id, name and role from the session; only the
// avatar colour still comes from the browser.
const MY_NOTE_COLOR = "bg-cyan-500";

// ─── Avatar ───────────────────────────────────────────────────────────────────

function Avatar({
  author,
  size = "md",
}: {
  author: NoteAuthor;
  size?: "sm" | "md" | "lg";
}) {
  const sizeClass =
    size === "sm"
      ? "h-6 w-6 text-[10px]"
      : size === "lg"
        ? "h-10 w-10 text-sm"
        : "h-8 w-8 text-xs";
  const initials = author.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2);
  return (
    <div
      className={cn(
        "shrink-0 rounded-full flex items-center justify-center font-bold text-white",
        author.color,
        sizeClass,
      )}
    >
      {initials}
    </div>
  );
}

// ─── Inline error banner ──────────────────────────────────────────────────────

function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div className="mx-6 mt-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      <span className="flex-1">{message}</span>
      <button onClick={onDismiss} className="text-red-400 hover:text-red-600">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

// ─── Images Modal ─────────────────────────────────────────────────────────────
type CompanyInspector = {
  id: string;
  username: string;
  role: string;
};

type FreelanceInspector = {
  id: string;
  name: string;
  phone: string;
  serviceCities: string[];
  isPhoneVerified: boolean;
};

const CITY_ALIASES: Record<string, string[]> = {
  dammam: ["الدمام", "dammam"],
  jeddah: ["جدة", "jeddah"],
  madinah: ["المدينة", "المدينة المنورة", "madinah", "medina"],
  riyadh: ["الرياض", "riyadh"],
  mecca: ["مكة", "مكة المكرمة", "mecca", "makkah"],
  khobar: ["الخبر", "khobar"],
  tabuk: ["تبوك", "tabuk"],
  abha: ["أبها", "abha"],
  taif: ["الطائف", "taif"],
  hail: ["حائل", "hail"],
  najran: ["نجران", "najran"],
  jizan: ["جيزان", "jizan", "jazan"],
  qassim: ["القصيم", "qassim"],
};

function cityMatches(city: string, query: string): boolean {
  const q = query.toLowerCase().trim();
  const c = city.toLowerCase().trim();
  if (c.includes(q)) return true;
  for (const aliases of Object.values(CITY_ALIASES)) {
    if (
      aliases.some((a) => c.includes(a.toLowerCase())) &&
      aliases.some((a) => a.toLowerCase().includes(q))
    ) {
      return true;
    }
  }
  return false;
}

export function AssignInspectorsModal({
  transactionId,
  currentInspectorIds,
  onClose,
  onSaved,
  t,
  isRtl,
}: {
  transactionId: string;
  currentInspectorIds: string[];
  onClose: () => void;
  onSaved: (inspectorIds: string[]) => void;
  t: Copy;
  isRtl: boolean;
}) {
  const [activeTab, setActiveTab] = useState<"company" | "freelance">(
    "company",
  );

  // ── Company inspectors state ──────────────────────────────────────────────
  const [inspectors, setInspectors] = useState<CompanyInspector[]>([]);
  const [loadingCompany, setLoadingCompany] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [companySearch, setCompanySearch] = useState("");

  // ── Freelance inspectors state ────────────────────────────────────────────
  const [freelancers, setFreelancers] = useState<FreelanceInspector[]>([]);
  const [loadingFreelance, setLoadingFreelance] = useState(true);
  const [freelanceSearch, setFreelanceSearch] = useState("");
  const [selectedFreelance, setSelectedFreelance] = useState<Set<string>>(
    new Set(),
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch both lists in parallel, then partition currentInspectorIds into
  // company vs freelance buckets so pre-selection works for both types.
  useEffect(() => {
    setLoadingCompany(true);
    setLoadingFreelance(true);

    Promise.all([
      fetch(apiUrl("/company/users"), { credentials: "include" })
        .then((r) => {
          if (!r.ok) throw new Error();
          return r.json();
        })
        .then((data) => {
          const users: Array<{ id: string; username: string; role: string }> =
            Array.isArray(data) ? data : (data.users ?? []);
          return users.filter((u) => u.role === "inspector");
        }),
      fetch(apiUrl("/transactions/freelance-inspectors"), {
        credentials: "include",
      })
        .then((r) => {
          if (!r.ok) throw new Error();
          return r.json();
        })
        .then((data: FreelanceInspector[]) => data),
    ])
      .then(([companyUsers, freelanceUsers]) => {
        setInspectors(companyUsers);
        setFreelancers(freelanceUsers);

        // Now we know which IDs belong to which pool — partition accordingly.
        const companyIds = new Set(companyUsers.map((u) => u.id));
        const freelanceIds = new Set(freelanceUsers.map((u) => u.id));

        setSelected(
          new Set(currentInspectorIds.filter((id) => companyIds.has(id))),
        );
        setSelectedFreelance(
          new Set(currentInspectorIds.filter((id) => freelanceIds.has(id))),
        );
      })
      .catch(() => setError(t.errorLoading))
      .finally(() => {
        setLoadingCompany(false);
        setLoadingFreelance(false);
      });
  }, []);

  // ── Filtered lists ────────────────────────────────────────────────────────
  const filteredInspectors = useMemo(() => {
    const q = companySearch.trim().toLowerCase();
    if (!q) return inspectors;
    return inspectors.filter((i) => i.username.toLowerCase().includes(q));
  }, [inspectors, companySearch]);

  const filteredFreelancers = useMemo(() => {
    const q = freelanceSearch.trim().toLowerCase();
    if (!q) return freelancers;
    return freelancers.filter((f) => {
      if (f.name.toLowerCase().includes(q)) return true;
      if (f.phone.includes(q)) return true;
      if (f.serviceCities.some((c) => cityMatches(c, q))) return true;
      return false;
    });
  }, [freelancers, freelanceSearch]);

  // ── Company tab helpers ───────────────────────────────────────────────────
  const toggle = (id: string) =>
    setSelected((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const allCompanySelected =
    filteredInspectors.length > 0 &&
    filteredInspectors.every((i) => selected.has(i.id));
  const someCompanySelected =
    filteredInspectors.some((i) => selected.has(i.id)) && !allCompanySelected;

  // ── Freelance tab helpers ─────────────────────────────────────────────────
  const toggleFreelance = (id: string) =>
    setSelectedFreelance((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  // ── Save ──────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const inspectorIds = [...selected, ...selectedFreelance];
      const r = await fetch(
        apiUrl(`/transactions/${transactionId}/inspectors`),
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ inspectorIds }),
        },
      );
      if (!r.ok) throw new Error();
      onSaved(inspectorIds);
      onClose();
    } catch {
      setError((t as any).inspectorsError ?? "Failed.");
    } finally {
      setSaving(false);
    }
  };

  const totalSelected = selected.size + selectedFreelance.size;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className="relative flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        style={{ maxHeight: "85vh" }}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50">
              <Users className="h-5 w-5 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">
                {(t as any).inspectorsModal ?? "Assign Inspectors"}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {totalSelected > 0
                  ? `${totalSelected} ${isRtl ? "محدد" : "selected"}`
                  : ((t as any).inspectorsModalDesc ??
                    "Select inspectors to assign.")}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex shrink-0 border-b border-slate-100 bg-slate-50/50">
          <button
            onClick={() => setActiveTab("company")}
            className={cn(
              "flex-1 py-2.5 text-xs font-semibold transition-colors",
              activeTab === "company"
                ? "border-b-2 border-indigo-600 text-indigo-700 bg-white"
                : "text-slate-500 hover:text-slate-700",
            )}
          >
            {isRtl ? "معاينو الشركة" : "Company Inspectors"}
            {selected.size > 0 && (
              <span className="ms-1.5 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600">
                {selected.size}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("freelance")}
            className={cn(
              "flex-1 py-2.5 text-xs font-semibold transition-colors",
              activeTab === "freelance"
                ? "border-b-2 border-indigo-600 text-indigo-700 bg-white"
                : "text-slate-500 hover:text-slate-700",
            )}
          >
            {isRtl ? "المعاينون المستقلون" : "Freelance Inspectors"}
            {selectedFreelance.size > 0 && (
              <span className="ms-1.5 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600">
                {selectedFreelance.size}
              </span>
            )}
          </button>
        </div>

        {error && (
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {/* ── Company tab ── */}
          {activeTab === "company" && (
            <>
              {/* Search */}
              <div className="mb-4 relative">
                <input
                  type="text"
                  value={companySearch}
                  onChange={(e) => setCompanySearch(e.target.value)}
                  placeholder={isRtl ? "ابحث بالاسم..." : "Search by name..."}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-4 pe-10 text-sm text-slate-800 placeholder-slate-400 focus:border-indigo-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-colors"
                />
                {companySearch && (
                  <button
                    onClick={() => setCompanySearch("")}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {loadingCompany ? (
                <div className="flex h-32 items-center justify-center gap-2 text-sm text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t.loading}
                </div>
              ) : inspectors.length === 0 ? (
                <div className="flex h-32 items-center justify-center text-sm text-slate-400">
                  {(t as any).noInspectors ?? "No inspectors found."}
                </div>
              ) : (
                <>
                  {/* Select all row */}
                  <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        checked={allCompanySelected}
                        onCheckedChange={(checked) => {
                          if (checked)
                            setSelected((prev) => {
                              const n = new Set(prev);
                              filteredInspectors.forEach((i) => n.add(i.id));
                              return n;
                            });
                          else
                            setSelected((prev) => {
                              const n = new Set(prev);
                              filteredInspectors.forEach((i) => n.delete(i.id));
                              return n;
                            });
                        }}
                        className="h-4 w-4 data-[state=checked]:border-indigo-600 data-[state=checked]:bg-indigo-600"
                      />
                      <span className="text-xs font-medium text-slate-600">
                        {allCompanySelected
                          ? isRtl
                            ? "إلغاء تحديد الكل"
                            : "Deselect All"
                          : ((t as any).selectAll ?? "Select All")}
                      </span>
                    </div>
                    {someCompanySelected && (
                      <span className="text-xs text-indigo-600">
                        {
                          filteredInspectors.filter((i) => selected.has(i.id))
                            .length
                        }{" "}
                        {isRtl ? "محدد" : "selected"}
                      </span>
                    )}
                  </div>

                  {/* Table */}
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    {/* Table header */}
                    <div className="grid grid-cols-[auto_1fr_auto] gap-4 border-b border-slate-100 bg-slate-50 px-4 py-2.5">
                      <div className="w-4" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {isRtl ? "الاسم" : "Name"}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {isRtl ? "الدور" : "Role"}
                      </span>
                    </div>

                    {/* Table rows */}
                    <div className="divide-y divide-slate-100">
                      {filteredInspectors.length === 0 ? (
                        <div className="flex h-20 items-center justify-center text-sm text-slate-400">
                          {isRtl ? "لا توجد نتائج" : "No results found"}
                        </div>
                      ) : (
                        filteredInspectors.map((inspector) => {
                          const checked = selected.has(inspector.id);
                          return (
                            <label
                              key={inspector.id}
                              className={cn(
                                "grid grid-cols-[auto_1fr_auto] cursor-pointer items-center gap-4 px-4 py-3 transition-colors",
                                checked
                                  ? "bg-indigo-50"
                                  : "bg-white hover:bg-slate-50",
                              )}
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={() => toggle(inspector.id)}
                                className="h-4 w-4 data-[state=checked]:border-indigo-600 data-[state=checked]:bg-indigo-600"
                              />
                              <p className="truncate text-sm font-semibold text-slate-800">
                                {inspector.username}
                              </p>
                              <div className="flex items-center gap-2">
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                  {isRtl ? "مفتش ميداني" : "Inspector"}
                                </span>
                                {checked && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-500" />
                                )}
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* ── Freelance tab ── */}
          {activeTab === "freelance" && (
            <>
              {/* Search */}
              <div className="mb-4 relative">
                <input
                  type="text"
                  value={freelanceSearch}
                  onChange={(e) => setFreelanceSearch(e.target.value)}
                  placeholder={
                    isRtl
                      ? "ابحث بالاسم أو الهاتف أو المدينة..."
                      : "Search by name, phone, or city..."
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-4 pe-10 text-sm text-slate-800 placeholder-slate-400 focus:border-indigo-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-colors"
                />
                {freelanceSearch && (
                  <button
                    onClick={() => setFreelanceSearch("")}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {loadingFreelance ? (
                <div className="flex h-32 items-center justify-center gap-2 text-sm text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t.loading}
                </div>
              ) : freelancers.length === 0 ? (
                <div className="flex h-32 items-center justify-center text-sm text-slate-400">
                  {isRtl
                    ? "لا يوجد معاينون مستقلون"
                    : "No freelance inspectors found"}
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  {/* Table header */}
                  <div className="grid grid-cols-[2rem_1fr_1fr_2fr_2rem] border-b border-slate-100 bg-slate-50 px-4 py-2.5 gap-x-4">
                    <div />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {isRtl ? "الاسم" : "Name"}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {isRtl ? "الهاتف" : "Phone"}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {isRtl ? "مدن الخدمة" : "Service Cities"}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center">
                      {isRtl ? "موثق" : "✓"}
                    </span>
                  </div>

                  {/* Table rows */}
                  <div className="divide-y divide-slate-100">
                    {filteredFreelancers.length === 0 ? (
                      <div className="flex h-20 items-center justify-center text-sm text-slate-400">
                        {isRtl ? "لا توجد نتائج" : "No results found"}
                      </div>
                    ) : (
                      filteredFreelancers.map((f) => {
                        const checked = selectedFreelance.has(f.id);
                        return (
                          <label
                            key={f.id}
                            className={cn(
                              "grid grid-cols-[2rem_1fr_1fr_2fr_2rem] cursor-pointer gap-x-4 px-4 py-4 transition-colors items-start",
                              checked
                                ? "bg-indigo-50"
                                : "bg-white hover:bg-slate-50",
                            )}
                          >
                            {/* Checkbox — vertically centred on the first line */}
                            <div className="flex items-center pt-0.5">
                              <Checkbox
                                checked={checked}
                                onCheckedChange={() => toggleFreelance(f.id)}
                                className="h-4 w-4 data-[state=checked]:border-indigo-600 data-[state=checked]:bg-indigo-600"
                              />
                            </div>

                            {/* Name */}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-800 leading-snug">
                                {f.name || "—"}
                              </p>
                            </div>

                            {/* Phone */}
                            <div className="min-w-0">
                              <p className="truncate font-mono text-xs text-slate-600 leading-snug">
                                {f.phone || "—"}
                              </p>
                            </div>

                            {/* Cities — all of them, wrapping freely */}
                            <div className="flex flex-wrap gap-1.5">
                              {f.serviceCities.length > 0 ? (
                                f.serviceCities.map((c) => (
                                  <span
                                    key={c}
                                    className="rounded-md bg-indigo-50 border border-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700 whitespace-nowrap"
                                  >
                                    {c}
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs text-slate-400">
                                  —
                                </span>
                              )}
                            </div>

                            {/* Verified icon */}
                            <div className="flex items-center justify-center pt-0.5">
                              {f.isPhoneVerified ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              ) : (
                                <span className="block h-4 w-4 rounded-full border-2 border-slate-300" />
                              )}
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-100 bg-slate-50/50 px-6 py-4">
          <span className="text-xs text-slate-400">
            {totalSelected} {isRtl ? "محدد" : "selected"}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
            >
              {t.cancel}
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40 transition-colors"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {(t as any).saveInspectors ?? "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
export function ImagesModal({
  transactionId,
  requester,
  onClose,
  onCountChange,
  t,
  isRtl,
}: {
  transactionId: string;
  requester: string;
  onClose: () => void;
  onCountChange: (count: number) => void;
  t: Copy;
  isRtl: boolean;
}) {
  const { can } = useProductPermissions("real-estate-valuation");
  const canUpload = can("property_media.upload");
  const canEdit = can("property_media.edit");
  const canDelete = can("property_media.delete");
  const canDownload = can("property_media.download");
  const [images, setImages] = useState<ImageFile[]>([]);
  const [loadingImages, setLoadingImages] = useState(true);
  const [pending, setPending] = useState<PendingImageUpload[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [lightboxImg, setLightboxImg] = useState<ImageFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const reorderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sortedImages = useMemo(
    () => [...images].sort((a, b) => a.sortIndex - b.sortIndex),
    [images],
  );

  useEffect(() => {
    setLoadingImages(true);
    fetch(apiUrl(`/transactions/${transactionId}/images`), {
      credentials: "include",
    })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((data: ApiImage[]) => {
        setImages(data.map(imageFromApi));
        onCountChange(data.length);
      })
      .catch(() => setError(t.errorLoading))
      .finally(() => setLoadingImages(false));
  }, [transactionId]);

  const pushReorder = useCallback(
    (imgs: ImageFile[]) => {
      const order = imgs.map((img) => ({
        id: img.id,
        sortIndex: img.sortIndex,
      }));
      fetch(apiUrl(`/transactions/${transactionId}/images/reorder`), {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order }),
      })
        .then((r) => {
          if (!r.ok) throw new Error();
          return r.json();
        })
        .then((data: ApiImage[]) => {
          setImages(data.map(imageFromApi));
        })
        .catch(() => setError(t.errorReordering));
    },
    [transactionId, t],
  );

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((file) => {
      if (!file.type.startsWith("image/")) return;
      const preview = URL.createObjectURL(file);
      setPending((prev) => [
        ...prev,
        {
          id: `p-${Date.now()}-${Math.random()}`,
          file,
          name: file.name.replace(/\.[^.]+$/, ""),
          preview,
        },
      ]);
    });
  };

  const confirmUpload = async (p: PendingImageUpload) => {
    const fd = new FormData();
    fd.append("files[]", p.file, p.file.name);
    fd.append(
      `names[${p.file.name}]`,
      p.name || p.file.name.replace(/\.[^.]+$/, ""),
    );
    try {
      const r = await fetch(apiUrl(`/transactions/${transactionId}/images`), {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      if (!r.ok) throw new Error();
      const data: ApiImage[] = await r.json();
      const newImgs = data.map(imageFromApi);
      setImages((prev) => {
        const merged = [...prev, ...newImgs];
        onCountChange(merged.length);
        return merged;
      });
      setPending((prev) => prev.filter((x) => x.id !== p.id));
    } catch {
      setError(t.errorUploading);
    }
  };

  const commitRename = async (img: ImageFile) => {
    setEditingNameId(null);
    try {
      const r = await fetch(
        apiUrl(`/transactions/${transactionId}/images/${img.id}`),
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: img.name }),
        },
      );
      if (!r.ok) throw new Error();
    } catch {
      setError(t.errorSaving);
    }
  };

  const deleteOne = async (id: string) => {
    try {
      const r = await fetch(
        apiUrl(`/transactions/${transactionId}/images/${id}`),
        {
          method: "DELETE",
          credentials: "include",
        },
      );
      if (!r.ok) throw new Error();
      setImages((prev) => {
        const next = prev
          .filter((a) => a.id !== id)
          .map((img, i) => ({ ...img, sortIndex: i + 1 }));
        onCountChange(next.length);
        return next;
      });
      setSelectedIds((p) => {
        const n = new Set(p);
        n.delete(id);
        return n;
      });
    } catch {
      setError(t.errorDeleting);
    }
  };

  const deleteSelected = async () => {
    const ids = [...selectedIds];
    try {
      const r = await fetch(apiUrl(`/transactions/${transactionId}/images`), {
        method: "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!r.ok) throw new Error();
      setImages((prev) => {
        const next = prev
          .filter((a) => !ids.includes(a.id))
          .map((img, i) => ({ ...img, sortIndex: i + 1 }));
        onCountChange(next.length);
        return next;
      });
      setSelectedIds(new Set());
    } catch {
      setError(t.errorDeleting);
    }
  };

  const downloadSelected = () => {
    images
      .filter((img) => selectedIds.has(img.id))
      .forEach((img) => {
        const link = document.createElement("a");
        link.href = img.previewUrl;
        link.download = img.name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      });
  };

  const setImageIndex = (id: string, newIndex: number) => {
    if (newIndex < 1) return;
    setImages((prev) => {
      const clamped = Math.min(newIndex, prev.length);
      const sorted = [...prev].sort((a, b) => a.sortIndex - b.sortIndex);
      const moving = sorted.find((img) => img.id === id);
      if (!moving) return prev;
      const others = sorted.filter((img) => img.id !== id);
      others.splice(clamped - 1, 0, moving);
      const reindexed = others.map((img, i) => ({ ...img, sortIndex: i + 1 }));
      if (reorderTimer.current) clearTimeout(reorderTimer.current);
      reorderTimer.current = setTimeout(() => pushReorder(reindexed), 600);
      return reindexed;
    });
  };

  const handleDragStart = (id: string) => setDraggedId(id);
  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    if (id !== draggedId) setDragOverId(id);
  };
  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    setImages((prev) => {
      const sorted = [...prev].sort((a, b) => a.sortIndex - b.sortIndex);
      const fromIdx = sorted.findIndex((img) => img.id === draggedId);
      const toIdx = sorted.findIndex((img) => img.id === targetId);
      const reordered = [...sorted];
      const [moved] = reordered.splice(fromIdx, 1);
      reordered.splice(toIdx, 0, moved);
      const reindexed = reordered.map((img, i) => ({
        ...img,
        sortIndex: i + 1,
      }));
      pushReorder(reindexed);
      return reindexed;
    });
    setDraggedId(null);
    setDragOverId(null);
  };

  const toggleSel = (id: string) =>
    setSelectedIds((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const allSel =
    images.length > 0 && images.every((a) => selectedIds.has(a.id));
  const toggleSelAll = () =>
    setSelectedIds(allSel ? new Set() : new Set(images.map((a) => a.id)));

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        dir={isRtl ? "rtl" : "ltr"}
      >
        <div
          className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
          onClick={onClose}
        />
        <div
          className="relative flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          style={{ maxHeight: "90vh" }}
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50">
                <ImageIcon className="h-5 w-5 text-violet-600" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800">
                  {t.imagesModal}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">{requester}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">
                {images.length} {isRtl ? "صورة" : "images"}
              </span>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {error && (
            <ErrorBanner message={error} onDismiss={() => setError(null)} />
          )}

          <div className="flex-1 overflow-y-auto">
            {/* Drop zone */}
            {canUpload ? <div className="px-6 pt-5 pb-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-7 transition-all",
                  isDragging
                    ? "border-violet-400 bg-violet-50/70"
                    : "border-slate-200 bg-slate-50/50 hover:border-violet-300 hover:bg-violet-50/30",
                )}
              >
                <div
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-xl transition-colors",
                    isDragging
                      ? "bg-violet-100"
                      : "border border-slate-200 bg-white",
                  )}
                >
                  <Upload
                    className={cn(
                      "h-5 w-5",
                      isDragging ? "text-violet-600" : "text-slate-400",
                    )}
                  />
                </div>
                <p className="text-sm font-medium text-slate-600">
                  {t.dropImages}
                </p>
                <p className="text-xs text-slate-400">
                  {t.supportedImageFormats}
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
            </div> : null}

            {/* Pending uploads */}
            {pending.length > 0 && (
              <div className="px-6 pb-4">
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                  {t.pendingLabel} ({pending.length})
                </p>
                <div className="space-y-3">
                  {pending.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center gap-3 rounded-xl border border-amber-100 bg-amber-50/50 p-3"
                    >
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                        <img
                          src={p.preview}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <input
                          type="text"
                          value={p.name}
                          onChange={(e) =>
                            setPending((prev) =>
                              prev.map((x) =>
                                x.id === p.id
                                  ? { ...x, name: e.target.value }
                                  : x,
                              ),
                            )
                          }
                          placeholder={t.enterImageName}
                          className="w-full rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 placeholder-slate-400 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-100"
                        />
                        <p className="mt-1 text-[11px] text-slate-400">
                          {p.file.name} · {formatBytes(p.file.size)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => confirmUpload(p)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 transition-colors"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() =>
                            setPending((prev) =>
                              prev.filter((x) => x.id !== p.id),
                            )
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Image grid */}
            <div className="px-6 pb-6">
              {loadingImages ? (
                <div className="flex h-32 items-center justify-center gap-2 text-sm text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t.loading}
                </div>
              ) : images.length === 0 ? (
                <div className="flex h-32 items-center justify-center text-sm text-slate-400">
                  {t.noImages}
                </div>
              ) : (
                <>
                  {/* Toolbar */}
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {(canDownload || canDelete) ? <Checkbox
                        checked={allSel}
                        onCheckedChange={toggleSelAll}
                        className="h-4 w-4"
                      /> : null}
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        {isRtl ? "الصور" : "Images"} ({images.length})
                        {selectedIds.size > 0 && (
                          <span className="ms-1 text-violet-600">
                            · {selectedIds.size} {isRtl ? "محدد" : "selected"}
                          </span>
                        )}
                      </span>
                    </div>
                    {selectedIds.size > 0 && (
                      <div className="flex items-center gap-1.5">
                        {canDownload ? <button
                          onClick={downloadSelected}
                          className="flex items-center gap-1.5 rounded-lg bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-600 hover:bg-cyan-100 transition-colors"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {t.downloadSelected}
                        </button> : null}
                        {canDelete ? <button
                          onClick={deleteSelected}
                          className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {t.deleteSelected}
                        </button> : null}
                      </div>
                    )}
                  </div>

                  <p className="mb-3 flex items-center gap-1.5 text-[11px] text-slate-400">
                    <GripVertical className="h-3 w-3" />
                    {isRtl
                      ? "اسحب الصور لإعادة ترتيبها أو عدّل الرقم مباشرة"
                      : "Drag images to reorder or edit the index number directly"}
                  </p>

                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                    {sortedImages.map((img) => (
                      <div
                        key={img.id}
                        draggable={canEdit}
                        onDragStart={() => { if (canEdit) handleDragStart(img.id); }}
                        onDragOver={(e) => { if (canEdit) handleDragOver(e, img.id); }}
                        onDrop={(e) => { if (canEdit) handleDrop(e, img.id); }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverId(null);
                        }}
                        className={cn(
                          "group relative flex flex-col overflow-hidden rounded-xl border bg-white shadow-sm transition-all",
                          selectedIds.has(img.id)
                            ? "border-violet-400 ring-2 ring-violet-100"
                            : "border-slate-200 hover:shadow-md",
                          draggedId === img.id && "opacity-40 scale-95",
                          dragOverId === img.id &&
                            "border-violet-400 ring-2 ring-violet-200 scale-[1.02]",
                        )}
                      >
                        {/* Checkbox */}
                        <div className="absolute start-2 top-2 z-10">
                          {(canDownload || canDelete) ? <Checkbox
                            checked={selectedIds.has(img.id)}
                            onCheckedChange={() => toggleSel(img.id)}
                            className="h-4 w-4 border-white bg-white/80 data-[state=checked]:border-violet-600 data-[state=checked]:bg-violet-600"
                          /> : null}
                        </div>
                        {/* Drag handle */}
                        {canEdit ? <div className="absolute end-2 top-2 z-10 cursor-grab opacity-0 group-hover:opacity-100 transition-opacity">
                          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-black/40 text-white">
                            <GripVertical className="h-3.5 w-3.5" />
                          </div>
                        </div> : null}
                        {/* Image */}
                        <div
                          className="relative aspect-[4/3] cursor-pointer overflow-hidden bg-slate-100"
                          onClick={() => setLightboxImg(img)}
                        >
                          <img
                            src={img.previewUrl}
                            alt={img.name}
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                          />
                          {canDelete ? <button
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteOne(img.id);
                            }}
                            className="absolute bottom-2 end-2 flex h-7 w-7 items-center justify-center rounded-lg bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button> : null}
                        </div>
                        {/* Card footer */}
                        <div className="p-2">
                          {/* Styled editable filename */}
                          {canEdit ? <div
                            className={cn(
                              "flex items-center gap-1 rounded-md border px-2 py-1 transition-colors cursor-text",
                              editingNameId === img.id
                                ? "border-violet-300 bg-violet-50 ring-1 ring-violet-200"
                                : "border-slate-200 bg-slate-50 hover:border-violet-200 hover:bg-white",
                            )}
                            onClick={() => setEditingNameId(img.id)}
                          >
                            <Pencil className="h-2.5 w-2.5 shrink-0 text-slate-300" />
                            {editingNameId === img.id ? (
                              <input
                                autoFocus
                                type="text"
                                value={img.name}
                                onChange={(e) =>
                                  setImages((prev) =>
                                    prev.map((a) =>
                                      a.id === img.id
                                        ? { ...a, name: e.target.value }
                                        : a,
                                    ),
                                  )
                                }
                                onBlur={() => commitRename(img)}
                                onKeyDown={(e) =>
                                  e.key === "Enter" && commitRename(img)
                                }
                                className="w-full bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
                              />
                            ) : (
                              <span
                                className="truncate text-xs font-medium text-slate-700"
                                title={img.name}
                              >
                                {img.name}
                              </span>
                            )}
                          </div> : <span className="block truncate px-2 py-1 text-xs font-medium text-slate-700" title={img.name}>{img.name}</span>}
                          {/* Sort index */}
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {t.imageIndex}:
                            </span>
                            {canEdit ? <input
                              type="number"
                              min={1}
                              max={images.length}
                              value={img.sortIndex}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (!isNaN(val)) setImageIndex(img.id, val);
                              }}
                              className="w-12 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-center text-[11px] font-bold text-violet-700 focus:border-violet-300 focus:outline-none focus:ring-1 focus:ring-violet-100"
                            /> : <span className="text-[11px] font-bold text-violet-700">{img.sortIndex}</span>}
                            <span className="ms-auto text-[10px] text-slate-400">
                              {formatBytes(img.size)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex shrink-0 items-center justify-between border-t border-slate-100 bg-slate-50/50 px-6 py-3">
            <p className="text-xs text-slate-400">
              {images.length} {isRtl ? "صورة" : "images"}
            </p>
            <button
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 transition-colors"
            >
              {isRtl ? "إغلاق" : "Close"}
            </button>
          </div>
        </div>
      </div>

      {/* Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setLightboxImg(null)}
        >
          <div
            className="relative max-w-3xl w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxImg.previewUrl}
              alt={lightboxImg.name}
              className="w-full rounded-2xl object-contain max-h-[80vh]"
            />
            <div className="absolute bottom-0 inset-x-0 rounded-b-2xl bg-gradient-to-t from-black/70 to-transparent px-5 py-4">
              <p className="text-white font-semibold">{lightboxImg.name}</p>
              <p className="text-white/60 text-xs mt-0.5">
                {isRtl ? "الترتيب" : "Order"}: {lightboxImg.sortIndex} ·{" "}
                {formatBytes(lightboxImg.size)}
              </p>
            </div>
            <button
              onClick={() => setLightboxImg(null)}
              className="absolute -top-3 -end-3 flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg hover:bg-red-50 hover:text-red-600 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

// ─── Edit Transaction Modal ───────────────────────────────────────────────────

const FIELD_ICONS: Record<string, React.ComponentType<any>> = {
  assignmentNumber: Hash,
  authorizationNumber: BookOpen,
  assignmentDate: Calendar,
  valuationPurpose: Target,
  intendedUse: FileText,
  valuationBasis: Layers,
  ownershipType: Users,
  valuationHypothesis: GitBranch,
  clientId: User,
  branch: Building2,
  priority: AlertTriangle,
  status: CheckCircle2,
};

const STATUS_OPTIONS: ValuationStatus[] = [
  "new",
  "inspection",
  "review",
  "audit",
  "approved",
  "sent",
  "cancelled",
  "pending",
];
const PRIORITY_OPTIONS: Priority[] = ["normal", "urgent"];

export function EditTransactionModal({
  row,
  transactionId: txIdProp,
  requester: requesterProp,
  onClose,
  onSaved,
  t,
  isRtl,
}: {
  row?: ValuationRow;
  transactionId?: string;
  requester?: string;
  onClose: () => void;
  onSaved: (updated: ApiTransaction) => void;
  t: Copy;
  isRtl: boolean;
}) {
  const [fetchedRow, setFetchedRow] = useState<ValuationRow | null>(
    row ?? null,
  );
  const [form, setForm] = useState<EditableTransactionData>({
    assignmentNumber: "",
    authorizationNumber: "",
    assignmentDate: "",
    valuationPurpose: "",
    intendedUse: "",
    valuationBasis: "",
    ownershipType: "",
    valuationHypothesis: "",
    clientId: "",
    branch: "",
    priority: "normal",
    status: "new",
  });
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch the transaction when no row is passed in (opened from evaluation page)
  useEffect(() => {
    if (row || !txIdProp) return;
    fetch(apiUrl(`/transactions/${txIdProp}`), { credentials: "include" })
      .then((r) => r.json())
      .then((tx: ApiTransaction) => setFetchedRow(mapToRow(tx)));
  }, [txIdProp, row]);

  // Populate form once we have the row data
  useEffect(() => {
    const activeRow = fetchedRow;
    if (!activeRow) return;
    const raw = activeRow.rawData ?? {};
    setForm({
      assignmentNumber:
        raw.assignmentNumber ?? activeRow.assignment.assignmentNumber ?? "",
      authorizationNumber:
        raw.authorizationNumber ??
        activeRow.assignment.authorizationNumber ??
        "",
      assignmentDate:
        raw.assignmentDate ?? activeRow.assignment.assignmentDate ?? "",
      valuationPurpose: raw.valuationPurpose ?? "",
      intendedUse: raw.intendedUse ?? "",
      valuationBasis: raw.valuationBasis ?? "",
      ownershipType: raw.ownershipType ?? "",
      valuationHypothesis: raw.valuationHypothesis ?? "",
      clientId: raw.clientId ?? "",
      branch: raw.branch ?? "",
      priority: raw.priority ?? activeRow.priority ?? "normal",
      status: (raw.evalData?.status ??
        raw.status ??
        activeRow.status ??
        "new") as string,
    });
  }, [fetchedRow]);

  const activeRow = fetchedRow;

  // NOW it's safe to return null — all hooks have already been called above
  if (!activeRow) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        dir={isRtl ? "rtl" : "ltr"}
      >
        <div
          className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
          onClick={onClose}
        />
        <div className="relative flex h-32 w-full max-w-2xl items-center justify-center rounded-2xl bg-white shadow-2xl">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      </div>
    );
  }

  const update = (key: keyof EditableTransactionData, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const id = activeRow.id;
      const r = await fetch(apiUrl(`/transactions/${id}/core`), {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!r.ok) throw new Error();
      const full = await fetch(apiUrl(`/transactions/${id}`), {
        credentials: "include",
      });
      if (!full.ok) throw new Error();
      const updated: ApiTransaction = await full.json();
      onSaved(updated);
      onClose();
    } catch {
      setError(t.errorSaving);
    } finally {
      setSaving(false);
    }
  };
  const fields: {
    key: keyof EditableTransactionData;
    labelKey: keyof Copy;
    type: "text" | "date" | "select";
    options?: string[];
    optionLabels?: string[];
  }[] = [
    {
      key: "assignmentNumber",
      labelKey: "assignmentNumberLabel",
      type: "text",
    },
    {
      key: "authorizationNumber",
      labelKey: "authorizationNumberLabel",
      type: "text",
    },
    { key: "assignmentDate", labelKey: "assignmentDateLabel", type: "date" },
    {
      key: "valuationPurpose",
      labelKey: "valuationPurposeLabel",
      type: "select",
      options: [
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
        "16",
        "17",
        "18",
        "19",
        "20",
        "21",
        "50",
        "54",
      ],
      optionLabels: isRtl
        ? [
            "التمويل",
            "الشراء",
            "البيع",
            "الرهن",
            "محاسبة",
            "إفلاس",
            "استحواذ",
            "التقرير المالي",
            "الضرائب",
            "الأغراض التأمينية",
            "تقاضي",
            "أغراض داخلية",
            "نزع الملكية",
            "نقل",
            "ورث",
            "اخرى",
            "توزيع تركه",
            "البيع القسري",
            "معرفة القيمة السوقية",
            "معرفة القيمة الإيجارية",
            "التصفية",
            "أغراض إستثمارية",
            "التعويض",
          ]
        : [
            "Financing",
            "Purchase",
            "Sale",
            "Mortgage",
            "Accounting",
            "Bankruptcy",
            "Acquisition",
            "Financial Reporting",
            "Taxation",
            "Insurance Purposes",
            "Litigation",
            "Internal Purposes",
            "Expropriation",
            "Transfer",
            "Inheritance",
            "Other",
            "Estate Distribution",
            "Forced Sale",
            "Market Value Assessment",
            "Rental Value Assessment",
            "Liquidation",
            "Investment Purposes",
            "Compensation",
          ],
    },
    { key: "intendedUse", labelKey: "intendedUseLabel", type: "text" },
    {
      key: "valuationBasis",
      labelKey: "valuationBasisLabel",
      type: "select",
      options: ["1", "2", "3", "4", "5", "6", "7", "8", "10"],
      optionLabels: isRtl
        ? [
            "القيمة السوقية",
            "القيمة الاستثمارية",
            "القيمة المنصفة",
            "قيمة التصفية",
            "القيمة التكاملية",
            "الايجار السوقي",
            "القيمة السوقية / قيمة الايجار السوقي",
            "القيمة العادلة",
            "الإدراج في القوائم المالية",
          ]
        : [
            "Market Value",
            "Investment Value",
            "Fair Value",
            "Liquidation Value",
            "Synergistic Value",
            "Market Rent",
            "Market Value / Market Rent",
            "Fair Value",
            "Financial Statement Recognition",
          ],
    },
    {
      key: "ownershipType",
      labelKey: "ownershipTypeLabel",
      type: "select",
      options: ["1", "2", "3", "4", "5", "6", "7"],
      optionLabels: isRtl
        ? [
            "الملكية المطلقة",
            "الملكية المشروطة",
            "الملكية المقيدة",
            "ملكية مدى الحياة",
            "منفعة",
            "مشاع",
            "ملكية مرهونة",
          ]
        : [
            "Freehold",
            "Conditional Ownership",
            "Restricted Ownership",
            "Life Interest",
            "Usufruct",
            "Common Ownership",
            "Mortgaged",
          ],
    },
    {
      key: "valuationHypothesis",
      labelKey: "valuationHypothesisLabel",
      type: "select",
      options: ["1", "2", "3", "4"],
      optionLabels: isRtl
        ? [
            "الاستخدام الحالي",
            "الاستخدام الأعلى والأفضل",
            "التصفية المنظمة",
            "البيع القسري",
          ]
        : [
            "Current Use",
            "Highest and Best Use",
            "Orderly Liquidation",
            "Forced Sale",
          ],
    },
    { key: "clientId", labelKey: "clientIdLabel", type: "text" },
    {
      key: "branch",
      labelKey: "branchLabel",
      type: "select",
      options: ["1", "3"],
      optionLabels: isRtl
        ? ["تقييم العقارات", "تقييم الآلات والمعدات"]
        : ["Real Estate Valuation", "Machinery & Equipment Valuation"],
    },
    {
      key: "priority",
      labelKey: "priorityLabel",
      type: "select",
      options: PRIORITY_OPTIONS,
      optionLabels: PRIORITY_OPTIONS.map((p) => (t as any)[p] ?? p),
    },
    {
      key: "status",
      labelKey: "statusLabel",
      type: "select",
      options: STATUS_OPTIONS,
      optionLabels: STATUS_OPTIONS.map((s) => (t as any)[s] ?? s),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className="relative flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        style={{ maxHeight: "92vh" }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50">
              <Pencil className="h-5 w-5 text-amber-600" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">
                {t.editTransactionModal}
              </h2>
              <p className="text-xs text-slate-400">
                {activeRow.assignment.requester} ·{" "}
                <span className="font-mono text-slate-500">
                  #{activeRow.assignment.referenceNumber}
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isDirty && (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-600 ring-1 ring-amber-200">
                {t.unsavedChanges}
              </span>
            )}
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {error && (
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map(({ key, labelKey, type, options, optionLabels }) => {
              const Icon = FIELD_ICONS[key] ?? Hash;
              const label = (t as any)[labelKey] ?? key;
              return (
                <div key={key} className="flex flex-col gap-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <Icon className="h-3.5 w-3.5 text-slate-400" />
                    {label}
                  </label>
                  {type === "select" ? (
                    <select
                      value={form[key]}
                      onChange={(e) => update(key, e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-100 transition-colors"
                    >
                      {options?.map((opt, i) => (
                        <option key={opt} value={opt}>
                          {optionLabels?.[i] ?? opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={type}
                      value={form[key]}
                      onChange={(e) => update(key, e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-100 transition-colors"
                      placeholder={`${t.enterPrefix} ${label}...`}
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-slate-50 p-3.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.coreFieldsNote}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/50 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
          >
            {t.cancel}
          </button>
          <button
            onClick={handleSave}
            disabled={!isDirty || saving}
            className="flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {t.saveChanges}
          </button>
        </div>
      </div>
    </div>
  );
} // ← this closing brace ends EditTransactionModal
// ─── PDF.js thumbnail ─────────────────────────────────────────────────────────

let pdfjsLoadPromise: Promise<any> | null = null;

function loadPdfJs(): Promise<any> {
  if (pdfjsLoadPromise) return pdfjsLoadPromise;
  pdfjsLoadPromise = new Promise((resolve, reject) => {
    if ((window as any).pdfjsLib) {
      resolve((window as any).pdfjsLib);
      return;
    }
    const script = document.createElement("script");
    script.src =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    script.onload = () => {
      const lib = (window as any).pdfjsLib;
      lib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      resolve(lib);
    };
    script.onerror = reject;
    document.head.appendChild(script);
  });
  return pdfjsLoadPromise;
}

function PdfThumbnail({ url, className }: { url: string; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      try {
        const pdfjsLib = await loadPdfJs();
        const pdf = await pdfjsLib.getDocument(url).promise;
        const page = await pdf.getPage(1);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: 1 });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const scale = Math.min(200 / viewport.width, 260 / viewport.height);
        const scaled = page.getViewport({ scale });
        canvas.width = scaled.width;
        canvas.height = scaled.height;
        await page.render({
          canvasContext: canvas.getContext("2d")!,
          viewport: scaled,
        }).promise;
      } catch (e) {
        if (!cancelled) setFailed(true);
      }
    }
    render();
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (failed) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-2 bg-red-50",
          className,
        )}
      >
        <File className="h-10 w-10 text-red-400" />
        <span className="text-[10px] font-bold uppercase tracking-wider text-red-500">
          PDF
        </span>
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className={cn("h-full w-full object-cover", className)}
      style={{ display: "block" }}
    />
  );
}

// ─── Attachments Modal ────────────────────────────────────────────────────────

export function AttachmentsModal({
  transactionId,
  requester,
  onClose,
  onCountChange,
  t,
  isRtl,
}: {
  transactionId: string;
  requester: string;
  onClose: () => void;
  onCountChange: (count: number) => void;
  t: Copy;
  isRtl: boolean;
}) {
  const { can } = useProductPermissions("real-estate-valuation");
  const canUpload = can("property_media.upload");
  const canEdit = can("property_media.edit");
  const canDelete = can("property_media.delete");
  const canDownload = can("property_media.download");
  const [attachments, setAttachments] = useState<AttachmentFile[]>([]);
  const [loadingAtts, setLoadingAtts] = useState(true);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLoadingAtts(true);
    fetch(apiUrl(`/transactions/${transactionId}/attachments`), {
      credentials: "include",
    })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((data: ApiAttachment[]) => {
        setAttachments(data.map(attachmentFromApi));
        onCountChange(data.length);
      })
      .catch(() => setError(t.errorLoading))
      .finally(() => setLoadingAtts(false));
  }, [transactionId]);

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((file) => {
      const isImage = file.type.startsWith("image/");
      const isPdf = file.type === "application/pdf";
      const type: PendingUpload["type"] = isImage
        ? "image"
        : isPdf
          ? "pdf"
          : "other";
      const preview = isImage ? URL.createObjectURL(file) : null;
      setPending((prev) => [
        ...prev,
        {
          id: `p-${Date.now()}-${Math.random()}`,
          file,
          name: file.name.replace(/\.[^.]+$/, ""),
          preview,
          type,
        },
      ]);
    });
  };

  const confirmUpload = async (p: PendingUpload) => {
    const fd = new FormData();
    fd.append("files[]", p.file, p.file.name);
    fd.append(
      `names[${p.file.name}]`,
      p.name || p.file.name.replace(/\.[^.]+$/, ""),
    );
    try {
      const r = await fetch(
        apiUrl(`/transactions/${transactionId}/attachments`),
        {
          method: "POST",
          credentials: "include",
          body: fd,
        },
      );
      if (!r.ok) throw new Error();
      const data: ApiAttachment[] = await r.json();
      const newAtts = data.map(attachmentFromApi);
      setAttachments((prev) => {
        const merged = [...prev, ...newAtts];
        onCountChange(merged.length);
        return merged;
      });
      setPending((prev) => prev.filter((x) => x.id !== p.id));
    } catch {
      setError(t.errorUploading);
    }
  };

  const commitRename = async (att: AttachmentFile) => {
    setEditingId(null);
    try {
      const r = await fetch(
        apiUrl(`/transactions/${transactionId}/attachments/${att.id}`),
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: att.name }),
        },
      );
      if (!r.ok) throw new Error();
    } catch {
      setError(t.errorSaving);
    }
  };

  const deleteOne = async (id: string) => {
    try {
      const r = await fetch(
        apiUrl(`/transactions/${transactionId}/attachments/${id}`),
        {
          method: "DELETE",
          credentials: "include",
        },
      );
      if (!r.ok) throw new Error();
      setAttachments((prev) => {
        const next = prev.filter((a) => a.id !== id);
        onCountChange(next.length);
        return next;
      });
      setSelectedIds((p) => {
        const n = new Set(p);
        n.delete(id);
        return n;
      });
    } catch {
      setError(t.errorDeleting);
    }
  };

  const deleteSelected = async () => {
    const ids = [...selectedIds];
    try {
      const r = await fetch(
        apiUrl(`/transactions/${transactionId}/attachments`),
        {
          method: "DELETE",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids }),
        },
      );
      if (!r.ok) throw new Error();
      setAttachments((prev) => {
        const next = prev.filter((a) => !ids.includes(a.id));
        onCountChange(next.length);
        return next;
      });
      setSelectedIds(new Set());
    } catch {
      setError(t.errorDeleting);
    }
  };

  const downloadSelected = () => {
    attachments
      .filter((a) => selectedIds.has(a.id) && a.previewUrl)
      .forEach((a) => {
        const link = document.createElement("a");
        link.href = a.previewUrl!;
        link.download = a.name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      });
  };

  const toggleSel = (id: string) =>
    setSelectedIds((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const allSel =
    attachments.length > 0 && attachments.every((a) => selectedIds.has(a.id));
  const toggleSelAll = () =>
    setSelectedIds(allSel ? new Set() : new Set(attachments.map((a) => a.id)));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className="relative flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        style={{ maxHeight: "90vh" }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-800">
              {t.attachmentsModal}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">{requester}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              {attachments.length} {t.attachments}
            </span>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {error && (
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        )}

        <div className="flex-1 overflow-y-auto">
          {canUpload ? <div className="px-6 pt-5 pb-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-7 transition-all",
                isDragging
                  ? "border-cyan-400 bg-cyan-50/70"
                  : "border-slate-200 bg-slate-50/50 hover:border-cyan-300 hover:bg-cyan-50/30",
              )}
            >
              <div
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-xl transition-colors",
                  isDragging
                    ? "bg-cyan-100"
                    : "border border-slate-200 bg-white",
                )}
              >
                <Upload
                  className={cn(
                    "h-5 w-5",
                    isDragging ? "text-cyan-600" : "text-slate-400",
                  )}
                />
              </div>
              <p className="text-sm font-medium text-slate-600">
                {t.dropFiles}
              </p>
              <p className="text-xs text-slate-400">{t.supportedFormats}</p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png"
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
          </div> : null}

          {pending.length > 0 && (
            <div className="px-6 pb-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                {t.pendingLabel} ({pending.length})
              </p>
              <div className="space-y-3">
                {pending.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-3 rounded-xl border border-amber-100 bg-amber-50/50 p-3"
                  >
                    <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {p.preview ? (
                        <img
                          src={p.preview}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-slate-100">
                          <File className="h-5 w-5 text-slate-400" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        value={p.name}
                        onChange={(e) =>
                          setPending((prev) =>
                            prev.map((x) =>
                              x.id === p.id
                                ? { ...x, name: e.target.value }
                                : x,
                            ),
                          )
                        }
                        placeholder={t.enterFileName}
                        className="w-full rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 placeholder-slate-400 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-100"
                      />
                      <p className="mt-1 text-[11px] text-slate-400">
                        {p.file.name} · {formatBytes(p.file.size)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => confirmUpload(p)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 transition-colors"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() =>
                          setPending((prev) =>
                            prev.filter((x) => x.id !== p.id),
                          )
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="px-6 pb-6">
            {loadingAtts ? (
              <div className="flex h-32 items-center justify-center gap-2 text-sm text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t.loading}
              </div>
            ) : attachments.length === 0 ? (
              <div className="flex h-32 items-center justify-center text-sm text-slate-400">
                {t.noAttachments}
              </div>
            ) : (
              <>
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {(canDownload || canDelete) ? <Checkbox
                      checked={allSel}
                      onCheckedChange={toggleSelAll}
                      className="h-4 w-4"
                    /> : null}
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {t.attachments} ({attachments.length})
                      {selectedIds.size > 0 && (
                        <span className="ms-1 text-cyan-600">
                          · {selectedIds.size} {isRtl ? "محدد" : "selected"}
                        </span>
                      )}
                    </span>
                  </div>
                  {selectedIds.size > 0 && (
                    <div className="flex items-center gap-1.5">
                      {canDownload ? <button
                        onClick={downloadSelected}
                        className="flex items-center gap-1.5 rounded-lg bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-600 hover:bg-cyan-100 transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t.downloadSelected}
                      </button> : null}
                      {canDelete ? <button
                        onClick={deleteSelected}
                        className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t.deleteSelected}
                      </button> : null}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className={cn(
                        "group relative flex flex-col overflow-hidden rounded-xl border bg-white shadow-sm transition-all hover:shadow-md",
                        selectedIds.has(att.id)
                          ? "border-cyan-400 ring-2 ring-cyan-100"
                          : "border-slate-200",
                      )}
                    >
                      <div className="absolute start-2 top-2 z-10">
                        {(canDownload || canDelete) ? <Checkbox
                          checked={selectedIds.has(att.id)}
                          onCheckedChange={() => toggleSel(att.id)}
                          className="h-4 w-4 border-white bg-white/80 data-[state=checked]:border-cyan-600 data-[state=checked]:bg-cyan-600"
                        /> : null}
                      </div>
                      <div
                        className="relative aspect-[3/4] overflow-hidden bg-slate-100 cursor-pointer"
                        onClick={() => {
                          if (att.previewUrl)
                            window.open(att.previewUrl, "_blank");
                        }}
                      >
                        {att.type === "image" && att.previewUrl ? (
                          <img
                            src={att.previewUrl}
                            alt={att.name}
                            className="h-full w-full object-cover"
                          />
                        ) : att.type === "pdf" ? (
                          <PdfThumbnail
                            url={att.previewUrl!}
                            className="h-full w-full"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-50">
                            <File className="h-8 w-8 text-slate-300" />
                            <span className="text-[10px] text-slate-400">
                              {isRtl ? "ملف" : "File"}
                            </span>
                          </div>
                        )}
                        <span className="absolute end-2 top-2 rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                          {att.type}
                        </span>
                        {canDelete ? <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteOne(att.id);
                          }}
                          className="absolute bottom-2 end-2 flex h-7 w-7 items-center justify-center rounded-lg bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button> : null}
                      </div>
                      <div className="p-2">
                        {/* Styled editable filename */}
                        {canEdit ? <div
                          className={cn(
                            "flex items-center gap-1 rounded-md border px-2 py-1 transition-colors cursor-text",
                            editingId === att.id
                              ? "border-cyan-300 bg-cyan-50 ring-1 ring-cyan-200"
                              : "border-slate-200 bg-slate-50 hover:border-cyan-200 hover:bg-white",
                          )}
                          onClick={() => setEditingId(att.id)}
                        >
                          <Pencil className="h-2.5 w-2.5 shrink-0 text-slate-300" />
                          {editingId === att.id ? (
                            <input
                              autoFocus
                              type="text"
                              value={att.name}
                              onChange={(e) =>
                                setAttachments((prev) =>
                                  prev.map((a) =>
                                    a.id === att.id
                                      ? { ...a, name: e.target.value }
                                      : a,
                                  ),
                                )
                              }
                              onBlur={() => commitRename(att)}
                              onKeyDown={(e) =>
                                e.key === "Enter" && commitRename(att)
                              }
                              className="w-full bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
                            />
                          ) : (
                            <span
                              className="truncate text-xs font-medium text-slate-700"
                              title={att.name}
                            >
                              {att.name}
                            </span>
                          )}
                        </div> : <span className="block truncate px-2 py-1 text-xs font-medium text-slate-700" title={att.name}>{att.name}</span>}
                        <p className="mt-1 text-[10px] text-slate-400">
                          {formatBytes(att.size)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-between border-t border-slate-100 bg-slate-50/50 px-6 py-3">
          <p className="text-xs text-slate-400">
            {attachments.length} {t.attachments}
          </p>
          <button
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 transition-colors"
          >
            {isRtl ? "إغلاق" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Notes Modal ──────────────────────────────────────────────────────────────

export function NotesModal({
  transactionId,
  requester,
  onClose,
  t,
  isRtl,
}: {
  transactionId: string;
  requester: string;
  onClose: () => void;
  t: Copy;
  isRtl: boolean;
}) {
  const { can } = useProductPermissions("real-estate-valuation");
  const canEditNotes = can("transactions.edit");
  const { user: sessionUser } = useAuthTracking();
  const ME = useMemo<NoteAuthor>(
    () => ({
      id: sessionUser?.id ?? "",
      name: sessionUser?.username ?? "",
      role: "",
      color: MY_NOTE_COLOR,
    }),
    [sessionUser?.id, sessionUser?.username],
  );
  const [notes, setNotes] = useState<NoteMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<NoteMessage | null>(null);
  const [showParticipants, setShowParticipants] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setLoading(true);
    fetch(apiUrl(`/transactions/${transactionId}/notes`), {
      credentials: "include",
    })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((data) => setNotes(data))
      .catch(() => setError(t.errorLoading))
      .finally(() => setLoading(false));
  }, [transactionId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [notes]);

  const send = async () => {
    const content = input.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      const r = await fetch(apiUrl(`/transactions/${transactionId}/notes`), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorColor: ME.color,
          content,
          replyToId: replyTo?.id,
        }),
      });
      if (!r.ok) throw new Error();
      const note: NoteMessage = await r.json();
      setNotes((prev) => [...prev, note]);
      setInput("");
      setReplyTo(null);
    } catch {
      setError(t.errorSaving);
    } finally {
      setSending(false);
    }
  };

  const togglePin = async (id: string) => {
    try {
      const r = await fetch(
        apiUrl(`/transactions/${transactionId}/notes/${id}/pin`),
        { method: "PATCH", credentials: "include" },
      );
      if (!r.ok) throw new Error();
      const updated: NoteMessage = await r.json();
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    } catch {
      setError(t.errorSaving);
    }
  };

  const participants = useMemo(() => {
    const seen = new Map<string, NoteAuthor>();
    notes.forEach((n) => {
      if (!seen.has(n.author.id)) seen.set(n.author.id, n.author);
    });
    if (ME.id && !seen.has(ME.id)) seen.set(ME.id, ME);
    return [...seen.values()];
  }, [notes, ME]);

  const pinnedNotes = notes.filter((n) => n.isPinned);
  const grouped: { date: string; messages: NoteMessage[] }[] = [];
  notes.forEach((note) => {
    const d = formatDate(note.timestamp);
    const last = grouped[grouped.length - 1];
    if (!last || last.date !== d) grouped.push({ date: d, messages: [note] });
    else last.messages.push(note);
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className="relative flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        style={{ height: "min(85vh, 700px)" }}
      >
        <div className="shrink-0 border-b border-slate-100 bg-white px-5 py-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-50">
                <MessageCircle className="h-5 w-5 text-cyan-600" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-800">
                  {t.notesModal}
                </h2>
                <p className="text-xs text-slate-400">{requester}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setShowParticipants((v) => !v)}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                  showParticipants
                    ? "bg-slate-100 text-slate-700"
                    : "text-slate-500 hover:bg-slate-100",
                )}
              >
                <div className="flex -space-x-1 rtl:space-x-reverse">
                  {participants.slice(0, 3).map((a) => (
                    <div
                      key={a.id}
                      className={cn(
                        "flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-[8px] font-bold text-white",
                        a.color,
                      )}
                    >
                      {a.name[0]}
                    </div>
                  ))}
                </div>
                <span>
                  {participants.length} {t.participants}
                </span>
              </button>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          {showParticipants && (
            <div className="mt-3 flex flex-wrap gap-2 rounded-xl bg-slate-50 p-3">
              {participants.map((author) => (
                <div
                  key={author.id}
                  className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 shadow-sm"
                >
                  <Avatar author={author} size="sm" />
                  <div>
                    <p className="text-xs font-semibold text-slate-700">
                      {author.name}
                    </p>
                    <p className="text-[10px] text-slate-400">{author.role}</p>
                  </div>
                  {author.id === ME.id && (
                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600">
                      {t.online}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {pinnedNotes.length > 0 && (
          <div className="shrink-0 border-b border-amber-100 bg-amber-50/60 px-5 py-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-600">
              <Pin className="h-3 w-3" />
              {t.pinned}
            </div>
            <div className="space-y-1">
              {pinnedNotes.map((note) => (
                <div
                  key={note.id}
                  className="flex items-center gap-2 text-xs text-amber-800"
                >
                  <Avatar author={note.author} size="sm" />
                  <p className="flex-1 truncate">{note.content}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        )}

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t.loading}
            </div>
          ) : notes.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              {t.noNotes}
            </div>
          ) : (
            <div className="space-y-6">
              {grouped.map((group) => (
                <div key={group.date}>
                  <div className="mb-4 flex items-center gap-3">
                    <div className="h-px flex-1 bg-slate-100" />
                    <span className="whitespace-nowrap text-[11px] font-semibold text-slate-400">
                      {group.date}
                    </span>
                    <div className="h-px flex-1 bg-slate-100" />
                  </div>
                  <div className="space-y-4">
                    {group.messages.map((note) => {
                      const mine = note.author.id === ME.id;
                      return (
                        <div
                          key={note.id}
                          className={cn(
                            "flex gap-2.5",
                            mine ? "flex-row-reverse" : "flex-row",
                          )}
                        >
                          {!mine && <Avatar author={note.author} size="md" />}
                          <div
                            className={cn(
                              "group flex max-w-[75%] flex-col gap-1",
                              mine ? "items-end" : "items-start",
                            )}
                          >
                            {!mine && (
                              <span className="text-[11px] font-semibold text-slate-500">
                                {note.author.name} · {note.author.role}
                              </span>
                            )}
                            {note.replyTo && (
                              <div
                                className={cn(
                                  "rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-500",
                                  mine
                                    ? "border-e-2 border-cyan-300 text-end"
                                    : "border-s-2 border-slate-300",
                                )}
                              >
                                <p className="font-semibold">
                                  {note.replyTo.authorName}
                                </p>
                                <p className="truncate opacity-75">
                                  {note.replyTo.content}
                                </p>
                              </div>
                            )}
                            <div
                              className={cn(
                                "relative rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm",
                                mine
                                  ? "rounded-te-sm bg-cyan-600 text-white"
                                  : "rounded-ts-sm bg-slate-100 text-slate-800",
                              )}
                            >
                              {note.isPinned && (
                                <Pin
                                  className={cn(
                                    "absolute -top-1.5 h-3 w-3 text-amber-400",
                                    mine ? "-start-1.5" : "-end-1.5",
                                  )}
                                />
                              )}
                              {note.content}
                            </div>
                            <div
                              className={cn(
                                "flex items-center gap-2",
                                mine ? "flex-row-reverse" : "flex-row",
                              )}
                            >
                              <span className="text-[10px] text-slate-400">
                                {formatTime(note.timestamp)}
                              </span>
                              {canEditNotes ? <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                                <button
                                  onClick={() => {
                                    setReplyTo(note);
                                    inputRef.current?.focus();
                                  }}
                                  className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                                  title={t.reply}
                                >
                                  <Reply className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => togglePin(note.id)}
                                  className={cn(
                                    "flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-slate-100",
                                    note.isPinned
                                      ? "text-amber-500"
                                      : "text-slate-400 hover:text-slate-600",
                                  )}
                                  title={t.pin}
                                >
                                  <Pin className="h-3 w-3" />
                                </button>
                              </div> : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {canEditNotes && replyTo && (
          <div className="shrink-0 flex items-center gap-3 border-t border-slate-100 bg-slate-50 px-5 py-2">
            <div
              className={cn(
                "flex-1 rounded-lg bg-white px-3 py-1.5 text-xs",
                isRtl
                  ? "border-e-2 border-cyan-400"
                  : "border-s-2 border-cyan-400",
              )}
            >
              <p className="font-semibold text-cyan-700">
                {replyTo.author.name}
              </p>
              <p className="truncate text-slate-500">{replyTo.content}</p>
            </div>
            <button
              onClick={() => setReplyTo(null)}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {canEditNotes ? <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3">
          <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-cyan-300 focus-within:bg-white transition-colors">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={t.notesPlaceholder}
              rows={1}
              className="flex-1 resize-none bg-transparent text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
              style={{ maxHeight: "120px", overflowY: "auto" }}
            />
            <button
              onClick={send}
              disabled={!input.trim() || sending}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-600 text-white transition-all hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send
                  className="h-4 w-4"
                  style={{ transform: isRtl ? "scaleX(-1)" : undefined }}
                />
              )}
            </button>
          </div>
          <p className="mt-1.5 text-center text-[10px] text-slate-400">
            Enter {isRtl ? "للإرسال" : "to send"} · Shift+Enter{" "}
            {isRtl ? "لسطر جديد" : "for new line"}
          </p>
        </div> : null}
      </div>
    </div>
  );
}

// ─── ActionButton ─────────────────────────────────────────────────────────────

function ActionButton({
  tooltip,
  children,
  onClick,
  className,
}: {
  tooltip: string;
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={onClick}
          className={cn(
            "relative inline-flex h-[26px] w-[26px] items-center justify-center rounded-lg border border-[#e6ebf2] bg-white text-[#6f7f95] transition-all duration-150 hover:border-[#bcd0ff] hover:bg-[#f4f7ff] hover:text-[#2f66f6] hover:-translate-y-px focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200",            className,
          )}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-xs">
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}

function StatusBadge({ status, t }: { status: ValuationStatus; t: Copy }) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.new;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        config.bg,
        config.text,
      )}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", config.dot)} />
      {(t as any)[status] ?? status}
    </span>
  );
}

function PriorityBadge({ priority, t }: { priority: Priority; t: Copy }) {
  if (priority === "urgent")
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-600 ring-1 ring-inset ring-red-200 whitespace-nowrap">
        <AlertTriangle className="h-3 w-3" />
        {t.urgent}
      </span>
    );
  return (
    <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 ring-1 ring-inset ring-emerald-200 whitespace-nowrap">
      {t.normal}
    </span>
  );
}

// ─── Inspectors cell ──────────────────────────────────────────────────────────

function InspectorsCell({
  names,
  fallback,
  label,
  isRtl,
}: {
  names: string[];
  fallback: string;
  label: string;
  isRtl: boolean;
}) {
  const [open, setOpen] = useState(false);

  // Nothing assigned → show legacy value (or dash)
  if (names.length === 0) {
    return (
      <div className="ms-2 w-24 min-w-0 shrink-0">
        <strong className="block truncate text-[12.5px] text-slate-800">
          {fallback}
        </strong>
        <span className="text-[10.5px] text-[#6f7f95]">{label}</span>
      </div>
    );
  }

  // Single inspector → just the name
  if (names.length === 1) {
    return (
      <div className="ms-2 w-24 min-w-0 shrink-0">
        <strong
          className="block truncate text-[12.5px] text-slate-800"
          title={names[0]}
        >
          {names[0]}
        </strong>
        <span className="text-[10.5px] text-[#6f7f95]">{label}</span>
      </div>
    );
  }

  // Multiple → first name + "+N" badge, full list on hover
  return (
    <div
      className="relative ms-2 w-24 min-w-0 shrink-0"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-1">
        <strong className="block min-w-0 truncate text-[12.5px] text-slate-800">
          {names[0]}
        </strong>
        <span className="shrink-0 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 ring-1 ring-inset ring-indigo-100">
          +{names.length - 1}
        </span>
      </div>
      <span className="text-[10.5px] text-[#6f7f95]">{label}</span>

      {open && (
        <div
          className={cn(
            "absolute top-full z-30 mt-1 min-w-[170px] max-w-[240px] rounded-xl border border-slate-200 bg-white p-2 shadow-xl",
            isRtl ? "right-0" : "left-0",
          )}
        >
          <p className="mb-1 px-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {label} ({names.length})
          </p>
          <ul className="max-h-48 space-y-0.5 overflow-y-auto">
            {names.map((n, i) => (
              <li
                key={i}
                className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[9px] font-bold text-indigo-600">
                  {n.trim()[0] ?? "?"}
                </span>
                <span className="truncate">{n}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ─── Row ──────────────────────────────────────────────────────────────────────

function ValuationTableRow({
  row,
  isSelected,
  onToggleSelect,
  onOpen,
  onOpenAttachments,
  onOpenNotes,
  onOpenImages,
  onEditTransaction,
  onAssignInspectors,
  onDuplicate,
  onDownloadPdf,
  inspectorNames,
  isRtl,
  t,
}: {
  inspectorNames: string[];
  isRtl: boolean;
  row: ValuationRow;
  isSelected: boolean;
  onToggleSelect: () => void;
  onOpen: (id: string) => void;
  onOpenAttachments: (row: ValuationRow) => void;
  onOpenNotes: (row: ValuationRow) => void;
  onAssignInspectors: (row: ValuationRow) => void;
  onOpenImages: (row: ValuationRow) => void;
  onEditTransaction: (row: ValuationRow) => void;
    onDuplicate: (row: ValuationRow) => void;
  onDownloadPdf: (id: string) => void;
  t: Copy;
}) {
  const { can } = useProductPermissions("real-estate-valuation");
  const canOpen = can("valuation.access");
  const canEditTransaction = can("valuation.edit");
  const canAssign = can("transactions.assign");
  const canCreate = can("transactions.create");
  const canAccessMedia = can("property_media.access");
  const canAccessNotes = can("transactions.access");
  const canAccessReports = can("reports.access");
  const canDownloadReports = can("reports.download");
  const showMore = canAssign || canCreate;
  const initials = row.assignment.requester
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
  const inspectorInitials = row.inspector
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");

  return (
    <div
      className={cn("group border-b border-[#edf1f6] transition-colors last:border-b-0 hover:bg-[#f4f7ff]", canOpen && "cursor-pointer")}
      onClick={() => { if (canOpen) onOpen(row.id); }}
    >
      <div className="flex items-center gap-3 px-4 py-3.5">
        {/* Logo stacked over checkbox */}
        <div
          className="flex w-8 shrink-0 flex-col items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#ecf2ff] text-[10px] font-black text-[#2f66f6]">
            {row.clientLogo ? (
              <img src={row.clientLogo} alt="" className="h-full w-full rounded-[9px] object-cover" />
            ) : (
              initials || "—"
            )}
          </div>
          {can("transactions.delete") ? <Checkbox
            checked={isSelected}
            onCheckedChange={onToggleSelect}
            className="h-3.5 w-3.5"
          /> : null}
        </div>

        {/* Client + assignment reference */}
        <div className="w-36 min-w-0 shrink-0">
          <strong className="block truncate text-[14px] leading-tight text-slate-800">
            {row.assignment.requester}
          </strong>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#6f7f95]">
            <span className="font-mono font-extrabold text-[#2f66f6]">
              #{row.assignment.referenceNumber}
            </span>
            <span className="h-[3px] w-[3px] shrink-0 rounded-full bg-[#6f7f95]" />
            <span className="truncate">{row.assignment.template}</span>
          </div>
        </div>

        {/* Assignment detail block */}
        <div className="w-40 min-w-0 shrink-0 text-[12.5px]">
          <strong className="block truncate text-[14px] text-slate-800">
            {row.assignment.assignmentNumber !== "—"
              ? row.assignment.assignmentNumber
              : row.assignment.requester}
          </strong>
          <span className="mt-0.5 block text-[#6f7f95]">
            {t.assignmentNo}: ASG-{row.assignment.referenceNumber}
          </span>
          {row.assignment.authorizationNumber && (
            <span className="block text-[#6f7f95]">
              {t.authNo}: {row.assignment.authorizationNumber}
            </span>
          )}
          <span className="block text-[#6f7f95]">
            {row.assignment.assignmentDate}
          </span>
        </div>

        {/* Status */}
        <div className="w-24 shrink-0 text-center">
          <StatusBadge status={row.status} t={t} />
        </div>

        {/* Property detail block */}
                <div className="w-40 min-w-0 shrink-0 text-[12.5px]">
                  <strong className="block truncate text-[14px] text-slate-800">
                    {row.details.propertyType || "N/A"}
                  </strong>
                  {row.details.deedNumber && (
                    <span className="mt-0.5 block truncate text-[#6f7f95]">
                      {row.details.deedNumber}
                    </span>
                  )}
                  <span className="block truncate text-[#6f7f95]">
                    {row.details.address || "N/A"}
                  </span>
                  <span className="block truncate text-[#6f7f95]">
                    {row.details.ownerName || "N/A"}
                  </span>
                </div>

        {/* Value block */}
        <div className="w-28 shrink-0 text-[12.5px]">
          <strong
            className={cn(
              "block whitespace-nowrap text-[14px] font-black tabular-nums",
              row.value > 0 ? "text-slate-800" : "text-slate-400",
            )}
          >
            {formatCurrency(row.value)} {t.sar}
          </strong>
          <span className="mt-0.5 block text-[#6f7f95]">
            {row.priority === "urgent" ? t.urgent : t.normal}
          </span>
          <span className="block text-[#6f7f95]">
            {t.lastUpdate}: {row.elapsedLabel}
          </span>
        </div>

        {/* Inspector */}
        <InspectorsCell
          names={inspectorNames}
          fallback={row.inspector}
          label={t.inspector}
          isRtl={isRtl}
        />

        {/* Actions — 4-col icon grid, matches HTML .r-actions */}
        <div
          className="ms-auto grid w-fit shrink-0 grid-cols-4 gap-[3px]"
          onClick={(e) => e.stopPropagation()}
        >
          {canOpen ? <ActionButton tooltip={t.openTransaction} onClick={() => onOpen(row.id)}>
            <Eye className="h-3.5 w-3.5" />
          </ActionButton> : null}
          {canAccessReports ? <ActionButton tooltip={t.viewReport} onClick={() => viewPdf(row.id)}>
            <Printer className="h-3.5 w-3.5" />
          </ActionButton> : null}
          {canDownloadReports ? <ActionButton tooltip={t.downloadPdf} onClick={() => onDownloadPdf(row.id)}>
            <FileDown className="h-3.5 w-3.5" />
          </ActionButton> : null}
          {canAccessMedia ? <ActionButton
            tooltip={`${t.attachments} (${row.attachmentsCount})`}
            className="relative"
            onClick={() => onOpenAttachments(row)}
          >
            <Paperclip className="h-3.5 w-3.5" />
            {row.attachmentsCount > 0 && (
              <span className="absolute -top-1 -end-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#2f66f6] px-1 text-[9px] font-black text-white">
                {row.attachmentsCount}
              </span>
            )}
          </ActionButton> : null}
          {canAccessNotes ? <ActionButton
            tooltip={t.followUpNotes}
            className="relative"
            onClick={() => onOpenNotes(row)}
          >
            <MessageCircle className="h-3.5 w-3.5" />
            {row.hasUnreadNotes && (
              <span className="absolute end-1 top-1 h-1.5 w-1.5 rounded-full bg-red-500" />
            )}
          </ActionButton> : null}
          {canAccessMedia ? <ActionButton
            tooltip={`${t.images} (${row.imagesCount})`}
            className="relative"
            onClick={() => onOpenImages(row)}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            {row.imagesCount > 0 && (
              <span className="absolute -top-1 -end-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#7a56d8] px-1 text-[9px] font-black text-white">
                {row.imagesCount}
              </span>
            )}
          </ActionButton> : null}
          {canEditTransaction ? <ActionButton tooltip={t.editTransaction} onClick={() => onEditTransaction(row)}>
            <Pencil className="h-3.5 w-3.5" />
          </ActionButton> : null}
          {showMore ? <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[9px] border border-[#e6ebf2] bg-white text-slate-600 transition-all hover:border-[#bcd0ff] hover:bg-[#f4f7ff] hover:text-[#2f66f6]">
                <MoreVertical className="h-3.5 w-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {canAssign ? <DropdownMenuItem className="gap-2 text-sm" onClick={() => onAssignInspectors(row)}>
                <UserCheck className="h-3.5 w-3.5" />
                {(t as any).assignInspectors ?? "Assign Inspectors"}
              </DropdownMenuItem> : null}
              {canCreate ? <DropdownMenuItem className="gap-2 text-sm" onClick={() => onDuplicate(row)}>
                <Copy className="h-3.5 w-3.5" />
                {t.duplicate}
              </DropdownMenuItem> : null}
            </DropdownMenuContent>
          </DropdownMenu> : null}
        </div>
      </div>
    </div>
  );
}

// ─── Pagination ───────────────────────────────────────────────────────────────

function Pagination({
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  t,
}: {
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (p: number) => void;
  onPageSizeChange: (s: number) => void;
  t: Copy;
}) {
  const start = (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalItems);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-4 py-3">
      <span className="text-xs text-slate-500">
        {t.showing} {start}-{end} {t.of} {totalItems} {t.entries}
      </span>
      <div className="hidden items-center gap-2 sm:flex">
        <span className="text-xs text-slate-500">{t.rowsPerPage}:</span>
        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-100"
        >
          {[5, 10, 20, 50].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-1">
        {[
          {
            icon: <ChevronsRight className="h-4 w-4 rtl:rotate-180" />,
            action: () => onPageChange(1),
            disabled: currentPage === 1,
          },
          {
            icon: <ChevronRight className="h-4 w-4 rtl:rotate-180" />,
            action: () => onPageChange(currentPage - 1),
            disabled: currentPage === 1,
          },
        ].map((btn, i) => (
          <button
            key={i}
            onClick={btn.action}
            disabled={btn.disabled}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-30"
          >
            {btn.icon}
          </button>
        ))}
        {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => i + 1).map(
          (page) => (
            <button
              key={page}
              onClick={() => onPageChange(page)}
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs font-semibold transition",
                page === currentPage
                  ? "bg-cyan-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-200",
              )}
            >
              {page}
            </button>
          ),
        )}
        {[
          {
            icon: <ChevronLeft className="h-4 w-4 rtl:rotate-180" />,
            action: () => onPageChange(currentPage + 1),
            disabled: currentPage === totalPages,
          },
          {
            icon: <ChevronsLeft className="h-4 w-4 rtl:rotate-180" />,
            action: () => onPageChange(totalPages),
            disabled: currentPage === totalPages,
          },
        ].map((btn, i) => (
          <button
            key={i}
            onClick={btn.action}
            disabled={btn.disabled}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-30"
          >
            {btn.icon}
          </button>
        ))}
      </div>
    </div>
  );
}

function ColumnHeader({
  label,
  className,
  sortable = false,
}: {
  label: string;
  className?: string;
  sortable?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400",
        sortable && "cursor-pointer select-none hover:text-slate-600",
        className,
      )}
    >
      {label}
      {sortable && <ArrowUpDown className="h-3 w-3" />}
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

type ValuationTableProps = {
  className?: string;
  embedded?: boolean;   // ← new
  filterValues?: RealEstateSearchValues | null; // ← add
  taqeemFilter?: TaqeemFilter;
  onOpenTransaction?: (id: string) => void;
  onFilteredCountChange?: (count: number) => void;
  onTransactionMutated?: () => void;
  onOpenAttachments?: (transactionId: string, requester: string) => void;
  onOpenNotes?: (transactionId: string, requester: string) => void;
  onOpenImages?: (transactionId: string, requester: string) => void;
  onOpenEdit?: (
    transactionId: string,
    requester: string,
    onSaved: (tx: ApiTransaction) => void,
  ) => void;
};

export function ValuationTable({
  className,
  embedded,
onFilteredCountChange,
onOpenTransaction,
filterValues,
taqeemFilter = null,
onTransactionMutated,
  onOpenAttachments: externalOpenAttachments,
  onOpenNotes: externalOpenNotes,
  onOpenImages: externalOpenImages,
  onOpenEdit: externalOpenEdit,
}: ValuationTableProps) {
  const langContext = useContext(LanguageContext);
  const language = langContext?.language ?? "ar";
  const isArabic = language === "ar";
  const t = copy[language];
  const { can } = useProductPermissions("real-estate-valuation");

  // Download feedback (reuses the same visual pattern as duplicateMsg)
  const [downloadMsg, setDownloadMsg] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const [rows, setRows] = useState<ValuationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editTarget, setEditTarget] = useState<{
    transactionId: string;
    requester: string;
  } | null>(null); // Changed from {} to null
  const [error, setError] = useState<string | null>(null);

  const [attachmentsModal, setAttachmentsModal] = useState<{
    open: boolean;
    row: ValuationRow | null;
  }>({ open: false, row: null });
  const [notesModal, setNotesModal] = useState<{
    open: boolean;
    row: ValuationRow | null;
  }>({ open: false, row: null });
  const [imagesModal, setImagesModal] = useState<{
    open: boolean;
    row: ValuationRow | null;
  }>({ open: false, row: null });
  const [editModal, setEditModal] = useState<{
    open: boolean;
    row: ValuationRow | null;
  }>({ open: false, row: null });

  // Duplicate feedback
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [duplicateMsg, setDuplicateMsg] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [inspectorsModal, setInspectorsModal] = useState<{
    open: boolean;
    row: ValuationRow | null;
  }>({ open: false, row: null });

  const handleOpenInspectors = (row: ValuationRow) => {
    setInspectorsModal({ open: true, row });
  };

  const handleInspectorsSaved = useCallback(
    (transactionId: string, inspectorIds: string[]) => {
      setRows((prev) =>
        prev.map((r) =>
          r.id === transactionId
            ? {
                ...r,
                rawData: { ...r.rawData, assignedInspectorIds: inspectorIds },
              }
            : r,
        ),
      );
    },
    [],
  );

  // id → display name, for both company and freelance inspectors
  const [inspectorNameMap, setInspectorNameMap] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(apiUrl("/company/users"), { credentials: "include" })
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []),
      fetch(apiUrl("/transactions/freelance-inspectors"), {
        credentials: "include",
      })
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []),
    ]).then(([companyData, freelanceData]) => {
      if (cancelled) return;
      const map: Record<string, string> = {};
      const users: Array<{ id: string; username: string }> = Array.isArray(
        companyData,
      )
        ? companyData
        : (companyData?.users ?? []);
      users.forEach((u) => {
        map[u.id] = u.username;
      });
      (Array.isArray(freelanceData) ? freelanceData : []).forEach(
        (f: { id: string; name: string }) => {
          map[f.id] = f.name;
        },
      );
      setInspectorNameMap(map);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const resolveInspectorNames = useCallback(
    (row: ValuationRow): string[] => {
      const ids = (row.rawData?.assignedInspectorIds as string[]) ?? [];
      return ids.map((id) => inspectorNameMap[id]).filter(Boolean);
    },
    [inspectorNameMap],
  );

  const fetchTransactions = useCallback(() => {
    fetch(toApiUrl("/api/transactions"), {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .catch(() => {
        // silently ignore — strip shows zeros
      });
  }, []);

  const handleOpenAttachments = (row: any) => {
    if (externalOpenAttachments) {
      externalOpenAttachments(row.id, row.assignment.requester);
    } else {
      setAttachmentsModal({ open: true, row });
    }
  };

  const handleOpenNotes = (row: any) => {
    if (externalOpenNotes) {
      externalOpenNotes(row.id, row.assignment.requester);
    } else {
      setNotesModal({ open: true, row });
    }
  };

  const handleOpenImages = (row: any) => {
    if (externalOpenImages) {
      externalOpenImages(row.id, row.assignment.requester);
    } else {
      setImagesModal({ open: true, row });
    }
  };

  const handleOpenEdit = (row: any) => {
    if (externalOpenEdit) {
      externalOpenEdit(row.id, row.assignment.requester, handleSaved); // pass handleSaved
    } else {
      setEditModal({ open: true, row });
    }
  };

  const savedCallbackRef = useRef<((tx: ApiTransaction) => void) | null>(null);

  const openEdit = useCallback(
    (
      transactionId: string,
      requester: string,
      onSaved: (tx: ApiTransaction) => void,
    ) => {
      savedCallbackRef.current = onSaved;
      setEditTarget({ transactionId, requester });
    },
    [],
  );

  useEffect(() => {
    setLoading(true);
    fetch(toApiUrl("/api/transactions"), {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => {
        if (!r.ok) throw new Error(`Error ${r.status}`);
        return r.json();
      })
      .then((data) => {
        const arr: ApiTransaction[] = Array.isArray(data)
          ? data
          : (data.data ?? data.transactions ?? data.items ?? []);
        setRows(arr.map(mapToRow));
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);


  const filteredRows = useMemo(() => {
    const base = applyFilters(rows, filterValues);
    if (!taqeemFilter) return base;
    return base.filter(
      (r) => getTaqeemState(r.rawData ?? {}) === taqeemFilter,
    );
  }, [rows, filterValues, taqeemFilter]);

  // Report the filtered count up to the parent, if it wants it
  useEffect(() => {
    onFilteredCountChange?.(filteredRows.length);
  }, [filteredRows.length, onFilteredCountChange]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [filterValues, taqeemFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const paginatedData = useMemo(
    () =>
      filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredRows, currentPage, pageSize],
  );
  const allSelected =
    paginatedData.length > 0 && paginatedData.every((r) => selected.has(r.id));

  const toggleSelectAll = useCallback(
    () =>
      setSelected((prev) => {
        const n = new Set(prev);
        allSelected
          ? paginatedData.forEach((r) => n.delete(r.id))
          : paginatedData.forEach((r) => n.add(r.id));
        return n;
      }),
    [allSelected, paginatedData],
  );
  const toggleSelect = useCallback(
    (id: string) =>
      setSelected((prev) => {
        const n = new Set(prev);
        n.has(id) ? n.delete(id) : n.add(id);
        return n;
      }),
    [],
  );
  const handlePageChange = useCallback(
    (p: number) => setCurrentPage(Math.max(1, Math.min(p, totalPages))),
    [totalPages],
  );
  const handlePageSizeChange = useCallback((s: number) => {
    setPageSize(s);
    setCurrentPage(1);
  }, []);

  const handleSaved = useCallback((updated: ApiTransaction) => {
    const updatedRow = mapToRow(updated);
    setRows((prev) => prev.map((r) => (r.id === updated.id ? updatedRow : r)));
    // Sync modal row so status badge reflects new value before close
    setEditModal((prev) =>
      prev.row?.id === updated.id ? { ...prev, row: updatedRow } : prev,
    );
  }, []);

  const handleAttachmentCountChange = useCallback(
    (transactionId: string, count: number) => {
      setRows((prev) =>
        prev.map((r) =>
          r.id === transactionId ? { ...r, attachmentsCount: count } : r,
        ),
      );
    },
    [],
  );

  const handleImageCountChange = useCallback(
    (transactionId: string, count: number) => {
      setRows((prev) =>
        prev.map((r) =>
          r.id === transactionId ? { ...r, imagesCount: count } : r,
        ),
      );
    },
    [],
  );

  // ── Duplicate ─────────────────────────────────────────────────────────────

  const handleDuplicate = useCallback(
    async (row: ValuationRow) => {
      setDuplicatingId(row.id);
      setDuplicateMsg(null);
      try {
        const created: ApiTransaction = await duplicateTransaction(row);
        const newRow = mapToRow(created);
        setRows((prev) => [newRow, ...prev]);
        setDuplicateMsg({ type: "ok", text: t.duplicateSuccess });
        onTransactionMutated?.();
      } catch {
        setDuplicateMsg({ type: "error", text: t.duplicateError });
      } finally {
        setDuplicatingId(null);
        // Auto-clear after 3 s
        setTimeout(() => setDuplicateMsg(null), 3000);
      }
    },
    [t, onTransactionMutated],
  );

  return (
    <TooltipProvider delayDuration={200}>
      <div
        dir={isArabic ? "rtl" : "ltr"}
        className={cn(
          "overflow-hidden bg-white",
          embedded ? "" : "rounded-2xl border border-slate-200 shadow-[0_7px_22px_rgba(32,55,95,0.045)]",
          className,
        )}
      >
        {/* Duplicate feedback banner */}
        {duplicateMsg && (
          <div
            className={cn(
              "flex items-center gap-2 px-4 py-2 text-xs font-semibold",
              duplicateMsg.type === "ok"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-red-50 text-red-700",
            )}
          >
            {duplicatingId ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : duplicateMsg.type === "ok" ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            {duplicateMsg.text}
          </div>
        )}
        {downloadMsg && (
          <div className="flex items-center gap-2 bg-cyan-50 px-4 py-2 text-xs font-semibold text-cyan-700">
            <Download className="h-3.5 w-3.5" />
            {downloadMsg.text}
          </div>
        )}
        {duplicatingId && !duplicateMsg && (
          <div className="flex items-center gap-2 bg-slate-50 px-4 py-2 text-xs text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {t.duplicating}
          </div>
        )}

        <div className="overflow-x-auto">
          <div className="min-w-[980px]">
            {/* Header */}
            <div className="flex items-center gap-3 border-b border-[#e6ebf2] bg-[#f8fafd] px-4 py-3.5">
                          <div className="flex w-8 shrink-0 flex-col items-center gap-1">
                            <div className="h-6 w-6" />
                            {can("transactions.delete") ? <Checkbox
                              checked={allSelected}
                              onCheckedChange={toggleSelectAll}
                              className="h-3.5 w-3.5"
                            /> : null}
                          </div>
                          <div className="w-36 shrink-0">
                            <ColumnHeader label={t.assignment} sortable />
                          </div>
                          <div className="w-40 shrink-0">
                            <ColumnHeader label={t.details} />
                          </div>
                          <div className="ms-2 w-24 shrink-0">
                            <ColumnHeader
                              label={t.status}
                              sortable
                              className="justify-center"
                            />
                          </div>
                          <div className="w-40 shrink-0">
                            <ColumnHeader label={t.property} />
                          </div>
                          <div className="w-28 shrink-0">
                            <ColumnHeader label={t.value} sortable />
                          </div>
                          <div className="w-24 shrink-0">
                            <ColumnHeader label={t.inspector} />
                          </div>
                          <div className="ms-auto shrink-0">
                            <ColumnHeader label={t.actions} />
                          </div>
                        </div>

            {/* Rows */}
            {loading ? (
              <div className="flex h-40 items-center justify-center gap-2 text-sm text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t.loading}
              </div>
            ) : error ? (
              <div className="flex h-40 items-center justify-center text-sm text-red-400">
                {t.error} {error}
              </div>
            ) : paginatedData.length > 0 ? (
              <div>
                {paginatedData.map((row) => (
                  <ValuationTableRow
                    key={row.id}
                    row={row}
                    isRtl={isArabic}
                    inspectorNames={resolveInspectorNames(row)}
                    isSelected={selected.has(row.id)}
                    onToggleSelect={() => toggleSelect(row.id)}
                    onOpen={(id) => onOpenTransaction?.(id)}
                    onOpenAttachments={handleOpenAttachments}
                    onOpenNotes={handleOpenNotes}
                    onOpenImages={handleOpenImages}
                    onEditTransaction={handleOpenEdit}
                    onAssignInspectors={handleOpenInspectors}
                    onDuplicate={handleDuplicate}
                    onDownloadPdf={(id) => {
                      downloadPdf(id, () => {
                        setDownloadMsg({
                          type: "ok",
                          text: isArabic ? "بدأ تحميل الملف..." : "Download started...",
                        });
                        setTimeout(() => setDownloadMsg(null), 4500);
                      });
                    }}
                    t={t}
                  />
                ))}
              </div>
            ) : (
              <div className="flex h-40 items-center justify-center text-sm text-slate-400">
                {t.noData}
              </div>
            )}
          </div>
        </div>

        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={filteredRows.length}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          t={t}
        />
      </div>

      {can("property_media.access") && !externalOpenAttachments &&
        attachmentsModal.open &&
        attachmentsModal.row && (
          <AttachmentsModal
            transactionId={attachmentsModal.row.id}
            requester={attachmentsModal.row.assignment.requester}
            onClose={() => setAttachmentsModal({ open: false, row: null })}
            onCountChange={(count) =>
              handleAttachmentCountChange(attachmentsModal.row!.id, count)
            }
            t={t}
            isRtl={isArabic}
          />
        )}
      {can("transactions.access") && !externalOpenNotes && notesModal.open && notesModal.row && (
        <NotesModal
          transactionId={notesModal.row.id}
          requester={notesModal.row.assignment.requester}
          onClose={() => setNotesModal({ open: false, row: null })}
          t={t}
          isRtl={isArabic}
        />
      )}
      {can("property_media.access") && !externalOpenImages && imagesModal.open && imagesModal.row && (
        <ImagesModal
          transactionId={imagesModal.row.id}
          requester={imagesModal.row.assignment.requester}
          onClose={() => setImagesModal({ open: false, row: null })}
          onCountChange={(count) =>
            handleImageCountChange(imagesModal.row!.id, count)
          }
          t={t}
          isRtl={isArabic}
        />
      )}
      {can("valuation.edit") && editTarget && (
        <EditTransactionModal
          transactionId={editTarget.transactionId}
          requester={editTarget.requester}
          onClose={() => setEditTarget(null)}
          onSaved={(updated) => {
            savedCallbackRef.current?.(updated);
            onTransactionMutated?.(); // Add this if fetchTransactions is needed
            setEditTarget(null);
          }}
          t={t}
          isRtl={isArabic} // Changed from isRtl to isArabic
        />
      )}
      {can("transactions.assign") && inspectorsModal.open && inspectorsModal.row && (
        <AssignInspectorsModal
          transactionId={inspectorsModal.row.id}
          currentInspectorIds={
            (inspectorsModal.row.rawData?.assignedInspectorIds as string[]) ??
            []
          }
          onClose={() => setInspectorsModal({ open: false, row: null })}
          onSaved={(ids) => {
            handleInspectorsSaved(inspectorsModal.row!.id, ids);
            setInspectorsModal({ open: false, row: null });
          }}
          t={t}
          isRtl={isArabic}
        />
      )}
    </TooltipProvider>
  );
}
