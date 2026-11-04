import { Link, useLocation, useParams, useSearchParams } from "react-router";

import { PagePlaceholder } from "@/components/layout/PagePlaceholder";
import { OpenSidebarButton } from "@/components/layout/SidebarContext";
import { PageImage } from "@/components/source/PageImage";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ApiError } from "@/services/api";
import { useDocument } from "@/services/queries";
import type { BoundingBox, Document } from "@/types/api";

/** Sent by the source panel, so the cited area stays highlighted on the cited page. */
export interface ViewerLinkState {
  highlight: BoundingBox | null;
  page: number;
}

// Thumbnails load one image each, so only the pages around the current one are shown.
function thumbnailPages(current: number, pageCount: number): number[] {
  const first = Math.max(1, Math.min(current - 2, pageCount - 3));
  const last = Math.min(pageCount, first + 3);
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

function DocumentViewer({ document }: { document: Document }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const linkState = useLocation().state as ViewerLinkState | null;
  const pageCount = document.page_count ?? 1;
  const requested = Number(searchParams.get("page"));
  const page = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), pageCount) : 1;
  const highlight = linkState?.page === page ? linkState.highlight : null;

  // The link state goes along, so the highlight comes back when returning to the cited page.
  const goToPage = (next: number) => setSearchParams({ page: String(next) }, { state: linkState });

  return (
    <>
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3 py-2 md:gap-x-4 md:px-7">
        <OpenSidebarButton />
        <Link to="/documents" className="shrink-0 text-[13px] text-ink-soft hover:text-ink">
          ←<span className="max-sm:sr-only">&nbsp;&nbsp;Documents</span>
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
          {document.filename}
        </h1>
        {/* On a phone these move to their own row, so the file name keeps its space. */}
        <div className="flex shrink-0 items-center justify-between gap-3 max-sm:w-full md:gap-4">
          <span className="shrink-0 text-[13px] text-muted">
            Page {page} of {pageCount}
          </span>
          <div className="flex shrink-0 gap-1">
            <Button
              variant="secondary"
              size="sm"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1)}
            >
              ‹
            </Button>
            <Button
              variant="secondary"
              size="sm"
              aria-label="Next page"
              disabled={page >= pageCount}
              onClick={() => goToPage(page + 1)}
            >
              ›
            </Button>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Pages"
          className="hidden w-[148px] shrink-0 flex-col items-center gap-3.5 overflow-y-auto border-r border-border bg-bg-panel p-4 md:flex"
        >
          {thumbnailPages(page, pageCount).map((number) => (
            <button
              key={number}
              type="button"
              aria-label={`Go to page ${number}`}
              aria-current={number === page ? "page" : undefined}
              className="flex w-24 flex-col items-center gap-1"
              onClick={() => goToPage(number)}
            >
              <span
                className={cn(
                  "block w-full border",
                  number === page ? "border-ink" : "border-transparent",
                )}
              >
                <PageImage documentId={document.id} pageNumber={number} alt="" thumbnail />
              </span>
              <span
                className={cn(
                  "text-[11px]",
                  number === page ? "font-semibold text-ink" : "text-muted",
                )}
              >
                {number}
              </span>
            </button>
          ))}
        </nav>

        <div className="min-w-0 flex-1 overflow-auto bg-bg-bubble p-3 md:p-8">
          <div className="mx-auto w-[560px] max-w-full">
            <PageImage
              key={page}
              documentId={document.id}
              pageNumber={page}
              alt={`Page ${page} of ${document.filename}`}
              highlight={highlight}
            />
          </div>
        </div>
      </div>
    </>
  );
}

export function DocumentViewerPage() {
  const { documentId } = useParams();
  const document = useDocument(documentId);

  if (document.isPending) return <PagePlaceholder title="Document" message="Loading…" />;
  if (document.isError) {
    const missing = document.error instanceof ApiError && document.error.status === 404;
    return (
      <PagePlaceholder
        title="Document"
        message={
          missing
            ? "This document doesn't exist or isn't available to you."
            : "Couldn't load this document."
        }
      >
        {!missing && (
          <Button variant="secondary" className="px-4" onClick={() => void document.refetch()}>
            Try again
          </Button>
        )}
      </PagePlaceholder>
    );
  }
  return <DocumentViewer document={document.data} />;
}
