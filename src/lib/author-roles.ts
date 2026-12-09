// Shared rules for report-author roles and contribution percentages.

export type AuthorRoleId = "inspection" | "data" | "report" | "valuation" | "conclusion" | "approval";

export const AUTHOR_ROLES: { id: AuthorRoleId; ar: string; en: string }[] = [
  { id: "inspection", ar: "المعاينة", en: "Inspection" },
  { id: "data", ar: "جمع البيانات وتحليلها", en: "Data Collection and Analysis" },
  { id: "report", ar: "إعداد التقرير", en: "Report Preparation" },
  { id: "valuation", ar: "التقييم", en: "Valuation" },
  { id: "conclusion", ar: "الوصول إلى القيمة", en: "Value Conclusion" },
  { id: "approval", ar: "اعتماد التقرير", en: "Report Approval" },
];

export type AuthorEntryLike = {
  id: string;
  signatoryId: string;
  title: string;
  roles?: AuthorRoleId[];
  /** Contribution percentage as typed (string keeps partial input like "33."). */
  percentage?: string;
};

/** `memberRole` values come from the report-defaults API. */
export const isInspectorType = (memberRole?: string) => memberRole === "inspector";
export const isOwnerType = (memberRole?: string) => memberRole === "company_admin";

/** Roles a given user type may pick from. */
export function selectableRoles(memberRole?: string): AuthorRoleId[] {
  if (isInspectorType(memberRole)) return ["inspection"];
  return AUTHOR_ROLES.map((r) => r.id).filter((id) => id !== "approval" || isOwnerType(memberRole));
}

/** Force roles into the allowed set; inspectors are locked to Inspection only. */
export function normalizeRoles(memberRole: string | undefined, roles: AuthorRoleId[] | undefined): AuthorRoleId[] {
  if (isInspectorType(memberRole)) return ["inspection"];
  const allowed = new Set(selectableRoles(memberRole));
  return (roles ?? []).filter((r) => allowed.has(r));
}

/**
 * Equal split of 100% across every non-inspector author. When 100 doesn't
 * divide evenly, the remainder goes to the Owner (first Owner row, otherwise
 * the first contributing row). Inspector rows get no percentage.
 */
export function autoFillPercentages<T extends AuthorEntryLike>(
  entries: T[],
  memberRoleOf: (signatoryId: string) => string | undefined,
): T[] {
  const idx = entries.map((e, i) => i).filter((i) => !isInspectorType(memberRoleOf(entries[i].signatoryId)));
  if (idx.length === 0) return entries.map((e) => ({ ...e, percentage: "" }));
  const base = Math.floor(100 / idx.length);
  const remainder = 100 - base * idx.length;
  const ownerIdx = idx.find((i) => isOwnerType(memberRoleOf(entries[i].signatoryId))) ?? idx[0];
  return entries.map((e, i) =>
    idx.includes(i) ? { ...e, percentage: String(base + (i === ownerIdx ? remainder : 0)) } : { ...e, percentage: "" },
  );
}

/**
 * Roles nobody has been assigned. Only checked once at least one author is
 * selected, so an untouched list isn't flagged. Inspectors count as Inspection.
 */
export function missingRoles(
  entries: Omit<AuthorEntryLike, "id">[],
  memberRoleOf: (signatoryId: string) => string | undefined,
): AuthorRoleId[] {
  const picked = entries.filter((e) => e.signatoryId);
  if (picked.length === 0) return [];
  const covered = new Set<AuthorRoleId>();
  for (const e of picked) {
    const mr = memberRoleOf(e.signatoryId);
    if (isInspectorType(mr)) covered.add("inspection");
    else normalizeRoles(mr, e.roles).forEach((r) => covered.add(r));
  }
  return AUTHOR_ROLES.map((r) => r.id).filter((id) => !covered.has(id));
}

export function missingRolesMessage(missing: AuthorRoleId[], lang: "ar" | "en"): string {
  const names = missing.map((id) => AUTHOR_ROLES.find((r) => r.id === id)![lang]).join(lang === "ar" ? "، " : ", ");
  return lang === "ar"
    ? `يجب إسناد كل دور لمشارك واحد على الأقل. أدوار غير مسندة: ${names}`
    : `Every role must be assigned to at least one participant. Unassigned: ${names}`;
}
