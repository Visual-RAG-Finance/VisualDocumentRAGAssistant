import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { AddToCollectionDialog } from "@/components/documents/AddToCollectionDialog";
import { DeleteDocumentDialog } from "@/components/documents/DeleteDocumentDialog";
import { DocumentsTable } from "@/components/documents/DocumentsTable";
import { UploadDialog } from "@/components/documents/UploadDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { api, type DocumentFilters } from "@/services/api";
import { useCollections, useDocuments, useMe } from "@/services/queries";
import type { Document } from "@/types/api";

const SEARCH_DELAY_MS = 250;

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex h-9 gap-0.5 rounded-lg border border-border bg-bg-panel p-[3px]"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          className={cn(
            "rounded-md px-3.5 text-xs",
            value === option.value ? "bg-ink font-semibold text-white" : "text-ink-soft",
          )}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function CenteredMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 pb-20">{children}</div>
  );
}

export function DocumentsPage() {
  const queryClient = useQueryClient();
  const me = useMe();
  const isAdmin = me.data?.role === "admin";
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState<DocumentFilters["visibility"]>("all");
  const [scope, setScope] = useState<DocumentFilters["scope"]>("accessible");
  const [collectionId, setCollectionId] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [addingToCollection, setAddingToCollection] = useState<Document | null>(null);
  const [deleting, setDeleting] = useState<Document | null>(null);

  // Waits for a pause in typing, so each keystroke doesn't call the API.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  const documents = useDocuments({
    search,
    visibility,
    scope,
    collectionId: collectionId || undefined,
  });
  const collections = useCollections();
  const collectionNames = new Map(
    collections.data?.items.map((collection) => [collection.id, collection.name]),
  );

  const retry = useMutation({
    mutationFn: (document: Document) => api.retryDocument(document.id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["documents"] }),
  });

  const hasFilters =
    search !== "" || visibility !== "all" || scope !== "accessible" || collectionId !== "";
  const isEmpty = documents.isSuccess && documents.data.items.length === 0;

  function renderBody() {
    if (documents.isPending) {
      return (
        <CenteredMessage>
          <p className="text-sm text-muted">Loading documents…</p>
        </CenteredMessage>
      );
    }
    if (documents.isError) {
      return (
        <CenteredMessage>
          <p className="text-sm text-muted">Couldn't load your documents.</p>
          <Button variant="secondary" className="mt-1 px-4" onClick={() => void documents.refetch()}>
            Try again
          </Button>
        </CenteredMessage>
      );
    }
    if (isEmpty) {
      return (
        <CenteredMessage>
          <p className="text-sm text-muted">No documents match your search or filters.</p>
        </CenteredMessage>
      );
    }
    return (
      <DocumentsTable
        documents={documents.data.items}
        showOwner={scope === "all"}
        retryingId={retry.isPending ? (retry.variables?.id ?? null) : null}
        collectionNames={collectionNames}
        onRetry={(document) => retry.mutate(document)}
        onAddToCollection={setAddingToCollection}
        onDelete={setDeleting}
      />
    );
  }

  const uploadButton = (
    <Button className="px-4" onClick={() => setUploadOpen(true)}>
      Upload PDF
    </Button>
  );

  return (
    <>
      {isEmpty && !hasFilters && searchText === "" ? (
        <>
          <PageHeader title="Documents" />
          <CenteredMessage>
            <h2 className="text-lg font-semibold text-ink">No documents yet</h2>
            <p className="text-sm text-muted">Upload a PDF to start asking questions about it.</p>
            <div className="mt-2">{uploadButton}</div>
          </CenteredMessage>
        </>
      ) : (
        <>
          <PageHeader title="Documents" actions={uploadButton} />
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 @container md:p-7">
            <div className="flex shrink-0 flex-wrap items-center gap-3 pb-3">
              <Input
                type="search"
                aria-label="Search documents"
                placeholder="Search documents"
                className="h-9 w-full text-[13px] sm:w-[300px]"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
              />
              <Segmented
                label="Filter by visibility"
                value={visibility}
                options={[
                  { value: "all", label: "All" },
                  { value: "shared", label: "Shared" },
                  { value: "private", label: "Private" },
                ]}
                onChange={setVisibility}
              />
              {Boolean(collections.data?.items.length) && (
                <select
                  aria-label="Filter by collection"
                  className="h-9 max-w-52 rounded-lg border border-border bg-bg-panel px-2.5 text-xs text-ink-soft"
                  value={collectionId}
                  onChange={(event) => setCollectionId(event.target.value)}
                >
                  <option value="">All collections</option>
                  {collections.data?.items.map((collection) => (
                    <option key={collection.id} value={collection.id}>
                      {collection.name}
                    </option>
                  ))}
                </select>
              )}
              {isAdmin && (
                <div className="ml-auto">
                  <Segmented
                    label="Whose documents"
                    value={scope}
                    options={[
                      { value: "accessible", label: "My documents" },
                      { value: "all", label: "All documents" },
                    ]}
                    onChange={setScope}
                  />
                </div>
              )}
            </div>
            {retry.isError && (
              <p role="alert" className="pb-3 text-[13px] text-ink">
                Couldn't retry this document. Try again.
              </p>
            )}
            {renderBody()}
          </div>
        </>
      )}

      <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} />
      <DeleteDocumentDialog document={deleting} onClose={() => setDeleting(null)} />
      <AddToCollectionDialog
        document={addingToCollection}
        onClose={() => setAddingToCollection(null)}
      />
    </>
  );
}
