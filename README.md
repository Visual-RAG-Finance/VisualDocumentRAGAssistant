# Visual Document RAG Assistant

**Group 24 · Capstone project (30 Sep 2026 – 31 Mar 2027)**

An on-premise assistant for a company's documents. Employees upload PDFs, ask questions in natural language, and get answers grounded in the company's own documents with document- and page-level citations. It handles digital PDFs, scanned pages (OCR), and selected tables, charts, and diagrams (vision-language model).

Everything runs inside the company's network: documents, questions, answers, and AI models never leave it. Phase 1 supports **English**; Khmer is planned for Phase 2.

## Features

- Sign-in with the company account (SSO via OpenID Connect; Keycloak in the prototype)
- Roles: **admin**, **editor**, **employee**
- Shared company knowledge base (managed by editors/admins) + private documents per employee
- PDF processing: text extraction, scanned-page OCR, layout, tables, figures
- Hybrid search (vector + keyword) with reranking, filtered to what the user may see
- Visual question answering on charts, tables, and diagrams
- Answers with validated document/page citations, and an honest notice when the documents don't cover the question
- Conversation history per user

## Tech stack

| Area | Choice |
| :---- | :---- |
| Backend | Python 3.12, FastAPI, Pydantic, SQLAlchemy + Alembic |
| Documents | Docling, PyMuPDF, Tesseract OCR |
| Retrieval | BGE-M3 embeddings, bge-reranker-v2-m3, PostgreSQL + pgvector, Postgres full-text search |
| Models | Ollama (local) — Qwen3 (answers), Qwen2.5-VL (visual QA) |
| Jobs | RQ + Redis |
| Auth | Keycloak (OIDC), PyJWT |
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui, react-pdf |
| Deployment | Docker Compose, Caddy |

Full reasoning: [docs/TECH_STACK.md](docs/TECH_STACK.md).

## Documentation

| Document | Contents |
| :---- | :---- |
| [docs/PLAN.md](docs/PLAN.md) | Scope, users and roles, data kept, milestones |
| [docs/TECH_STACK.md](docs/TECH_STACK.md) | Final tech stack, pipeline, data model, deployment, decision log |
| [docs/LOCAL_RAG_ARCHITECTURE.md](docs/LOCAL_RAG_ARCHITECTURE.md) | Architecture, local models, hardware sizing, LangChain decision |
| [docs/model-comparison.md](docs/model-comparison.md) | Benchmark results template |
| [AGENTS.md](AGENTS.md) | Context and rules for AI coding assistants |

## Project structure

```
├── backend/            FastAPI app (api, auth, document, retrieval, vision, generation, jobs, storage, database)
│   └── tests/
├── frontend/           React app (not generated yet — see frontend/README.md)
├── deploy/             Keycloak realm export, Caddyfile
├── evaluation/         Question set, sample PDFs (git-ignored), results
├── docs/               Project documentation
├── docker-compose.yml  Dev services: PostgreSQL + pgvector, Redis, Keycloak
└── .env.example        Configuration template
```

## Getting started (development)

**Prerequisites:** Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js (LTS), Docker Desktop, [Ollama](https://ollama.com/download), Tesseract OCR.

1. Copy the configuration file and adjust model names for your machine (see [hardware tiers](docs/LOCAL_RAG_ARCHITECTURE.md#44-development-laptop-tiers)):

```bash
cp .env.example .env
```

2. Start PostgreSQL, Redis, and Keycloak:

```bash
docker compose up -d
```

3. Pull the models for your tier, for example:

```bash
ollama pull qwen3:4b
```

```bash
ollama pull qwen2.5vl:3b
```

4. Install backend dependencies (add `--extra ml` for Docling, PyMuPDF, and Sentence Transformers):

```bash
cd backend && uv sync
```

5. Run the API and check `http://localhost:8000/api/health`:

```bash
cd backend && uv run uvicorn app.main:app --reload
```

6. Run the tests:

```bash
cd backend && uv run pytest
```

Keycloak's admin console is at `http://localhost:8080` (dev login `admin` / `admin`, development only).

## Milestones

| Milestone | Dates | Goal |
| :---- | :---- | :---- |
| M1 | 9–19 Oct 2026 | Scope, architecture, tool/model selection |
| M2 | 20 Oct–13 Nov 2026 | PDF upload, text extraction, OCR, page metadata |
| M3 | 14 Nov–16 Dec 2026 | Text RAG prototype with citations (Capstone I) |
| M4 | 17 Dec 2026–19 Feb 2027 | Visual retrieval + VLM integration |
| M5 | 20 Feb–24 Mar 2027 | Web interface, integration, evaluation |
| M6 | 25–31 Mar 2027 | Final demo and report (Capstone II) |

## Team

Thang Saoly · Tiek Chhunhour · Yeat David · Seu PuthPissoth · Taing Sothyvan · Hem Eamsocheat
