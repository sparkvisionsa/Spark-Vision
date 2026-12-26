"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuthTracking } from "@/components/auth-tracking-provider";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import type { ResourceChange } from "@/components/support/realtime-provider";
import { MvPageLoading } from "./mv-ui";
import { useMvI18n } from "./mv-i18n";
import { useMvLiveRefresh } from "./mv-realtime";
import { handOffGatedProjectSummary } from "./mv-project-summary-loader";
import { useMvProjectPresenceEnter } from "./mv-project-presence-live";

type AccessState = "checking" | "allowed" | "retry";

/**
 * Project URLs are guessable and can remain in the address bar after logout.
 * Do not mount any project workspace until the server has authorized the
 * project for the principal currently authenticated in this browser tab.
 */
export function MvProjectAccessGate({
  projectId,
  children,
}: {
  projectId: string;
  children: ReactNode;
}) {
  const { user, loading } = useAuthTracking();
  const { t, dir } = useMvI18n();
  const router = useRouter();
  const { toast } = useToast();
  const [state, setState] = useState<AccessState>("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (loading) {
      setState("checking");
      return;
    }
    if (!user) {
      setState("checking");
      return;
    }

    const controller = new AbortController();
    setState("checking");
    void (async () => {
      try {
        const response = await fetch(
          `/api/mv/projects/${encodeURIComponent(projectId)}?picAssetMode=summary`,
          {
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          },
        );
        if (controller.signal.aborted) return;
        if (response.ok) {
          // الشاشة تطلب الرد نفسه بعد السماح: يُسلَّم لها بدل طلب ثانٍ
          const data = await response.json().catch(() => null);
          if (controller.signal.aborted) return;
          handOffGatedProjectSummary(projectId, data);
          setState("allowed");
          return;
        }
        // 401/403/404 intentionally share the same redirect: do not reveal
        // whether another company owns the project referenced by the URL.
        if (response.status === 401 || response.status === 403 || response.status === 404) {
          router.replace("/machine-valuation/projects");
          return;
        }
        // 500/502/429…: a server hiccup is not a "no" — show the error with a retry.
        setState("retry");
      } catch (error) {
        if (controller.signal.aborted) return;
        setState("retry");
      }
    })();
    return () => controller.abort();
  }, [attempt, loading, projectId, router, user?.companyId, user?.id, user?.role]);

  /**
   * Live: the project may be deleted (or access to it withdrawn) by someone else
   * while this workspace is open. Re-ask the server, without unmounting anything,
   * and leave only on a definite "no": a network hiccup never throws the user out.
   */
  const recheckAccess = useCallback(
    async (change?: ResourceChange) => {
      // Ordinary saves cannot remove the project; only a deletion (or a reconnection,
      // after which a deletion may have been missed) is worth a request.
      if (change && !change.methods.includes("DELETE")) return;
      try {
        const response = await fetch(
          `/api/mv/projects/${encodeURIComponent(projectId)}?picAssetMode=report`,
          { credentials: "include", cache: "no-store" },
        );
        if (response.status !== 403 && response.status !== 404) return;
        toast({ variant: "destructive", description: t("realtime.projectUnavailable") });
        router.replace("/machine-valuation/projects");
      } catch {
        /* offline: keep the workspace, the next event checks again */
      }
    },
    [projectId, router, t, toast],
  );
  useMvLiveRefresh(projectId, recheckAccess, {
    resources: ["mv"],
    scopes: ["project", "permanent"],
    enabled: state === "allowed",
  });
  // «يعمل حاليًا»: التبويب داخل المشروع بعد السماح فقط (التنقل بين تبويباته ليس خروجًا).
  useMvProjectPresenceEnter(projectId, state === "allowed");

  if (state === "allowed") return <>{children}</>;

  if (state === "retry") {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3" dir={dir}>
        <p className="text-sm font-semibold text-slate-700">{t("index.accessCheckFailed")}</p>
        <Button type="button" variant="outline" onClick={() => setAttempt((value) => value + 1)}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  return <MvPageLoading label={t("index.openingWorkspace")} />;
}
