"use client";
import { useState, useEffect, useCallback, useRef, useContext } from "react";
import { ValuationStatusPairBoard } from "@/components/ui/realEstateStatusCards";
import { RealEstateSearch } from "@/components/ui/real-estate-search";
import {
  NewTransactionButton,
  NewTransactionLawyerButton,
} from "@/components/ui/new-transaction-modal";
import { NewTransactionPage } from "@/components/ui/new-transaction-page";
import { TransactionEvaluationPage } from "@/components/ui/TransactionValuationPage";
import { ValuationTable } from "@/components/ui/valuation-table";
import { LanguageContext } from "@/components/layout-provider";
import type { RealEstateSearchValues } from "@/components/ui/real-estate-search";

import type { ApiTransaction, TaqeemFilter } from "@/components/ui/valuation-table";
import { getTaqeemState } from "@/components/ui/valuation-table";

import {
  AttachmentsModal,
  ImagesModal,
  NotesModal,
  AR_COPY,
  EN_COPY,
  EditTransactionModal,
} from "@/components/ui/valuation-table";
import { toApiUrl } from "@/lib/api-url";
import { useResourceRefresh } from "@/components/support/realtime-provider";
import { useProductPermissions } from "@/hooks/use-product-permissions";

type View =
  | { name: "list" }
  | { name: "new"; isLawyer?: boolean }
  | { name: "evaluation"; transactionId: string };

type ModalTarget = {
  transactionId: string;
  requester: string;
};

// ─── Derive status counts ─────────────────────────────────────────────────────

function deriveStatusCounts(
  transactions: Array<{ status?: string; evalData?: { status?: string } }>,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const tx of transactions) {
    const status = tx.evalData?.status ?? tx.status ?? "new";
    counts[status] = (counts[status] ?? 0) + 1;
  }
  return counts;
}

// ─── STATUS_MAP — maps status key → search filter value string ────────────────
// This is the reverse of the STATUS_MAP inside valuation-table's applyFilters.
const STATUS_KEY_TO_FILTER: Record<string, string> = {
  new: "1",
  inspection: "2",
  review: "3",
  audit: "4",
  approved: "5",
  sent: "6",
  cancelled: "7",
  pending: "8",
};

// ─── Main section ─────────────────────────────────────────────────────────────

