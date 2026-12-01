"use client";

import { useState } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { MvProjectWorkflowStatus } from "./types";
import { useMvI18n } from "./mv-i18n";
import { MV_WORKFLOW_STATUS_COLORS } from "./mv-project-stage";

export type MvProjectWorkflowStatusOption = {
  value: MvProjectWorkflowStatus;
  labelAr: string;
  labelEn: string;
};

export { getWorkflowStatusOptions } from "./mv-i18n";

/** خيار في قائمة شارات ملوّنة (مرحلة، حالة، نوع مشروع). */
export type MvColorPillOption<V extends string = string> = {
  value: V;
  labelAr: string;
  labelEn: string;
  /** لون الشارة (hex). */
  color: string;
};

export function mvWorkflowStatusPillOptions(
  options: readonly MvProjectWorkflowStatusOption[],
): MvColorPillOption<MvProjectWorkflowStatus>[] {
  return options.map((option) => ({
    ...option,
    color: MV_WORKFLOW_STATUS_COLORS[option.value] ?? MV_WORKFLOW_STATUS_COLORS.new,
  }));
}

/** شارة ملوّنة بلون واحد: خلفية فاتحة ونقطة ونص بنفس اللون. */
export function MvColorPill({
  label,
  color,
  className,
}: {
  label: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold leading-5",
        className,
      )}
      style={{
        color,
        borderColor: `color-mix(in srgb, ${color} 26%, #fff)`,
        background: `color-mix(in srgb, ${color} 9%, #fff)`,
      }}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      <span className="truncate">{label}</span>
    </span>
  );
}

export function MvColorPillSelect<V extends string>({
  projectId,
  value,
  options,
  isArabic = true,
  disabled = false,
  onChange,
  ariaLabel,
  className,
}: {
  projectId: string;
  value: V;
  options: readonly MvColorPillOption<V>[];
  isArabic?: boolean;
  disabled?: boolean;
  onChange: (projectId: string, next: V) => Promise<boolean>;
  ariaLabel: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const current = options.find((option) => option.value === value);
  const label = current ? (isArabic ? current.labelAr : current.labelEn) : value;
  const color = current?.color ?? "#64748b";

  const handleSelect = async (next: V) => {
    if (next === value || saving || disabled) {
      setOpen(false);
      return;
    }
    setSaving(true);
    try {
      const ok = await onChange(projectId, next);
      if (ok) setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={(next) => !saving && setOpen(next)}>
      <DropdownMenuTrigger
        disabled={disabled || saving}
        className={cn(
          "inline-flex max-w-full items-center gap-0.5 rounded-full outline-none transition",
          "focus-visible:ring-2 focus-visible:ring-cyan-500/35 focus-visible:ring-offset-2 focus-visible:ring-offset-white",
          (disabled || saving) && "cursor-not-allowed opacity-70",
          className,
        )}
        aria-label={ariaLabel}
        title={label}
        onClick={(event) => event.stopPropagation()}
      >
        <MvColorPill label={label} color={color} className="min-w-0 whitespace-nowrap" />
        {saving ? (
          <Loader2 className="h-3 w-3 shrink-0 animate-spin text-slate-400" aria-hidden />
        ) : (
          <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" aria-hidden />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 min-w-[11rem] overflow-y-auto rounded-lg p-1">
        {options.map((option) => (
          <DropdownMenuItem
            key={option.value}
            className="cursor-pointer gap-2 text-[12px] font-semibold"
            onSelect={(event) => {
              event.preventDefault();
              void handleSelect(option.value);
            }}
          >
            <MvColorPill
              label={isArabic ? option.labelAr : option.labelEn}
              color={option.color}
              className="whitespace-nowrap"
            />
            {option.value === value ? <Check className="ms-auto h-3.5 w-3.5 text-cyan-600" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function MvProjectWorkflowStatusSelect({
  projectId,
  value,
  options,
  isArabic = true,
  disabled = false,
  onChange,
  className,
}: {
  projectId: string;
  value: MvProjectWorkflowStatus;
  options: MvProjectWorkflowStatusOption[];
  isArabic?: boolean;
  disabled?: boolean;
  onChange: (projectId: string, nextStatus: MvProjectWorkflowStatus) => Promise<boolean>;
  className?: string;
}) {
  const { t } = useMvI18n();
  return (
    <MvColorPillSelect
      projectId={projectId}
      value={value}
      options={mvWorkflowStatusPillOptions(options)}
      isArabic={isArabic}
      disabled={disabled}
      onChange={onChange}
      ariaLabel={t("status.workflow.changeAria")}
      className={className}
    />
  );
}
