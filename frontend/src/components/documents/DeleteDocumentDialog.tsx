import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, ApiError } from "@/services/api";
import type { Document } from "@/types/api";

export function DeleteDocumentDialog({
  document,
  onClose,
}: {
  document: Document | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();

  const deleteDocument = useMutation({
    mutationFn: (id: string) => api.deleteDocument(id),
    onSuccess: async (_result, id) => {
      onClose();
      queryClient.removeQueries({ queryKey: ["document", id] });
      queryClient.removeQueries({ queryKey: ["page-image", id] });
      // Open chats must show citations to this document as removed.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["documents"] }),
        queryClient.invalidateQueries({ queryKey: ["scope"] }),
        queryClient.invalidateQueries({ queryKey: ["conversation"] }),
        queryClient.invalidateQueries({ queryKey: ["collections"] }),
        queryClient.invalidateQueries({ queryKey: ["collection"] }),
      ]);
    },
  });

  return (
    <Dialog
      open={document !== null}
      onOpenChange={(open) => {
        if (!open) {
          deleteDocument.reset();
          onClose();
        }
      }}
    >
      <DialogContent className="gap-3">
        <DialogTitle className="wrap-anywhere">Delete {document?.filename}?</DialogTitle>
        <DialogDescription>
          The file, its extracted text and page images will be removed, and it will leave every
          collection. Past answers stay in chat history, but their citations to this document will
          show as unavailable.
        </DialogDescription>
        {deleteDocument.isError && (
          <p role="alert" className="text-[13px] text-ink">
            {deleteDocument.error instanceof ApiError && deleteDocument.error.status !== 503
              ? deleteDocument.error.message
              : "Couldn't delete this document. Try again."}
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
            disabled={deleteDocument.isPending}
            onClick={() => document && deleteDocument.mutate(document.id)}
          >
            Delete
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
