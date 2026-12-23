"use client";

import { useEffect, useState } from "react";
import { mvFetchJson } from "./mv-api-client";

/**
 * عدد مشاريع الشركة الأخرى التي تستخدم رقم التقرير نفسه (تحذير فقط؛ لا يمنع الحفظ).
 * يُسأل الخادم بعد توقف الكتابة قليلًا، ويُتجاهل أي خطأ: التحذير لا يعطّل الصفحة.
 */
export function useMvReportReferenceUsage(projectId: string, reference: string): number {
  const [count, setCount] = useState(0);
  const value = reference.trim();
  useEffect(() => {
    // قيمة جديدة: لا يبقى تحذير القيمة السابقة ظاهرًا حتى يصل ردها
    setCount(0);
    if (!projectId || !value) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      mvFetchJson<{ count?: number }>(
        `/api/mv/projects/${encodeURIComponent(projectId)}/report-reference-usage?ref=${encodeURIComponent(value)}`,
        { signal: controller.signal },
        { retries: 0, timeoutMs: 20_000 },
      )
        .then((res) => {
          if (!controller.signal.aborted) setCount(Math.max(0, Number(res?.count) || 0));
        })
        .catch(() => {
          if (!controller.signal.aborted) setCount(0);
        });
    }, 600);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [projectId, value]);
  return value ? count : 0;
}
