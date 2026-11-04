import { Link, useNavigate } from "react-router";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Document, DocumentStage } from "@/types/api";

const STAGE_NAMES: Record<DocumentStage, string> = {
  parsing: "Reading",
  ocr: "OCR",
  figures: "Figures",
  embedding: "Indexing",
  summary: "Summary",
};

const VISIBILITY_NAMES = { shared: "Shared", private: "Private" } as const;

function StatusCell({
  document,
  onRetry,
  retrying,
}: {
  document: Document;
  onRetry: (document: Document) => void;
  retrying: boolean;
}) {
  switch (document.status) {
    case "ready":
      return <span className="whitespace-pre text-ink">●  Ready</span>;
    case "uploaded":
      return <span className="whitespace-pre text-muted">○  Queued</span>;
    case "processing": {
      const stage = document.stage ? STAGE_NAMES[document.stage] : null;
      const detail = [stage, document.progress !== null ? `${document.progress}%` : null]
        .filter(Boolean)
        .join(" ");
      return (
        <span className="whitespace-pre text-muted">
          ○  Processing{detail ? ` · ${detail}` : ""}
        </span>
      );
    }
    case "failed":
      return (
        <span className="flex flex-col">
          <span className="whitespace-pre text-ink">
            <span className="font-semibold">✕  Failed</span>
            {document.can_retry && (
              <>
                {"  ·  "}
                <button
                  type="button"
                  className="font-semibold underline disabled:cursor-not-allowed disabled:opacity-55"
                  aria-label={`Retry ${document.filename}`}
                  disabled={retrying}
                  onClick={() => onRetry(document)}
                >
                  Retry
                </button>
              </>
            )}
          </span>
          {document.error && (
            <span title={document.error} className="truncate text-xs text-muted">
              {document.error}
            </span>
          )}
        </span>
      );
  }
}

function CollectionsCell({
  document,
  collectionNames,
}: {
  document: Document;
  collectionNames: Map<string, string>;
}) {
  const names = document.collection_ids.flatMap((id) => collectionNames.get(id) ?? []);
  if (names.length === 0) return <span className="text-muted">—</span>;
  const others = names.length - 1;

  return (
    <span title={names.join(", ")} className="inline-flex max-w-full min-w-0 gap-1 @4xl:flex">
      <span className="truncate">{names[0]}</span>
      {others > 0 && <span className="shrink-0 text-muted">+{others}</span>}
    </span>
  );
}

const ACTIONS_BUTTON_CLASSES =
  "flex size-8 items-center justify-center rounded-md text-base font-semibold max-lg:size-10";

const LOCKED_DELETE_REASON = "Only editors and admins can delete shared documents";

