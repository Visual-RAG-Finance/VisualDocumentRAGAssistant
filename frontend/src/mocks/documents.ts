import type { Document, DocumentStage, Me, Visibility } from "@/types/api";

// Placeholder document storage. Uploaded files are not kept or read: processing is only simulated
// over time, so the Documents page can show every state without a backend.

/** Owner of sample documents that should belong to whichever demo account is signed in. */
export const SIGNED_IN_USER = "signed-in-user";

const OWNER_NAMES: Record<string, string> = {
  u3: "Vannak Heng",
  u4: "Maly Pich",
};

export const SAMPLE_PAGE_COUNT = 12;

const STAGES: { stage: DocumentStage; until: number }[] = [
  { stage: "parsing", until: 0.25 },
  { stage: "ocr", until: 0.6 },
  { stage: "embedding", until: 0.85 },
  { stage: "summary", until: 1 },
];

const UPLOAD_FAILURE = "OCR couldn't read this file. Try again.";

export interface StoredDocument
  extends Pick<
    Document,
    | "id"
    | "filename"
    | "visibility"
    | "status"
    | "stage"
    | "progress"
    | "error"
    | "page_count"
    | "uploaded_at"
  > {
  ownerId: string;
  /** When simulated processing started, or null when it isn't running. */
  startedAt: number | null;
  willFail: boolean;
}

function stored(
  id: string,
  filename: string,
  visibility: Visibility,
  ownerId: string,
  page_count: number | null,
  uploaded_at: string,
  extra: Partial<StoredDocument> = {},
): StoredDocument {
  return {
    id,
    filename,
    visibility,
    ownerId,
    page_count,
    uploaded_at,
    status: "ready",
    stage: null,
    progress: null,
    error: null,
    startedAt: null,
    willFail: false,
    ...extra,
  };
}

export function createDocumentStore(processingMs: number) {
  const documents: StoredDocument[] = [
    stored("d1", "HR_Policy_2026.pdf", "shared", "u3", 18, "2026-10-12T03:00:00Z"),
    stored("d2", "Employee_Handbook.pdf", "shared", "u3", 76, "2026-09-15T03:00:00Z"),
    stored("d3", "Q3_Safety_Audit.pdf", "shared", "u3", 42, "2026-10-03T03:00:00Z"),
    stored("d4", "My_Contract_Draft.pdf", "private", SIGNED_IN_USER, 9, "2026-10-28T03:00:00Z"),
    stored(
      "d5",
      "Vendor_Invoices_Scan.pdf",
      "private",
      SIGNED_IN_USER,
      24,
      "2026-10-20T03:00:00Z",
    ),
    // Starts part of the way through, so processing is visible when the page first opens.
    stored("d6", "Annual_Report_Draft.pdf", "private", SIGNED_IN_USER, null, new Date().toISOString(), {
      status: "processing",
      startedAt: Date.now() - processingMs * 0.4,
    }),
    stored("d7", "Scanned_Receipts.pdf", "private", SIGNED_IN_USER, null, "2026-11-01T03:00:00Z", {
      status: "failed",
      error: UPLOAD_FAILURE,
    }),
    // Another user's private documents: only an admin's "All documents" view lists them.
    stored("d8", "Maly_Expense_Claims.pdf", "private", "u4", 6, "2026-10-25T03:00:00Z"),
    stored("d9", "Maly_Visa_Scan.pdf", "private", "u4", null, "2026-10-30T03:00:00Z", {
      status: "failed",
      error: UPLOAD_FAILURE,
    }),
  ];

  function advance(document: StoredDocument): void {
    if (document.startedAt === null) return;
    const elapsed = processingMs <= 0 ? 1 : (Date.now() - document.startedAt) / processingMs;

    if (elapsed >= 1) {
      document.startedAt = null;
      document.stage = null;
      document.progress = null;
      if (document.willFail) {
        document.status = "failed";
        document.error = UPLOAD_FAILURE;
      } else {
        document.status = "ready";
        document.page_count = document.page_count ?? SAMPLE_PAGE_COUNT;
      }
      return;
    }

    let stageStart = 0;
    const current = STAGES.find((item) => {
      if (elapsed < item.until) return true;
      stageStart = item.until;
      return false;
    });
    const stage = current ?? STAGES[STAGES.length - 1]!;
    document.status = "processing";
    document.stage = stage.stage;
    document.progress = Math.round(((elapsed - stageStart) / (stage.until - stageStart)) * 100);
  }

  const isOwnedBy = (document: StoredDocument, user: Me) =>
    document.ownerId === SIGNED_IN_USER || document.ownerId === user.id;

  // The same rule as retrieval: visibility = 'shared' OR owner_id = :current_user_id.
  const canAccess = (document: StoredDocument, user: Me) =>
    document.visibility === "shared" || isOwnedBy(document, user);

  const canManage = (document: StoredDocument, user: Me) =>
    document.visibility === "private"
      ? isOwnedBy(document, user)
      : user.role === "editor" || user.role === "admin";

  function ownerOf(document: StoredDocument, user: Me): Document["owner"] {
    if (isOwnedBy(document, user)) return { id: user.id, display_name: user.display_name };
    return { id: document.ownerId, display_name: OWNER_NAMES[document.ownerId] ?? "Unknown" };
  }

  function toDocument(
    document: StoredDocument,
    user: Me,
    includeOwner = false,
    collectionIds: string[] = [],
  ): Document {
    const accessible = canAccess(document, user);
    const manageable = accessible && canManage(document, user);
    return {
      id: document.id,
      filename: document.filename,
      visibility: document.visibility,
      status: document.status,
      stage: document.stage,
      progress: document.progress,
      error: document.error,
      page_count: document.page_count,
      uploaded_at: document.uploaded_at,
      owner: includeOwner ? ownerOf(document, user) : null,
      can_open: accessible && document.status === "ready",
      can_delete: manageable,
      can_retry: manageable && document.status === "failed",
      can_add_to_collection: accessible,
      collection_ids: collectionIds,
    };
  }

  return {
    documents,
    canAccess,
    canManage,
    toDocument,

    find(id: unknown): StoredDocument | undefined {
      const document = documents.find((item) => item.id === id);
      if (document) advance(document);
      return document;
    },

    all(): StoredDocument[] {
      documents.forEach(advance);
      return [...documents].sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at));
    },

    add(filename: string, visibility: Visibility, user: Me): StoredDocument {
      const document = stored(
        `d${Date.now()}`,
        filename,
        visibility,
        user.id,
        null,
        new Date().toISOString(),
        {
          status: "uploaded",
          startedAt: Date.now(),
          // Lets the failed state be tried from the upload dialog.
          willFail: filename.toLowerCase().includes("fail"),
        },
      );
      documents.push(document);
      return document;
    },

    retry(document: StoredDocument): void {
      document.status = "processing";
      document.stage = "parsing";
      document.progress = 0;
      document.error = null;
      document.startedAt = Date.now();
      document.willFail = false;
    },

    remove(document: StoredDocument): void {
      documents.splice(documents.indexOf(document), 1);
    },

    isAvailable: (id: string) => documents.some((item) => item.id === id && item.status === "ready"),
  };
}
