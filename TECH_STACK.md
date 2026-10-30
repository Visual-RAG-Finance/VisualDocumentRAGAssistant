# Group 24 — Finalized Tech Stack (Phase 1: English First)

**Project:** Visual Document RAG Assistant
**Status:** Proposed final stack for team sign-off
**Date:** 30 October 2026
**Scope of this phase:** English PDFs (digital and scanned), English questions, English answers. Khmer is planned for a later phase and the stack is chosen so that adding it does **not** require replacing core components or re-indexing everything.

---

## 1. The Stack at a Glance

| Layer | Final choice | Why this one |
| :---- | :---- | :---- |
| Language | **Python 3.12** (recommended — team to confirm) | Supported by Docling, PyTorch, Sentence Transformers, FastAPI. Avoid 3.13+ until every ML dependency ships wheels for it. |
| Python tooling | **uv** (env + lockfile), **Ruff** (lint/format) | One command to reproduce the same environment on every laptop. |
| Backend API | **FastAPI + Pydantic v2 + Uvicorn** | Typed request/response models, auto-generated API docs, async-friendly. |
| ORM / migrations | **SQLAlchemy 2 + Alembic** | Versioned schema changes the whole team can apply. |
| Auth | **Email + password, Argon2 hashing (pwdlib), JWT in httpOnly cookie (PyJWT)** | Covers the "every user must have an account" requirement without an external identity provider. |
| Background processing | **FastAPI BackgroundTasks + `job` status table** | Enough for a prototype. Move to RQ + Redis only if uploads block or crash the API. |
| PDF parsing & layout | **Docling** | Reading order, headings, tables, and picture regions with page numbers and bounding boxes. |
| PDF rendering & checks | **PyMuPDF** | Page count, text-layer check (scanned-page detection), page → PNG rendering, figure cropping. |
| OCR | **Tesseract (`eng`)**, called through Docling's Tesseract OCR option | Mature, CPU-only, and has Khmer (`khm`) language data for Phase 2. |
| Embeddings | **BGE-M3** via Sentence Transformers (1024-dim dense) | Strong English retrieval *and* multilingual — Khmer can be added later without re-embedding. |
| Reranker | **bge-reranker-v2-m3** (add in late M3) | Cheap accuracy boost on the top 20 candidates; also multilingual. |
| Keyword search | **PostgreSQL full-text search (`english` config)** | Hybrid search catches exact terms (names, numbers, codes) that embeddings miss. |
| Database + vectors | **PostgreSQL 17 + pgvector (HNSW index)** | One database for users, documents, chunks, vectors, conversations. No extra vector DB to run. |
| File storage | **Local disk** (`storage/` volume) behind a small storage interface | Answers the open "cloud or local" question for the prototype. Swap to S3-compatible storage later by changing one class. |
| Model serving | **Ollama** (local), called through its **OpenAI-compatible API** | Same client code can point to a hosted API for the demo if a laptop is too slow. |
| Answer LLM | **Qwen3 8B** (Q4 quantized) — fallback **Qwen3 4B** for weak machines | Good instruction-following and evidence-only answering at a size that fits 8 GB VRAM. |
| VLM (visual QA) | **Qwen2.5-VL 7B** (Q4) — fallback **Qwen2.5-VL 3B**; evaluate **Qwen3-VL 8B** as a single model for both roles | Reads charts, tables, and diagrams from cropped page images. |
| RAG framework | **None — direct libraries** (no LangChain) | The pipeline is small; custom page citations and visual routing are easier to keep explicit and testable. Full comparison in [LOCAL_RAG_ARCHITECTURE.md §5](LOCAL_RAG_ARCHITECTURE.md#5-langchain-or-build-it-ourselves). |
| Frontend | **React + TypeScript + Vite** | As in the guide. |
| UI styling | **Tailwind CSS + shadcn/ui** | Accessible prebuilt components (dialogs, toasts, forms) without a heavy UI framework. |
| Frontend data / routing | **TanStack Query + React Router** | Handles loading/error states and polling of processing status. |
| PDF viewer | **react-pdf** (PDF.js wrapper) | Open the cited document at the cited page, with highlighted region where available. |
| Answer streaming | **Server-Sent Events (SSE)** | Tokens appear as they are generated, so slow local models feel responsive. |
| Testing | **pytest + httpx** (backend), **Vitest** (frontend) | Unit + API tests in CI. |
| Evaluation | **Custom scripts in `evaluation/`** + manually checked question set | Recall@5, answer correctness, citation accuracy, latency — matches the PLAN's evaluation scope. |
| Dev environment | **Docker Compose for PostgreSQL**; backend, frontend, and Ollama run natively | Ollama runs natively so it can use the GPU on Windows without extra setup. |
| Version control | **Git + GitHub** (issues, branches, pull requests) | As in the guide. |

---

## 2. Pipeline Using This Stack

### 2.1 Ingestion (runs once per uploaded PDF)

```mermaid
flowchart LR
    A[Upload PDF<br/>FastAPI] --> B[Save file<br/>local storage]
    B --> C[PyMuPDF<br/>page count + text-layer check]
    C -->|digital page| D[Docling<br/>layout, text, tables, figures]
    C -->|scanned page| E[Docling + Tesseract eng<br/>OCR]
    E --> D
    D --> F[Chunker<br/>by section, ~500 tokens, 15% overlap]
    D --> G[Figures & tables<br/>crop with PyMuPDF → PNG]
    G --> H[VLM<br/>short description per figure]
    F --> I[BGE-M3 embeddings]
    H --> I
    I --> J[(PostgreSQL + pgvector<br/>chunks, vectors, page refs)]
    C --> K[Render each page → PNG<br/>for viewer + visual QA]
    K --> J
```

Key rules:

- Every chunk, figure, and page image carries **document ID + page number + bounding box** from the moment it is created. Citations are built from this metadata, never from text the model generates.
- A page is treated as **scanned** when PyMuPDF finds little or no text layer; only those pages go through OCR.
- Each figure/table gets a short VLM-written description at ingest time. That description is embedded like normal text, so a question like "what does the revenue chart show?" can find the figure through ordinary search.

### 2.2 Question answering

```mermaid
flowchart LR
    Q[User question] --> R[Hybrid search<br/>pgvector + Postgres FTS<br/>merged with RRF]
    R --> S[Reranker<br/>top 20 → top 5]
    S --> T{Any hit is a<br/>figure / table / scanned page?}
    T -->|no| U[Answer LLM<br/>Qwen3 8B, evidence only]
    T -->|yes| V[VLM<br/>Qwen2.5-VL on cropped image + question]
    V --> U
    U --> W[Citation check<br/>each citation must map to a retrieved chunk]
    W --> X[Stream answer + citations<br/>SSE → React]
    W -->|weak / no evidence| Y[Insufficient-evidence notice<br/>+ general-knowledge answer, no citations]
```

Key rules:

- Retrieval is filtered to **the signed-in user's documents only** (enforced in SQL, not in the prompt).
- The LLM cites evidence by **chunk ID**; the backend turns chunk IDs into document name + page. Any citation that does not match a retrieved chunk is dropped.
- When the best reranker score is below a threshold, the answer is labeled as **not from the uploaded documents** and carries no citations (per PLAN.md).
- The VLM is called only when a selected hit needs visual reading — never on every page.

---

## 3. Core Data Model (PostgreSQL)

| Table | Key fields |
| :---- | :---- |
| `users` | id, email, password_hash, created_at |
| `documents` | id, user_id, filename, storage_path, page_count, status (`uploaded` / `processing` / `ready` / `failed`), error |
| `pages` | id, document_id, page_number, is_scanned, image_path, ocr_confidence |
| `chunks` | id, document_id, page_number, bbox, kind (`text` / `table` / `figure`), content, embedding `vector(1024)`, tsv `tsvector`, image_path |
| `conversations` | id, user_id, title, created_at |
| `messages` | id, conversation_id, role, content, evidence_status (`grounded` / `insufficient`) |
| `citations` | id, message_id, chunk_id (nullable), document_name, page_number |

Deleting a document cascades to `pages` and `chunks` and removes files from storage. `citations.chunk_id` is set to NULL, so old answers stay visible and the UI shows the citation as **unavailable** — matching the deletion rules in PLAN.md.

---

## 4. Hardware Targets

> Detailed tiers, memory estimates, measured team machines, and the benchmark protocol are in [LOCAL_RAG_ARCHITECTURE.md](LOCAL_RAG_ARCHITECTURE.md#4-hardware-considerations). Our first measured laptop has a 4 GB RTX 3050, so its default models are Qwen3 4B + Qwen2.5-VL 3B.

| Machine | What it can run |
| :---- | :---- |
| NVIDIA GPU with **≥ 8 GB VRAM**, 16 GB RAM | Qwen3 8B + Qwen2.5-VL 7B (Q4), loaded one at a time by Ollama. Recommended dev/demo machine. |
| GPU 4–6 GB VRAM or Apple Silicon 16 GB | Qwen3 4B + Qwen2.5-VL 3B. |
| CPU only, 16 GB RAM | Works for ingestion and retrieval; LLM answers will be slow (tens of seconds). Use the 4B/3B models or point the client at a hosted API for demos. |

BGE-M3, the reranker, Docling, and Tesseract all run acceptably on CPU.

---

## 5. Why We Did *Not* Choose These

| Option | Reason left out of Phase 1 |
| :---- | :---- |
| LangChain / LlamaIndex | Adds abstraction over a small pipeline; custom citations and visual routing would fight the framework. Revisit only if it clearly saves time. |
| Separate vector DB (Chroma, Qdrant, Milvus) | pgvector keeps vectors next to users/documents, so access control and cascading deletes are one SQL query. |
| ColPali / ColQwen page-image retrieval | Strong idea, but heavy on GPU and storage. Kept as an **M4 stretch experiment** to compare against figure descriptions. |
| English-only embedding models (e.g. bge-base-en) | Slightly faster, but would force re-embedding all data when Khmer arrives. |
| EasyOCR / PaddleOCR | Need GPU for good speed; Tesseract is enough for English and already supports Khmer. Re-evaluate only if Khmer OCR results are poor. |
| Celery + Redis | Too much infrastructure for a prototype. RQ + Redis is the upgrade path if needed. |
| Cloud object storage (S3, GCS) | Not needed for a prototype; the storage interface makes it a later swap. |

---

## 6. Ready for Phase 2 (Khmer) — What Changes Later

| Area | Phase 2 change | Already prepared by |
| :---- | :---- | :---- |
| OCR | Add Tesseract `khm` language data; test on real Khmer scans | Tesseract chosen in Phase 1 |
| Embeddings | No change — BGE-M3 is multilingual | BGE-M3 chosen in Phase 1 |
| Keyword search | Postgres `english` FTS cannot split Khmer words (no spaces). Add Khmer word segmentation (e.g. khmer-nltk) or BGE-M3 sparse vectors | Hybrid search is isolated in one retrieval module |
| LLM / VLM | Test Khmer understanding and answering; swap model if weak | Model name is a config value |
| Evaluation | Add Khmer-only and cross-language question sets | Evaluation item already records question/evidence language |

---

## 7. Project Structure

```
visual-rag-assistant/
├── backend/
│   ├── app/
│   │   ├── api/            # FastAPI routers: auth, documents, chat
│   │   ├── auth/           # password hashing, JWT
│   │   ├── document/       # PyMuPDF + Docling + Tesseract ingestion
│   │   ├── retrieval/      # embeddings, hybrid search, reranker
│   │   ├── vision/         # figure cropping, VLM calls
│   │   ├── generation/     # prompts, LLM client, citation check
│   │   ├── storage/        # local file storage interface
│   │   ├── database/       # SQLAlchemy models, Alembic migrations
│   │   └── main.py
│   ├── tests/
│   └── pyproject.toml      # managed by uv
├── frontend/
│   └── src/ (components, pages, services, types)
├── evaluation/
│   ├── documents/
│   ├── questions.json
│   └── results/
├── docs/
├── docker-compose.yml      # PostgreSQL + pgvector
├── .env.example            # DB URL, model names, Ollama URL, JWT secret
└── README.md
```

---

## 8. Configuration Defaults (`.env.example`)

```
DATABASE_URL=postgresql+psycopg://rag:rag@localhost:5432/rag
STORAGE_DIR=./storage
LLM_BASE_URL=http://localhost:11434/v1
LLM_MODEL=qwen3:4b          # qwen3:8b on GPUs with >= 8 GB VRAM
VLM_MODEL=qwen2.5vl:3b      # qwen2.5vl:7b on GPUs with >= 8 GB VRAM
LLM_NUM_CTX=4096
EMBEDDING_MODEL=BAAI/bge-m3
EMBEDDING_DEVICE=cpu        # cuda on GPUs with >= 8 GB VRAM
RERANKER_MODEL=BAAI/bge-reranker-v2-m3
OCR_LANGS=eng
CHUNK_TOKENS=500
CHUNK_OVERLAP=0.15
TOP_K_RETRIEVE=20
TOP_K_FINAL=5
JWT_SECRET=change-me
```

Model names are config values, so swapping a model after an experiment is a one-line change.

---

## 9. Validation Before Locking (M1 / early M2)

The stack is final in **shape**; the specific models are confirmed by quick tests on the team's real hardware and sample PDFs:

- [ ] Docling + Tesseract on 5 digital and 5 scanned English PDFs — check reading order, tables, page numbers.
- [ ] BGE-M3 Recall@5 on 20–30 known-answer questions (with and without the reranker).
- [ ] Qwen3 8B vs 4B: speed and evidence-only answering on the same questions.
- [ ] Qwen2.5-VL 7B vs 3B (and Qwen3-VL 8B): 10 chart/table questions with known answers.
- [ ] Record machine specs, model tag, latency, and memory use in `docs/model-comparison.md`.
- [ ] Check current licenses: **PyMuPDF is AGPL-3.0** (fine for an academic prototype; note it if the project is ever distributed), Qwen models (Apache-2.0 for most sizes — confirm per model), BGE (MIT).

If a model fails its test, switch to the listed fallback — the rest of the stack stays the same.

---

## 10. Decision Log

| # | Decision | Reason |
| :---- | :---- | :---- |
| 1 | English first, Khmer in Phase 2 | Reduce risk; get a measurable baseline by M3 (Capstone I). |
| 2 | No RAG framework | Small pipeline; explicit citation and visual logic. |
| 3 | PostgreSQL + pgvector as the only database | One system for auth, data, vectors, deletion rules. |
| 4 | BGE-M3 even for English | Avoid re-indexing when Khmer is added. |
| 5 | Figure descriptions at ingest + VLM at query time | Cheap visual retrieval through normal text search; VLM only when needed. |
| 6 | Ollama behind an OpenAI-compatible client | Local by default, hosted fallback without code changes. |
| 7 | Local file storage for the prototype | Resolves the open storage question; swappable later. |
| 8 | Python 3.12 (pending team confirmation) | Widest ML library support today. |
