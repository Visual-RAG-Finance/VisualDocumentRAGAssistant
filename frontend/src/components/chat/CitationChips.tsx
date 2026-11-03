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

// Chips become clickable in Step 4, when the source panel is built.
export function CitationChips({ citations }: { citations: Citation[] }) {
  if (citations.length === 0) return null;
  const removed = citations.filter((citation) => !citation.available);

  return (
    <div className="flex flex-col gap-3.5">
      <ul aria-label="Sources" className="flex flex-wrap gap-2">
        {citations.map((citation) => (
          <li
            key={citation.position}
            className={cn(
              "flex h-[30px] items-center rounded-[15px] border border-border-strong px-3 text-xs whitespace-pre",
              citation.available ? "bg-white font-semibold text-ink-soft" : "text-placeholder",
            )}
          >
            {chipLabel(citation)}
          </li>
        ))}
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
