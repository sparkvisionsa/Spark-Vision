"use client";

import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { useResourceRefresh } from "@/components/support/realtime-provider";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { toApiUrl } from "@/lib/api-url";
import type { ValueTechProductId } from "@/lib/value-tech-products";
import type {
  Client,
  ClientType,
  FormFieldDef,
  FormTemplate,
  TemplateFieldType,
} from "@/lib/types/clients";
import { cn } from "@/lib/utils";
import { NoPagePermission, useProductPermissions } from "@/hooks/use-product-permissions";
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  Eye,
  FileStack,
  FolderOpen,
  Layers,
  ListPlus,
  Pencil,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";

interface LocationItem {
  id: string;
  titleAr: string;
  titleEn: string;
  regionId?: string;
  cityId?: string;
  active?: boolean;
}

const REAL_ESTATE_PRODUCT_ID = "real-estate-valuation" satisfies ValueTechProductId;
const MACHINE_PRODUCT_ID = "machine-valuation" satisfies ValueTechProductId;
const MACHINE_CLIENT_TYPE_NAME = "عميل تقييم آلات";
const MACHINE_CLIENT_TEMPLATE_NAME = "بيانات عميل الآلات";

const MACHINE_CLIENT_TEMPLATE_FIELDS: FormFieldDef[] = [
  { id: "clientLegalType", label: "الشكل النظامي للعميل", fieldType: "text" },
  { id: "clientActivity", label: "نشاط العميل", fieldType: "text" },
  { id: "clientRepresentativeName", label: "ممثل العميل", fieldType: "text" },
  { id: "clientRepresentativeRole", label: "صفة ممثل العميل", fieldType: "text" },
  { id: "intendedUsers", label: "المستخدمون المستهدفون", fieldType: "textarea" },
  { id: "intendedUse", label: "الاستخدام المستهدف للتقرير", fieldType: "textarea" },
];

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(toApiUrl(path), {
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export function useLocations() {
  const [regions, setRegions] = useState<LocationItem[]>([]);
  const [cities, setCities] = useState<LocationItem[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<LocationItem[]>([]);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    void Promise.all([
      fetchJson<LocationItem[]>("/api/locations/regions").then(setRegions),
      fetchJson<LocationItem[]>("/api/locations/cities").then(setCities),
      fetchJson<LocationItem[]>("/api/locations/neighborhoods").then(
        setNeighborhoods,
      ),
    ]);
  }, []);

  return { regions, cities, neighborhoods };
}

const FIELD_TYPE_OPTIONS: { value: TemplateFieldType; label: string }[] = [
  { value: "text", label: "نص قصير" },
  { value: "textarea", label: "نص طويل" },
  { value: "number", label: "رقم" },
  { value: "date", label: "تاريخ" },
  { value: "email", label: "بريد إلكتروني" },
  { value: "tel", label: "هاتف" },
  { value: "select", label: "قائمة منسدلة" },
  { value: "file", label: "ملف" },
  // ↓ NEW location field types
  { value: "region", label: "منطقة" },
  { value: "city", label: "مدينة" },
  { value: "neighborhood", label: "حي" },
];

/** سطر لكل خيار؛ تُزال التكرارات مع الحفاظ على الترتيب */
function parseOptionsLines(text: string): string[] {
  const lines = text.split(/\r?\n/).map((s) => s.trim());
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    if (!line || seen.has(line)) continue;
    seen.add(line);
    out.push(line);
  }
  return out;
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(toApiUrl(path), {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    let message = `خطأ ${res.status}`;
    try {
      const payload = (await res.json()) as { message?: string | string[] };
      if (payload?.message) {
        message = Array.isArray(payload.message)
          ? payload.message.join(" ")
          : payload.message;
      }
    } catch {
      // ignore
    }
    // ‎status‎ للصفحة فقط (‎403‎ على القراءة = لا صلاحية)؛ العمليات تعرض رسالة الخادم كما كانت.
    throw Object.assign(new Error(message), { status: res.status });
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

type BuilderRow = {
  id: string;
  label: string;
  fieldType: TemplateFieldType;
  /** نصوص خيارات القائمة المنسدلة (سطر لكل خيار) */
  selectOptionsText: string;
};

function emptyRow(): BuilderRow {
  return {
    id: crypto.randomUUID(),
    label: "",
    fieldType: "text",
    selectOptionsText: "",
  };
}

interface LocationFieldInputsProps {
  fieldType: "region" | "city" | "neighborhood";
  /** Current value stored as JSON: e.g. '{"regionId":"abc","cityId":"def","neighborhoodId":"ghi"}' */
  value: string;
  onChange: (val: string) => void;
  regions: LocationItem[];
  cities: LocationItem[];
  neighborhoods: LocationItem[];
  isRtl?: boolean;
}

function parseLocationValue(val: string): {
  regionId: string;
  cityId: string;
  neighborhoodId: string;
} {
  try {
    const p = JSON.parse(val) as Record<string, string>;
    return {
      regionId: p.regionId ?? "",
      cityId: p.cityId ?? "",
      neighborhoodId: p.neighborhoodId ?? "",
    };
  } catch {
    return { regionId: "", cityId: "", neighborhoodId: "" };
  }
}

export function LocationFieldInputs({
  fieldType,
  value,
  onChange,
  regions,
  cities,
  neighborhoods,
  isRtl,
}: LocationFieldInputsProps) {
  const parsed = parseLocationValue(value);

  const update = useCallback(
    (patch: Partial<typeof parsed>) => {
      onChange(JSON.stringify({ ...parsed, ...patch }));
    },
    [parsed, onChange],
  );

  const filteredCities = parsed.regionId
    ? cities.filter((c) => c.regionId === parsed.regionId && c.active !== false)
    : cities.filter((c) => c.active !== false);

  const filteredNeighborhoods = parsed.cityId
    ? neighborhoods.filter(
        (n) => n.cityId === parsed.cityId && n.active !== false,
      )
    : parsed.regionId
      ? neighborhoods.filter(
          (n) => n.regionId === parsed.regionId && n.active !== false,
        )
      : neighborhoods.filter((n) => n.active !== false);

  const selectCls =
    "w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[12px] text-slate-800 focus:border-sky-400 focus:outline-none transition appearance-none cursor-pointer h-7";

  const label = (item: LocationItem) => (isRtl ? item.titleAr : item.titleEn);

  return (
    <div className="flex flex-col gap-1">
      {/* Always show region selector */}
      <div className="relative">
        <select
          className={selectCls}
          value={parsed.regionId}
          onChange={(e) =>
            update({ regionId: e.target.value, cityId: "", neighborhoodId: "" })
          }
        >
          <option value="">{isRtl ? "اختر المنطقة" : "Select Region"}</option>
          {regions
            .filter((r) => r.active !== false)
            .map((r) => (
              <option key={r.id} value={r.id}>
                {label(r)}
              </option>
            ))}
        </select>
        <svg
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 h-3 w-3 text-slate-400 ${isRtl ? "left-1.5" : "right-1.5"}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </div>

      {/* Show city if fieldType is city or neighborhood */}
      {(fieldType === "city" || fieldType === "neighborhood") && (
        <div className="relative">
          <select
            className={selectCls}
            value={parsed.cityId}
            onChange={(e) =>
              update({ cityId: e.target.value, neighborhoodId: "" })
            }
            disabled={!parsed.regionId}
          >
            <option value="">{isRtl ? "اختر المدينة" : "Select City"}</option>
            {filteredCities.map((c) => (
              <option key={c.id} value={c.id}>
                {label(c)}
              </option>
            ))}
          </select>
          <svg
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 h-3 w-3 text-slate-400 ${isRtl ? "left-1.5" : "right-1.5"}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </div>
      )}

      {/* Show neighborhood if fieldType is neighborhood */}
      {fieldType === "neighborhood" && (
        <div className="relative">
          <select
            className={selectCls}
            value={parsed.neighborhoodId}
            onChange={(e) => update({ neighborhoodId: e.target.value })}
            disabled={!parsed.cityId}
          >
            <option value="">
              {isRtl ? "اختر الحي" : "Select Neighborhood"}
            </option>
            {filteredNeighborhoods.map((n) => (
              <option key={n.id} value={n.id}>
                {label(n)}
              </option>
            ))}
          </select>
          <svg
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 h-3 w-3 text-slate-400 ${isRtl ? "left-1.5" : "right-1.5"}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </div>
      )}
    </div>
  );
}

export default function ClientsPage({
  productId = REAL_ESTATE_PRODUCT_ID,
}: {
  productId?: Extract<ValueTechProductId, "real-estate-valuation" | "machine-valuation">;
}) {
  const { can } = useProductPermissions(productId);
  const productQuery = useMemo(
    () => `?productId=${encodeURIComponent(productId)}`,
    [productId],
  );
  const withProductQuery = useCallback(
    (path: string, extra?: Record<string, string>) => {
      const params = new URLSearchParams({ productId });
      for (const [key, value] of Object.entries(extra ?? {})) {
        if (value) params.set(key, value);
      }
      return `${path}?${params.toString()}`;
    },
    [productId],
  );
  const isMachineProduct = productId === MACHINE_PRODUCT_ID;
  const [clientTypes, setClientTypes] = useState<ClientType[]>([]);
  const [formTemplates, setFormTemplates] = useState<FormTemplate[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  /** الخادم رد ‎403‎ على قائمة العملاء: لا صلاحية لهذه الصفحة. */
  const [forbidden, setForbidden] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [active, setActive] = useState(true);
  const [typeId, setTypeId] = useState("");
  const [formTemplateId, setFormTemplateId] = useState<string | null>(null);
  const [clientAddress, setClientAddress] = useState("");
  const [templateFieldValues, setTemplateFieldValues] = useState<
    Record<string, string>
  >({});
  const [bankName, setBankName] = useState("");
  const [bankAccountAddress, setBankAccountAddress] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [linkFromClientId, setLinkFromClientId] = useState<string | null>(null);
  const [reuseSearch, setReuseSearch] = useState("");
  const [reuseResults, setReuseResults] = useState<Client[]>([]);
  const [reuseSearching, setReuseSearching] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [clientEditorOpen, setClientEditorOpen] = useState(false);

  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [newTypeName, setNewTypeName] = useState("");
  const [typesManagerOpen, setTypesManagerOpen] = useState(false);
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [editingTypeName, setEditingTypeName] = useState("");
  const [deleteTypeId, setDeleteTypeId] = useState<string | null>(null);
  const [typeActionBusy, setTypeActionBusy] = useState(false);

  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateModalMode, setTemplateModalMode] = useState<"create" | "edit">(
    "create",
  );
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    null,
  );
  const [templateName, setTemplateName] = useState("");
  const [builderRows, setBuilderRows] = useState<BuilderRow[]>([emptyRow()]);

  const [templatesBrowserOpen, setTemplatesBrowserOpen] = useState(false);
  const [viewTemplate, setViewTemplate] = useState<FormTemplate | null>(null);

  const [deleteClientId, setDeleteClientId] = useState<string | null>(null);
  const [deleteTemplateId, setDeleteTemplateId] = useState<string | null>(null);

  const [savingClient, setSavingClient] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);

  const { regions, cities, neighborhoods } = useLocations();

  const loadAll = useCallback(async () => {
    setLoading(true);
    /** ‎403‎ على واحدة من القراءات الثلاث فقط = لا صلاحية للصفحة؛ فشل الإنشاء الأول (POST) يبقى رسالة. */
    let reading = true;
    try {
      let [types, tps, cls] = await Promise.all([
        apiJson<ClientType[]>(withProductQuery("/api/client-types")),
        apiJson<FormTemplate[]>(withProductQuery("/api/form-templates")),
        apiJson<Client[]>(withProductQuery("/api/clients")),
      ]);
      reading = false;
      if (isMachineProduct) {
        if (types.length === 0) {
          const created = await apiJson<ClientType>("/api/client-types", {
            method: "POST",
            body: JSON.stringify({ name: "عميل تقييم آلات", productId }),
          });
          types = [created];
        }
        if (tps.length === 0) {
          const created = await apiJson<FormTemplate>("/api/form-templates", {
            method: "POST",
            body: JSON.stringify({
              name: "بيانات عميل الآلات",
              fields: MACHINE_CLIENT_TEMPLATE_FIELDS,
              productId,
            }),
          });
          tps = [created];
        }
      }
      if (isMachineProduct) {
        const machineType =
          types.find((type) => type.name === MACHINE_CLIENT_TYPE_NAME) ?? types[0];
        types = machineType ? [machineType] : [];

        const machineTemplate =
          tps.find((template) => template.name === MACHINE_CLIENT_TEMPLATE_NAME) ??
          tps.find((template) =>
            template.fields.some((field) => field.id === "clientLegalType"),
          ) ??
          tps[0];
        tps = machineTemplate ? [machineTemplate] : [];
      }
      setClientTypes(types);
      setFormTemplates(tps);
      setClients(cls);
      setForbidden(false);
    } catch (e) {
      if (reading && (e as { status?: number } | null)?.status === 403) {
        setForbidden(true);
        return;
      }
      toast({
        title: "تعذر التحميل",
        description: e instanceof Error ? e.message : "حدث خطأ",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [isMachineProduct, productId, withProductQuery]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Live: clients added or edited by a colleague, or from another tab, appear in
  // the list. Only the list is reread, and never while a client is being edited.
  const refreshClientsLive = useCallback(async () => {
    try {
      setClients(await apiJson<Client[]>(withProductQuery("/api/clients")));
    } catch {
      // A background refresh never interrupts the user; the next change retries.
    }
  }, [withProductQuery]);
  const clientsEditing = clientEditorOpen || typeModalOpen || templateModalOpen || savingClient || loading;
  const clientsRefreshHeldRef = useRef(false);
  useResourceRefresh(
    "clients",
    () => {
      if (clientsEditing) {
        clientsRefreshHeldRef.current = true;
        return;
      }
      void refreshClientsLive();
    },
    undefined,
    { includeSelf: false, onVisible: false },
  );
  useEffect(() => {
    if (clientsEditing || !clientsRefreshHeldRef.current) return;
    clientsRefreshHeldRef.current = false;
    void refreshClientsLive();
  }, [clientsEditing, refreshClientsLive]);

  const openCreateTemplateCb = useCallback(() => {
    setTemplateModalMode("create");
    setEditingTemplateId(null);
    setTemplateName("");
    setBuilderRows([emptyRow()]);
    setTemplateModalOpen(true);
  }, []);

  useEffect(() => {
    const syncHash = () => {
      if (typeof window === "undefined") return;
      const h = window.location.hash.replace(/^#/, "");
      if (h === "create-template" && !isMachineProduct) {
        openCreateTemplateCb();
      }
      if (h === "templates" && !isMachineProduct) {
        setTemplatesBrowserOpen(true);
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [isMachineProduct, openCreateTemplateCb]);

  function clearHashIfMatches(expected: string) {
    if (typeof window === "undefined") return;
    if (window.location.hash === `#${expected}`) {
      const { pathname, search } = window.location;
      window.history.replaceState(null, "", pathname + (search || ""));
    }
  }

  const selectedTemplate = useMemo(
    () => formTemplates.find((t) => t.id === formTemplateId) ?? null,
    [formTemplates, formTemplateId],
  );

  const searchReusableClients = useCallback(async () => {
    const q = reuseSearch.trim();
    if (q.length < 2) {
      setReuseResults([]);
      return;
    }
    setReuseSearching(true);
    try {
      const rows = await apiJson<Client[]>(
        withProductQuery("/api/clients", { scope: "all", q }),
      );
      setReuseResults(
        rows.filter((row) => {
          const ids = row.productIds?.length ? row.productIds : [REAL_ESTATE_PRODUCT_ID];
          return row.id !== editingId && !ids.includes(productId);
        }),
      );
    } catch (e) {
      toast({
        title: "تعذر البحث عن العملاء",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setReuseSearching(false);
    }
  }, [editingId, productId, reuseSearch, withProductQuery]);

  const useReusableClient = useCallback(
    (client: Client) => {
      setLinkFromClientId(client.id);
      setName(client.name);
      setPhone(client.phone ?? "");
      setEmail(client.email ?? "");
      setActive(client.active);
      setClientAddress(client.clientAddress ?? "");
      setBankName(isMachineProduct ? "" : client.bankName ?? "");
      setBankAccountAddress(isMachineProduct ? "" : client.bankAccountAddress ?? "");
      setBankAccountNumber(isMachineProduct ? "" : client.bankAccountNumber ?? "");
      setTemplateFieldValues((current) => ({
        ...current,
        ...(client.templateFieldValues ?? {}),
      }));
      setReuseSearch(client.name);
      setReuseResults([]);
    },
    [isMachineProduct],
  );

  useEffect(() => {
    if (!selectedTemplate) {
      setTemplateFieldValues({});
      return;
    }
    setTemplateFieldValues((prev) => {
      const next: Record<string, string> = { ...prev };
      for (const f of selectedTemplate.fields) {
        if (next[f.id] === undefined) next[f.id] = "";
      }
      for (const key of Object.keys(next)) {
        if (!selectedTemplate.fields.some((f) => f.id === key))
          delete next[key];
      }
      return next;
    });
  }, [selectedTemplate]);

  function resetClientForm() {
    setEditingId(null);
    setName("");
    setPhone("");
    setEmail("");
    setActive(true);
    setTypeId(clientTypes[0]?.id ?? "");
    setFormTemplateId(isMachineProduct ? (formTemplates[0]?.id ?? null) : null);
    setClientAddress("");
    setTemplateFieldValues({});
    setBankName("");
    setBankAccountAddress("");
    setBankAccountNumber("");
    setLinkFromClientId(null);
    setReuseSearch("");
    setReuseResults([]);
  }

  function openCreateClient() {
    resetClientForm();
    setClientEditorOpen(true);
  }

  useEffect(() => {
    if (!typeId && clientTypes.length) setTypeId(clientTypes[0].id);
  }, [clientTypes, typeId]);

  useEffect(() => {
    if (isMachineProduct && formTemplates.length && formTemplateId !== formTemplates[0].id) {
      setFormTemplateId(formTemplates[0].id);
    }
  }, [formTemplateId, formTemplates, isMachineProduct]);

  const openCreateTemplate = openCreateTemplateCb;

  const openEditTemplate = (t: FormTemplate) => {
    setTemplateModalMode("edit");
    setEditingTemplateId(t.id);
    setTemplateName(t.name);
    setBuilderRows(
      t.fields.length
        ? t.fields.map((f) => ({
            id: f.id,
            label: f.label,
            fieldType: f.fieldType,
            selectOptionsText:
              f.fieldType === "select" && f.options?.length
                ? f.options.join("\n")
                : "",
          }))
        : [emptyRow()],
    );
    setTemplateModalOpen(true);
  };

  async function submitNewType() {
    const n = newTypeName.trim();
    if (!n) {
      toast({ title: "أدخل اسم النوع", variant: "destructive" });
      return;
    }
    try {
      const created = await apiJson<ClientType>("/api/client-types", {
        method: "POST",
        body: JSON.stringify({ name: n, productId }),
      });
      setClientTypes((prev) => [...prev, created]);
      setTypeId(created.id);
      setNewTypeName("");
      setTypeModalOpen(false);
      toast({ title: "تمت إضافة نوع العميل" });
    } catch (e) {
      toast({
        title: "فشل الحفظ",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    }
  }

  async function submitTemplate() {
    const n = templateName.trim();
    const fields: FormFieldDef[] = builderRows
      .filter((r) => r.label.trim())
      .map((r) => {
        const base: FormFieldDef = {
          id: r.id,
          label: r.label.trim(),
          fieldType: r.fieldType,
        };
        if (r.fieldType === "select") {
          const options = parseOptionsLines(r.selectOptionsText);
          return { ...base, options };
        }
        return base;
      });

    if (!n) {
      toast({ title: "أدخل اسم النموذج", variant: "destructive" });
      return;
    }
    if (fields.length === 0) {
      toast({ title: "أضف حقلًا واحدًا على الأقل", variant: "destructive" });
      return;
    }
    const badSelect = fields.find(
      (f) => f.fieldType === "select" && (!f.options || f.options.length === 0),
    );
    if (badSelect) {
      toast({
        title: "خيارات القائمة المنسدلة مطلوبة",
        description: `أضف سطرًا واحدًا على الأقل لحقل «${badSelect.label}» (القائمة المنسدلة).`,
        variant: "destructive",
      });
      return;
    }

    try {
      if (templateModalMode === "create") {
        const created = await apiJson<FormTemplate>("/api/form-templates", {
          method: "POST",
          body: JSON.stringify({ name: n, fields, productId }),
        });
        setFormTemplates((prev) => [...prev, created]);
        setFormTemplateId(created.id);
      } else if (editingTemplateId) {
        const updated = await apiJson<FormTemplate>(
          `/api/form-templates/${editingTemplateId}`,
          {
            method: "PATCH",
            body: JSON.stringify({ name: n, fields, productId }),
          },
        );
        setFormTemplates((prev) =>
          prev.map((x) => (x.id === updated.id ? updated : x)),
        );
      }
      setTemplateModalOpen(false);
      toast({
        title:
          templateModalMode === "create"
            ? "تم إنشاء النموذج"
            : "تم تحديث النموذج",
      });
    } catch (e) {
      toast({
        title: "فشل حفظ النموذج",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    }
  }

  async function saveClient() {
    setSavingClient(true);
    try {
      const effectiveTypeId = isMachineProduct ? (clientTypes[0]?.id ?? typeId) : typeId;
      const effectiveFormTemplateId = isMachineProduct
        ? (formTemplates[0]?.id ?? formTemplateId)
        : formTemplateId;
      const payload = {
        name,
        phone,
        email,
        active,
        typeId: effectiveTypeId,
        address: "",
        clientAddress,
        formTemplateId: effectiveFormTemplateId,
        templateFieldValues,
        bankName: isMachineProduct ? "" : bankName,
        bankAccountAddress: isMachineProduct ? "" : bankAccountAddress,
        bankAccountNumber: isMachineProduct ? "" : bankAccountNumber,
        productId,
        ...(linkFromClientId && !editingId ? { linkFromClientId } : {}),
      };
      if (editingId) {
        const updated = await apiJson<Client>(`/api/clients/${editingId}${productQuery}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setClients((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c)),
        );
        toast({ title: "تم تحديث بيانات العميل" });
      } else {
        const created = await apiJson<Client>("/api/clients", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setClients((prev) => [created, ...prev]);
        toast({ title: "تمت إضافة العميل" });
      }
      setClientEditorOpen(false);
      resetClientForm();
    } catch (e) {
      toast({
        title: "تعذر الحفظ",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSavingClient(false);
    }
  }

  function startEdit(c: Client) {
    setEditingId(c.id);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email);
    setActive(c.active);
    setTypeId(isMachineProduct ? (clientTypes[0]?.id ?? c.typeId) : c.typeId);
    setFormTemplateId(isMachineProduct ? (formTemplates[0]?.id ?? c.formTemplateId) : c.formTemplateId);
    setClientAddress(c.clientAddress);
    setTemplateFieldValues(c.templateFieldValues ?? {});
    setBankName(c.bankName);
    setBankAccountAddress(c.bankAccountAddress);
    setBankAccountNumber(c.bankAccountNumber);
    setLinkFromClientId(null);
    setReuseSearch("");
    setReuseResults([]);
    setClientEditorOpen(true);
  }

  async function confirmDeleteClient() {
    if (!deleteClientId) return;
    try {
      await apiJson(`/api/clients/${deleteClientId}${productQuery}`, { method: "DELETE" });
      setClients((prev) => prev.filter((c) => c.id !== deleteClientId));
      if (editingId === deleteClientId) resetClientForm();
      toast({ title: "تم حذف العميل" });
    } catch (e) {
      toast({
        title: "تعذر الحذف",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setDeleteClientId(null);
    }
  }

  async function confirmDeleteTemplate() {
    if (!deleteTemplateId) return;
    try {
      await apiJson(`/api/form-templates/${deleteTemplateId}${productQuery}`, {
        method: "DELETE",
      });
      setFormTemplates((prev) => prev.filter((t) => t.id !== deleteTemplateId));
      if (formTemplateId === deleteTemplateId) setFormTemplateId(null);
      toast({ title: "تم حذف النموذج" });
    } catch (e) {
      toast({
        title: "تعذر الحذف",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setDeleteTemplateId(null);
    }
  }

  function openEditType(t: ClientType) {
    setEditingTypeId(t.id);
    setEditingTypeName(t.name);
  }

  async function submitEditedType() {
    if (!editingTypeId) return;
    const n = editingTypeName.trim();
    if (!n) {
      toast({ title: "أدخل اسم النوع", variant: "destructive" });
      return;
    }
    setTypeActionBusy(true);
    try {
      const updated = await apiJson<ClientType>(
        `/api/client-types/${editingTypeId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ name: n, productId }),
        },
      );
      setClientTypes((prev) =>
        prev.map((t) => (t.id === updated.id ? updated : t)),
      );
      setEditingTypeId(null);
      setEditingTypeName("");
      toast({ title: "تم تحديث نوع العميل" });
    } catch (e) {
      toast({
        title: "تعذر تحديث النوع",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setTypeActionBusy(false);
    }
  }

  async function confirmDeleteType() {
    if (!deleteTypeId) return;
    setTypeActionBusy(true);
    try {
      await apiJson(`/api/client-types/${deleteTypeId}${productQuery}`, {
        method: "DELETE",
      });
      const remaining = clientTypes.filter((t) => t.id !== deleteTypeId);
      setClientTypes(remaining);
      if (typeId === deleteTypeId) setTypeId(remaining[0]?.id ?? "");
      if (editingTypeId === deleteTypeId) {
        setEditingTypeId(null);
        setEditingTypeName("");
      }
      toast({ title: "تم حذف نوع العميل" });
    } catch (e) {
      toast({
        title: "تعذر حذف النوع",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setTypeActionBusy(false);
      setDeleteTypeId(null);
    }
  }

  function typeLabel(id: string) {
    return clientTypes.find((t) => t.id === id)?.name ?? "—";
  }

  function renderDynamicInput(f: FormFieldDef) {
    const v = templateFieldValues[f.id] ?? "";
    const onChange = (val: string) =>
      setTemplateFieldValues((prev) => ({ ...prev, [f.id]: val }));

    const inputCls = "h-7 text-[12px]";
    switch (f.fieldType) {
      case "region":
        return (
          <LocationFieldInputs
            fieldType="region"
            value={v}
            onChange={onChange}
            regions={regions}
            cities={cities}
            neighborhoods={neighborhoods}
            isRtl={true} // or pass isRtl from your language context
          />
        );
      case "city":
        return (
          <LocationFieldInputs
            fieldType="city"
            value={v}
            onChange={onChange}
            regions={regions}
            cities={cities}
            neighborhoods={neighborhoods}
            isRtl={true}
          />
        );
      case "neighborhood":
        return (
          <LocationFieldInputs
            fieldType="neighborhood"
            value={v}
            onChange={onChange}
            regions={regions}
            cities={cities}
            neighborhoods={neighborhoods}
            isRtl={true}
          />
        );

      case "file":
        return (
          <div className="flex h-7 items-center gap-1.5 rounded-md border border-dashed border-slate-300 bg-slate-50 px-2 text-[11px] text-slate-400">
            <span>📎</span>
            <span>رفع ملف — متاح عند تعبئة النموذج</span>
          </div>
        );

      case "textarea":
        return (
          <Textarea
            value={v}
            onChange={(e) => onChange(e.target.value)}
            rows={2}
            className="resize-y text-[12px] min-h-[48px]"
            placeholder={`${f.label}…`}
          />
        );
      case "number":
        return (
          <Input
            type="number"
            value={v}
            onChange={(e) => onChange(e.target.value)}
            placeholder={f.label}
            className={inputCls}
          />
        );
      case "date":
        return (
          <Input
            type="date"
            value={v}
            onChange={(e) => onChange(e.target.value)}
            className={inputCls}
          />
        );
      case "email":
        return (
          <Input
            type="email"
            inputMode="email"
            value={v}
            onChange={(e) => onChange(e.target.value)}
            placeholder={f.label}
            className={inputCls}
          />
        );
      case "tel":
        return (
          <Input
            type="tel"
            inputMode="tel"
            value={v}
            onChange={(e) => onChange(e.target.value)}
            placeholder={f.label}
            className={inputCls}
          />
        );
      case "select": {
        const opts = f.options?.length ? f.options : [];
        const displayOpts = v && !opts.includes(v) ? [v, ...opts] : opts;
        if (opts.length === 0) {
          return (
            <p className="text-[10px] text-amber-700 bg-amber-50 rounded px-1.5 py-0.5">
              لا خيارات — عدّل النموذج
            </p>
          );
        }
        return (
          <Select value={v || undefined} onValueChange={(val) => onChange(val)}>
            <SelectTrigger className="h-7 text-[12px] w-full">
              <SelectValue placeholder={`اختر ${f.label}`} />
            </SelectTrigger>
            <SelectContent>
              {displayOpts.map((opt) => (
                <SelectItem key={opt} value={opt} className="text-[12px]">
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      }
      default:
        return (
          <Input
            value={v}
            onChange={(e) => onChange(e.target.value)}
            placeholder={f.label}
            className={inputCls}
          />
        );
    }
  }

  if (forbidden) return <NoPagePermission fallbackHref={isMachineProduct ? "/machine-valuation/projects" : "/"} />;

  return (
    <div className="mx-auto w-full max-w-[1400px] px-1.5 py-2 space-y-1.5">
      {/* ─── Header ─── */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-teal-500 text-white shadow-sm">
            <Users className="h-3.5 w-3.5" />
          </div>
          <h1 className="text-[15px] font-bold tracking-tight text-slate-900">
            العملاء
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {can("clients.create") ? <Button
            type="button"
            size="sm"
            className="h-7 gap-1 px-2.5 text-[11px] bg-gradient-to-r from-sky-600 to-teal-600 text-white shadow-sm hover:from-sky-700 hover:to-teal-700"
            onClick={openCreateClient}
          >
            <UserPlus className="h-3 w-3" />
            إضافة عميل
          </Button> : null}
          {(can("clients.create") || can("clients.edit") || can("clients.delete")) ? <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              "h-7 gap-1 px-2.5 text-[11px] border-slate-200 bg-white/80 shadow-sm",
              isMachineProduct && "hidden",
            )}
            onClick={() => setTemplatesBrowserOpen(true)}
          >
            <FileStack className="h-3 w-3" />
            النماذج
          </Button> : null}
          {(can("clients.create") || can("clients.edit") || can("clients.delete")) ? <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              "h-7 gap-1 px-2.5 text-[11px] border-slate-200 bg-white/80 shadow-sm",
              isMachineProduct && "hidden",
            )}
            onClick={() => setTypesManagerOpen(true)}
          >
            <Tag className="h-3 w-3" />
            الأنواع
          </Button> : null}
        </div>
      </div>

      {/* ─── Form ─── */}
      <Dialog
        open={clientEditorOpen}
        onOpenChange={(open) => {
          setClientEditorOpen(open);
          if (!open) resetClientForm();
        }}
      >
        <DialogContent className="flex h-[92vh] w-[calc(100vw-1rem)] max-w-5xl flex-col gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-2xl">
          <div className="shrink-0 bg-gradient-to-br from-sky-600 to-teal-600 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <UserPlus className="h-4 w-4 text-white" />
              </div>
              <div>
                <DialogTitle className="text-[15px] font-bold text-white">
                  {editingId ? "تعديل بيانات العميل" : "إضافة عميل جديد"}
                </DialogTitle>
                {isMachineProduct ? (
                  <DialogDescription className="mt-0.5 text-[11px] text-white/70">
                    أدخل بيانات عميل تقييم الآلات.
                  </DialogDescription>
                ) : null}
                <DialogDescription className={cn("mt-0.5 text-[11px] text-white/70", isMachineProduct && "hidden")}>
                  أدخل بيانات العميل واربطه بالنوع والنموذج المناسب.
                </DialogDescription>
              </div>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-3">
            <form
              className="space-y-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                void saveClient();
              }}
            >
        {!editingId ? (
          <div className="rounded-lg border border-sky-200/80 bg-sky-50/50 p-2.5">
            <div className="grid gap-2 md:grid-cols-[1fr_auto]">
              <div className="space-y-1">
                <Label className="text-[11px] text-slate-600" htmlFor="reuse-client-search">
                  البحث في كل العملاء
                </Label>
                <Input
                  id="reuse-client-search"
                  value={reuseSearch}
                  onChange={(event) => setReuseSearch(event.target.value)}
                  placeholder="ابحث بالاسم أو الهاتف أو البريد"
                  className="h-8 bg-white text-[12px]"
                />
              </div>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  className="h-8 gap-1.5 bg-white text-[12px]"
                  disabled={reuseSearching || reuseSearch.trim().length < 2}
                  onClick={() => void searchReusableClients()}
                >
                  {reuseSearching ? <Sparkles className="h-3.5 w-3.5 animate-pulse" /> : <Eye className="h-3.5 w-3.5" />}
                  بحث
                </Button>
              </div>
            </div>
            {linkFromClientId ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] text-emerald-800">
                <span>سيتم استخدام البيانات المشتركة من العميل المحدد مع إضافة بيانات هذا النظام.</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-[11px] text-emerald-800"
                  onClick={() => setLinkFromClientId(null)}
                >
                  إلغاء الربط
                </Button>
              </div>
            ) : null}
            {reuseResults.length > 0 ? (
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {reuseResults.map((client) => (
                  <button
                    key={client.id}
                    type="button"
                    className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-right text-[11px] shadow-sm transition hover:border-sky-300 hover:bg-sky-50"
                    onClick={() => useReusableClient(client)}
                  >
                    <span className="block font-semibold text-slate-800">{client.name}</span>
                    <span className="mt-0.5 block text-slate-500">
                      {[client.phone, client.email].filter(Boolean).length ? <bdi dir="ltr">{[client.phone, client.email].filter(Boolean).join(" · ")}</bdi> : "بدون بيانات تواصل"}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {/* بيانات العميل */}
        <div className="rounded-lg border border-slate-200/80 bg-white shadow-sm">
          <div className="flex items-center gap-1.5 border-b border-slate-100 px-2.5 py-1.5">
            <UserPlus className="h-3 w-3 text-sky-600" />
            <span className="text-[12px] font-semibold text-slate-800">
              بيانات العميل
            </span>
          </div>
          <div className="px-2.5 py-2 space-y-1.5">
            {/* Row 1: name / phone / email */}
            <div className="grid gap-x-2 gap-y-1.5 sm:grid-cols-3">
              <div className="space-y-0.5">
                <Label className="text-[11px] text-slate-500" htmlFor="c-name">
                  الاسم
                </Label>
                <Input
                  id="c-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="اسم العميل"
                  required
                  className="h-7 text-[12px]"
                />
              </div>
              <div className="space-y-0.5">
                <Label className="text-[11px] text-slate-500" htmlFor="c-phone">
                  الهاتف
                </Label>
                <Input
                  id="c-phone"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="05xxxxxxxx"
                  className="h-7 text-[12px]"
                />
              </div>
              <div className="space-y-0.5">
                <Label className="text-[11px] text-slate-500" htmlFor="c-email">
                  البريد
                </Label>
                <Input
                  id="c-email"
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="h-7 text-[12px]"
                />
              </div>
            </div>

            {/* Row 2: type + template + active */}
            <div
              className={cn(
                "grid gap-x-2 gap-y-1.5",
                isMachineProduct ? "sm:grid-cols-1" : "sm:grid-cols-[1fr_auto_1fr_auto_1fr]",
              )}
            >
              <div className={cn("space-y-0.5", isMachineProduct && "hidden")}>
                <Label className="text-[11px] text-slate-500">النوع</Label>
                {clientTypes.length === 0 ? (
                  <p className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-1">
                    أنشئ أول نوع &rarr;
                  </p>
                ) : (
                  <Select value={typeId} onValueChange={setTypeId}>
                    <SelectTrigger className="h-7 text-[12px]">
                      <SelectValue placeholder="اختر النوع" />
                    </SelectTrigger>
                    <SelectContent>
                      {clientTypes.map((t) => (
                        <SelectItem
                          key={t.id}
                          value={t.id}
                          className="text-[12px]"
                        >
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className={cn("flex items-end", isMachineProduct && "hidden")}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 px-2 text-[11px] border-0 bg-sky-600 text-white hover:bg-sky-700"
                  onClick={() => setTypeModalOpen(true)}
                >
                  <Plus className="h-3 w-3" />
                  نوع
                </Button>
              </div>

              <div className={cn("space-y-0.5", isMachineProduct && "hidden")}>
                <Label className="text-[11px] text-slate-500">النموذج</Label>
                <Select
                  value={formTemplateId ?? "none"}
                  onValueChange={(v) =>
                    setFormTemplateId(v === "none" ? null : v)
                  }
                >
                  <SelectTrigger className="h-7 text-[12px]">
                    <SelectValue placeholder="بدون نموذج" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" className="text-[12px]">
                      بدون نموذج
                    </SelectItem>
                    {formTemplates.map((t) => (
                      <SelectItem
                        key={t.id}
                        value={t.id}
                        className="text-[12px]"
                      >
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className={cn("flex items-end", isMachineProduct && "hidden")}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 px-2 text-[11px] border-0 bg-sky-600 text-white hover:bg-sky-700"
                  onClick={openCreateTemplate}
                >
                  <Plus className="h-3 w-3" />
                  نموذج
                </Button>
              </div>

              <div className="space-y-0.5">
                <Label className="text-[11px] text-slate-500">الحالة</Label>
                <label
                  className={cn(
                    "flex h-7 items-center gap-1.5 rounded-md border px-2 transition-colors cursor-pointer select-none",
                    active
                      ? "border-emerald-200 bg-emerald-50/60 text-emerald-800"
                      : "border-slate-200 bg-slate-50 text-slate-600",
                  )}
                >
                  <Checkbox
                    checked={active}
                    onCheckedChange={(v) => setActive(v === true)}
                    className="h-3 w-3"
                  />
                  <span className="text-[11px] font-medium leading-none">
                    {active ? "فعّال" : "غير نشط"}
                  </span>
                </label>
              </div>
            </div>

            {/* Row 3: address */}
            <div className="space-y-0.5">
              <Label
                className="text-[11px] text-slate-500"
                htmlFor="c-client-address"
              >
                عنوان العميل
              </Label>
              <Input
                id="c-client-address"
                value={clientAddress}
                onChange={(e) => setClientAddress(e.target.value)}
                placeholder="عنوان كامل للمراسلات"
                className="h-7 text-[12px]"
              />
            </div>

            {/* Template fields */}
            {selectedTemplate && selectedTemplate.fields.length > 0 && (
              <div className="rounded border border-dashed border-sky-200/80 bg-sky-50/30 px-2 py-1.5 space-y-1">
                <p className="text-[10px] font-semibold text-sky-800">
                  حقول «{selectedTemplate.name}»
                </p>
                <div className="grid gap-x-2 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {selectedTemplate.fields.map((f) => {
                    const isWide = f.fieldType === "textarea";
                    return (
                      <div
                        key={f.id}
                        className={cn(
                          "space-y-0.5",
                          isWide && "sm:col-span-2 lg:col-span-3",
                        )}
                      >
                        <Label className="text-[11px] text-slate-500">
                          {f.label}
                        </Label>
                        {renderDynamicInput(f)}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* معلومات البنك */}
        <div className={cn("rounded-lg border border-slate-200/80 bg-white shadow-sm", isMachineProduct && "hidden")}>
          <div className="flex items-center gap-1.5 border-b border-slate-100 px-2.5 py-1.5">
            <Building2 className="h-3 w-3 text-sky-600" />
            <span className="text-[12px] font-semibold text-slate-800">
              معلومات البنك
            </span>
          </div>
          <div className="px-2.5 py-2">
            <div className="grid gap-x-2 gap-y-1.5 sm:grid-cols-3">
              <div className="space-y-0.5">
                <Label className="text-[11px] text-slate-500" htmlFor="c-bank">
                  البنك
                </Label>
                <Input
                  id="c-bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="اسم البنك"
                  className="h-7 text-[12px]"
                />
              </div>
              <div className="space-y-0.5">
                <Label
                  className="text-[11px] text-slate-500"
                  htmlFor="c-bank-addr"
                >
                  عنوان الحساب
                </Label>
                <Input
                  id="c-bank-addr"
                  value={bankAccountAddress}
                  onChange={(e) => setBankAccountAddress(e.target.value)}
                  placeholder="الفرع أو عنوان الحساب"
                  className="h-7 text-[12px]"
                />
              </div>
              <div className="space-y-0.5">
                <Label
                  className="text-[11px] text-slate-500"
                  htmlFor="c-bank-acc"
                >
                  الحساب / الآيبان
                </Label>
                <Input
                  id="c-bank-acc"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="رقم الحساب أو الآيبان"
                  className="h-7 text-[12px]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          {(editingId ? can("clients.edit") : can("clients.create")) ? <Button
            type="submit"
            size="sm"
            disabled={
              savingClient ||
              !name.trim() ||
              (isMachineProduct
                ? clientTypes.length === 0
                : !typeId || clientTypes.length === 0)
            }
            className="h-7 gap-1 px-3 bg-gradient-to-r from-sky-600 to-teal-600 text-[12px] font-semibold shadow-sm hover:from-sky-700 hover:to-teal-700"
          >
            {savingClient
              ? "جاري الحفظ…"
              : editingId
                ? "حفظ التعديلات"
                : "حفظ"}
          </Button> : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setClientEditorOpen(false);
              resetClientForm();
            }}
            className="h-7 text-[12px]"
          >
            إلغاء
          </Button>
        </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Table ─── */}
      <div className="rounded-lg border border-slate-200/80 bg-white shadow-sm">
        <div className="flex items-center gap-1.5 border-b border-slate-100 px-2.5 py-1.5">
          <Users className="h-3 w-3 text-slate-500" />
          <span className="text-[12px] font-semibold text-slate-800">
            قائمة العملاء
          </span>
          <Badge
            variant="secondary"
            className="mr-auto h-4 px-1.5 text-[9px] font-semibold"
          >
            {clients.length}
          </Badge>
        </div>
        <div>
          {loading ? (
            <p className="text-[12px] text-slate-400 py-8 text-center">
              جاري التحميل…
            </p>
          ) : clients.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <Users className="h-8 w-8 text-slate-300" />
              <p className="text-[12px] text-slate-400">
                لا يوجد عملاء بعد.
              </p>
              {can("clients.create") ? <Button
                type="button"
                size="sm"
                className="h-7 gap-1 px-2.5 text-[11px] bg-sky-600 hover:bg-sky-700"
                onClick={openCreateClient}
              >
                <Plus className="h-3 w-3" />
                إضافة أول عميل
              </Button> : null}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="w-full table-fixed border-collapse text-[12px]">
                <TableHeader>
                  <TableRow className="border-b border-slate-100 bg-slate-50/70 hover:bg-slate-50/70">
                    <TableHead className={cn("h-7 px-2.5 py-1 text-start align-middle text-[10px] font-semibold uppercase tracking-wider text-slate-500", isMachineProduct ? "w-[56%]" : "w-[36%]")}>
                      الاسم
                    </TableHead>
                    <TableHead className={cn("h-7 w-[26%] px-2.5 py-1 text-start align-middle text-[10px] font-semibold uppercase tracking-wider text-slate-500", isMachineProduct && "hidden")}>
                      النوع
                    </TableHead>
                    <TableHead className="h-7 w-[18%] px-2.5 py-1 text-center align-middle text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      الحالة
                    </TableHead>
                    <TableHead className="h-7 w-[20%] px-2.5 py-1 text-center align-middle text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      إجراءات
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {clients.map((c) => (
                    <TableRow
                      key={c.id}
                      className="border-b border-slate-50 transition-colors hover:bg-slate-50/50"
                    >
                      <TableCell className="px-2.5 py-1.5 align-middle font-medium text-slate-800">
                        <span className="line-clamp-1">{c.name}</span>
                      </TableCell>
                      <TableCell className={cn("px-2.5 py-1.5 align-middle text-slate-600", isMachineProduct && "hidden")}>
                        <span className="line-clamp-1">
                          {typeLabel(c.typeId)}
                        </span>
                      </TableCell>
                      <TableCell className="px-2.5 py-1.5 align-middle text-center">
                        <span
                          className={cn(
                            "inline-block h-1.5 w-1.5 rounded-full",
                            c.active ? "bg-emerald-500" : "bg-slate-300",
                          )}
                          title={c.active ? "فعال" : "غير نشط"}
                        />
                      </TableCell>
                      <TableCell className="px-2.5 py-1.5 align-middle">
                        <div className="flex items-center justify-center gap-0.5">
                          {can("clients.edit") ? <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            onClick={() => startEdit(c)}
                            aria-label="تعديل"
                          >
                            <Pencil className="h-3 w-3" />
                          </Button> : null}
                          {can("clients.delete") ? <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-red-500 hover:text-red-600"
                            onClick={() => setDeleteClientId(c.id)}
                            aria-label="حذف"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button> : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      {/* Modal: manage client types */}
      <Dialog open={typesManagerOpen} onOpenChange={setTypesManagerOpen}>
        <DialogContent className="sm:max-w-md gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-2xl">
          <div className="bg-gradient-to-br from-sky-500 to-teal-500 px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                  <Tag className="h-4 w-4 text-white" />
                </div>
                <div className="min-w-0">
                  <DialogTitle className="text-[15px] font-bold text-white">
                    أنواع العملاء
                  </DialogTitle>
                  <DialogDescription className="mt-0.5 text-[11px] text-white/70">
                    عرض وتعديل وحذف الأنواع المستخدمة في بيانات العميل
                  </DialogDescription>
                </div>
              </div>
              {can("clients.create") ? <Button
                type="button"
                size="sm"
                className="h-8 shrink-0 gap-1 bg-white/95 px-2.5 text-[11px] text-sky-700 hover:bg-white"
                onClick={() => setTypeModalOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                نوع
              </Button> : null}
            </div>
          </div>
          <ScrollArea className="max-h-[58vh]">
            <div className="space-y-2 p-3">
              {clientTypes.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-slate-400">
                  <Tag className="h-8 w-8 opacity-40" />
                  <p className="text-[12px]">لا توجد أنواع عملاء بعد</p>
                </div>
              ) : (
                clientTypes.map((t) => {
                  const editing = editingTypeId === t.id;
                  return (
                    <div
                      key={t.id}
                      className="rounded-lg border border-slate-100 bg-white px-3 py-2 shadow-sm transition-colors hover:border-slate-200 hover:bg-slate-50/70"
                    >
                      {editing ? (
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={editingTypeName}
                            onChange={(e) => setEditingTypeName(e.target.value)}
                            className="h-8 text-[12px]"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void submitEditedType();
                              }
                            }}
                          />
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 shrink-0 px-2 text-[11px] bg-sky-600 hover:bg-sky-700"
                            disabled={typeActionBusy}
                            onClick={() => void submitEditedType()}
                          >
                            حفظ
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 shrink-0 px-2 text-[11px]"
                            disabled={typeActionBusy}
                            onClick={() => {
                              setEditingTypeId(null);
                              setEditingTypeName("");
                            }}
                          >
                            إلغاء
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sky-50 text-sky-600">
                              <Tag className="h-3.5 w-3.5" />
                            </div>
                            <span className="truncate text-[13px] font-medium text-slate-800">
                              {t.name}
                            </span>
                          </div>
                          <div className="flex shrink-0 gap-0.5">
                            {can("clients.edit") ? <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              onClick={() => openEditType(t)}
                              aria-label="تعديل النوع"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button> : null}
                            {can("clients.delete") ? <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-red-400 hover:bg-red-50 hover:text-red-600"
                              onClick={() => setDeleteTypeId(t.id)}
                              aria-label="حذف النوع"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button> : null}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Modal: add type */}
      <Dialog open={typeModalOpen} onOpenChange={setTypeModalOpen}>
        <DialogContent className="sm:max-w-sm gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-2xl">
          <div className="bg-gradient-to-br from-sky-500 to-teal-500 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Tag className="h-4 w-4 text-white" />
              </div>
              <div>
                <DialogTitle className="text-[15px] font-bold text-white">
                  إضافة نوع عميل
                </DialogTitle>
                <DialogDescription className="text-[11px] text-white/70 mt-0.5">
                  سيُضاف ويُحدَّد تلقائيًا
                </DialogDescription>
              </div>
            </div>
          </div>
          <div className="px-5 py-4 space-y-3">
            <div className="space-y-1">
              <Label htmlFor="new-type" className="text-[11px] text-slate-500">
                اسم النوع
              </Label>
              <Input
                id="new-type"
                value={newTypeName}
                onChange={(e) => setNewTypeName(e.target.value)}
                placeholder="مثال: فرد، شركة، بنك"
                className="h-8 text-[13px]"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void submitNewType();
                  }
                }}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-[12px]"
                onClick={() => setTypeModalOpen(false)}
              >
                إلغاء
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 text-[12px] gap-1 bg-sky-600 hover:bg-sky-700"
                onClick={() => void submitNewType()}
              >
                <Plus className="h-3.5 w-3.5" />
                إضافة
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: create/edit template */}
      <Dialog
        open={templateModalOpen}
        onOpenChange={(open) => {
          setTemplateModalOpen(open);
          if (!open) clearHashIfMatches("create-template");
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90vh] gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-2xl flex flex-col">
          <div className="bg-gradient-to-br from-violet-500 to-sky-500 px-5 py-4 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Layers className="h-4 w-4 text-white" />
              </div>
              <div>
                <DialogTitle className="text-[15px] font-bold text-white">
                  {templateModalMode === "create"
                    ? "إضافة نموذج جديد"
                    : "تعديل النموذج"}
                </DialogTitle>
                <DialogDescription className="text-[11px] text-white/70 mt-0.5">
                  حدّد الاسم وأضف الحقول — لنوع «قائمة» اكتب الخيارات (سطر لكل
                  خيار)
                </DialogDescription>
              </div>
            </div>
          </div>
          <div className="flex-1 overflow-hidden px-5 py-3 space-y-2.5">
            <div className="space-y-1">
              <Label className="text-[11px] text-slate-500">اسم النموذج</Label>
              <Input
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="مثال: نموذج تقييم عقاري"
                className="h-8 text-[13px]"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                className="h-7 gap-1 text-[11px] bg-violet-600 hover:bg-violet-700"
                onClick={() => setBuilderRows((rows) => [...rows, emptyRow()])}
              >
                <ListPlus className="h-3 w-3" />
                إضافة حقل
              </Button>
              <span className="text-[10px] text-slate-400">
                اختر نوع الحقل بجانب كل صف
              </span>
            </div>
            <ScrollArea className="h-[min(36vh,280px)] -mx-1 px-1">
              <div className="space-y-2">
                {builderRows.map((row, idx) => (
                  <div
                    key={row.id}
                    className="space-y-1.5 rounded-lg border border-slate-200/80 bg-gradient-to-br from-slate-50/80 to-white p-2.5"
                  >
                    <div className="grid gap-1.5 sm:grid-cols-[1fr_120px_auto] sm:items-center">
                      <div className="flex items-center gap-1.5">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-200/80 text-[10px] font-bold text-slate-500">
                          {idx + 1}
                        </span>
                        <Input
                          value={row.label}
                          onChange={(e) =>
                            setBuilderRows((rows) =>
                              rows.map((r) =>
                                r.id === row.id
                                  ? { ...r, label: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          placeholder="اسم الحقل"
                          className="h-7 text-[12px]"
                        />
                      </div>
                      <Select
                        value={row.fieldType}
                        onValueChange={(v) => {
                          const next = v as TemplateFieldType;
                          setBuilderRows((rows) =>
                            rows.map((r) =>
                              r.id === row.id
                                ? {
                                    ...r,
                                    fieldType: next,
                                    selectOptionsText:
                                      next === "select"
                                        ? r.selectOptionsText
                                        : "",
                                  }
                                : r,
                            ),
                          );
                        }}
                      >
                        <SelectTrigger className="h-7 text-[11px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {FIELD_TYPE_OPTIONS.map((o) => (
                            <SelectItem
                              key={o.value}
                              value={o.value}
                              className="text-[12px]"
                            >
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {can("clients.edit") ? <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-red-400 hover:text-red-600 hover:bg-red-50"
                        onClick={() =>
                          setBuilderRows((rows) =>
                            rows.length <= 1
                              ? rows
                              : rows.filter((r) => r.id !== row.id),
                          )
                        }
                        aria-label="حذف"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button> : null}
                    </div>
                    {row.fieldType === "select" && (
                      <div className="space-y-1 pt-1 border-t border-slate-100">
                        <Label className="text-[10px] text-slate-500">
                          خيارات القائمة (سطر لكل خيار)
                        </Label>
                        <Textarea
                          dir="auto"
                          rows={3}
                          value={row.selectOptionsText}
                          onChange={(e) =>
                            setBuilderRows((rows) =>
                              rows.map((r) =>
                                r.id === row.id
                                  ? { ...r, selectOptionsText: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          placeholder={"شركة\nفرد\nمؤسسة"}
                          className="text-[12px] min-h-[50px]"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-[12px]"
              onClick={() => setTemplateModalOpen(false)}
            >
              إلغاء
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 text-[12px] gap-1 bg-violet-600 hover:bg-violet-700"
              onClick={() => void submitTemplate()}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {templateModalMode === "create"
                ? "إنشاء النموذج"
                : "حفظ التعديلات"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: browse templates */}
      <Dialog
        open={templatesBrowserOpen}
        onOpenChange={(open) => {
          setTemplatesBrowserOpen(open);
          if (!open) clearHashIfMatches("templates");
        }}
      >
        <DialogContent className="sm:max-w-md gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-2xl">
          <div className="bg-gradient-to-br from-slate-700 to-slate-900 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 backdrop-blur">
                <FolderOpen className="h-4 w-4 text-white" />
              </div>
              <div>
                <DialogTitle className="text-[15px] font-bold text-white">
                  النماذج المحفوظة
                </DialogTitle>
                <DialogDescription className="text-[11px] text-white/60 mt-0.5">
                  عرض أو تعديل أو حذف
                </DialogDescription>
              </div>
            </div>
          </div>
          <ScrollArea className="max-h-[55vh]">
            <div className="p-3 space-y-1.5">
              {formTemplates.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-10 text-slate-400">
                  <FileStack className="h-8 w-8 opacity-30" />
                  <p className="text-[12px]">لا توجد نماذج بعد</p>
                </div>
              ) : (
                formTemplates.map((t) => (
                  <div
                    key={t.id}
                    className="group flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-white px-3 py-2 transition-colors hover:border-slate-200 hover:bg-slate-50/80"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-violet-100 text-violet-600">
                        <Layers className="h-3 w-3" />
                      </div>
                      <span className="text-[13px] font-medium text-slate-800 truncate">
                        {t.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => setViewTemplate(t)}
                        aria-label="عرض"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      {can("clients.edit") ? <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => {
                          openEditTemplate(t);
                          setTemplatesBrowserOpen(false);
                        }}
                        aria-label="تعديل"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button> : null}
                      {can("clients.delete") ? <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-red-400 hover:text-red-600 hover:bg-red-50"
                        onClick={() => setDeleteTemplateId(t.id)}
                        aria-label="حذف"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button> : null}
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Modal: view template fields */}
      <Dialog
        open={viewTemplate !== null}
        onOpenChange={(o) => !o && setViewTemplate(null)}
      >
        <DialogContent className="sm:max-w-sm gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-2xl">
          <div className="bg-gradient-to-br from-teal-500 to-emerald-600 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Eye className="h-4 w-4 text-white" />
              </div>
              <div>
                <DialogTitle className="text-[15px] font-bold text-white">
                  {viewTemplate?.name}
                </DialogTitle>
                <DialogDescription className="text-[11px] text-white/70 mt-0.5">
                  {viewTemplate?.fields.length ?? 0} حقل
                </DialogDescription>
              </div>
            </div>
          </div>
          <div className="p-4 space-y-1.5">
            {viewTemplate?.fields.map((f, idx) => (
              <div
                key={f.id}
                className="flex items-start gap-2.5 rounded-lg bg-slate-50/80 px-3 py-2"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-teal-100 text-[10px] font-bold text-teal-700 mt-0.5">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-slate-800">
                    {f.label}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {FIELD_TYPE_OPTIONS.find((o) => o.value === f.fieldType)
                      ?.label ?? f.fieldType}
                    {f.fieldType === "select" && f.options?.length ? (
                      <span className="mr-1 text-slate-400">
                        — {f.options.join("، ")}
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Alert: delete client */}
      <AlertDialog
        open={deleteClientId !== null}
        onOpenChange={(o) => !o && setDeleteClientId(null)}
      >
        <AlertDialogContent className="gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-2xl">
          <div className="flex items-center gap-3 bg-gradient-to-br from-red-500 to-rose-600 px-5 py-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
              <AlertTriangle className="h-4 w-4 text-white" />
            </div>
            <div>
              <AlertDialogTitle className="text-[15px] font-bold text-white">
                حذف العميل؟
              </AlertDialogTitle>
              <AlertDialogDescription className="text-[11px] text-white/70 mt-0.5">
                {isMachineProduct
                  ? "سيُنقل العميل إلى سلة المحذوفات ويمكن استعادته منها."
                  : "لا يمكن التراجع عن هذا الإجراء."}
              </AlertDialogDescription>
            </div>
          </div>
          <div className="flex justify-end gap-2 px-5 py-3">
            <AlertDialogCancel className="h-8 text-[12px]">
              إلغاء
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-8 text-[12px] gap-1 bg-red-600 hover:bg-red-700"
              onClick={() => void confirmDeleteClient()}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isMachineProduct ? "حذف" : "حذف نهائي"}
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Alert: delete client type */}
      <AlertDialog
        open={deleteTypeId !== null}
        onOpenChange={(o) => !o && setDeleteTypeId(null)}
      >
        <AlertDialogContent className="gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-2xl">
          <div className="flex items-center gap-3 bg-gradient-to-br from-red-500 to-rose-600 px-5 py-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
              <AlertTriangle className="h-4 w-4 text-white" />
            </div>
            <div>
              <AlertDialogTitle className="text-[15px] font-bold text-white">
                حذف نوع العميل؟
              </AlertDialogTitle>
              <AlertDialogDescription className="text-[11px] text-white/70 mt-0.5">
                لا يمكن حذف نوع مرتبط بعملاء حاليين.
              </AlertDialogDescription>
            </div>
          </div>
          <div className="flex justify-end gap-2 px-5 py-3">
            <AlertDialogCancel className="h-8 text-[12px]" disabled={typeActionBusy}>
              إلغاء
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-8 text-[12px] gap-1 bg-red-600 hover:bg-red-700"
              disabled={typeActionBusy}
              onClick={(e) => {
                e.preventDefault();
                void confirmDeleteType();
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              حذف نهائي
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Alert: delete template */}
      <AlertDialog
        open={deleteTemplateId !== null}
        onOpenChange={(o) => !o && setDeleteTemplateId(null)}
      >
        <AlertDialogContent className="gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-2xl">
          <div className="flex items-center gap-3 bg-gradient-to-br from-red-500 to-rose-600 px-5 py-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
              <AlertTriangle className="h-4 w-4 text-white" />
            </div>
            <div>
              <AlertDialogTitle className="text-[15px] font-bold text-white">
                حذف النموذج؟
              </AlertDialogTitle>
              <AlertDialogDescription className="text-[11px] text-white/70 mt-0.5">
                سيتم إزالة ارتباطه من العملاء المستخدمين له.
              </AlertDialogDescription>
            </div>
          </div>
          <div className="flex justify-end gap-2 px-5 py-3">
            <AlertDialogCancel className="h-8 text-[12px]">
              إلغاء
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-8 text-[12px] gap-1 bg-red-600 hover:bg-red-700"
              onClick={() => void confirmDeleteTemplate()}
            >
              <Trash2 className="h-3.5 w-3.5" />
              حذف نهائي
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
