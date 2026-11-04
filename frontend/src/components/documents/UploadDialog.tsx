import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type DragEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import { useCollections, useMe } from "@/services/queries";
import type { Visibility } from "@/types/api";

function isPdf(file: File): boolean {
  return file.name.toLowerCase().endsWith(".pdf");
}

interface OptionCardProps {
  value: Visibility;
  selected: boolean;
  disabled?: boolean;
  name: string;
  hint: string;
  onSelect: () => void;
}

function OptionCard({ value, selected, disabled, name, hint, onSelect }: OptionCardProps) {
  return (
    <label
      className={cn(
        "flex flex-1 cursor-pointer flex-col gap-[3px] rounded-[10px] p-3.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink",
        selected ? "border-2 border-ink" : "border border-border",
        disabled && "cursor-not-allowed opacity-55",
      )}
    >
      <input
        type="radio"
        name="visibility"
        value={value}
        checked={selected}
        disabled={disabled}
        className="sr-only"
        onChange={onSelect}
      />
      <span className="text-sm font-semibold text-ink">{name}</span>
      <span className="text-xs text-muted">{hint}</span>
    </label>
  );
}

export function UploadDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const me = useMe();
  const collections = useCollections();
  // The UI hides this for clarity. The backend still checks the role on upload.
  const canShare = me.data?.role === "editor" || me.data?.role === "admin";
  const [file, setFile] = useState<File | null>(null);
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [collectionId, setCollectionId] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const upload = useMutation({
    mutationFn: () => api.uploadDocument(file!, visibility, collectionId || null),
    onSuccess: async () => {
      close();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["documents"] }),
        queryClient.invalidateQueries({ queryKey: ["collections"] }),
        queryClient.invalidateQueries({ queryKey: ["collection"] }),
      ]);
    },
  });

  function reset() {
    setFile(null);
    setVisibility("private");
    setCollectionId("");
    setFileError(null);
    setDragging(false);
    upload.reset();
  }

  function close() {
    reset();
    onOpenChange(false);
  }

  function chooseFile(next: File | undefined) {
    if (!next) return;
    upload.reset();
    if (isPdf(next)) {
      setFile(next);
      setFileError(null);
    } else {
      setFile(null);
      setFileError("Only PDF files can be uploaded.");
    }
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    chooseFile(event.dataTransfer.files[0]);
  }

  const uploadError =
    upload.error instanceof ApiError
      ? upload.error.message
      : upload.isError
        ? "Couldn't upload this file. Try again."
        : null;
  const error = fileError ?? uploadError;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent aria-describedby={undefined} className="max-w-[520px] gap-[18px]">
        <DialogTitle>Upload document</DialogTitle>

        <label
          className={cn(
            "flex h-[140px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed bg-bg-panel px-4 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink",
            dragging ? "border-ink" : "border-border-strong",
          )}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <input
            type="file"
            accept="application/pdf,.pdf"
            aria-label="Choose a PDF"
            className="sr-only"
            onChange={(event) => {
              chooseFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <span className="text-sm font-semibold wrap-anywhere text-ink">
            {file ? file.name : "Drag a PDF here"}
          </span>
          <span className="text-[13px] whitespace-pre text-muted">
            {file ? "Choose a different file" : "or browse files  ·  PDF only"}
          </span>
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-xs font-semibold text-faint">
            Who can search this document?
          </legend>
          <div className="flex flex-col gap-3 sm:flex-row">
            <OptionCard
              value="private"
              selected={visibility === "private"}
              name="Only me"
              hint="Private. Only you can search it."
              onSelect={() => setVisibility("private")}
            />
            <OptionCard
              value="shared"
              selected={visibility === "shared"}
              disabled={!canShare}
              name="Everyone"
              hint={canShare ? "Shared. Everyone can search it." : "Shared. Needs the editor role."}
              onSelect={() => setVisibility("shared")}
            />
          </div>
        </fieldset>

        {Boolean(collections.data?.items.length) && (
          <label className="flex flex-col gap-2 text-xs font-semibold text-faint">
            Add to a collection (optional)
            <select
              className="h-9 rounded-lg border border-border-strong bg-white px-2.5 text-[13px] font-normal text-ink"
              value={collectionId}
              onChange={(event) => setCollectionId(event.target.value)}
            >
              <option value="">None</option>
              {collections.data?.items.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {error && (
          <p role="alert" className="text-[13px] text-ink">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="secondary" className="px-4 font-semibold">
              Cancel
            </Button>
          </DialogClose>
          <Button
            className="px-4"
            disabled={!file || upload.isPending}
            onClick={() => upload.mutate()}
          >
            {upload.isPending ? "Uploading…" : "Upload"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