function RowActions({
  document,
  onAddToCollection,
  onDelete,
}: {
  document: Document;
  onAddToCollection: (document: Document) => void;
  onDelete: (document: Document) => void;
}) {
  const navigate = useNavigate();
  // The UI explains this for clarity. The backend also rejects the delete.
  const deleteLocked = document.visibility === "shared" && !document.can_delete;

  if (document.can_open || document.can_delete || document.can_add_to_collection) {
    return (
      // modal={false} so the menu doesn't block the dialog that opens from it.
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          aria-label={`Actions for ${document.filename}`}
          className={`${ACTIONS_BUTTON_CLASSES} text-ink hover:bg-bg-bubble data-[state=open]:bg-bg-bubble`}
        >
          ⋯
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[168px]">
          {document.can_open && (
            <DropdownMenuItem onSelect={() => void navigate(`/documents/${document.id}`)}>
              Open
            </DropdownMenuItem>
          )}
          {document.can_add_to_collection && (
            <DropdownMenuItem onSelect={() => onAddToCollection(document)}>
              Add to collection
            </DropdownMenuItem>
          )}
          {document.can_delete && (
            <DropdownMenuItem onSelect={() => onDelete(document)}>Delete</DropdownMenuItem>
          )}
          {deleteLocked && (
            <DropdownMenuItem
              disabled
              title={LOCKED_DELETE_REASON}
              className="text-placeholder data-[disabled]:cursor-not-allowed"
            >
              Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return null;
}

interface DocumentsTableProps {
  documents: Document[];
  showOwner: boolean;
  retryingId: string | null;
  collectionNames: Map<string, string>;
  onRetry: (document: Document) => void;
  onAddToCollection: (document: Document) => void;
  onDelete: (document: Document) => void;
}

export function DocumentsTable({
  documents,
  showOwner,
  retryingId,
  collectionNames,
  onRetry,
  onAddToCollection,
  onDelete,
}: DocumentsTableProps) {
  // Below the @4xl width each row is a card. It depends on the content's width, not the screen's,
  // because collapsing the sidebar changes how much room the table has.
  const headerClasses = "pr-4 pb-3 text-left text-xs font-semibold text-faint";
  const cellClasses = "text-[13px] text-ink-soft @4xl:pr-4";
  // On a card: name, then status, then one line of details, then any collections.
  const detailClasses = `${cellClasses} order-2`;
  // Beside an Owner column there isn't room for Collections until the content is wider.
  const collectionsVisibility = showOwner ? "@4xl:hidden @6xl:table-cell" : "";

  return (
    <table className="block w-full table-fixed border-collapse @4xl:table">
      <thead className="hidden @4xl:table-header-group">
        <tr className="border-b border-border">
          <th className={headerClasses}>Name</th>
          {showOwner && <th className={`${headerClasses} w-[120px]`}>Owner</th>}
          <th className={`${headerClasses} ${collectionsVisibility} w-[140px]`}>Collections</th>
          <th className={`${headerClasses} w-[84px]`}>Visibility</th>
          <th className={`${headerClasses} w-[210px]`}>Status</th>
          <th className={`${headerClasses} w-[60px]`}>Pages</th>
          <th className={`${headerClasses} w-[112px]`}>Uploaded</th>
          <th className="w-8 pb-3">
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody className="block @4xl:table-row-group">
        {documents.map((document) => (
          <tr
            key={document.id}
            className="relative flex animate-fade-in flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-3 @4xl:table-row @4xl:h-14 @4xl:py-0"
          >
            <td className="w-full pr-10 @4xl:w-auto @4xl:pr-4">
              {document.can_open ? (
                <Link
                  to={`/documents/${document.id}`}
                  title={document.filename}
                  className="block truncate text-sm font-semibold text-ink hover:underline"
                >
                  {document.filename}
                </Link>
              ) : (
                <span
                  title={document.filename}
                  className="block truncate text-sm font-semibold text-ink"
                >
                  {document.filename}
                </span>
              )}
            </td>
            {showOwner && (
              <td className={`${detailClasses} before:content-['Owner:_'] @4xl:before:content-none`}>
                <span className="@4xl:block @4xl:truncate">{document.owner?.display_name ?? "—"}</span>
              </td>
            )}
            <td
              className={cn(
                cellClasses,
                collectionsVisibility,
                "order-3 w-full before:content-['Collections:_'] @4xl:w-auto @4xl:before:content-none",
                // An empty line only adds noise on a card, but the table keeps its column.
                document.collection_ids.length === 0 &&
                  (showOwner ? "hidden @6xl:table-cell" : "hidden @4xl:table-cell"),
              )}
            >
              <CollectionsCell document={document} collectionNames={collectionNames} />
            </td>
            <td className={detailClasses}>{VISIBILITY_NAMES[document.visibility]}</td>
            <td className={`${cellClasses} order-1 w-full overflow-hidden @4xl:w-auto`}>
              <StatusCell
                document={document}
                onRetry={onRetry}
                retrying={retryingId === document.id}
              />
            </td>
            <td className={`${detailClasses} before:content-['Pages:_'] @4xl:before:content-none`}>
              {document.page_count ?? "—"}
            </td>
            <td className={detailClasses}>{formatDay(document.uploaded_at)}</td>
            <td className="absolute top-2 right-0 @4xl:static">
              <RowActions
                document={document}
                onAddToCollection={onAddToCollection}
                onDelete={onDelete}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
