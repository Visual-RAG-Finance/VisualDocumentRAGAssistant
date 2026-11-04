import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatDocumentCount } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import { useDocuments } from "@/services/queries";
import type { Collection, Document } from "@/types/api";

const NAME_MAX_LENGTH = 60;

function statusNote(document: Document): string | null {
  if (document.status === "failed") return "Failed";
  if (document.status !== "ready") return "Processing";
  return null;
}

// Kept inside DialogContent, so its fields reset each time the dialog opens.
function CollectionForm({
  collection,
  onDone,
}: {
  collection: Collection | null;
  onDone: (saved: Collection) => void;
}) {
  const queryClient = useQueryClient();
  // Lists only documents this user can access. A collection can't grant access to anything.
  const documents = useDocuments({ search: "", visibility: "all", scope: "accessible" });
  const [name, setName] = useState(collection?.name ?? "");
  const [selectedIds, setSelectedIds] = useState(() => new Set(collection?.document_ids ?? []));
  const [filter, setFilter] = useState("");

  const save = useMutation({
    mutationFn: () => {
      const input = { name: name.trim(), document_ids: [...selectedIds] };
      return collection ? api.updateCollection(collection.id, input) : api.createCollection(input);
    },
    onSuccess: async (saved) => {
      onDone(saved);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["collections"] }),
        queryClient.invalidateQueries({ queryKey: ["collection"] }),
      ]);
    },
  });

  function toggle(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (name.trim()) save.mutate();
  }

  const items = documents.data?.items ?? [];
  const visibleItems = items.filter((document) =>
    document.filename.toLowerCase().includes(filter.trim().toLowerCase()),
  );

  function renderPicker() {
    if (documents.isPending) return <p className="px-3 py-4 text-sm text-muted">Loading documents…</p>;
    if (documents.isError) {
      return (
        <div className="flex flex-col items-start gap-2 px-3 py-4">
          <p className="text-sm text-muted">Couldn't load your documents.</p>
          <Button variant="secondary" size="sm" onClick={() => void documents.refetch()}>
            Try again
          </Button>
        </div>
      );
    }
    if (items.length === 0) {
      return (
        <p className="px-3 py-4 text-sm text-muted">
          You don't have any documents yet.{" "}
          <Link to="/documents" className="text-ink underline">
            Upload one
          </Link>
        </p>
      );
    }
    if (visibleItems.length === 0) {
      return <p className="px-3 py-4 text-sm text-muted">No documents match your search.</p>;
    }
    return (
      <ul>
        {visibleItems.map((document) => (
          <li key={document.id} className="border-b border-border last:border-b-0">
            <label className="flex min-h-10 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-bg-panel">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-ink"
                checked={selectedIds.has(document.id)}
                onChange={() => toggle(document.id)}
              />
              <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
                {document.filename}
              </span>
              <span className="shrink-0 text-xs text-muted">
                {[statusNote(document), document.visibility === "shared" ? "Shared" : "Private"]
                  .filter(Boolean)
                  .join("  ·  ")}
              </span>
            </label>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <label className="flex flex-col gap-1 text-xs font-semibold text-faint">
        Name
        <Input
          required
          autoFocus
          maxLength={NAME_MAX_LENGTH}
          value={name}
          className="font-normal"
          onChange={(event) => setName(event.target.value)}
        />
      </label>

      <fieldset className="flex min-h-0 flex-col gap-2">
        <legend className="mb-2 flex w-full justify-between text-xs font-semibold text-faint">
          <span>Documents</span>
          <span className="font-normal">{formatDocumentCount(selectedIds.size)} selected</span>
        </legend>
        <Input
          type="search"
          aria-label="Search your documents"
          placeholder="Search your documents"
          className="h-9 text-[13px]"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
        <div className="h-[220px] overflow-y-auto rounded-lg border border-border">
          {renderPicker()}
        </div>
      </fieldset>

      {save.isError && (
        <p role="alert" className="text-[13px] text-ink">
          {save.error instanceof ApiError && save.error.status === 422
            ? save.error.message
            : "Couldn't save this collection. Try again."}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button variant="secondary" className="px-4 font-semibold">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" className="px-4" disabled={!name.trim() || save.isPending}>
          {collection ? "Save" : "Create"}
        </Button>
      </div>
    </form>
  );
}

export function CollectionDialog({
  open,
  collection,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  /** The collection to edit, or null to create one. */
  collection: Collection | null;
  onOpenChange: (open: boolean) => void;
  onCreated?: (created: Collection) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-[520px] gap-[18px]">
        <DialogTitle>{collection ? "Edit collection" : "New collection"}</DialogTitle>
        <CollectionForm
          collection={collection}
          onDone={(saved) => {
            onOpenChange(false);
            if (!collection) onCreated?.(saved);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
