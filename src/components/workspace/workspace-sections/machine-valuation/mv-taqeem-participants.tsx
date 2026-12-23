"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Save, Sparkles, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useMvI18n } from "./mv-i18n";
import type { MvTaqeemParticipantSetting, MvTaqeemScreen } from "./mv-taqeem-api";

type Draft = Record<string, { roles: string[]; percentage: string }>;

const toDraft = (rows: readonly MvTaqeemParticipantSetting[]): Draft =>
  Object.fromEntries(rows.map((row) => [row.memberId, { roles: row.roles, percentage: String(row.percentage) }]));

/** الأرقام العربية مقبولة في الإدخال. */
const percentageOf = (text: string): number => {
  const value = Number(
    text.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).replace(/[٫,]/g, ".").trim(),
  );
  return Number.isFinite(value) ? value : 0;
};

export function MvTaqeemParticipants({
  data,
  canEdit,
  saving,
  reportDataHref,
  onNavigate,
  onSave,
  onDirtyChange,
}: {
  data: MvTaqeemScreen;
  canEdit: boolean;
  saving: boolean;
  reportDataHref: string;
  onNavigate: (href: string) => void;
  onSave: (participants: MvTaqeemParticipantSetting[]) => Promise<boolean>;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useMvI18n();
  const { screen, participants } = data;
  const { team, options, participantsSaved, suggestedParticipants } = screen;
  /** تعديلات المستخدم قبل الحفظ؛ ‎null‎ = يعرض المحفوظ (أو الاقتراح إن لم يُحفظ شيء). */
  const [draft, setDraft] = useState<Draft | null>(null);
  const stored = useMemo(
    () => toDraft(participantsSaved ? participants : suggestedParticipants),
    [participants, participantsSaved, suggestedParticipants],
  );
  const shown = draft ?? stored;
  const dirty = draft !== null;

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const row = (memberId: string) => shown[memberId] ?? { roles: [], percentage: "" };
  const change = (memberId: string, patch: Partial<Draft[string]>) =>
    setDraft({ ...shown, [memberId]: { ...row(memberId), ...patch } });
  const total = Math.round(team.reduce((sum, member) => sum + percentageOf(row(member.memberId).percentage), 0) * 100) / 100;
  /** لا يُحفظ المشاركون إلا ومجموع نسبهم 100% بالضبط (والباك إند يرفض غير ذلك أيضًا). */
  const totalInvalid = total !== 100;
  const unknown = participantsSaved && participants.some((saved) => !team.some((member) => member.memberId === saved.memberId));

  const save = async () => {
    const next = team
      .map((member) => ({
        memberId: member.memberId,
        roles: row(member.memberId).roles,
        percentage: percentageOf(row(member.memberId).percentage),
      }))
      .filter((member) => member.roles.length > 0 || member.percentage !== 0);
    if (await onSave(next)) setDraft(null);
  };

  const links = (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] font-bold text-cyan-800">
      <button type="button" onClick={() => onNavigate(reportDataHref)} className="hover:underline">
        {t("taqeem.participants.editTeam")}
      </button>
      <button
        type="button"
        onClick={() => onNavigate("/machine-valuation/settings/general/signatories")}
        className="hover:underline"
      >
        {t("taqeem.participants.editMembership")}
      </button>
    </div>
  );

  if (team.length === 0) {
    return (
      <div className="space-y-2">
        <p className="text-[12.5px] font-bold text-slate-600">{t("taqeem.participants.empty")}</p>
        {links}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {!participantsSaved && !dirty ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[12px] font-bold text-amber-900">
          {t("taqeem.participants.suggestion")}
        </p>
      ) : null}
      {unknown ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[12px] font-bold text-rose-800">
          {t("taqeem.participants.unknown")}
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[820px] border-collapse text-start text-[12px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-100 text-[11px] font-black text-slate-600">
              <th scope="col" className="px-3 py-1.5 text-start">{t("taqeem.participants.name")}</th>
              <th scope="col" className="px-3 py-1.5 text-start">{t("taqeem.participants.membership")}</th>
              {options.roles.map((role) => (
                <th key={role} scope="col" className="px-2 py-1.5 text-center">{role}</th>
              ))}
              <th scope="col" className="w-28 px-3 py-2 text-start">{t("taqeem.participants.percentage")}</th>
            </tr>
          </thead>
          <tbody>
            {team.map((member) => {
              const value = row(member.memberId);
              return (
                <tr key={member.memberId} className="border-b border-slate-100 bg-white last:border-b-0">
                  <td className="px-3 py-1.5">
                    <span className="font-bold text-slate-900">{member.name || t("taqeem.empty")}</span>
                    {member.isManager ? (
                      <span className="ms-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                        {t("taqeem.participants.manager")}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-1.5 tabular-nums">
                    {member.membershipNo ? (
                      <bdi className="font-semibold text-slate-700">{member.membershipNo}</bdi>
                    ) : (
                      <span className="font-bold text-rose-700">{t("taqeem.participants.membershipMissing")}</span>
                    )}
                  </td>
                  {options.roles.map((role) => {
                    const notAllowed = role === options.approvalRole && !member.isManager;
                    const checked = value.roles.includes(role);
                    return (
                      <td key={role} className="px-2 py-1.5 text-center">
                        <Checkbox
                          checked={checked}
                          // دور محفوظ بالخطأ يبقى قابلًا للإزالة.
                          disabled={!canEdit || (notAllowed && !checked)}
                          title={notAllowed ? t("taqeem.participants.approvalOnlyManager") : undefined}
                          aria-label={t("taqeem.participants.roleAria", { role, name: member.name })}
                          onCheckedChange={(on) =>
                            change(member.memberId, {
                              roles: on === true
                                ? options.roles.filter((item) => item === role || value.roles.includes(item))
                                : value.roles.filter((item) => item !== role),
                            })}
                        />
                      </td>
                    );
                  })}
                  <td className="px-3 py-1">
                    <Input
                      inputMode="decimal"
                      dir="ltr"
                      disabled={!canEdit}
                      value={value.percentage}
                      aria-label={`${t("taqeem.participants.percentage")} — ${member.name}`}
                      aria-invalid={totalInvalid || undefined}
                      aria-describedby={totalInvalid ? "taqeem-participants-total" : undefined}
                      onChange={(event) => change(member.memberId, { percentage: event.target.value })}
                      className={cn(
                        "h-7 text-center text-[12px] font-bold tabular-nums",
                        totalInvalid && "border-rose-400 focus-visible:ring-rose-400",
                      )}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 bg-slate-50 text-[12px] font-black">
              <td colSpan={options.roles.length + 2} className="px-3 py-1.5 text-slate-600">{t("taqeem.participants.total")}</td>
              <td dir="ltr" className={cn("px-3 py-1.5 text-center tabular-nums", total === 100 ? "text-emerald-700" : "text-rose-700")}>
                {total}%
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {totalInvalid ? (
        <p
          id="taqeem-participants-total"
          role="alert"
          className="flex items-start gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-[12px] font-bold text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {t("taqeem.participants.totalInvalid", { total })}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {links}
        {canEdit ? (
          <div className="flex flex-wrap items-center gap-2">
            {dirty ? <span className="text-[11.5px] font-bold text-amber-800">{t("taqeem.participants.unsaved")}</span> : null}
            {dirty ? (
              <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-[11.5px] font-bold" onClick={() => setDraft(null)}>
                <Undo2 className="h-3.5 w-3.5" aria-hidden />
                {t("taqeem.participants.discard")}
              </Button>
            ) : null}
            {participantsSaved || dirty ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-[11.5px] font-bold"
                onClick={() => setDraft(toDraft(suggestedParticipants))}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
                {t("taqeem.participants.useSuggestion")}
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5 bg-[#0C447C] text-[11.5px] font-black text-white hover:bg-[#09345f]"
              disabled={saving || totalInvalid || (participantsSaved && !dirty)}
              title={totalInvalid ? t("taqeem.participants.totalInvalid", { total }) : undefined}
              onClick={() => void save()}
            >
              <Save className="h-3.5 w-3.5" aria-hidden />
              {t("taqeem.participants.save")}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
