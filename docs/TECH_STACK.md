# Group 24 — Finalized Tech Stack (Phase 1: English First)

**Project:** Finance Visual Document RAG Assistant
**Status:** Proposed final stack for team sign-off
**Date:** 30 October 2026
**Deployment model:** **On-premise, one installation per company.** The system runs on a server inside the company's network and is used by that company's employees through a browser. Company documents, questions, and answers never leave the company.
**Scope of this phase:** English annual reports and financial statements (digital and scanned), English questions, and English answers. Prototype 1 must find figures, explain evidence, compare figures or periods, and calculate from cited values without giving financial advice or forecasts. Prototype 2 adds Khmer. By 31 March 2027, the final system must also answer English questions about Khmer PDFs and Khmer questions about English PDFs in the question's language. The stack is chosen to support that goal without replacing core components; cross-language retrieval and answer quality still need testing.

Architecture, server sizing, local model choices, and the LangChain decision are covered in [LOCAL_RAG_ARCHITECTURE.md](LOCAL_RAG_ARCHITECTURE.md).

---

## 1. The Stack at a Glance

| Layer | Final choice | Why this one |
| :---- | :---- | :---- |
| Language | **Python 3.12** (recommended — team to confirm) | Supported by Docling, PyTorch, Sentence Transformers, FastAPI. Avoid 3.13+ until every ML dependency ships wheels for it. |
| Python tooling | **uv** (env + lockfile), **Ruff** (lint/format) | One command to reproduce the same environment on every machine. |
| Backend API | **FastAPI + Pydantic v2 + Uvicorn** | Typed request/response models, auto-generated API docs, async-friendly. |
| ORM / migrations | **SQLAlchemy 2 + Alembic** (+ `pgvector` Python package) | Python standard; real `Vector` column type and distance operators for pgvector. |
| Identity provider (SSO) | **Keycloak** (OpenID Connect), self-hosted in Docker | Runs inside the company network. Stands in for the company directory in the prototype; in a real company it connects to their Active Directory / LDAP, or our app points straight at their OIDC provider (e.g. Microsoft Entra ID). |
| Frontend sign-in | **react-oidc-context** (oidc-client-ts), Authorization Code + PKCE | Standard browser login flow; redirects to Keycloak, no passwords pass through our app. |
| Backend token check | **PyJWT** with `PyJWKClient` (verifies Keycloak's signing keys) | Validates issuer, audience, expiry; reads roles from the token. |
| Roles | **admin, editor, employee** (Keycloak realm roles) | Editors upload and manage owned documents. Admins manage all documents and assign roles. Normal Users ask questions using authorized documents. |
| Background jobs | **RQ + Redis** (separate worker process) | Editors and Admins can upload concurrently; ingestion must not block or crash the API. |
| PDF parsing & layout | **Docling** | Reading order, headings, tables, and picture regions with page numbers and bounding boxes. |
| PDF rendering & checks | **PyMuPDF** | Page count, text-layer check (scanned-page detection), page → PNG rendering, figure cropping. |
| OCR | **Tesseract (`eng`)**, called through Docling's Tesseract OCR option | Mature, CPU-only, and has Khmer (`khm`) language data for Phase 2. |
| Embeddings | **BGE-M3** via Sentence Transformers (1024-dim dense) | Strong English retrieval *and* multilingual — Khmer can be added later without re-embedding. |
| Reranker | **bge-reranker-v2-m3** (add in late M3) | Cheap accuracy boost on the top 20 candidates; also multilingual. |
| Keyword search | **PostgreSQL full-text search (`english` config)** | Hybrid search catches exact terms (names, numbers, codes) that embeddings miss. |
| Database + vectors | **PostgreSQL 17 + pgvector (HNSW index)** | One database for users, documents, chunks, vectors, conversations, and access rules. |
| File storage | **Server disk** (`storage/` volume) behind a small storage interface | Files stay on the company's server. Can be pointed at the company's NAS or an on-prem S3-compatible store (e.g. MinIO) later. |
| Model serving | **Ollama** (prototype), called through its **OpenAI-compatible API**; **vLLM** as the upgrade path for larger companies | Ollama is simple and handles a few users at once; vLLM serves many concurrent users far more efficiently on a Linux GPU server. Same client code for both. |
| Answer LLM | **Qwen3 8B** on the company server; **Qwen3 4B** on small GPUs / dev laptops | Good instruction-following and evidence-only answering. Sizes per hardware in LOCAL_RAG_ARCHITECTURE.md §4. |
| VLM (visual QA) | **Qwen2.5-VL 7B** on the server; **Qwen2.5-VL 3B** on small GPUs; evaluate **Qwen3-VL** as one model for both roles | Reads charts, tables, and diagrams from cropped page images. |
| RAG framework | **None — direct libraries** (no LangChain) | The pipeline is small; custom page citations, access filtering, and visual routing are easier to keep explicit and testable. Full comparison in [LOCAL_RAG_ARCHITECTURE.md §5](LOCAL_RAG_ARCHITECTURE.md#5-langchain-or-build-it-ourselves). |
| Frontend | **React + TypeScript + Vite** | As in the guide. |
| UI styling | **Tailwind CSS + shadcn/ui** | Accessible prebuilt components (dialogs, toasts, forms) without a heavy UI framework. |
| Frontend data / routing | **TanStack Query + React Router** | Handles loading/error states and polling of processing status. |
| Document viewer | **Rendered page images (backend-owner selection; frontend review pending)** | Reuse the page-image endpoint for the source panel and document viewer, with metadata-based highlights. No selectable PDF text; no react-pdf dependency required for Prototype 1. |
| Answer delivery | **Server-Sent Events (SSE)** | Sends `start` and keep-alive pings while waiting; answer text is released only after full validation and persistence. No live display of unvalidated model output. |
| Reverse proxy / HTTPS | **Caddy** | Serves the frontend, proxies the API, and provides HTTPS on the company network (internal certificate). |
| Packaging & deployment | **Docker Compose** (Linux server with NVIDIA Container Toolkit) | One command installs the whole system on a company server. |
| Testing | **pytest + httpx** (backend), **Vitest** (frontend) | Unit + API tests, including access-control tests (users without a grant cannot retrieve restricted documents). |
| Evaluation | **Custom scripts in `evaluation/`** + manually checked Finance question set | Recall@5, answer correctness, citation accuracy, numerical accuracy including calculations, and latency; later test same-language and cross-language questions. |
| Version control | **Git + GitHub** (issues, branches, pull requests) | As in the guide. |

---

## 2. Pipeline Using This Stack

### 2.1 Ingestion (runs once per uploaded PDF, in the worker)

```mermaid
flowchart LR
    A[Upload PDF<br/>FastAPI · Editor or Admin] --> B[Save file<br/>server storage]
    B --> Q[Redis queue]
    Q --> W[RQ worker]
    W --> C[PyMuPDF<br/>page count + text-layer check]
    C -->|digital page| D[Docling<br/>layout, text, tables, figures]
    C -->|scanned page| E[Docling + Tesseract eng<br/>OCR]
    E --> D
    D --> F[Chunker<br/>by section, ~500 tokens, 15% overlap]
    D --> G[Figures & tables<br/>crop with PyMuPDF → PNG]
    G --> H[VLM<br/>short description per figure]
    D --> SM[LLM<br/>one-paragraph document summary]
    SM --> J
    F --> I[BGE-M3 embeddings]
    H --> I
    I --> J[(PostgreSQL + pgvector<br/>chunks, vectors, page refs, visibility)]
    C --> K[Render each page → PNG<br/>for viewer + visual QA]
    K --> J
```

Key rules:

- Only **Editors and Admins** can upload company PDFs. The uploader owns the document. Owning Editors and Admins choose company-wide or restricted audiences, including named users or verified groups.
- Every chunk, figure, and page image carries **document ID + page number + bounding box** from the moment it is created. Citations are built from this metadata, never from text the model generates.
- A page is treated as **scanned** when PyMuPDF finds little or no text layer; only those pages go through OCR.
- Each figure/table gets a short VLM-written description at ingest time. That description is embedded like normal text, so a question like "what does the revenue chart show?" can find the figure through ordinary search.

### 2.2 Question answering

```mermaid
flowchart LR
    Q[Employee question] --> P[SQL scope filter<br/>ready + authorized<br/>selected collection, if any]
    P --> R[Hybrid search<br/>pgvector + Postgres FTS<br/>merged with RRF]
    R --> S[Reranker<br/>top 20 → top 5]
    S --> T{Any hit is a<br/>figure / table / scanned page?}
    T -->|no| U[Answer LLM<br/>evidence only<br/>buffer complete output]
    T -->|yes| V[VLM<br/>cropped image + question]
    V --> U
    U --> W[Citation check<br/>each citation must map to a retrieved chunk]
    W --> X[Save validated answer<br/>then deliver text + citations via SSE]
    S -->|best score below threshold| Y[Not-covered response<br/>no generated answer<br/>+ closest documents in the same scope]
    U -->|model replies NOT_COVERED| Y
    W -->|no valid citations| Y
```

Key rules:

- Before saving the question or retrieving evidence, FastAPI verifies ownership of the conversation and any selected collection. Retrieval searches **ready documents allowed by the signed-in user's document permissions, restricted to the selected collection if any**. Both vector and keyword searches enforce all these filters in SQL, never in the prompt. Closest-document suggestions use the same scope.
- The LLM cites evidence by **chunk ID**; the backend turns chunk IDs into document name + page. Any citation that does not match a retrieved chunk is dropped.
- Buffer the complete answer and finish citation validation before exposing text. Persist the validated answer or not-covered message before delivery. SSE confirms the saved question and sends keep-alive pings during the wait; it does not show raw model generation. A rejected answer produces not-covered without any answer tokens.
- **Strict grounding — ungrounded answers are blocked** (per PLAN.md). Two checks:
  1. **Before generation:** if the best reranker score is below a threshold (`MIN_RELEVANCE_SCORE`, tuned on the evaluation set), the LLM is not called for an answer.
  2. **During generation:** the prompt tells the model to reply only `NOT_COVERED` when the evidence does not answer the question. The backend detects this and also blocks.
- In both cases the user gets a **not-covered response**: a fixed message that the documents they can access don't cover the question, plus the 3 closest documents with their stored one-paragraph summaries ("what this document focuses on"). No general-knowledge answer, no citations.
- Unanswerable questions are part of the evaluation set, so the threshold can be tuned: too high blocks good answers, too low lets guesses through.
- The VLM is called only when a selected hit needs visual reading — never on every page.

---

## 3. Sign-in and Roles (SSO)

```mermaid
sequenceDiagram
    actor E as Employee
    participant F as React app
    participant K as Keycloak (company SSO)
    participant A as FastAPI

    E->>F: Open app
    F->>K: Redirect to sign-in (Auth Code + PKCE)
    K-->>F: Access token (JWT: sub, email, roles)
    F->>A: API call with Bearer token
    A->>K: Fetch signing keys (cached)
    A->>A: Verify token, read roles
    A->>A: Create/update local user row on first sign-in
    A-->>F: Data for this user only
```

| Role | Can do |
| :---- | :---- |
| **employee** (Normal User) | Chat, read/search authorized documents, manage own conversations |
| **editor** | Normal User rights plus upload and manage audience, retry, and deletion for owned documents |
| **admin** | Read, search, and manage all documents, upload, and assign Editor roles through Keycloak |

- Our database stores **no passwords**. Keycloak (or the company's real directory behind it) owns accounts, password policy, and MFA.
- Disabling an employee in the company directory blocks them from our app at the next token refresh.
- For a real company: Keycloak can **federate their Active Directory/LDAP**, or our app can point straight at their own OIDC provider (Microsoft Entra ID, Google Workspace, Okta) by changing `OIDC_ISSUER_URL`.

---

## 4. Core Data Model (PostgreSQL)

| Table | Key fields |
| :---- | :---- |
| `users` | id, idp_subject (Keycloak `sub`, unique), email, display_name, role, last_login_at |
| `documents` | id linked to `document_access`, filename, storage_path, page_count, **summary** (one paragraph, generated at ingest, used in not-covered responses), status (`uploaded` / `processing` / `ready` / `failed`), stage, progress, error |
| `document_access`, `document_user_grants`, `document_group_grants` | Uploader, company-wide or restricted visibility, named user IDs and configured Keycloak group IDs |
| `message_sources` | Source document IDs supplied to the model, including inherited evidence, for saved-answer access checks |
| `pages` | id, document_id, page_number, is_scanned, image_path, ocr_confidence |
| `chunks` | id, document_id, page_number, bbox, kind (`text` / `table` / `figure`), content, embedding `vector(1024)`, tsv `tsvector`, image_path |
| `conversations` | id, user_id, title, created_at |
| `messages` | id, conversation_id, role, content, evidence_status (`grounded` / `not_covered`) |
| `citations` | id, message_id, chunk_id (nullable), document_name, page_number |
| `collections` | id, owner_id, name, created_at, updated_at |
| `collection_documents` | collection_id, document_id |

Collections and `conversations.collection_id` are included directly in the initial schema from day one (see [COLLECTIONS_PLAN.md](COLLECTIONS_PLAN.md) and detailed schema in [DATABASE.md](diagrams/DATABASE.md)), scoping retrieval without requiring a separate migration later.

```mermaid
erDiagram
    users ||--o{ documents : owns
    users ||--o{ collections : owns
    users ||--o{ conversations : has
    collections ||--o{ collection_documents : contains
    documents ||--o{ collection_documents : categorized_in
    collections |o--o{ conversations : "scopes (optional)"
    documents ||--o{ pages : contains
    pages ||--o{ chunks : contains
    conversations ||--o{ messages : contains
    messages ||--o{ citations : cites
    chunks |o--o{ citations : "source, NULL once deleted"
```

Both retrieval branches enforce the same [SQL audience and collection scope](diagrams/DATABASE.md#access-control--collection-scoping). Recheck source access for saved answers before showing them or supplying them as model context.

Deleting a document cascades to its dependent database rows (`pages`, `chunks`, and `collection_documents`). The application separately removes the PDF and derived files through `storage/`; database cascades cannot remove files or cancel worker jobs. During processing, application/worker cancellation checks and coordinated cleanup must prevent late writes from recreating deleted data (planned behavior; see [DATABASE.md — Deleting](diagrams/DATABASE.md#deleting)). `citations.chunk_id` is set to NULL. Keep the document access record while answers depend on it. Authorized saved answers can remain visible with unavailable citations. If a user loses access to any source supplied to an answer, hide that answer and exclude it from future model context.

---

## 5. Deployment

### 5.1 Company server (target)

```
Company network (no internet required after installation)
└── Linux GPU server — docker compose up
    ├── caddy        HTTPS, serves React build, proxies /api
    ├── backend      FastAPI
    ├── worker       RQ ingestion worker (Docling, OCR, embeddings)
    ├── redis        job queue
    ├── postgres     PostgreSQL 17 + pgvector
    ├── keycloak     SSO (or the company's own OIDC provider)
    └── ollama       LLM + VLM on the GPU (vLLM for larger companies)
Employees → https://rag.company.local in their browser
```

Server sizing by company size is in [LOCAL_RAG_ARCHITECTURE.md §4](LOCAL_RAG_ARCHITECTURE.md#4-hardware-considerations).

### 5.2 Development and capstone demo

- **Development:** each member runs PostgreSQL, Redis, and Keycloak in Docker Compose; backend, worker, frontend, and Ollama run natively (so Ollama can use the laptop GPU on Windows).
- **Demo:** the strongest team laptop acts as the **company server**; other laptops join the same Wi-Fi and sign in as different employees (admin, editor, employee) to show company-wide and restricted audiences and concurrent use.

---

## 6. Why We Did *Not* Choose These

| Option | Reason left out |
| :---- | :---- |
| Clerk / Auth0 / Firebase Auth | Cloud-hosted sign-in: every login leaves the company network and employee accounts live with a third party. Conflicts with on-premise deployment. |
| Our own email + password accounts | Companies already have employee directories; separate passwords mean extra accounts to manage and no central disable/MFA. Replaced by SSO. |
| Prisma | Mainly a Node.js/TypeScript ORM; the Python client is a community project with stalled maintenance, needs Node.js installed, and doesn't support the pgvector type natively. |
| LangChain / LlamaIndex | Adds abstraction over a small pipeline; custom citations, access filtering, and visual routing would fight the framework. Revisit only if it clearly saves time. |
| Separate vector DB (Chroma, Qdrant, Milvus) | pgvector keeps vectors next to users/documents, so access control and cascading deletes are one SQL query. |
| ColPali / ColQwen page-image retrieval | Heavy on GPU and storage. Kept as an **M4 stretch experiment** to compare against figure descriptions. |
| English-only embedding models (e.g. bge-base-en) | Slightly faster, but would force re-embedding all data when Khmer arrives. |
| EasyOCR / PaddleOCR | Need GPU for good speed; Tesseract is enough for English and already supports Khmer. Re-evaluate only if Khmer OCR results are poor. |
| Celery | More configuration than RQ for the same job here. |
| Kubernetes | One Docker Compose file is enough for a single company server. |
| Cloud LLM APIs | Would send company documents outside the network. Not used in the company deployment; allowed only for internal testing with public sample PDFs. |

---

## 7. Ready for Phase 2 (Khmer) — What Changes Later

| Area | Phase 2 change | Already prepared by |
| :---- | :---- | :---- |
| OCR | Add Tesseract `khm` language data; test on real Khmer scans | Tesseract chosen in Phase 1 |
| Embeddings | No change — BGE-M3 is multilingual | BGE-M3 chosen in Phase 1 |
| Keyword search | Postgres `english` FTS cannot split Khmer words (no spaces). Add Khmer word segmentation (e.g. khmer-nltk) or BGE-M3 sparse vectors | Hybrid search is isolated in one retrieval module |
| LLM / VLM | Test Khmer understanding and answering; swap model if weak | Model name is a config value |
| Evaluation | Add Khmer-only and cross-language question sets | Evaluation item already records question/evidence language |

Cross-language retrieval must work in both directions: an English question can use a Khmer PDF, and a Khmer question can use an English PDF. Answers use the question's language. Khmer interface translation and support for additional financial PDF types, such as invoices, are still undecided.

---

## 8. Project Structure

```
visual-rag-assistant/
├── backend/
│   ├── app/
│   │   ├── api/            # FastAPI routers: documents, chat, admin
│   │   ├── auth/           # OIDC token verification, roles, user provisioning
│   │   ├── document/       # PyMuPDF + Docling + Tesseract ingestion
│   │   ├── retrieval/      # embeddings, hybrid search, access filter, reranker
│   │   ├── vision/         # figure cropping, VLM calls
│   │   ├── generation/     # prompts, LLM client, citation check
│   │   ├── jobs/           # RQ tasks
│   │   ├── storage/        # file storage interface
│   │   ├── database/       # SQLAlchemy models, Alembic migrations
│   │   └── main.py
│   ├── tests/
│   └── pyproject.toml      # managed by uv
├── frontend/
│   └── src/ (components, pages, services, types, auth)
├── deploy/
│   ├── keycloak/           # realm export: roles, client, demo users
│   └── Caddyfile
├── evaluation/
│   ├── documents/
│   ├── questions.json
│   └── results/
├── docs/
├── docker-compose.yml      # dev: postgres, redis, keycloak
├── docker-compose.prod.yml # server: all services
├── .env.example
└── README.md
```

---

## 9. Configuration Defaults (`.env.example`)

```
DATABASE_URL=postgresql+psycopg://rag:rag@localhost:5432/rag
REDIS_URL=redis://localhost:6379/0
STORAGE_DIR=./storage

OIDC_ISSUER_URL=http://localhost:8080/realms/company
OIDC_CLIENT_ID=rag-assistant
OIDC_AUDIENCE=rag-assistant

LLM_BASE_URL=http://localhost:11434/v1
LLM_MODEL=qwen3:4b          # qwen3:8b on the company server / GPUs with >= 8 GB VRAM
VLM_MODEL=qwen2.5vl:3b      # qwen2.5vl:7b on the company server / GPUs with >= 8 GB VRAM
LLM_NUM_CTX=4096
EMBEDDING_MODEL=BAAI/bge-m3
EMBEDDING_DEVICE=cpu        # cuda on GPUs with >= 8 GB VRAM
RERANKER_MODEL=BAAI/bge-reranker-v2-m3
OCR_LANGS=eng
CHUNK_TOKENS=500
CHUNK_OVERLAP=0.15
TOP_K_RETRIEVE=20
TOP_K_FINAL=5
MIN_RELEVANCE_SCORE=0.3     # placeholder; tune on the evaluation set
```

Model names and the identity provider are config values, so swapping a model or connecting a real company directory needs no code changes.

---

## 10. Validation Before Locking (M1 / early M2)

The stack is final in **shape**; the specific models are confirmed by quick tests on the team's real hardware and sample PDFs:

- [ ] Docling + Tesseract on 5 digital and 5 scanned English PDFs — check reading order, tables, page numbers.
- [ ] BGE-M3 Recall@5 on 20–30 known-answer questions (with and without the reranker).
- [ ] Qwen3 8B vs 4B: speed and evidence-only answering on the same questions.
- [ ] Qwen2.5-VL 7B vs 3B (and Qwen3-VL): 10 chart/table questions with known answers.
- [ ] Keycloak sign-in end to end: three demo users (admin, editor, employee) with the correct access.
- [ ] Concurrency test: 3–5 users asking at the same time on the demo machine; record latency.
- [ ] Record machine specs, model tag, latency, and memory use in `docs/model-comparison.md`.
- [ ] Check current licenses: **PyMuPDF is AGPL-3.0** (fine for an academic prototype; matters if the system is ever sold or distributed to companies), Qwen models (Apache-2.0 for most sizes — confirm per model), BGE (MIT), Keycloak (Apache-2.0).

If a model fails its test, switch to the listed fallback — the rest of the stack stays the same.

---

## 11. Decision Log

| # | Decision | Reason |
| :---- | :---- | :---- |
| 1 | English first, Khmer in Phase 2 | Reduce risk; get a measurable baseline by M3 (Capstone I). |
| 2 | On-premise, one installation per company | Company data stays inside the company network. |
| 3 | Editor/Admin uploads and company-wide or restricted audiences | Owning Editors and Admins control document grants. |
| 4 | SSO with Keycloak (OIDC) from the prototype | Employees use company accounts; no passwords stored by us; swappable to the company's own provider. |
| 5 | No RAG framework | Small pipeline; explicit citation, access, and visual logic. |
| 6 | PostgreSQL + pgvector as the only database | One system for users, data, vectors, access rules, deletion rules. |
| 7 | BGE-M3 even for English | Avoid re-indexing when Khmer is added. |
| 8 | Figure descriptions at ingest + VLM at query time | Cheap visual retrieval through normal text search; VLM only when needed. |
| 9 | Ollama now, vLLM path for larger companies, behind an OpenAI-compatible client | Simple prototype; scalable serving later without code changes. |
| 10 | RQ + Redis job queue | Several employees uploading at once must not block the API. |
| 11 | Python 3.12 (pending team confirmation) | Widest ML library support today. |
| 12 | Strict grounding: ungrounded answers are blocked; no general-knowledge fallback | Prevents hallucinated answers; the user is told what the documents do cover instead. |
