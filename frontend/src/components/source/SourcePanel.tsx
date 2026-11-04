import { Presence } from "@radix-ui/react-presence";
import { useRef } from "react";
import { Link } from "react-router";

import { PageImage } from "@/components/source/PageImage";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ViewerLinkState } from "@/pages/DocumentViewerPage";
import type { Citation } from "@/types/api";

const VISIBILITY_NAMES = { shared: "Shared", private: "Private" } as const;

function pageInfo(citation: Citation): string {
  const parts = [`Page ${citation.page_number} of ${citation.page_count}`];
  if (citation.visibility) parts.push(VISIBILITY_NAMES[citation.visibility]);
  if (citation.kind === "figure") parts.push("Figure");
  if (citation.kind === "table") parts.push("Table");
  if (citation.is_scanned) parts.push("Scanned, read with OCR");
  return parts.join("  ·  ");
}

export function SourcePanel({
  citation: openCitation,
  onClose,
}: {
  citation: Citation | null;
  onClose: () => void;
}) {
  // Keeps showing the last citation while the panel animates closed.
  const lastCitation = useRef<Citation | null>(null);
  if (openCitation) lastCitation.current = openCitation;
  const citation = lastCitation.current;
  const present = openCitation !== null;
  const state = present ? "open" : "closed";

  if (!citation) return null;

  return (
    <>
      {/* Below xl the panel covers the chat, so tapping the chat beside it closes it. */}
      <Presence present={present}>
        <div
          aria-hidden="true"
          data-state={state}
          className="fixed inset-0 z-30 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in xl:hidden"
          onClick={onClose}
        />
      </Presence>
      <Presence present={present}>
        <aside
          aria-label="Source"
          data-state={state}
          className="fixed inset-y-0 right-0 z-30 w-full shrink-0 overflow-hidden border-l border-border bg-bg-panel data-[state=closed]:animate-panel-slide-out data-[state=open]:animate-panel-slide-in sm:w-[380px] xl:static xl:z-auto xl:h-full xl:data-[state=closed]:animate-panel-shrink xl:data-[state=open]:animate-panel-grow"
        >
          {/* Fixed width inside, so the content doesn't squeeze while the panel's width animates. */}
          <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 sm:p-5 xl:w-[379px]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Source</h2>
            <button
              type="button"
              aria-label="Close source"
              className="flex size-8 items-center justify-center text-xl leading-6 text-muted hover:text-ink max-lg:size-10"
              onClick={onClose}
            >
              ×
            </button>
          </div>

          <div className="flex flex-col gap-0.5">
            <p className="text-[13px] font-semibold wrap-anywhere text-ink">{citation.document_name}</p>
            <p className="text-xs whitespace-pre-wrap text-muted">{pageInfo(citation)}</p>
          </div>

          <div className="relative shrink-0">
            <PageImage
              // A new key shows the loading state, not the previous citation's page and highlight.
              key={`${citation.document_id}-${citation.page_number}-${citation.position}`}
              documentId={citation.document_id!}
              pageNumber={citation.page_number}
              alt={`Page ${citation.page_number} of ${citation.document_name}`}
              highlight={citation.bbox}
            />
            {citation.is_scanned && (
              <span className="absolute top-2.5 right-2.5 rounded-full border border-border-strong bg-white px-2.5 py-1 text-[11px] text-ink-soft">
                Scanned · OCR
              </span>
            )}
          </div>

          <Link
            to={`/documents/${citation.document_id}?page=${citation.page_number}`}
            state={{ highlight: citation.bbox, page: citation.page_number } satisfies ViewerLinkState}
            className={cn(buttonVariants({ variant: "secondary" }), "shrink-0 justify-center")}
          >
            Open full document
          </Link>
          </div>
        </aside>
      </Presence>
    </>
  );
}
