"use client";

import { useState, useRef, useEffect, type ReactNode } from "react";
import { Dialog, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { MvDialogClose, MvDialogContent } from "./mv-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertTriangle, Check, FileText, Layers3, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MvProjectReportType } from "./types";
import type { MvReportDataModel } from "./mv-report-data-models";
import { useMvI18n } from "./mv-i18n";

interface CreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  variant: "project" | "sub-project";
  loading?: boolean;
  /** محتوى إضافي (مثل اختيار الشركة لسوبر أدمن) */
  extra?: ReactNode;
  /** يمنع الإرسال رغم وجود اسم (مثلاً لم تُختر شركة) */
  submitBlocked?: boolean;
  /** نماذج بيانات التقرير للشركة (مشروع جديد فقط): اختيار أحدها إجباري. */
  models?: MvReportDataModel[];
  /** النماذج ما زالت تُحمّل. */
  modelsLoading?: boolean;
  /** سبب فشل آخر محاولة إنشاء يُعرض داخل النافذة (لا يُفوَّت كإشعار عابر). */
  errorMessage?: string | null;
  onSubmit: (
    name: string,
    options?: {
      reportType: MvProjectReportType;
      reportDataModelId?: string;
    },
  ) => void;
}

export default function CreateDialog({
  open,
  onOpenChange,
  variant,
  loading,
  extra,
  submitBlocked,
  models,
  modelsLoading,
  errorMessage,
  onSubmit,
}: CreateDialogProps) {
  const { t } = useMvI18n();
  const isProject = variant === "project";

  const [name, setName] = useState("");
  const [modelId, setModelId] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const modelList = models ?? [];
  // إن طال الإنشاء أكثر من لحظة تظهر رسالة مطمئنة بدل مؤشر صامت.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), 1200);
    return () => window.clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    if (open) {
      setName("");
      setModelId("");
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open]);

  // أول نموذج في القائمة محدد افتراضيًا (ويمكن تغييره). اختيار لم يعد موجودًا يعود إلى الأول.
  useEffect(() => {
    if (!open || !isProject) return;
    if (!modelId || !modelList.some((model) => model.id === modelId)) setModelId(modelList[0]?.id ?? "");
  }, [isProject, modelId, modelList, open]);

  const modelReady = !isProject || (!!modelId && modelList.some((model) => model.id === modelId));

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed || loading || submitBlocked) return;
    if (isProject) {
      if (!modelReady) return;
      onSubmit(trimmed, { reportType: "simple" as MvProjectReportType, reportDataModelId: modelId });
      return;
    }
    onSubmit(trimmed, undefined);
  };

  const title = isProject ? t("projects.createNew") : t("projects.create.subNew");
  const desc = isProject ? t("projects.create.subtitle") : t("projects.create.subSubtitle");
  const placeholder = isProject ? t("projects.create.namePlaceholder") : t("projects.create.subNamePlaceholder");
  const nameLabel = placeholder.replace("…", "");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // أثناء الإنشاء لا تُغلق النافذة (Esc/النقر خارجها) حتى لا يظن المستخدم أن العملية أُلغيت.
        if (!next && loading) return;
        onOpenChange(next);
      }}
    >
      <MvDialogContent
        showClose={false}
        className="max-h-[90vh] grid-cols-[minmax(0,1fr)] gap-0 overflow-hidden rounded-2xl border-slate-200 bg-white p-0 shadow-2xl sm:max-w-xl"
      >
        {/* رأس مضغوط: العنوان وزر الإغلاق في سطر واحد */}
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-2.5">
          <DialogTitle className="min-w-0 flex-1 truncate text-start text-[15px] font-bold text-slate-950">{title}</DialogTitle>
          <DialogDescription className="sr-only">{desc}</DialogDescription>
          <MvDialogClose
            type="button"
            disabled={loading}
            aria-label={t("common.close")}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/45"
          >
            <X className="h-4 w-4" strokeWidth={2.25} aria-hidden />
          </MvDialogClose>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="flex min-w-0 max-h-[calc(90vh-3.25rem)] flex-col"
        >
          <div className="space-y-3 overflow-y-auto px-4 py-3 text-right">
            {isProject ? (
              <>
                {/* نوع المشروع: زران بعرض الصف، «مبسط» محدد افتراضيًا و«متقدم» قريبًا */}
                <div>
                  <p className="mb-1 text-[11.5px] font-bold text-slate-600">{t("projects.create.typeLabel")}</p>
                  <div role="radiogroup" aria-label={t("projects.create.typeLabel")} className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      role="radio"
                      aria-checked="true"
                      title={t("projects.create.simpleHint")}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-500 bg-emerald-50 px-3 text-[12.5px] font-black text-emerald-900 ring-1 ring-emerald-200"
                    >
                      <FileText className="h-4 w-4 text-emerald-700" aria-hidden />
                      {t("projects.reportType.simple")}
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden />
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked="false"
                      aria-disabled="true"
                      disabled
                      title={t("projects.create.advancedHint")}
                      className="inline-flex h-9 cursor-not-allowed select-none items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-[12.5px] font-bold text-slate-500 opacity-70"
                    >
                      <Layers3 className="h-4 w-4 text-slate-400" aria-hidden />
                      {t("projects.reportType.advanced")}
                      <span className="rounded-full bg-white px-1.5 py-px text-[9.5px] font-bold text-slate-500 ring-1 ring-slate-200">
                        {t("projects.create.advancedBadge")}
                      </span>
                    </button>
                  </div>
                </div>

                {/* النموذج: كل النماذج في صف واحد، الأول محدد افتراضيًا */}
                <div>
                  <p className="mb-1 flex items-center gap-1 text-[11.5px] font-bold text-slate-600">
                    {t("projects.create.modelLabel")}
                    <span className="text-red-600" aria-hidden>
                      *
                    </span>
                  </p>
                  {modelsLoading && !modelList.length ? (
                    <p className="flex h-9 items-center gap-2 text-[12px] font-semibold text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t("projects.create.modelsLoading")}
                    </p>
                  ) : (
                    <div
                      role="radiogroup"
                      aria-label={t("projects.create.modelLabel")}
                      aria-required="true"
                      className="flex min-w-0 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:thin]"
                    >
                      {modelList.map((model) => {
                        const active = model.id === modelId;
                        return (
                          <button
                            key={model.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            disabled={loading}
                            onClick={() => setModelId(model.id)}
                            title={`${model.name || model.id} · ${t("projects.create.modelSections", { count: model.sections.length })}`}
                            className={cn(
                              "flex h-9 flex-[1_0_auto] items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-start text-[12px] transition",
                              active
                                ? "border-sky-500 bg-sky-50 font-black text-sky-950 ring-1 ring-sky-200"
                                : "border-slate-200 bg-white font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50",
                            )}
                          >
                            <span
                              aria-hidden
                              className={cn(
                                "grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border",
                                active ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 bg-white",
                              )}
                            >
                              {active ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                            </span>
                            <span className="flex-1">{model.name || model.id}</span>
                            {model.isDefault ? (
                              <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-px text-[9.5px] font-bold text-slate-500">
                                {t("projects.create.modelDefault")}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {!modelReady && name.trim() && !(modelsLoading && !modelList.length) ? (
                    <p className="mt-1 text-[11px] font-bold text-amber-700">{t("projects.create.modelRequired")}</p>
                  ) : null}
                </div>
              </>
            ) : null}

            {extra ? <div className="space-y-1.5">{extra}</div> : null}
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-slate-600">{nameLabel}</label>
              <Input
                ref={inputRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={placeholder}
                className="h-10 rounded-lg border-2 border-slate-400 bg-white px-3 text-[13px] font-semibold text-slate-950 shadow-sm placeholder:font-normal placeholder:text-slate-400 hover:border-slate-500 focus-visible:border-sky-600 focus-visible:ring-2 focus-visible:ring-sky-200 focus-visible:ring-offset-0"
                dir="auto"
                disabled={loading}
              />
            </div>
            {errorMessage && !loading ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-bold leading-5 text-red-800"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />
                {errorMessage}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-4 py-2.5">
            {loading ? (
              <p
                role="status"
                aria-live="polite"
                className="me-auto min-w-0 flex-1 text-[11.5px] font-semibold leading-5 text-slate-600"
              >
                {slow ? t("projects.create.slowHint") : null}
              </p>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="h-9 rounded-lg border-slate-200 bg-white px-4"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              // أثناء الإنشاء يبقى الزر واضحًا (لا باهتًا كأنه معطّل) مع مؤشر ونص «جارٍ الإنشاء».
              className={cn(
                "h-9 min-w-[100px] shrink-0 rounded-lg bg-slate-950 px-4 text-white hover:bg-slate-800",
                loading && "disabled:opacity-100",
              )}
              disabled={!name.trim() || !modelReady || loading || submitBlocked}
              aria-busy={loading || undefined}
              title={!modelReady ? t("projects.create.modelRequired") : undefined}
            >
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  {isProject ? t("projects.create.creating") : t("projects.empty.create")}
                </span>
              ) : (
                t("projects.empty.create")
              )}
            </Button>
          </div>
        </form>
      </MvDialogContent>
    </Dialog>
  );
}
