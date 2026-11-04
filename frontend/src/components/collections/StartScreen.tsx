import { useState, type ReactNode } from "react";

import { CollectionDialog } from "@/components/collections/CollectionDialog";
import { DeleteCollectionDialog } from "@/components/collections/DeleteCollectionDialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, formatDocumentCount } from "@/lib/utils";
import { useCollections, useScope } from "@/services/queries";
import type { Collection } from "@/types/api";

const NAMES_ON_CARD = 2;

function AllDocumentsScopeLine() {
  const scope = useScope();

  if (scope.isPending) return <p className="text-xs text-muted">Loading your documents…</p>;
  if (scope.isError) return <p className="text-xs text-muted">Couldn't load your documents.</p>;

  return (
    <p className="rounded-full border border-border px-3 py-1.5 text-xs text-muted">
      Searching {scope.data.shared_documents} shared documents and {scope.data.private_documents} of
      yours
    </p>
  );
}

/** Chooses what a new chat searches. It sits inside the composer. */
export function ScopeControl({
  selected,
  onSelect,
}: {
  selected: Collection | undefined;
  onSelect: (collectionId: string | null) => void;
}) {
  const collections = useCollections();
  const label = selected?.name ?? "All documents";

  function Option({ id, name }: { id: string | null; name: string }) {
    const isCurrent = (selected?.id ?? null) === id;
    return (
      <DropdownMenuItem
        className={cn("justify-between gap-4", isCurrent && "font-semibold")}
        onSelect={() => onSelect(id)}
      >
        <span className="truncate">{name}</span>
        {isCurrent && <span aria-label="Selected">✓</span>}
      </DropdownMenuItem>
    );
  }

  return (
    // modal={false} so opening the menu doesn't move or lock the page.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`Search in: ${label}`}
        className="flex h-7 max-w-64 items-center gap-1.5 rounded-full border border-border px-3 text-xs text-ink-soft hover:bg-bg-panel"
      >
        <span className="truncate">{label}</span>
        <span aria-hidden="true">▾</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 max-w-72 overflow-y-auto">
        <Option id={null} name="All documents" />
        {collections.data?.items.map((collection) => (
          <Option key={collection.id} id={collection.id} name={collection.name} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function documentNamesPreview(collection: Collection): string {
  const names = collection.document_names;
  if (names.length === 0) return "No documents yet";
  const shown = names.slice(0, NAMES_ON_CARD).join(", ");
  const others = names.length - NAMES_ON_CARD;
  return others > 0 ? `${shown} and ${others} more` : shown;
}

function CollectionCard({
  collection,
  selected,
  onToggle,
  onEdit,
  onDelete,
}: {
  collection: Collection;
  selected: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="group relative animate-fade-in">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onToggle}
        className={cn(
          "flex h-[104px] w-full flex-col gap-1 rounded-xl p-3.5 text-left hover:bg-bg-panel",
          // Selected uses a thicker border, with padding that keeps the text in the same place.
          selected ? "border-2 border-ink p-[13px]" : "border border-border",
        )}
      >
        <span className="truncate pr-6 text-sm font-semibold text-ink">{collection.name}</span>
        <span className="text-xs text-muted">{formatDocumentCount(collection.document_count)}</span>
        <span className="line-clamp-2 text-xs wrap-anywhere text-muted">
          {documentNamesPreview(collection)}
        </span>
      </button>
      {/* modal={false} so the menu doesn't block the dialog that opens from it. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          aria-label={`Options for ${collection.name}`}
          className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-md text-base font-semibold text-ink opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-bg-bubble focus-visible:opacity-100 data-[state=open]:opacity-100 touch:opacity-100"
        >
          ⋯
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}>Edit</DropdownMenuItem>
          <DropdownMenuItem onSelect={onDelete}>Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

interface StartScreenProps {
  selected: Collection | undefined;
  onSelect: (collectionId: string | null) => void;
  composer: ReactNode;
}

/** New chat: ask straight away, or first choose a collection to search in. */
export function StartScreen({ selected, onSelect, composer }: StartScreenProps) {
  const collections = useCollections();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Collection | null>(null);
  const [deleting, setDeleting] = useState<Collection | null>(null);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-6 sm:py-10">
      {/* my-auto centers the column, and still lets it scroll when there are many cards. */}
      <div className="m-auto flex w-[680px] max-w-full flex-col gap-6">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <h2 className="text-[22px] font-semibold text-ink sm:text-[26px]">What would you like to know?</h2>
          <p className="text-sm text-muted">
            Ask about your documents. Every answer shows the page it came from.
          </p>
          {selected ? (
            <p className="rounded-full border border-border px-3 py-1.5 text-xs text-muted">
              Searching {formatDocumentCount(selected.ready_document_count)} in {selected.name}
            </p>
          ) : (
            <AllDocumentsScopeLine />
          )}
        </div>

        {composer}

        <section aria-label="Collections" className="flex flex-col gap-3">
          <h3 className="text-xs font-semibold text-faint">Search in a collection</h3>
          {collections.isError && (
            <div className="flex items-center gap-3">
              <p className="text-sm text-muted">Couldn't load your collections.</p>
              <Button variant="secondary" size="sm" onClick={() => void collections.refetch()}>
                Try again
              </Button>
            </div>
          )}
          {collections.isPending && <p className="text-sm text-muted">Loading collections…</p>}
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {collections.data?.items.map((collection) => (
              <CollectionCard
                key={collection.id}
                collection={collection}
                selected={selected?.id === collection.id}
                onToggle={() => onSelect(selected?.id === collection.id ? null : collection.id)}
                onEdit={() => setEditing(collection)}
                onDelete={() => setDeleting(collection)}
              />
            ))}
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex h-[104px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed max-sm:h-16 border-border-strong px-3.5 text-[13px] text-ink-soft hover:bg-bg-panel"
            >
              +&nbsp;&nbsp;New collection
              {collections.data?.items.length === 0 && (
                <span className="text-xs text-muted">Chat with only the documents you choose</span>
              )}
            </button>
          </div>
        </section>
      </div>

      <CollectionDialog
        open={creating || editing !== null}
        collection={editing}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false);
            setEditing(null);
          }
        }}
        onCreated={(created) => onSelect(created.id)}
      />
      <DeleteCollectionDialog
        collection={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={(id) => {
          if (selected?.id === id) onSelect(null);
        }}
      />
    </div>
  );
}
