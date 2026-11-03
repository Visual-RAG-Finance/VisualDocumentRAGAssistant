import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/services/api";
import type { Collection } from "@/types/api";

export function DeleteCollectionDialog({
  collection,
  onClose,
  onDeleted,
}: {
  collection: Collection | null;
  onClose: () => void;
  onDeleted?: (id: string) => void;
}) {
  const queryClient = useQueryClient();

  const deleteCollection = useMutation({
    mutationFn: (id: string) => api.deleteCollection(id),
    onSuccess: async (_result, id) => {
      onClose();
      onDeleted?.(id);
      // Conversations that used this collection now search all documents.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["collections"] }),
        queryClient.invalidateQueries({ queryKey: ["conversation"] }),
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
      ]);
      // Only if unused: the URL updates slightly later, and a screen still showing this collection
      // would otherwise reload it and briefly report it missing.
      queryClient.removeQueries({ queryKey: ["collection", id], type: "inactive" });
    },
  });

  return (
    <Dialog
      open={collection !== null}
      onOpenChange={(open) => {
        if (!open) {
          deleteCollection.reset();
          onClose();
        }
      }}
    >
      <DialogContent className="gap-3">
        <DialogTitle className="wrap-anywhere">Delete {collection?.name}?</DialogTitle>
        <DialogDescription>
          Its documents and conversations are kept. Those conversations will search all documents.
        </DialogDescription>
        {deleteCollection.isError && (
          <p role="alert" className="text-[13px] text-ink">
            Couldn't delete this collection. Try again.
          </p>
        )}
        <div className="mt-1 flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="secondary" className="px-4 font-semibold">
              Cancel
            </Button>
          </DialogClose>
          <Button
            className="px-4"
            disabled={deleteCollection.isPending}
            onClick={() => collection && deleteCollection.mutate(collection.id)}
          >
            Delete
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
