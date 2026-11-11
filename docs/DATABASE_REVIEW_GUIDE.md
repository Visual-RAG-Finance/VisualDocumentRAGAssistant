# Database Design Review & Defense Guide (Group 24)

**Project:** Finance Visual Document RAG Assistant  
**Milestone:** M2 (Database Specification & Initial Schema)  
**Task Coverage:** SCRUM-69, SCRUM-70, SCRUM-71, SCRUM-72, SCRUM-73  
**Audience:** Group 24 Capstone Team (Thang Saoly, Tiek Chhunhour, Yeat David, Seu PuthPissoth, Taing Sothyvan, Hem Eamsocheat) and Capstone I/II Evaluation Committee.

---

## 1. Executive Summary & SCRUM Task Mapping

This document provides the team review walkthrough, rationale defense, and technical justification for the database architecture defined in [`docs/diagrams/DATABASE.md`](diagrams/DATABASE.md).

| Jira Subtask | Deliverable Produced | Document Section |
| :--- | :--- | :--- |
| **SCRUM-69: Draw ERD** | Complete 9-table Mermaid ERD, cardinalities, composite keys, and visual collection scoping flowchart | [`DATABASE.md §1`](diagrams/DATABASE.md#1-overview) |
| **SCRUM-70: Define database structure** | Full PostgreSQL 17 + `pgvector` table definitions, constraints, B-Tree/GIN/HNSW indexes, generated columns | [`DATABASE.md §2 & §5`](diagrams/DATABASE.md#2-tables) |
| **SCRUM-71: Design visibility/owner columns** | Multi-tenant ownership, shared vs. private visibility, SQL access filter rules, iterative scan config, admin security boundaries | [`DATABASE.md §4`](diagrams/DATABASE.md#access-control--collection-scoping) |
| **SCRUM-72: Design deletion cascade rules** | Cascade and restrict matrix across users, documents, collections, conversations, and citations; worker retry semantics | [`DATABASE.md §4`](diagrams/DATABASE.md#deleting) |
| **SCRUM-73: Team review** | Defense rationale, trade-off comparisons, Capstone defense Q&A, and review sign-off checklist | **This Document** |

---

## 2. Plain-Language Defense Rationale (For Capstone Defense)

Use these explanations when defending design choices during Capstone I and Capstone II presentations:

### 1. Why PostgreSQL 17 + pgvector instead of a separate Vector Database (Milvus/Qdrant/Chroma)?
* **Defense:** "Adding a separate vector database introduces distributed transactions, two systems to back up and secure, network latency between metadata and vector stores, and synchronization lag. With PostgreSQL 17 + `pgvector`, our relational document metadata, user access controls, full-text search, and vector embeddings reside in **one single ACID database**. A single SQL query handles hybrid search and strict access filtering atomically."

### 2. Why HNSW with relaxed-order iterative scan (`hnsw.iterative_scan = relaxed_order`)?
* **Defense:** "Traditional approximate nearest neighbor (ANN) indexes like IVFFlat or standard HNSW can suffer from 'index scan starvation' when combined with strict SQL `WHERE` clauses (such as filtering by a private user or specific collection). If the index only searches top global vectors and filters afterwards, it may return fewer results than `top_k_retrieve`. pgvector's **iterative scan** in PostgreSQL 17 dynamically explores additional index nodes until the requested number of accessible items is satisfied."

### 3. Why UUIDv4 primary keys instead of auto-incrementing integers?
* **Defense:** "Sequential integers leak business intelligence (e.g., total document count, total user count) and are vulnerable to enumeration attacks in REST APIs. UUIDv4 values are opaque, globally unique, generated client-side or server-side without round-trips, and prevent ID collision across environments."

### 4. Why `text` with `CHECK` constraints instead of PostgreSQL `CREATE TYPE ... AS ENUM`?
* **Defense:** "PostgreSQL native `ENUM` types are difficult to alter inside Alembic migrations (e.g. dropping or renaming enum values requires table locks and non-transactional DDL). Using standard `text` with `CHECK` constraints provides strict data integrity while allowing instant, safe alterations in Alembic migrations."

### 5. Why four separate float columns for Bounding Boxes (`bbox_x0`, `bbox_y0`, `bbox_x1`, `bbox_y1`) instead of a single JSON column?
* **Defense:** "JSON/JSONB columns allow malformed shapes (e.g. missing keys, non-numeric values, coordinates outside `[0, 1]`) without database-level rejection. Four explicit `real` columns allow PostgreSQL to enforce complete, normalized coordinates at insertion time (`0 <= x0 < x1 <= 1` and `0 <= y0 < y1 <= 1`)."

### 6. Why do `chunks` reference `pages` with a composite foreign key `(document_id, page_number)`?
* **Defense:** "A chunk must never reference a page that does not exist in that specific document. A composite foreign key directly references `pages(document_id, page_number)`, preventing orphaned chunks and guaranteeing that citation page numbers are strictly valid."

### 7. Why copy `document_name` and `page_number` onto `citations` instead of relying solely on joins?
* **Defense:** "According to [PLAN.md](PLAN.md), past conversation history must remain readable even if an editor or owner deletes the underlying PDF. When a document is deleted, `citations.chunk_id` is set to `NULL` (marking the source chunk unavailable), but `document_name` and `page_number` remain intact on the citation record so the user can still see which file originally answered their question."

### 8. Why `ON DELETE RESTRICT` on `users`?
* **Defense:** "Identity is owned by Keycloak. Our local `users` table is a synchronized identity cache. Because there is no user-deletion feature in the prototype, cascading user deletes could accidentally wipe company-wide shared documents or chat logs. `RESTRICT` prevents accidental data loss."

### 9. Why are Collections implemented via a Many-to-Many join table with `NULL` scope default?
* **Defense:** "A financial PDF (e.g. '2024 Audit') should be processed, OCR'd, and embedded exactly once. Collections act as lightweight search lenses (e.g., HR, Finance) without duplicating large embeddings. If `conversations.collection_id` is `NULL`, search spans 'All Accessible Documents', preserving the default enterprise workflow."

---

## 3. Architecture Trade-Offs & Alternatives Evaluated

| Component | Chosen Solution | Alternative Considered | Why Alternative Was Rejected |
| :--- | :--- | :--- | :--- |
| **Vector Search** | `pgvector` HNSW index | `IVFFlat` index | `IVFFlat` requires pre-training on clusters and degrades recall when document count changes dynamically; HNSW provides higher recall and supports iterative scan. |
| **Access Control** | SQL `WHERE` clause join | LLM prompt instruction / Python post-filtering | Prompt instruction is vulnerable to jailbreaks; Python post-filtering wastes retrieval bandwidth and allows unauthorized chunks to enter memory. |
| **Hybrid Search** | PostgreSQL generated `tsvector` + GIN | Elasticsearch / Meilisearch | Avoids running a 3rd cluster service; PostgreSQL full-text search is tightly coupled with relational access filters. |
| **Frameworks** | Native SQLAlchemy + direct libraries | LangChain / LlamaIndex | [AGENTS.md §3](AGENTS.md) explicitly prohibits LangChain/LlamaIndex in the core pipeline to maintain predictable SQL queries and full team explainability. |

---

## 4. Multi-Tenant Security & Access Invariants

All team members must understand these 3 non-negotiable security invariants:

1. **SQL Access Boundary:**
   ```sql
   WHERE d.status = 'ready'
     AND (d.visibility = 'shared' OR d.owner_id = :current_user_id)
     AND (:collection_id::uuid IS NULL OR d.id IN (
         SELECT cd.document_id FROM collection_documents cd WHERE cd.collection_id = :collection_id
     ))
   ```
2. **Admin Isolation:**
   - An administrator role has permission to view ingestion status, errors, and owners for system monitoring.
   - **An administrator CANNOT retrieve, read chunks from, or chat with another user's private document.** The SQL access check applies equally to admins.
3. **Not-Covered Scoping:**
   - When evidence score is below `MIN_RELEVANCE_SCORE`, the closest document suggestions must strictly follow the user's current collection and access filter. Suggestions never leak private documents or documents outside the selected collection.

---

## 5. Deletion & Lifecycle Matrix

| Entity Being Deleted | Cascaded Children | Protected / Retained Records | System State After Deletion |
| :--- | :--- | :--- | :--- |
| **User** | None | Deletion blocked by `ON DELETE RESTRICT` if user owns documents, collections, or conversations. | Protects corporate records from silent loss. |
| **Document** | `pages`, `chunks`, `collection_documents` deleted via `CASCADE`. | `citations.chunk_id` is set to `NULL` via `SET NULL`. Message content preserved. | Citation shows badge "Source document removed". |
| **Collection** | `collection_documents` join records deleted. | Documents remain intact. `conversations.collection_id` set to `NULL`. | Past chats revert cleanly to "All Documents" scope. |
| **Conversation** | `messages`, `citations` deleted via `CASCADE`. | Source documents and collections remain completely untouched. | Clean cleanup of private chat history. |
| **Processing Job Failure** | If reprocessed, existing `pages` and `chunks` are removed before re-ingestion. | Document record kept with `status = 'failed'` and safe `error` message. | Safe for admin review and worker retry. |

---

## 6. Capstone Defense Q&A Preparation

**Q1: What happens if a user submits a prompt trying to see private documents (Prompt Injection)?**  
*Answer:* Prompt injection cannot leak unauthorized documents because retrieval is governed entirely by PostgreSQL parameterized SQL filters before the LLM ever receives any text. Chunks from unshared documents of other users are never retrieved from the database.

**Q2: How does the database handle Khmer text in Phase 2?**  
*Answer:* Our schema stores text as UTF-8 in `chunks.content`. Vector search with BGE-M3 natively supports Khmer. For full-text search, Phase 2 will introduce a custom Khmer dictionary/segmenter configuration for the generated `tsv` column without requiring table structural redesign.

**Q3: How do we prevent vector search degradation as data grows?**  
*Answer:* We use HNSW (Hierarchical Navigable Small World) index with `vector_cosine_ops`, tuned with `m=16`, `ef_construction=64`, and runtime `ef_search=100`. Furthermore, `hnsw.iterative_scan = relaxed_order` ensures high recall even with restrictive SQL filters.

---

## 7. Team Review Sign-Off Checklist (Group 24)

Before opening PRs for Milestone 2 backend tasks, each member confirms review of the database design:

- [ ] **Mr. Thang Saoly:** Verified ERD cardinalities and relationship links match frontend expectations.
- [ ] **Mr. Tiek Chhunhour:** Verified SQL access filter and collection scoping queries for hybrid retrieval pipeline.
- [ ] **Mr. Yeat David:** Verified bounding box precision (`real` normalized coordinates) and chunk kind categorization (`text`, `table`, `figure`).
- [ ] **Mr. Seu PuthPissoth:** Verified citation preservation semantics (`document_name` retained, `chunk_id` set to null on document deletion).
- [ ] **Mr. Taing Sothyvan:** Verified indexing strategy (HNSW for embeddings, GIN for full-text search, B-Tree for foreign keys).
- [ ] **Mr. Hem Eamsocheat:** Verified Keycloak OIDC subject link (`idp_subject`) and absence of passwords in application storage.

