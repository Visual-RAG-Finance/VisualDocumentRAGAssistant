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

export function SourcePanel({ citation, onClose }: { citation: Citation; onClose: () => void }) {
  return (
    <aside
      aria-label="Source"
      className="flex h-full w-[380px] shrink-0 flex-col gap-4 overflow-y-auto border-l border-border bg-bg-panel p-5"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">Source</h2>
        <button
          type="button"
          aria-label="Close source"
          className="text-xl leading-6 text-muted hover:text-ink"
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
    </aside>
  );
}
