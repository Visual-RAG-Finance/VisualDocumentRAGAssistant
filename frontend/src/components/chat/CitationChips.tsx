import { cn } from "@/lib/utils";
import type { Citation } from "@/types/api";

function chipLabel(citation: Citation): string {
  const parts = [`${citation.position}   ${citation.document_name}`];
  if (!citation.available) {
    parts.push("removed");
  } else {
    parts.push(`p.${citation.page_number}`);
    if (citation.kind === "figure") parts.push("Figure");
    if (citation.kind === "table") parts.push("Table");
    if (citation.is_scanned) parts.push("Scanned");
  }
  return parts.join("  ·  ");
}

const CHIP_CLASSES = "flex h-[30px] items-center rounded-[15px] border px-3 text-xs whitespace-pre";

interface CitationChipsProps {
  citations: Citation[];
  activePosition?: number | null;
  /** Without this, chips are plain labels, as they are while an answer is still streaming. */
  onOpen?: (position: number) => void;
}

export function CitationChips({ citations, activePosition, onOpen }: CitationChipsProps) {
  if (citations.length === 0) return null;
  const removed = citations.filter((citation) => !citation.available);

  return (
    <div className="flex flex-col gap-3.5">
      <ul aria-label="Sources" className="flex flex-wrap gap-2">
        {citations.map((citation) => {
          const active = citation.position === activePosition;
          return (
            <li key={citation.position}>
              {citation.available && onOpen ? (
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => onOpen(citation.position)}
                  className={cn(
                    CHIP_CLASSES,
                    "font-semibold",
                    active
                      ? "border-ink bg-ink text-white"
                      : "border-border-strong bg-white text-ink-soft",
                  )}
                >
                  {chipLabel(citation)}
                </button>
              ) : (
                <span
                  className={cn(
                    CHIP_CLASSES,
                    "border-border-strong",
                    citation.available
                      ? "bg-white font-semibold text-ink-soft"
                      : "text-placeholder",
                  )}
                >
                  {chipLabel(citation)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {removed.map((citation) => (
        <p key={citation.position} className="text-xs text-muted">
          {citation.document_name} was deleted, so source {citation.position} is no longer
          available.
        </p>
      ))}
    </div>
  );
}
