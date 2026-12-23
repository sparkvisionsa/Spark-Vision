"use client";

import { useState } from "react";
import { BadgeCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useProductPermissions } from "@/hooks/use-product-permissions";
import { mvErrorMessage } from "./mv-api-client";
import { useMvI18n } from "./mv-i18n";
import { approveTaqeemReportPdf } from "./mv-taqeem-api";

/** ملف PDF أنتجه النظام، مع لحظة بدء إنتاجه حتى يرفض السيرفر نسخة سبقت آخر تعديل. */
export type MvExportedReportPdf = { blob: Blob; name: string; capturedAt: number };

/** «اعتماد كنسخة قيمة» للملف الناتج من تصدير التقرير. */
export function MvTaqeemApprovePdfButton({
  projectId,
  pdf,
  draft = false,
  className,
}: {
  projectId: string;
  pdf: MvExportedReportPdf;
  /** التقرير في وضع المسودة: يرفضه السيرفر أيضًا. */
  draft?: boolean;
  className?: string;
}) {
  const { t } = useMvI18n();
  const { toast } = useToast();
  const { can } = useProductPermissions("machine-valuation");
  const [busy, setBusy] = useState(false);
  const [approved, setApproved] = useState<Blob | null>(null);
  if (!can("reports.generate")) return null;
  const done = approved === pdf.blob;

  const approve = async () => {
    setBusy(true);
    try {
      await approveTaqeemReportPdf(projectId, pdf.blob, pdf.name, pdf.capturedAt);
      setApproved(pdf.blob);
      toast({ description: t("taqeem.pdf.approvedToast") });
    } catch (error) {
      toast({ variant: "destructive", description: mvErrorMessage(error, t("taqeem.pdf.approveFailed")) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className={className}
      disabled={busy || done || draft}
      title={draft ? t("taqeem.pdf.draftBlocked") : undefined}
      onClick={() => void approve()}
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <BadgeCheck className="h-3.5 w-3.5" aria-hidden />}
      {busy ? t("taqeem.pdf.approving") : done ? t("taqeem.pdf.approvedToast") : t("taqeem.pdf.approve")}
    </Button>
  );
}
