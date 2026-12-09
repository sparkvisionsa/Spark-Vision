"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { AUTHOR_ROLES, selectableRoles, type AuthorRoleId } from "@/lib/author-roles";

/** Checkbox dropdown for choosing multiple author roles. */
export function AuthorRolesDropdown({
  memberRole, value, onChange, lang, placeholder, className,
}: {
  memberRole?: string;
  value: AuthorRoleId[];
  onChange: (next: AuthorRoleId[]) => void;
  lang: "ar" | "en";
  placeholder: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const allowed = selectableRoles(memberRole);
  const locked = memberRole === "inspector";
  const label = (id: AuthorRoleId) => AUTHOR_ROLES.find((r) => r.id === id)![lang];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const summary = value.length ? value.map(label).join(lang === "ar" ? "، " : ", ") : placeholder;

  return (
    <div ref={ref} className="relative">
      <button type="button" disabled={locked} title={value.length ? summary : undefined} onClick={() => setOpen((o) => !o)}
        className={className ?? "flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 text-start text-[13px] disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"}>
        <span className="min-w-0 flex-1 truncate">{summary}</span>
        {!locked && <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />}
      </button>
      {open && !locked && (
        <div className="absolute z-30 mt-1 w-full min-w-[220px] rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
          {AUTHOR_ROLES.filter((r) => allowed.includes(r.id)).map((r) => {
            const on = value.includes(r.id);
            return (
              <label key={r.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-slate-50">
                <input type="checkbox" className="sr-only" checked={on}
                  onChange={() => onChange(on ? value.filter((x) => x !== r.id) : [...value, r.id])} />
                <span className={`flex h-4 w-4 items-center justify-center rounded border ${on ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300"}`}>
                  {on && <Check className="h-3 w-3" />}
                </span>
                {r[lang]}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
