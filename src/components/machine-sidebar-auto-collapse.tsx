"use client";

import { useEffect, useRef } from "react";
import { useSidebar } from "@/components/ui/sidebar";
import { useMvInPageNavigation } from "@/components/workspace/workspace-sections/machine-valuation/mv-inpage-navigation";

const MV_NON_PROJECT_SEGMENTS = new Set([
  "dashboard", "projects", "archive", "trash", "company", "report-settings",
  "settings", "clients", "data-extraction", "support", "developer-requests",
]);

/** معرّف المشروع المفتوح من المسار (‎/machine-valuation/:projectId/…‎) أو ‎null‎ خارج المشاريع. */
export function mvProjectIdFromPath(pathname: string): string | null {
  const parts = pathname.split(/[?#]/)[0]!.split("/").filter(Boolean);
  if (parts[0] !== "machine-valuation" || parts.length < 2) return null;
  return MV_NON_PROJECT_SEGMENTS.has(parts[1]!) ? null : parts[1]!;
}

/**
 * عند فتح أي مشروع (أو الانتقال لمشروع آخر) يُطوى الشريط الجانبي تلقائيًا لإتاحة المساحة لصفحات المشروع.
 * داخل المشروع يبقى قرار المستخدم كما هو، وعند الرجوع لقائمة المشاريع يُعاد فتحه إن كان الطي تلقائيًا.
 */
export function MachineSidebarAutoCollapse() {
  const { currentPath } = useMvInPageNavigation();
  const { open, setOpen, isMobile, setOpenMobile } = useSidebar();
  const projectId = mvProjectIdFromPath(currentPath || "");
  const lastProjectRef = useRef<string | null>(null);
  const autoCollapsedRef = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    const previous = lastProjectRef.current;
    lastProjectRef.current = projectId;
    if (projectId && projectId !== previous) {
      if (isMobile) setOpenMobile(false);
      if (openRef.current) {
        setOpen(false);
        autoCollapsedRef.current = true;
      }
      return;
    }
    if (!projectId && previous) {
      if (autoCollapsedRef.current && !openRef.current) setOpen(true);
      autoCollapsedRef.current = false;
    }
  }, [isMobile, projectId, setOpen, setOpenMobile]);

  // فتحه يدويًا داخل المشروع (تحوّل من مطوي إلى مفتوح) يعني أن المستخدم قرّر — لا نعيد فتحه عنه لاحقًا.
  const prevOpenRef = useRef(open);
  useEffect(() => {
    if (open && !prevOpenRef.current && projectId) autoCollapsedRef.current = false;
    prevOpenRef.current = open;
  }, [open, projectId]);

  return null;
}
