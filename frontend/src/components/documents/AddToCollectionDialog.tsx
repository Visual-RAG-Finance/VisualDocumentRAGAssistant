import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/services/api";
import { useCollections } from "@/services/queries";
import type { Document } from "@/types/api";

// Kept inside DialogContent, so the ticks reset each time the dialog opens.
function CollectionChoices({ document, onDone }: { document: Document; onDone: () => void }) {
  const queryClient = useQueryClient();
  const collections = useCollections();
  const [selectedIds, setSelectedIds] = useState(() => new Set(document.collection_ids));

  const save = useMutation({
    mutationFn: () => api.setDocumentCollections(document.id, [...selectedIds]),
    onSuccess: async () => {
      onDone();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["documents"] }),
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

  function renderChoices() {
    if (collections.isPending) return <p className="text-sm text-muted">Loading collections…</p>;
    if (collections.isError) {
      return (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted">Couldn't load your collections.</p>
          <Button variant="secondary" size="sm" onClick={() => void collections.refetch()}>
            Try again
          </Button>
        </div>
      );
    }
    if (collections.data.items.length === 0) {
      return (
        <p className="text-sm text-muted">
          You don't have any collections yet.{" "}
          <Link to="/chat" className="text-ink underline">
            Create one on New chat
          </Link>
        </p>
      );
    }
    return (
      <ul className="max-h-[240px] overflow-y-auto rounded-lg border border-border">
        {collections.data.items.map((collection) => (
          <li key={collection.id} className="border-b border-border last:border-b-0">
            <label className="flex min-h-10 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-bg-panel">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-ink"
                checked={selectedIds.has(collection.id)}
                onChange={() => toggle(collection.id)}
              />
              <span className="min-w-0 truncate text-[13px] text-ink">{collection.name}</span>
            </label>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      {renderChoices()}
      {save.isError && (
        <p role="alert" className="text-[13px] text-ink">
          Couldn't save these changes. Try again.
        </p>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <DialogClose asChild>
          <Button variant="secondary" className="px-4 font-semibold">
            Cancel
          </Button>
        </DialogClose>
        <Button
          className="px-4"
          disabled={!collections.data?.items.length || save.isPending}
          onClick={() => save.mutate()}
        >
          Save
        </Button>
      </div>
    </>
  );
}

export function AddToCollectionDialog({
  document,
  onClose,
}: {
  document: Document | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={document !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="gap-3">
        <DialogTitle className="wrap-anywhere">Add {document?.filename} to a collection</DialogTitle>
        <DialogDescription>
          Only you can see your collections. This doesn't copy or change the document.
        </DialogDescription>
        {document && <CollectionChoices document={document} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}
