"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { loadClientChunk } from "@/lib/load-client-chunk";
import { systemArabicFont } from "@/lib/system-fonts";
import { cn } from "@/lib/utils";
import { MvDialogContent } from "./mv-dialog";
import { useMvI18n } from "./mv-i18n";
import { useMvInPageNavigation } from "./mv-inpage-navigation";
import { dropPrefetchedTaqeemScreen, prefetchTaqeemScreen } from "./mv-taqeem-api";
import { MvTaqeemLoading } from "./mv-taqeem-loading";

const loadWorkspace = () => loadClientChunk(() => import("./mv-taqeem-workspace"));
const MvTaqeemWorkspace = dynamic(loadWorkspace, { loading: () => <MvTaqeemLoading /> });

/** كود الشاشة يُحمَّل في وقت فراغ المتصفح، حتى لا يُنتظر عند أول فتح. */
function usePreloadWorkspace() {
  useEffect(() => {
    const preload = () => void loadWorkspace().catch(() => undefined);
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(preload, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(preload, 1500);
    return () => window.clearTimeout(id);
  }, []);
}

const OpenTaqeemContext = createContext<(projectId: string) => void>(() => undefined);

/** يفتح «الرفع على قيمة» لمشروع في نافذة فوق الصفحة الحالية. */
export const useOpenMvTaqeem = () => useContext(OpenTaqeemContext);

/** رابط مباشر للنافذة؛ ‎taqeem‎ هو اسم المسار السابق. */
const DIRECT_PATH = /^\/machine-valuation\/([^/]+)\/workflow\/(?:qima|taqeem)\/?$/;

/**
 * الصفحة تحت النافذة تبقى مفتوحة، فتُبلَّغ بما تغيّر كأنه جاء من مكان آخر حتى تعيد قراءته.
 * دون تغيير تتحدث قائمة المشاريع وحدها (نتيجة آخر فحص).
 */
function announce(projectId: string, changed: boolean) {
  window.dispatchEvent(new CustomEvent("sv:resource-changed", {
    detail: {
      resource: "mv", projectId, at: new Date().toISOString(), scopes: [], methods: [], self: !changed, actorIds: [],
    },
  }));
}

export function MvTaqeemModalProvider({ children }: { children: ReactNode }) {
  const { t, dir } = useMvI18n();
  const { currentPath, navigate, registerNavigationBlocker } = useMvInPageNavigation();
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  /** طلب إغلاق ينتظر التأكيد؛ ‎href‎ الصفحة المطلوبة بعده. */
  const [leaving, setLeaving] = useState<{ href?: string } | null>(null);
  const openIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const changedRef = useRef(false);
  usePreloadWorkspace();

  // التنقل إلى صفحة أخرى يغلق النافذة، والرابط المباشر يفتحها.
  const path = currentPath.split(/[?#]/)[0]!;
  useEffect(() => {
    setProjectId(DIRECT_PATH.exec(path)?.[1] ?? null);
  }, [path]);

  useEffect(() => {
    if (!projectId) return;
    // البيانات تُطلب فورًا، بالتوازي مع تحميل كود الشاشة.
    prefetchTaqeemScreen(projectId);
    openIdRef.current = projectId;
    dirtyRef.current = false;
    changedRef.current = false;
    setProjectName("");
    return () => {
      dropPrefetchedTaqeemScreen(projectId);
      openIdRef.current = null;
      setLeaving(null);
      announce(projectId, changedRef.current);
    };
  }, [projectId]);

  useEffect(
    () => registerNavigationBlocker(({ nextPath }) => {
      if (!openIdRef.current || !dirtyRef.current) return true;
      setLeaving({ href: nextPath });
      return false;
    }),
    [registerNavigationBlocker],
  );

  const leave = useCallback((href?: string) => {
    if (dirtyRef.current) {
      setLeaving({ href });
      return;
    }
    setProjectId(null);
    if (href) navigate(href);
  }, [navigate]);
  const open = useCallback((id: string) => {
    prefetchTaqeemScreen(id);
    setProjectId(id);
  }, []);
  const onDirtyChange = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);
  const onChanged = useCallback((id: string) => {
    if (openIdRef.current === id) changedRef.current = true;
    else announce(id, true); // اكتمل الحفظ بعد إغلاق النافذة
  }, []);

  return (
    <OpenTaqeemContext.Provider value={open}>
      {children}
      <Dialog open={projectId !== null} onOpenChange={(open) => { if (!open) leave(); }}>
        {projectId ? (
          <MvDialogContent
            dir={dir}
            aria-describedby={undefined}
            onInteractOutside={(event) => event.preventDefault()}
            className={cn(
              systemArabicFont.className,
              "flex h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-none flex-col gap-0 overflow-hidden rounded-xl p-0",
              "sm:h-[calc(100dvh-2.5rem)] sm:w-[calc(100vw-2.5rem)] sm:rounded-2xl",
            )}
          >
            <header className="flex min-h-12 shrink-0 items-center gap-2.5 border-b border-slate-200 bg-white py-1.5 pe-14 ps-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <ClipboardCheck className="h-4 w-4" aria-hidden />
              </span>
              <div className="flex min-w-0 items-baseline gap-2">
                <DialogTitle className="shrink-0 text-[15px] font-black text-slate-900">{t("taqeem.title")}</DialogTitle>
                {projectName ? (
                  <p className="min-w-0 truncate text-[12px] font-semibold text-slate-500" title={projectName}><bdi>{projectName}</bdi></p>
                ) : null}
              </div>
            </header>
            <MvTaqeemWorkspace
              key={projectId}
              projectId={projectId}
              onNavigate={leave}
              onProjectName={setProjectName}
              onDirtyChange={onDirtyChange}
              onChanged={onChanged}
            />
          </MvDialogContent>
        ) : null}
      </Dialog>

      <Dialog open={leaving !== null} onOpenChange={(open) => { if (!open) setLeaving(null); }}>
        <MvDialogContent dir={dir} className="z-[930] p-5 sm:max-w-md" overlayClassName="z-[920]">
          <DialogHeader className="pe-10 text-start">
            <DialogTitle className="text-[15px] font-black">{t("taqeem.unsavedClose.title")}</DialogTitle>
            <DialogDescription className="text-[12.5px] leading-6">{t("taqeem.unsavedClose.body")}</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const href = leaving?.href;
                dirtyRef.current = false;
                setLeaving(null);
                leave(href);
              }}
            >
              {t("taqeem.unsavedClose.discard")}
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-[#0C447C] font-black text-white hover:bg-[#09345f]"
              onClick={() => setLeaving(null)}
            >
              {t("taqeem.unsavedClose.stay")}
            </Button>
          </div>
        </MvDialogContent>
      </Dialog>
    </OpenTaqeemContext.Provider>
  );
}
