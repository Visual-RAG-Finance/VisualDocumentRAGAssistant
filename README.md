# Visual Document RAG Assistant for Enterprise Finance

**Group 24 · Capstone project (30 Sep 2026 – 31 Mar 2027)**

An on-premise assistant for a company's financial PDFs. Prototype 1 focuses on annual reports and financial statements. Employees ask for figures, explanations, comparisons, and calculations grounded in those documents with document- and page-level citations. It is designed for digital PDFs, scanned pages (OCR), and selected financial tables and charts (vision-language model). Financial advice and forecasts are outside the project scope.

Development is focused on **Prototype 1: English**. **Prototype 2: Khmer** follows, and the **final product must support both English and Khmer by 31 March 2027**. The final product must also answer English questions about Khmer PDFs and Khmer questions about English PDFs, using the question's language for the answer. Khmer and bilingual support are planned, not implemented. Documents, questions, answers, and AI models are intended to stay inside the company's network.

## Planned capabilities

The backend currently exposes only a health check, and the frontend uses sample data. The capabilities below describe the intended system.

- Sign-in with the company account (SSO via OpenID Connect; Keycloak in the prototype)
- Roles: **admin**, **editor**, **employee**
- Company financial PDFs uploaded by Editors and Admins, with company-wide or restricted document audiences
- PDF processing: text extraction, scanned-page OCR, layout, tables, figures
- Hybrid search (vector + keyword) with reranking, filtered to what the user may see
- Visual question answering on charts, tables, and diagrams
- Answers that find figures, explain evidence, compare reporting periods, and calculate from cited values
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
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui, page-image viewer |
| Deployment | Docker Compose, Caddy |

Full reasoning: [docs/TECH_STACK.md](docs/TECH_STACK.md).

## Documentation

| Document | Contents |
| :---- | :---- |
| [docs/PLAN.md](docs/PLAN.md) | Scope, users and roles, data kept, milestones |
| [docs/TECH_STACK.md](docs/TECH_STACK.md) | Final tech stack, pipeline, data model, deployment, decision log |
| [docs/LOCAL_RAG_ARCHITECTURE.md](docs/LOCAL_RAG_ARCHITECTURE.md) | Architecture, local models, hardware sizing, LangChain decision |
| [docs/LITERATURE_REVIEW.md](docs/LITERATURE_REVIEW.md) | Literature review: canonical RAG paradigms, financial document modeling, enterprise constraints, and research gaps |
| [docs/SCRUM-189_RESEARCH_NOTES.md](docs/SCRUM-189_RESEARCH_NOTES.md) | Work record for the visual RAG review: sources verified, decisions taken, reference corrections |
| [docs/model-comparison.md](docs/model-comparison.md) | Benchmark results template |
| [AGENTS.md](AGENTS.md) | Context and rules for AI coding assistants |

## Project structure

```
├── backend/            FastAPI app (api, auth, document, retrieval, vision, generation, jobs, storage, database)
│   └── tests/
├── frontend/           React UI with a development-only mock API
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

### Backend skeleton checks (SCRUM-24)

The skeleton needs only Python 3.12, uv, and the base backend dependencies. Docker services,
Ollama models, and the `ml` extra are not needed for the health endpoint or settings tests.
uv can install Python 3.12 if it is missing ([uv Python setup](https://docs.astral.sh/uv/guides/install-python/)).

Run these commands **inside `backend/`**:

```bash
uv sync --locked
uv run pytest
uv run ruff check .
uv run uvicorn app.main:app --reload
```

Open `http://localhost:8000/api/health`; the expected response is `{"status":"ok"}`.
This checks that the API responds, not that the database, queue, authentication, or models are ready.

Settings are defined in `backend/app/config.py`. Environment variables override the project-root
`.env` file, which overrides the development defaults. Run from `backend/` so `../.env` resolves
correctly. Copy `.env.example` to `.env` at the project root if needed, then edit model names and
service URLs there; never commit `.env`. Restart the backend after changing settings.

The `app/` packages follow the architecture: `api`, `auth`, `document`, `retrieval`, `vision`,
`generation`, `jobs`, `database`, and `storage`. Their feature implementations belong to later work.

## Milestones

| Milestone | Dates | Goal |
| :---- | :---- | :---- |
| M1 | 9–19 Oct 2026 | Scope, architecture, tool/model selection |
| M2 | 20 Oct–13 Nov 2026 | English financial PDF upload, text extraction, OCR, page metadata |
| M3 | 14 Nov–16 Dec 2026 | English text RAG prototype with citations (Capstone I) |
| M4 | 17 Dec 2026–19 Feb 2027 | Complete English visual prototype for selected financial tables and charts; begin Khmer work |
| M5 | 20 Feb–24 Mar 2027 | Khmer prototype, bilingual integration, and evaluation |
| M6 | 25–31 Mar 2027 | Final bilingual English/Khmer demo and report (Capstone II) |

## Team

Thang Saoly · Tiek Chhunhour · Yeat David · Seu PuthPissoth · Taing Sothyvan · Hem Eamsocheat
