# Database Design

**Project:** Finance Visual Document RAG Assistant  
**Status:** Initial schema design with personal collections and the document access policy approved on 12 November 2026.

**Database:** PostgreSQL 17 + pgvector, one database per company installation.  
**Based on:** [TECH_STACK.md](../TECH_STACK.md) §4, [API_CONTRACT.md](../API_CONTRACT.md) §9, [COLLECTIONS_PLAN.md](../COLLECTIONS_PLAN.md), and the deletion and access rules in [PLAN.md](../PLAN.md).  
**Review Guide & Defense Rationale:** [DATABASE_REVIEW_GUIDE.md](../DATABASE_REVIEW_GUIDE.md) (SCRUM-73).

> **SCRUM Subtask Coverage:**
> - **SCRUM-69 (Draw ERD):** [§1 Overview](#1-overview) (Complete Mermaid ERD & visual collection scoping flowchart)
> - **SCRUM-70 (Define Database Structure):** [§2 Tables](#2-tables) & [§5 Full Schema](#5-full-schema) (tables, PKs, composite FKs, CHECK constraints, indexes, pgvector)
> - **SCRUM-71 (Design Visibility/Owner Columns):** [§4 Access Control & Collection Scoping](#access-control--collection-scoping) (ownership, visibility, SQL access filter rules)
> - **SCRUM-72 (Design Deletion Cascade Rules):** [§4 Deleting](#deleting) & [§3 Rationale](#3-why-it-is-designed-this-way) (cascade matrix, citation preservation)
> - **SCRUM-73 (Team Review):** [DATABASE_REVIEW_GUIDE.md](../DATABASE_REVIEW_GUIDE.md) (defense rationale, trade-offs, Q&A prep, and sign-off checklist)

**Testing so far:** the earlier schema was checked using PGlite. The revised access model and provenance design require the cases in §8.

## 1. Overview

The database tables are grouped by responsibility:

| Group | Tables | Holds |
| :---- | :---- | :---- |
| **People** | `users` | A local copy of each person's identity. Keycloak owns accounts and passwords |
| **Document access** | `document_access`, `document_user_grants`, `document_group_grants` | Uploader, visibility, and audience |
| **Documents** | `documents`, `pages`, `chunks` | PDF metadata, page records, searchable text, and vectors. The PDF and image files stay in file storage |
| **Collections** | `collections`, `collection_documents` | Personal groupings (e.g. HR, Financials) to scope search and prevent context mixing |
| **Chat** | `conversations`, `messages`, `message_sources`, `citations` | Each user's private questions, answers, and sources, optionally scoped to a collection |

```mermaid
erDiagram
    users ||--o{ document_access : owns
    users ||--o{ document_user_grants : receives
    users ||--o{ collections : owns
    users ||--o{ conversations : has
    collections ||--o{ collection_documents : contains
    documents ||--o{ collection_documents : categorized_in
    collections |o--o{ conversations : "scopes (optional)"
    documents ||--o{ pages : contains
    pages ||--o{ chunks : contains
    conversations ||--o{ messages : contains
    document_access ||--o| documents : protects
    document_access ||--o{ document_user_grants : grants
    document_access ||--o{ document_group_grants : grants
    document_access ||--o{ message_sources : evidence
    messages ||--o{ message_sources : depends_on
    messages ||--o{ citations : cites
    chunks |o--o{ citations : "source, NULL once deleted"

    users {
        uuid id PK
        text idp_subject UK
        text email
        text display_name
        text role "null if no role"
        timestamptz last_login_at
        timestamptz created_at
    }
    document_access {
        uuid id PK
        uuid owner_id FK
        text visibility
    }
    document_user_grants {
        uuid document_id PK, FK
        uuid user_id PK, FK
    }
    document_group_grants {
        uuid document_id PK, FK
        text group_id PK
    }
    message_sources {
        uuid message_id PK, FK
        uuid document_id PK, FK
    }
    documents {
        uuid id PK, FK
        text filename
        text storage_path UK
        int page_count
        text summary
        text status
        text stage
        smallint progress
        text error
        timestamptz uploaded_at
    }
    pages {
        uuid id PK
        uuid document_id FK
        int page_number
        bool is_scanned
        text image_path
        real ocr_confidence
    }
    chunks {
        uuid id PK
        uuid document_id FK
        int page_number FK
        text kind "text, table, or figure"
        text content
        vector embedding "1024 dimensions"
        tsvector tsv "generated from content"
        text image_path
        real bbox_x0
        real bbox_y0
        real bbox_x1
        real bbox_y1
    }
    collections {
        uuid id PK
        uuid owner_id FK
        varchar name "e.g. HR, Financial"
        timestamptz created_at
        timestamptz updated_at
    }
    collection_documents {
        uuid collection_id PK, FK
        uuid document_id PK, FK
    }
    conversations {
        uuid id PK
        uuid user_id FK
        uuid collection_id FK "nullable: null = all documents"
        varchar title "max 60 characters"
        timestamptz created_at
        timestamptz updated_at
    }
    messages {
        uuid id PK
        uuid conversation_id FK
        text role "user or assistant"
        text content
        text evidence_status "assistant only"
        uuid_array closest_document_ids
        timestamptz created_at
    }
    citations {
        uuid id PK
        uuid message_id FK
        uuid chunk_id FK "nullable"
        smallint position
        text document_name
        int page_number
    }
```

### Visual Scoping: How Collections Isolate Context

This diagram illustrates how documents are organized into personal collections (e.g. HR vs. Financial). Every search includes only ready documents allowed by the signed-in user's document access. A selected collection adds a membership filter; it never grants access to a document. FastAPI first verifies ownership of the conversation and any selected collection. The same scope applies to closest-document suggestions in a not-covered response:

```mermaid
flowchart TD
    subgraph StorageLayer["Document & Vector Storage (Processed Once)"]
        D1["Doc 1: Benefits Policy (PDF)"] --> C1["Chunks & Embeddings (HR)"]
        D2["Doc 2: Leave Policy (PDF)"] --> C2["Chunks & Embeddings (HR)"]
        D3["Doc 3: Q3 Balance Sheet (PDF)"] --> C3["Chunks & Embeddings (Finance)"]
        D4["Doc 4: Audit Report 2026 (PDF)"] --> C4["Chunks & Embeddings (Finance)"]
    end

    subgraph CollectionsLayer["Personal Collections (Grouping / Scoping)"]
        ColHR["Collection: HR Policies"]
        ColFin["Collection: Financial Reports"]
    end

    ColHR -.->|"collection_documents"| D1
    ColHR -.->|"collection_documents"| D2

    ColFin -.->|"collection_documents"| D3
    ColFin -.->|"collection_documents"| D4

    subgraph ChatLayer["Chat Queries & Scoped Retrieval"]
        ChatHR["HR Scoped Chat<br/>ready + authorized<br/>(collection_id = HR)"]
        ChatFin["Finance Scoped Chat<br/>ready + authorized<br/>(collection_id = Financial)"]
        ChatAll["Global Chat<br/>ready + authorized<br/>(collection_id = NULL)"]
    end

    ChatHR ==>|"SQL Filter: HR Docs ONLY"| C1
    ChatHR ==>|"SQL Filter: HR Docs ONLY"| C2

    ChatFin ==>|"SQL Filter: Finance Docs ONLY"| C3
    ChatFin ==>|"SQL Filter: Finance Docs ONLY"| C4

    ChatAll -->|"Search All Accessible Docs"| C1
    ChatAll -->|"Search All Accessible Docs"| C2
    ChatAll -->|"Search All Accessible Docs"| C3
    ChatAll -->|"Search All Accessible Docs"| C4
```

## 2. Tables

### `users`

Created or updated on sign-in from the verified token. There is no password column.

| Column | Type | Rules | Purpose |
| :---- | :---- | :---- | :---- |
| `id` | uuid | Primary key | Internal user ID |
| `idp_subject` | text | Required, unique | Keycloak `sub`, which links the two systems |
| `email` | text | Required | Display and Admin list. Not unique, because Keycloak owns identity |
| `display_name` | text | Required | Shown in the UI |
| `role` | text | `employee`, `editor`, `admin`, or null | Role at last sign-in, for the Admin list only |
| `last_login_at` | timestamptz | Optional | Sorts the Admin list |
| `created_at` | timestamptz | Required | First sign-in |

> **Security:** permission checks read the role from the verified token, never from this column.

### `document_access` and grants

`document_access.id` identifies an upload. `owner_id` points to the uploader and `visibility` is `shared` (company-wide) or `private` (restricted). Create the access record and live `documents` row in the same transaction using the same ID. Keep the access record and grants after deleting a live document while saved answers depend on them. This record holds only the document ID, owner, and access policy.

`document_user_grants` links a restricted document to local user IDs. `document_group_grants` links it to configured Keycloak group identifiers. Replace visibility and both grant sets in one transaction after validating the complete audience. Company-wide audiences have empty grant sets. An Admin or the Editor who owns the document can perform this replacement.

### `documents`

| Column | Type | Rules | Purpose |
| :---- | :---- | :---- | :---- |
| `id` | uuid | Primary key, references `document_access` | Document ID |
| `filename` | text | Required | Original name, for display only |
| `storage_path` | text | Required, unique | File location relative to `STORAGE_DIR` |
| `page_count` | integer | Above 0 once known | Null until counted |
| `summary` | text | Required when `ready` | Shown in the not-covered response |
| `status` | text | `uploaded`, `processing`, `ready`, `failed` | Only `ready` documents are searchable |
| `stage` | text | `parsing`, `ocr`, `figures`, `embedding`, `summary`, or null | Current processing stage |
| `progress` | smallint | 0 to 100, or null | Progress in the current stage |
| `error` | text | Optional | Short and safe to show. Never contains document text |
| `uploaded_at` | timestamptz | Required | Uploaded column in the UI |

### `pages`

| Column | Type | Rules | Purpose |
| :---- | :---- | :---- | :---- |
| `id` | uuid | Primary key | Page ID |
| `document_id` | uuid | Required, cascades on delete | Parent document |
| `page_number` | integer | From 1, unique per document | Citation target |
| `is_scanned` | boolean | Required | True when the page has little or no text layer |
| `image_path` | text | Optional | Rendered PNG. Null until rendered |
| `ocr_confidence` | real | 0 to 1, or null | Set only for OCR pages. Useful in evaluation |

### `chunks`

The searchable pieces of a document. Every citation starts here.

| Column | Type | Rules | Purpose |
| :---- | :---- | :---- | :---- |
| `id` | uuid | Primary key | The ID the LLM cites |
| `document_id`, `page_number` | uuid, integer | Required, must match a row in `pages` | Keeps every chunk tied to a real page |
| `kind` | text | `text`, `table`, or `figure` | Decides whether the VLM may be needed |
| `content` | text | Required | Chunk text, or the figure description |
| `embedding` | vector(1024) | Required | BGE-M3 vector for semantic search |
| `tsv` | tsvector | Generated from `content` | Keyword search. Keeps itself up to date |
| `image_path` | text | Optional | Cropped image for a table or figure |
| `bbox_x0`, `bbox_y0`, `bbox_x1`, `bbox_y1` | real | All four or none, each 0 to 1 | Highlight area, as fractions of the page from the top-left corner |

### `collections`

Personal groupings created by employees to organize documents (e.g., "HR Policies", "2026 Audit") and scope chat queries.

| Column | Type | Rules | Purpose |
| :---- | :---- | :---- | :---- |
| `id` | uuid | Primary key | Collection ID |
| `owner_id` | uuid | Required, references `users` | Owner. Collections are personal and private |
| `name` | varchar(60) | Required | Display name in start cards and sidebar |
| `created_at` | timestamptz | Required | Creation time |
| `updated_at` | timestamptz | Required | Sorts collections on the start screen |

### `collection_documents`

Join table linking documents to collections. A document only exists once in storage/embeddings, but can belong to multiple collections.

| Column | Type | Rules | Purpose |
| :---- | :---- | :---- | :---- |
| `collection_id` | uuid | Primary key, cascades on delete | Target collection |
| `document_id` | uuid | Primary key, cascades on delete | Linked document |

### `conversations`

| Column | Type | Rules | Purpose |
| :---- | :---- | :---- | :---- |
| `id` | uuid | Primary key | Conversation ID |
| `user_id` | uuid | Required, references `users` | Owner. Admins get no exception |
| `collection_id` | uuid | Optional, references `collections` | Scope. `NULL` means search across All Documents |
| `title` | varchar(60) | Optional | From the first question. Null until then |
| `created_at`, `updated_at` | timestamptz | Required | `updated_at` sorts the sidebar. The backend sets it when saving a message |

### `messages`

| Column | Type | Rules | Purpose |
| :---- | :---- | :---- | :---- |
| `id` | uuid | Primary key | Message ID |
| `conversation_id` | uuid | Required, cascades on delete | Parent conversation |
| `role` | text | `user` or `assistant` | Who wrote it |
| `content` | text | Required | Question or finished answer. Partial answers are never saved |
| `evidence_status` | text | Required for `assistant`, null for `user` | `grounded` or `not_covered` |
| `closest_document_ids` | uuid[] | Defaults to empty | Closest documents for a not-covered reply |
| `created_at` | timestamptz | Required | Message order |

### `message_sources`

One row per saved assistant message and source supplied to the model. Include uncited evidence and sources inherited from earlier answers passed as context. Persist the answer and source rows together. For history and model context, hide the message if any source falls outside the reader's current permissions. Filter closest-document suggestions separately against current readiness and access.

### `citations`

| Column | Type | Rules | Purpose |
| :---- | :---- | :---- | :---- |
| `id` | uuid | Primary key | Citation ID |
| `message_id` | uuid | Required, cascades on delete | The answer |
| `chunk_id` | uuid | Set to null when the chunk is deleted | Source chunk. Null means the citation is unavailable |
| `position` | smallint | From 1, unique per message | Number on the citation chip |
| `document_name`, `page_number` | text, integer | Required | Copied when saved, so old answers can still name the source |

## 3. Why it is designed this way

| Decision | Reason |
| :---- | :---- |
| **UUID primary keys** | The API treats IDs as opaque strings, and random IDs don't reveal how many documents exist |
| **`text` with `CHECK` instead of Postgres `ENUM`** | Simple to read, and values are easy to change in an Alembic migration |
| **Chunks reference `pages` with two columns** | The database itself rejects a chunk on a page that doesn't exist, which protects citations |
| **Four `bbox` columns** | The database can check the values. JSON would let bad shapes through |
| **`tsv` as a generated column** | Keyword search can't drift out of sync with `content` |
| **Many-to-many collections** | Documents are processed, embedded, and stored once. Collections are lightweight search filters |
| **`conversations.collection_id` nullable** | Leaving it NULL defaults to searching "All Documents", preserving company-wide queries |
| **`ON DELETE SET NULL` on `conversations.collection_id`** | Deleting a collection preserves chat history, automatically moving those chats to All Documents scope |
| **No access columns copied onto `chunks`** | Search joins to the document's access record and grants, so permissions have one source of truth |
| **`document_name` copied onto `citations`** | Chat history must survive document deletion ([PLAN.md](../PLAN.md)) |
| **Relative file paths** | Storage can move to a NAS or MinIO without rewriting rows |
| **Paths built from the document ID** | For example `documents/{id}/original.pdf`. An uploaded filename never reaches the disk path, which blocks path tricks |
| **`ON DELETE RESTRICT` on users** | The product has no delete-user feature, so this prevents silently losing documents or chats |

## 4. How the project rules are enforced

### Access control & Collection Scoping

Every retrieval query must enforce readiness and document access control in SQL ([AGENTS.md](../../AGENTS.md) §3). When a conversation is scoped to a collection, the collection filter narrows down the results without compromising access rules.

**Authorization precondition:** before saving a question or retrieving evidence, FastAPI must verify that the conversation and any selected collection belong to the signed-in user. Another user's conversation or collection returns `404`, including for admins. The SQL examples below assume these checks have passed; accepting a supplied collection ID or relying on foreign keys does not establish ownership.

Define the same access relation for document reads, both retrieval branches, suggestions, and saved answers. Bind the local user ID, Admin flag, and recognized group IDs on the server from verified identity. Use an empty text array for a user with no verified groups.

```sql
WITH accessible_document_ids AS (
    SELECT a.id, a.visibility
    FROM document_access a
    WHERE CAST(:is_admin AS boolean)
       OR a.owner_id = :current_user_id
       OR a.visibility = 'shared'
       OR EXISTS (SELECT 1 FROM document_user_grants g
                  WHERE g.document_id = a.id AND g.user_id = :current_user_id)
       OR EXISTS (SELECT 1 FROM document_group_grants g
                  WHERE g.document_id = a.id AND g.group_id = ANY(CAST(:group_ids AS text[])))
)
SELECT d.id
FROM documents d
JOIN accessible_document_ids a ON a.id = d.id
WHERE d.status = 'ready'
  AND (CAST(:collection_id AS uuid) IS NULL OR EXISTS (
      SELECT 1 FROM collection_documents cd
      WHERE cd.collection_id = :collection_id AND cd.document_id = d.id
  ));
```

Both search branches use that join and scope before ranking. Vector search orders by cosine distance with HNSW iterative scan enabled. Keyword search filters by `chunks.tsv @@ websearch_to_tsquery('english', :question)` and ranks by `ts_rank_cd`. The closest-document query below uses the same CTE.

For saved answers, use the access relation without live-document or readiness filters. Hide an answer if any `message_sources.document_id` has no matching access record in the relation. This preserves the permission check after live document deletion.

### Citations

The LLM returns chunk IDs. The backend keeps only IDs that were retrieved for this question, then builds each `citations` row from that chunk's metadata. Nothing is parsed from model text.

When reading a citation, `available` is `chunk_id IS NOT NULL`. If it's available, `document_id`, `kind`, `bbox`, and the rest come from the chunk and its document.

### Not-covered response

When evidence is below `MIN_RELEVANCE_SCORE` or the model replies `NOT_COVERED`, the answer is saved with `evidence_status = 'not_covered'` and `closest_document_ids`. Select and return closest documents using the same readiness, access, and optional collection filters as evidence retrieval; do not widen the search to other collections when evidence is missing.

```sql
SELECT d.id, d.filename, d.summary, a.visibility
FROM documents d
JOIN accessible_document_ids a ON a.id = d.id
WHERE d.id = ANY(:closest_document_ids)
  AND d.status = 'ready'
  AND (CAST(:collection_id AS uuid) IS NULL OR d.id IN (
      SELECT cd.document_id FROM collection_documents cd WHERE cd.collection_id = :collection_id
  ));
```

### Deleting

| Action | What happens |
| :---- | :---- |
| **Delete a document** | Database cascades remove its `pages`, `chunks`, and `collection_documents` links; `citations.chunk_id` becomes null. The application removes the PDF and derived files through `storage/`. Authorized messages remain visible. Citations show unavailable. Retain the access record and grants while saved answers depend on them |
| **Delete a collection** | Its `collection_documents` links are deleted. `conversations.collection_id` sets to `NULL`. Documents and chat history remain intact |
| **Delete a conversation** | Its `messages`, `message_sources`, and `citations` are removed. Collections and documents are untouched |
| **Delete during processing** | Planned application/worker behavior: cancel queued or running work, detect cancellation or a missing document, and coordinate file cleanup so processing cannot recreate deleted data. Foreign keys alone do not stop a worker or filesystem writes |
| **Retry a failed job** | FastAPI verifies the token, document retry permission, and `failed` status (`409` otherwise) before queueing reprocessing (`202`). The worker deletes the document's `pages` (which cascades to `chunks`), then rebuilds them |

These are target requirements; cancellation and file cleanup are not implemented yet. The `jobs/` worker must check cancellation or a missing document before processing stages and before publishing results. The application and worker must coordinate deletion with in-flight writes and clean up partial or late-created files; a single existence check cannot prevent a delete/write race. `storage/` removes the original PDF and derived images on deletion, and removes stale derived files before retrying while retaining the original PDF. Database cascades only manage related rows: a write may fail a foreign key, while an update of a deleted document may simply affect zero rows. Neither outcome cancels the job or removes files. The coordination mechanism and its concurrency tests belong to the ingestion/deletion implementation, beyond the backend skeleton.

## 5. Full schema

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE users (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    idp_subject    text NOT NULL UNIQUE,
    email          text NOT NULL,
    display_name   text NOT NULL,
    role           text CHECK (role IN ('employee', 'editor', 'admin')),
    last_login_at  timestamptz,
    created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE document_access (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id    uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    visibility  text NOT NULL CHECK (visibility IN ('shared', 'private'))
);

CREATE TABLE document_user_grants (
    document_id uuid NOT NULL REFERENCES document_access (id) ON DELETE CASCADE,
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    PRIMARY KEY (document_id, user_id)
);

CREATE TABLE document_group_grants (
    document_id uuid NOT NULL REFERENCES document_access (id) ON DELETE CASCADE,
    group_id    text NOT NULL,
    PRIMARY KEY (document_id, group_id)
);

CREATE TABLE documents (
    id            uuid PRIMARY KEY REFERENCES document_access (id) ON DELETE RESTRICT,
    filename      text NOT NULL,
    storage_path  text NOT NULL UNIQUE,
    page_count    integer CHECK (page_count > 0),
    summary       text,
    status        text NOT NULL DEFAULT 'uploaded'
                  CHECK (status IN ('uploaded', 'processing', 'ready', 'failed')),
    stage         text CHECK (stage IN ('parsing', 'ocr', 'figures', 'embedding', 'summary')),
    progress      smallint CHECK (progress BETWEEN 0 AND 100),
    error         text,
    uploaded_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ready_documents_are_complete
        CHECK (status <> 'ready' OR (page_count IS NOT NULL AND summary IS NOT NULL))
);

CREATE TABLE pages (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id     uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    page_number     integer NOT NULL CHECK (page_number >= 1),
    is_scanned      boolean NOT NULL DEFAULT false,
    image_path      text,
    ocr_confidence  real CHECK (ocr_confidence BETWEEN 0 AND 1),
    UNIQUE (document_id, page_number)
);

CREATE TABLE chunks (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id  uuid NOT NULL,
    page_number  integer NOT NULL,
    kind         text NOT NULL CHECK (kind IN ('text', 'table', 'figure')),
    content      text NOT NULL,
    embedding    vector(1024) NOT NULL,
    tsv          tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
    image_path   text,
    bbox_x0      real,
    bbox_y0      real,
    bbox_x1      real,
    bbox_y1      real,
    FOREIGN KEY (document_id, page_number)
        REFERENCES pages (document_id, page_number) ON DELETE CASCADE,
    CONSTRAINT bbox_is_complete_and_valid CHECK (
        num_nonnulls(bbox_x0, bbox_y0, bbox_x1, bbox_y1) = 0
        OR (num_nonnulls(bbox_x0, bbox_y0, bbox_x1, bbox_y1) = 4
            AND 0 <= bbox_x0 AND bbox_x0 < bbox_x1 AND bbox_x1 <= 1
            AND 0 <= bbox_y0 AND bbox_y0 < bbox_y1 AND bbox_y1 <= 1)
    )
);

CREATE TABLE collections (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id    uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    name        varchar(60) NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (owner_id, name)
);

CREATE TABLE collection_documents (
    collection_id  uuid NOT NULL REFERENCES collections (id) ON DELETE CASCADE,
    document_id    uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    PRIMARY KEY (collection_id, document_id)
);

CREATE TABLE conversations (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    collection_id  uuid REFERENCES collections (id) ON DELETE SET NULL,
    title          varchar(60),
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE messages (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id       uuid NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
    role                  text NOT NULL CHECK (role IN ('user', 'assistant')),
    content               text NOT NULL,
    evidence_status       text CHECK (evidence_status IN ('grounded', 'not_covered')),
    closest_document_ids  uuid[] NOT NULL DEFAULT '{}',
    created_at            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT evidence_status_matches_role CHECK (
        (role = 'user' AND evidence_status IS NULL)
        OR (role = 'assistant' AND evidence_status IS NOT NULL)
    )
);

CREATE TABLE message_sources (
    message_id  uuid NOT NULL REFERENCES messages (id) ON DELETE CASCADE,
    document_id uuid NOT NULL REFERENCES document_access (id) ON DELETE RESTRICT,
    PRIMARY KEY (message_id, document_id)
);

CREATE TABLE citations (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id     uuid NOT NULL REFERENCES messages (id) ON DELETE CASCADE,
    chunk_id       uuid REFERENCES chunks (id) ON DELETE SET NULL,
    position       smallint NOT NULL CHECK (position >= 1),
    document_name  text NOT NULL,
    page_number    integer NOT NULL CHECK (page_number >= 1),
    UNIQUE (message_id, position)
);

-- Lists and lookups
CREATE INDEX document_access_owner_idx ON document_access (owner_id);
CREATE INDEX message_sources_document_idx ON message_sources (document_id);
CREATE INDEX documents_uploaded_idx ON documents (uploaded_at DESC);
CREATE INDEX collections_owner_idx ON collections (owner_id);
CREATE INDEX collection_documents_doc_idx ON collection_documents (document_id);
CREATE INDEX conversations_user_idx ON conversations (user_id, updated_at DESC);
CREATE INDEX conversations_collection_idx ON conversations (collection_id);
CREATE INDEX messages_conversation_idx ON messages (conversation_id, created_at);
CREATE INDEX users_last_login_idx ON users (last_login_at DESC NULLS LAST);

-- Search
CREATE INDEX chunks_embedding_idx ON chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX chunks_tsv_idx ON chunks USING gin (tsv);

-- Keeps deletion fast
CREATE INDEX chunks_page_idx ON chunks (document_id, page_number);
CREATE INDEX citations_chunk_idx ON citations (chunk_id);
```

## 6. Build order

Because collections are agreed from the start, there is no need to retrofit them later through a disruptive migration:

| Migration | Milestone | Tables | Enables |
| :---- | :---- | :---- | :---- |
| 1 | M2 | `vector` extension, `users`, `document_access`, `document_user_grants`, `document_group_grants`, `documents`, `pages`, `collections`, `collection_documents` | Sign-in records, upload, status, page metadata, organizing documents into HR, Financial, etc. |
| 2 | M3 | `chunks`, `conversations`, `messages`, `message_sources`, `citations` | Vector/hybrid search, chat scoped to collections, saved answers, citations |

## 7. Differences from previous draft

| Item | Status |
| :---- | :---- |
| `collections`, `collection_documents`, `conversations.collection_id` | **Included.** Enables clean document segregation (HR, Finance) and scoped retrieval |
| Chunks referencing `pages` with two columns | Included to ensure citation page consistency |
| `chunks.bbox` split into four columns | Included with validation checks |
| Khmer keyword search | Not included yet. Phase 2 needs a dictionary/segmenter change ([TECH_STACK.md](../TECH_STACK.md) §7) |

## 8. Required tests

- **Access & Scope Filter:** vector and keyword search apply the same readiness, audience, and collection restrictions. Cover direct grants, group grants, Admin access, and denial without a grant.
- **Iterative Search Scan:** a user with a few authorized documents in a collection among many others still gets full `top_k_retrieve` hits.
- **Collection Deletion:** deleting a collection deletes links in `collection_documents` and sets `conversations.collection_id` to NULL, keeping documents and chats intact.
- **Document Deletion:** deleting a document cleans up `collection_documents`, `pages`, and `chunks`.
- **Citations:** citation to a non-retrieved chunk is dropped; authorized answers can remain visible after document deletion with unavailable citations. Revocation hides affected answers, including those using uncited or inherited evidence.