const RealEstateValuationSection = () => {
  const [view, setView] = useState<View>({ name: "list" });
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const langContext = useContext(LanguageContext);
  const language = langContext?.language ?? "ar";
  const { can } = useProductPermissions("real-estate-valuation");

  const [searchValues, setSearchValues] =
    useState<RealEstateSearchValues | null>(null);

  // Active status card filter (null = show all)
  const [activeStatusCard, setActiveStatusCard] = useState<string | null>(null);
  const [filteredCount, setFilteredCount] = useState(0);
  const [taqeemFilter, setTaqeemFilter] = useState<TaqeemFilter>(null);
  const [taqeemCounts, setTaqeemCounts] = useState<Record<string, number>>({});

  const handleSearch = useCallback((values: RealEstateSearchValues) => {
    setSearchValues(values);
    // If the user explicitly searches, clear the card filter so they're not
    // fighting each other. The card filter is re-applied on top of search values
    // via mergedFilterValues below.
    setActiveStatusCard(null);
  }, []);

  // Merge card-based status filter on top of the search form values.
  // The card takes precedence over whatever status the search form has selected.
  const mergedFilterValues: RealEstateSearchValues | null =
    activeStatusCard != null
      ? {
          ...(searchValues ?? {
            query: "",
            dateType: "created",
            dateFrom: "",
            dateTo: "",
            status: "-1",
            region: "-1",
            city: "",
            neighborhood: "",
            propertyCategory: "-1",
            propertyType: "",
            valuationPurpose: "-1",
            valuationBasis: "-1",
            ownershipType: "-1",
            valuationHypothesis: "-1",
            isDraft: "-1",
            branch: "-1",
          }),
          status: STATUS_KEY_TO_FILTER[activeStatusCard] ?? "-1",
        }
      : searchValues;

  const handleStatusCardClick = useCallback((status: string | null) => {
    setActiveStatusCard(status);
  }, []);

  const goNewLawyer = useCallback(
    () => setView({ name: "new", isLawyer: true }),
    [],
  );

  // ── Modal state ────────────────────────────────────────────────────────────
  const [attachmentsTarget, setAttachmentsTarget] =
    useState<ModalTarget | null>(null);
  const [notesTarget, setNotesTarget] = useState<ModalTarget | null>(null);
  const [imagesTarget, setImagesTarget] = useState<ModalTarget | null>(null);
  const [editTarget, setEditTarget] = useState<{
    transactionId: string;
    requester: string;
    onSaved?: (tx: ApiTransaction) => void;
  } | null>(null);

  const [attachmentCounts, setAttachmentCounts] = useState<
    Record<string, number>
  >({});
  const [imageCounts, setImageCounts] = useState<Record<string, number>>({});

  // ─── Fetch / refresh transactions ─────────────────────────────────────────

  const fetchTransactions = useCallback(() => {
    fetch(toApiUrl("/api/transactions"), {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        const arr = Array.isArray(data)
          ? data
          : (data.data ?? data.transactions ?? data.items ?? []);
        setStatusCounts(deriveStatusCounts(arr));
        console.log("reportId sample:", arr.map((x: any) => ({ id: x.id, reportId: x.reportId })));
        const tc: Record<string, number> = {};
        for (const tx of arr) {
          const k = getTaqeemState(tx);
          tc[k] = (tc[k] ?? 0) + 1;
        }
        setTaqeemCounts(tc);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchTransactions();
    const id = setInterval(fetchTransactions, 30_000);
    return () => clearInterval(id);
  }, [fetchTransactions]);
  useResourceRefresh("transactions", fetchTransactions);

  useEffect(() => {
    const handler = () => setView({ name: "list" });
    window.addEventListener("sv:real-estate-go-list", handler);
    return () => window.removeEventListener("sv:real-estate-go-list", handler);
  }, []);

  useEffect(() => {
    if ((view.name === "new" && !can("transactions.create")) ||
        (view.name === "evaluation" && !can("valuation.access"))) {
      setView({ name: "list" });
    }
  }, [can, view.name]);

  // ─── Navigation helpers ────────────────────────────────────────────────────

  const goList = useCallback(() => setView({ name: "list" }), []);
  const goNew = useCallback(() => setView({ name: "new" }), []);
  const goEvaluation = useCallback((transactionId: string) => {
    setView({ name: "evaluation", transactionId });
  }, []);

  // ─── Modal openers ─────────────────────────────────────────────────────────

  const openAttachments = useCallback(
    (transactionId: string, requester: string) =>
      setAttachmentsTarget({ transactionId, requester }),
    [],
  );
  const openNotes = useCallback(
    (transactionId: string, requester: string) =>
      setNotesTarget({ transactionId, requester }),
    [],
  );
  const openImages = useCallback(
    (transactionId: string, requester: string) =>
      setImagesTarget({ transactionId, requester }),
    [],
  );
  const openEdit = useCallback(
    (
      transactionId: string,
      requester: string,
      onSaved?: (tx: ApiTransaction) => void,
    ) => {
      setEditTarget({ transactionId, requester, onSaved });
    },
    [],
  );

  const t = language === "ar" ? AR_COPY : EN_COPY;
  const isRtl = language === "ar";

  // ─── Render ────────────────────────────────────────────────────────────────

  if (view.name === "new") {
    if (!can("transactions.create")) {
      return null;
    }
    return (
      <NewTransactionPage
        onBack={goList}
        isLawyer={view.isLawyer ?? false}
        onSubmit={(created) => {
          fetchTransactions();
          goEvaluation((created._id ?? created.id) as string);
        }}
      />
    );
  }

  if (view.name === "evaluation") {
    if (!can("valuation.access")) {
      return null;
    }
    return (
      <>
        <TransactionEvaluationPage
          transactionId={view.transactionId}
          onBack={goList}
          onOpenAttachments={openAttachments}
          onOpenNotes={openNotes}
          onOpenImages={openImages}
          onOpenEdit={openEdit}
          onStatusSaved={fetchTransactions}
        />

        {attachmentsTarget && can("property_media.access") && (
          <AttachmentsModal
            transactionId={attachmentsTarget.transactionId}
            requester={attachmentsTarget.requester}
            onClose={() => setAttachmentsTarget(null)}
            onCountChange={(count) =>
              setAttachmentCounts((p) => ({
                ...p,
                [attachmentsTarget.transactionId]: count,
              }))
            }
            t={t}
            isRtl={isRtl}
          />
        )}
        {notesTarget && can("transactions.access") && (
          <NotesModal
            transactionId={notesTarget.transactionId}
            requester={notesTarget.requester}
            onClose={() => setNotesTarget(null)}
            t={t}
            isRtl={isRtl}
          />
        )}
        {imagesTarget && can("property_media.access") && (
          <ImagesModal
            transactionId={imagesTarget.transactionId}
            requester={imagesTarget.requester}
            onClose={() => setImagesTarget(null)}
            onCountChange={(count) =>
              setImageCounts((p) => ({
                ...p,
                [imagesTarget.transactionId]: count,
              }))
            }
            t={t}
            isRtl={isRtl}
          />
        )}
        {editTarget && can("valuation.edit") && (
          <EditTransactionModal
            transactionId={editTarget.transactionId}
            requester={editTarget.requester}
            onClose={() => setEditTarget(null)}
            onSaved={(updated) => {
              if (editTarget.onSaved) editTarget.onSaved(updated);
              fetchTransactions();
              setEditTarget(null);
            }}
            t={t}
            isRtl={isRtl}
          />
        )}
      </>
    );
  }

  // ── List view ──────────────────────────────────────────────────────────────
    return (
      <>
        <div className="w-full min-w-0">
          {/* Hero — title + primary actions, full width, no card wrapper */}
          <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-800 sm:text-[26px]">
                {isRtl ? "لوحة المعاملات" : "Transactions Dashboard"}
              </h1>
              <p className="mt-1 text-[13px] text-slate-500">
                {isRtl
                  ? "نظرة موحدة على مراحل العمل، الأداء، وحالة كل معاملة."
                  : "A unified view of workflow stages, performance, and status for every transaction."}
              </p>
            </div>
            {can("transactions.create") ? <div className="flex flex-wrap gap-2.5">
              <NewTransactionButton onClick={goNew} />
              <NewTransactionLawyerButton onClick={goNewLawyer} />
            </div> : null}
          </div>

          {/* Status overview — its own card, full width */}
          <ValuationStatusPairBoard
            counts={statusCounts}
            activeStatus={activeStatusCard}
            onStatusClick={handleStatusCardClick}
            activeTaqeem={taqeemFilter}
            onTaqeemClick={(k) => setTaqeemFilter(k as TaqeemFilter)}
            taqeemCounts={taqeemCounts}
            className="mb-4 w-full"
          />

          {/* Search sits directly above the table, no extra bubble around either */}
          <div className="w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_7px_22px_rgba(32,55,95,0.045)]">
            <RealEstateSearch onSearch={handleSearch} embedded resultCount={filteredCount} />
            <ValuationTable
              embedded
              onFilteredCountChange={setFilteredCount}
              onOpenTransaction={can("valuation.access") ? goEvaluation : undefined}
              filterValues={mergedFilterValues}
              taqeemFilter={taqeemFilter}
              onOpenAttachments={can("property_media.access") ? openAttachments : undefined}
              onOpenNotes={can("transactions.access") ? openNotes : undefined}
              onOpenImages={can("property_media.access") ? openImages : undefined}
              onOpenEdit={can("valuation.edit") ? openEdit : undefined}
              onTransactionMutated={fetchTransactions}
            />
          </div>
        </div>

        {attachmentsTarget && can("property_media.access") && (
          <AttachmentsModal
            transactionId={attachmentsTarget.transactionId}
            requester={attachmentsTarget.requester}
            onClose={() => setAttachmentsTarget(null)}
            onCountChange={(count) =>
              setAttachmentCounts((p) => ({
                ...p,
                [attachmentsTarget.transactionId]: count,
              }))
            }
            t={t}
            isRtl={isRtl}
          />
        )}
        {notesTarget && can("transactions.access") && (
          <NotesModal
            transactionId={notesTarget.transactionId}
            requester={notesTarget.requester}
            onClose={() => setNotesTarget(null)}
            t={t}
            isRtl={isRtl}
          />
        )}
        {imagesTarget && can("property_media.access") && (
          <ImagesModal
            transactionId={imagesTarget.transactionId}
            requester={imagesTarget.requester}
            onClose={() => setImagesTarget(null)}
            onCountChange={(count) =>
              setImageCounts((p) => ({
                ...p,
                [imagesTarget.transactionId]: count,
              }))
            }
            t={t}
            isRtl={isRtl}
          />
        )}
        {editTarget && can("valuation.edit") && (
          <EditTransactionModal
            transactionId={editTarget.transactionId}
            requester={editTarget.requester}
            onClose={() => setEditTarget(null)}
            onSaved={(updated) => {
              if (editTarget.onSaved) editTarget.onSaved(updated);
              fetchTransactions();
              setEditTarget(null);
            }}
            t={t}
            isRtl={isRtl}
          />
        )}
      </>
    );
  };

  export default RealEstateValuationSection;
