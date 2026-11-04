import { CitationChips } from "@/components/chat/CitationChips";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Citation, ClosestDocument } from "@/types/api";

export function UserBubble({ content, isNew = false }: { content: string; isNew?: boolean }) {
  return (
    <div className={cn("flex justify-end", isNew && "animate-rise-in")}>
      <p className="max-w-[85%] rounded-[14px] bg-bg-bubble px-4 py-2.5 text-sm wrap-anywhere whitespace-pre-wrap text-ink">
        {content}
      </p>
    </div>
  );
}

export function GroundedAnswer({
  text,
  citations,
  activePosition,
  onOpenCitation,
}: {
  text: string;
  citations: Citation[];
  activePosition?: number | null;
  onOpenCitation?: (position: number) => void;
}) {
  return (
    <div className="flex flex-col gap-3.5">
      <p className="text-[15px] leading-6 wrap-anywhere whitespace-pre-wrap text-ink">{text}</p>
      <CitationChips
        citations={citations}
        activePosition={activePosition}
        onOpen={onOpenCitation}
      />
    </div>
  );
}

const VISIBILITY_NAMES = { shared: "Shared", private: "Private" } as const;

export function NotCoveredAnswer({
  message,
  closestDocuments,
  onSearchAll,
  searchAllDisabled = false,
}: {
  message: string;
  closestDocuments: ClosestDocument[];
  /** Given only in a collection, where the wider search could still find an answer. */
  onSearchAll?: () => void;
  searchAllDisabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-bg-panel p-5">
        <h2 className="text-[15px] font-semibold text-ink">
          {onSearchAll ? "This collection doesn't cover this" : "Your documents don't cover this"}
        </h2>
        <p className="text-sm leading-[22px] text-muted">{message}</p>
      </div>
      {closestDocuments.length > 0 && (
        <>
          <h3 className="text-xs font-semibold text-faint">Closest documents</h3>
          <ul className="-mt-3 flex flex-col gap-2">
            {closestDocuments.map((document) => (
              <li
                key={document.id}
                className="flex items-start justify-between gap-4 rounded-[10px] border border-border bg-white px-4 py-3.5"
              >
                <div className="flex min-w-0 flex-col gap-[3px]">
                  <span className="truncate text-sm font-semibold text-ink">
                    {document.filename}
                  </span>
                  <span className="text-[13px] text-muted">{document.summary}</span>
                </div>
                <span className="shrink-0 text-xs text-muted">
                  {VISIBILITY_NAMES[document.visibility]}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {onSearchAll && (
        <div>
          <Button
            variant="secondary"
            className="px-4 font-semibold"
            disabled={searchAllDisabled}
            onClick={onSearchAll}
          >
            Search all documents
          </Button>
        </div>
      )}
    </div>
  );
}

export function AssistantUnavailable({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl border border-border bg-bg-panel p-5">
      <h2 className="text-[15px] font-semibold text-ink">The assistant isn't available right now</h2>
      <p className="text-sm leading-[22px] text-muted">
        Your question was saved. Try again in a moment. If this keeps happening, tell your
        administrator.
      </p>
      <Button className="mt-1 px-4" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
