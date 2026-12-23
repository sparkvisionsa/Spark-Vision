"use client";

import { Loader2 } from "lucide-react";
import { useMvI18n } from "./mv-i18n";

const bar = "animate-pulse rounded-md bg-slate-200/80 motion-reduce:animate-none";

/**
 * تحميل «الرفع على قيمة» داخل النافذة. شاشة التحميل العامة (‎MvPageLoading‎) تظهر تحت النوافذ،
 * فكانت النافذة تبقى بيضاء أثناء التحميل.
 */
export function MvTaqeemLoading() {
  const { t, dir } = useMvI18n();
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-slate-50" dir={dir} role="status" aria-live="polite" aria-busy="true">
      <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-2.5" aria-hidden>
        {[16, 20, 18, 14, 12].map((width, index) => (
          <span key={index} className={`h-6 ${bar}`} style={{ width: `${width * 0.35}rem` }} />
        ))}
      </div>
      <div className="mx-auto flex w-full max-w-[110rem] flex-1 flex-col gap-3 px-2 py-3 sm:px-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2.5 text-[13px] font-black text-slate-700">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-700" aria-hidden />
            {t("taqeem.loading")}
          </div>
          <p className="mt-1 text-[11.5px] font-semibold text-slate-500">{t("taqeem.loadingHint")}</p>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-5" aria-hidden>
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="space-y-2">
                <span className={`block h-3 w-16 ${bar}`} />
                <span className={`block h-5 w-24 ${bar}`} />
              </div>
            ))}
          </div>
        </div>
        {[0, 1].map((card) => (
          <div key={card} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4" aria-hidden>
            <span className={`block h-4 w-40 ${bar}`} />
            {Array.from({ length: 4 }, (_, row) => (
              <span key={row} className={`block h-8 w-full ${bar}`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
