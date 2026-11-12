# Group 24 — Architecture, Local LLMs, Hardware, and LangChain

**Project:** Finance Visual Document RAG Assistant
**Phase:** 1 (English first)
**Date:** 30 October 2026
**Companion to:** [TECH_STACK.md](TECH_STACK.md)

**What "local" means in this project:** the assistant is installed **on-premise inside one company**. It runs on the company's own server, uses only that company's documents, and is used by all of its employees through a browser. Nothing — documents, questions, answers, or model calls — leaves the company network. Our laptops are used for **development and the demo**; the target is a **company server**.

**Document and language scope:** Prototype 1 must read English annual reports and financial statements and answer requests to find figures, explain evidence, compare figures or periods, and calculate from cited values. It does not provide financial advice or forecasts. Prototype 2 adds Khmer. The final system, due 31 March 2027, must also answer English questions about Khmer PDFs and Khmer questions about English PDFs, in the question's language. Cross-language retrieval and numerical accuracy must be measured; Khmer interface translation is undecided.

This document answers the open team concerns:

1. [Pipeline & architecture](#1-pipeline--architecture)
2. [Local (on-premise) RAG implementation](#2-local-on-premise-rag-implementation)
3. [Suitable local models](#3-suitable-local-models)
4. [Hardware considerations](#4-hardware-considerations)
5. [LangChain or build it ourselves?](#5-langchain-or-build-it-ourselves)

---

## 1. Pipeline & Architecture

### 1.1 System overview (one company installation)

```mermaid
flowchart TB
    subgraph Employees["Company network — employees' browsers"]
        UI1[Employee]
        UI2[Editor]
        UI3[Admin]
    end

    subgraph Server["Company GPU server — Docker Compose"]
        PX[Caddy<br/>HTTPS · serves React app]
        KC[Keycloak<br/>SSO · roles]
        subgraph Backend["FastAPI backend (Python)"]
            API[API layer<br/>documents · chat · admin]
            AUTH[Auth<br/>verify token · roles]
            RET[Retrieval<br/>access filter · hybrid search · rerank]
            GEN[Generation<br/>prompt · citations · SSE]
            VIS[Vision<br/>crop · VLM calls]
        end
        RQ[(Redis<br/>job queue)]
        WK[Ingestion worker<br/>Docling · OCR · embeddings]
        PG[(PostgreSQL + pgvector)]
        FS[(File storage<br/>PDFs · page PNGs · crops)]
        OL[Ollama / vLLM<br/>LLM + VLM on GPU]
    end

    UI1 & UI2 & UI3 --> PX
    PX --> API
    UI1 & UI2 & UI3 -. sign in .-> KC
    API --> AUTH
    AUTH -. signing keys .-> KC
    API --> RQ --> WK
    API --> RET --> PG
    API --> GEN --> OL
    GEN --> VIS --> OL
    WK --> PG
    WK --> FS
    WK --> OL
    VIS --> FS
```

**Layering rule:** API routers only validate input, check the role, and call services. Services hold the logic. Only the `database/` and `storage/` modules talk to PostgreSQL and disk. This keeps each part testable on its own and lets team members work in parallel.

**Two kinds of documents:**

| Visibility | Who uploads | Who can search it |
| :---- | :---- | :---- |
| `shared` (company-wide) | Editors and Admins | Every signed-in user with an app role |
| `private` (restricted) | Editors and Admins | Owner, named users, members of granted groups, and Admins |

### 1.2 Upload → ready (ingestion)

```mermaid
sequenceDiagram
    actor U as Editor / Admin
    participant F as Frontend
    participant A as API
    participant Q as Redis queue
    participant W as Worker
    participant M as LLM server (VLM)
    participant D as PostgreSQL

    U->>F: Drop PDF, choose company-wide or restricted
    F->>A: POST /documents (Bearer token)
    A->>A: require Editor or Admin
    A->>A: save PDF through storage module
    A->>D: documents.status = uploaded
    A->>Q: enqueue ingest(document_id)
    A-->>F: 201 Created (Document with status uploaded)
    Q->>W: ingest(document_id)
    W->>W: PyMuPDF: count pages, detect scanned pages, render PNGs
    W->>W: Docling: layout + text (Tesseract OCR only on scanned pages)
    W->>W: chunk text (~500 tokens, keep page + bbox)
    W->>M: describe each figure/table crop (1–2 sentences)
    W->>W: embed chunks + descriptions (BGE-M3)
    W->>D: insert pages, chunks, vectors
    W->>D: status = ready (or failed + error)
    loop every 3 s while any row is uploaded or processing
        F->>A: GET /api/documents
        A-->>F: document list with status + progress
    end
```

### 1.3 Question → answer

```mermaid
sequenceDiagram
    actor U as Employee
    participant F as Frontend
    participant A as API
    participant R as Retrieval
    participant V as VLM
    participant L as LLM
    participant D as PostgreSQL

    U->>F: Ask question
    F->>A: POST /conversations/{id}/messages
    A->>A: verify token, input, conversation and selected collection ownership
    A->>D: save user question
    A-->>F: SSE start (saved user message ID)
    Note over A,F: Keep-alive pings while waiting; no answer text before validation
    A->>R: search(question, user, collection_id)
    R->>D: vector top 20 + keyword top 20<br/>ready + document access + selected collection, if any
    R->>R: merge (RRF) → rerank → top 5
    opt best score below MIN_RELEVANCE_SCORE
        A->>D: save not-covered message
        A-->>F: not-covered response + closest documents' summaries within the same scope (stop here)
    end
    alt a top hit is a figure / table / scanned page
        A->>V: cropped image + question
        V-->>A: visual reading
    end
    A->>L: prompt = rules + evidence [chunk ids] + question
    L-->>A: complete buffered answer (not exposed to browser)
    A->>A: detect NOT_COVERED; validate citations; remove internal chunk IDs
    A->>D: save result, citations, and all source IDs
    A->>A: recheck source permissions before delivery
    A-->>F: validated text + citations + done, or not_covered + done with same-scope suggestions
```

FastAPI validates conversation and collection ownership before saving the question or retrieving evidence. Both search branches and closest-document suggestions enforce the same SQL scope: ready documents allowed by ownership, company-wide visibility, a direct or verified group grant, or the Admin role. Apply collection membership when a scope is selected. Collection membership never overrides document access; an unscoped conversation removes only the collection restriction.

Answer text waits for full validation and persistence. The model may stream internally to the backend, but the browser receives only `start` and keep-alive pings until the result is approved. Rejected answers never appear briefly before a not-covered replacement; see [API_CONTRACT.md §6](API_CONTRACT.md#6-asking-a-question-streaming).

### 1.4 Where each step runs

| Step | Runs on | When |
| :---- | :---- | :---- |
| PDF parsing, OCR | CPU (worker) | Upload time |
| Figure descriptions (VLM) | GPU | Upload time, once per figure |
| Embeddings, reranker (small encoder models, see §3.4) | GPU on the server; CPU on small dev laptops | Upload time + each question (small) |
| Visual QA (VLM) | GPU | Only if a top hit is visual |
| Answer generation (LLM) | GPU | Every question |

On the server, the **LLM is the shared bottleneck**: every employee's question uses it. Uploads run in the worker so they never slow down the API, and the worker should run figure descriptions at lower priority than live questions (or outside working hours for large batches).

---

## 2. Local (On-Premise) RAG Implementation

### 2.1 What stays inside the company

| Component | Where it runs | Internet needed after install? |
| :---- | :---- | :---- |
| Sign-in (Keycloak or company OIDC provider) | Company network | No |
| PDF parsing / OCR | Company server | No |
| Embeddings + reranker | Company server (downloaded once at install) | No |
| PostgreSQL + pgvector, file storage | Company server | No |
| LLM + VLM | Company server GPU | No |
| Cloud LLM API | **Not used** in a company deployment | — |

**Benefits:** confidential documents never leave the company, no per-question API cost, works without internet.
**Costs:** the company needs a GPU server; open models are smaller than the best cloud models; the installation must be maintained (updates, backups).

### 2.2 Model server: Ollama now, vLLM for larger companies

| | Ollama | vLLM |
| :---- | :---- | :---- |
| Setup | One installer / one Docker image; Windows, macOS, Linux | Linux + NVIDIA GPU; more configuration |
| Multiple users at once | Yes, with `OLLAMA_NUM_PARALLEL` (a few at a time) | Built for it — continuous batching serves many requests together, much higher throughput |
| GPU too small | Spills layers to CPU/RAM (slower, but works) | Model must fit in VRAM |
| Vision models | Yes | Yes |
| API | OpenAI-compatible | OpenAI-compatible |
| **Use for** | Development laptops, capstone demo, small companies | Medium/large companies (§4.3) |

Because both expose the **same OpenAI-compatible API**, switching is a change to `LLM_BASE_URL` and model names in `.env` — no code changes. The prototype is built and evaluated on **Ollama**; vLLM is documented as the scale-up path and can be tried in M5 if a suitable Linux GPU machine is available.

### 2.3 Getting started (each member, development)

1. Install Ollama from https://ollama.com/download.
2. Pull the models for your laptop tier (see §4.4), for example:

```bash
ollama pull qwen3:4b
```

```bash
ollama pull qwen2.5vl:3b
```

3. Quick test:

```bash
ollama run qwen3:4b "Answer only from this text: 'Revenue in 2025 was $4M.' Question: what was revenue in 2025?"
```

4. Check whether the model fits in your GPU (`100% GPU` is ideal; a CPU/GPU split means part of it is in system RAM and slower):

```bash
ollama ps
```

### 2.4 Settings that matter

| Setting | Laptop (dev) | Company server | Why |
| :---- | :---- | :---- | :---- |
| Context length (`num_ctx`) | 4096 | 6144–8192 | 5 chunks × 500 tokens + instructions + answer; larger context costs VRAM **per parallel request** |
| `OLLAMA_NUM_PARALLEL` | 1 | 2–4 | How many questions are answered at the same time |
| `OLLAMA_MAX_LOADED_MODELS` | 1 | 2 | Keep LLM and VLM both loaded on a large GPU (no swapping) |
| Quantization | Q4_K_M | Q4_K_M (Ollama) / AWQ or FP8 (vLLM) | Smaller models with small quality loss |
| `OLLAMA_FLASH_ATTENTION=1` | on | on | Less memory for long prompts |
| `OLLAMA_KV_CACHE_TYPE=q8_0` | on | on | Halves context memory |
| Image size to VLM | ≤ 1024 px | ≤ 1024 px | Fewer image tokens → faster, less VRAM |
| Qwen3 "thinking" mode | off | off | Thinking tokens add a lot of delay |

---

## 3. Suitable Local Models

Shortlist for an English-first, evidence-only RAG assistant. All are open-weight and available in Ollama (and vLLM). **Check each model's license and tag before use** — the model landscape changes monthly. For a company deployment, the license must allow **commercial/internal business use** (Apache-2.0 and MIT do).

### 3.1 Answer LLM (text)

| Model | Size on disk (Q4) | Use where | Strengths | Weak points |
| :---- | :---- | :---- | :---- | :---- |
| **Qwen3 4B** | ~2.5 GB | Dev laptops, pilot servers | Very strong for its size, good instruction following, multilingual (helps Khmer later) | Weaker multi-step reasoning |
| **Qwen3 8B** ⭐ server default | ~5.2 GB | Company server (≥ 12 GB VRAM) | Noticeably better reasoning and summaries | Doesn't fit fully in 4 GB VRAM |
| Qwen3 14B | ~9 GB | Medium/large companies (≥ 24 GB VRAM) | Better answers on complex documents | Needs a bigger GPU; slower per user |
| Llama 3.2 3B | ~2.0 GB | Weak dev machines | Fast, stable | Weaker at following "only use evidence" rules |
| Gemma 3 4B / 12B | ~3.3 / ~8 GB | Alternative | Also accepts images (one model for both roles) | Check the Gemma license terms for business use |

### 3.2 Vision-language model (charts, tables, scanned figures)

| Model | Size on disk (Q4) | Use where | Notes |
| :---- | :---- | :---- | :---- |
| **Qwen2.5-VL 3B** | ~3.2 GB | Dev laptops | Good at documents, tables, chart labels |
| **Qwen2.5-VL 7B** ⭐ server default | ~6 GB | Company server | Clearly better at reading numbers off charts |
| Qwen3-VL 4B / 8B | ~3.3 / ~6 GB | Both | Newer; can also act as the answer LLM — **test as a single-model option** |

### 3.3 One model or two?

| Option | Pros | Cons |
| :---- | :---- | :---- |
| **Two models** (Qwen3 + Qwen2.5-VL) | Each one is best at its job | Needs VRAM for both, or swapping (slow on small GPUs) |
| **One multimodal model** (Qwen3-VL) | One model in VRAM; simpler; no swapping | Text answers may be slightly weaker |

**Recommendation:** two models on a company server with ≥ 24 GB VRAM (both stay loaded). On smaller GPUs and dev laptops, test **Qwen3-VL as a single model**; if its text answers are close to Qwen3's, use it there.

### 3.4 Embeddings and reranker (small models, not run in Ollama)

Embedding and reranking **also use language models**. They are a different, much smaller kind than the answer LLM.

#### All models in the system

| Step | Model | Model type | Size | Loaded by | Runs on |
| :---- | :---- | :---- | :---- | :---- | :---- |
| Text chunk → vector | BAAI/bge-m3 | **Encoder** — reads text once, outputs 1024 numbers | ~568M params, ~2.3 GB (fp32) | Sentence Transformers, inside the Python backend/worker | Server: GPU · small laptops: CPU |
| Re-score top 20 chunks | BAAI/bge-reranker-v2-m3 | **Cross-encoder** — reads question + chunk together, outputs one relevance score | ~568M params, ~2.3 GB | Sentence Transformers (`CrossEncoder`) | Server: GPU · small laptops: CPU |
| Write the answer | Qwen3 4B / 8B | **Generative LLM** — writes text one token at a time | 4B / 8B params | Ollama / vLLM | GPU |
| Read charts / tables | Qwen2.5-VL 3B / 7B | **Generative VLM** — image + text in, text out | 3B / 7B params | Ollama / vLLM | GPU |

#### Why encoders are cheap

- A **generative LLM** runs the whole model once per output token, so a 300-word answer is about 400 passes through the model.
- An **embedding model** runs **once per chunk** and returns a single vector. There is no word-by-word generation, and the model is about 7× smaller than Qwen3 4B.
- A **reranker** also runs once per (question, chunk) pair, and only for the top 20 candidates.

```python
from sentence_transformers import SentenceTransformer, CrossEncoder

embedder = SentenceTransformer("BAAI/bge-m3", device="cpu")   # downloaded once, then offline
vectors = embedder.encode(["chunk 1 text...", "chunk 2 text..."], normalize_embeddings=True)  # shape (2, 1024)

reranker = CrossEncoder("BAAI/bge-reranker-v2-m3", device="cpu")
scores = reranker.predict([("What was 2025 revenue?", "Revenue in 2025 was $4M.")])
```

#### CPU or GPU

| Machine | Upload (bulk embedding) | Question time (embed + rerank) |
| :---- | :---- | :---- |
| Company server (≥ 24 GB VRAM) | GPU | GPU — everything fits together (~2–3 GB extra) |
| Laptop / server 4–12 GB VRAM | GPU only if the LLM is not loaded at the time (to be benchmarked) | CPU — keeps VRAM for the LLM |
| CPU only | CPU | CPU |

Rough CPU cost on an i7-12650H (estimates, to be measured): embedding a question well under 1 s; reranking 20 chunks ~1–3 s; embedding a whole PDF seconds to a few minutes in the background. The device is a config value (`EMBEDDING_DEVICE=cpu|cuda`).

---

## 4. Hardware Considerations

There are two different hardware questions:

1. **Company server** — what a company needs to run the assistant for its employees (§4.2–4.3).
2. **Our laptops** — what each team member needs to develop and test (§4.4–4.5).

### 4.1 How to estimate GPU memory

```
VRAM ≈ model file size (Q4)  +  context memory × parallel requests  +  ~0.5 GB overhead
context memory ≈ 0.6 GB per 4k tokens for 4B–8B models (halved with q8_0 KV cache)
```

| Model (Q4_K_M) | Weights | + context, 1 request (4k) | + context, 4 parallel (8k each, q8_0) |
| :---- | :---- | :---- | :---- |
| Qwen3 4B | 2.5 GB | ~3.6 GB | ~5.5 GB |
| Qwen2.5-VL 3B (+1 image) | 3.2 GB | ~4.3 GB | ~6 GB |
| Qwen3 8B | 5.2 GB | ~6.3 GB | ~8.5 GB |
| Qwen2.5-VL 7B (+1 image) | 6.0 GB | ~7.1 GB | ~9 GB |

If the total is larger than the GPU's VRAM, Ollama puts the remaining layers in system RAM. It still works, but often **2–5× slower**.

### 4.2 How many users at once?

Employees don't all ask at the same second. A planning rule of thumb for an internal assistant:

```
answers being generated at the same moment ≈ 2–5% of employees
```

So a 100-employee company typically has about **2–5 answers in progress** at busy times. Each answer takes several seconds; with more requests than parallel slots, the others wait in a short queue. **We will measure this ourselves** in the concurrency test (§4.6) instead of trusting the rule of thumb.

### 4.3 Company server sizing

Planning estimates for Phase 1 (English); to be validated during M5 testing.

| Company size | Concurrent answers | GPU | Server | Model server | Models |
| :---- | :---- | :---- | :---- | :---- | :---- |
| **Pilot / demo** (≤ 30 employees) | 1–2 | 12–16 GB (e.g. RTX 3060 12 GB, RTX 4060 Ti 16 GB) | 8 cores, 32 GB RAM, 500 GB SSD | Ollama | Qwen3 8B + Qwen2.5-VL 7B (swapping), or Qwen3-VL 8B alone |
| **Small** (≤ 150) | 2–5 | 24 GB (e.g. RTX 4090 / 3090, NVIDIA L4) | 12–16 cores, 64 GB RAM, 1 TB NVMe | Ollama (`NUM_PARALLEL=4`) or vLLM | Qwen3 8B + Qwen2.5-VL 7B, both loaded |
| **Medium** (≤ 1,000) | 5–20 | 48 GB (e.g. L40S, RTX 6000 Ada) or 2 × 24 GB | 16–32 cores, 128 GB RAM, 2 TB NVMe | **vLLM** | Qwen3 14B + Qwen2.5-VL 7B |
| **Large** (> 1,000) | 20+ | Several GPU servers | — | vLLM behind a load balancer | Out of capstone scope |

Notes:

- **OS:** Linux (Ubuntu LTS) with the NVIDIA driver and NVIDIA Container Toolkit for Docker GPU access.
- **CPU and RAM** matter for the ingestion worker: Docling and OCR are CPU-heavy. Run 1 worker per ~4 cores for large upload batches.
- **Disk:** PDFs + one PNG per page + crops. Budget roughly **3–5× the PDF size** plus ~30 GB for models.
- **Backups:** PostgreSQL dump + `storage/` folder, nightly, to company backup storage.

### 4.4 Development laptop tiers

| Tier | Typical machine | Answer LLM | VLM | Expected answer time* |
| :---- | :---- | :---- | :---- | :---- |
| **A** | NVIDIA ≥ 8 GB VRAM, 16–32 GB RAM | Qwen3 8B | Qwen2.5-VL 7B | ~3–8 s |
| **B** | NVIDIA 4–6 GB VRAM, 16 GB RAM · Apple Silicon 16 GB | Qwen3 4B | Qwen2.5-VL 3B (or Qwen3-VL 4B for both) | ~5–15 s |
| **C** | CPU only / integrated GPU, 16 GB RAM | Qwen3 4B (or Llama 3.2 3B) | Qwen2.5-VL 3B | ~20–60 s |
| **D** | < 16 GB RAM | Frontend/backend work only; use a teammate's Ollama over the LAN (`LLM_BASE_URL`) | — | — |

\* Rough estimates for a ~300-word answer with 5 chunks of evidence, one user. **Measure on our machines.**

Development also runs PostgreSQL, Redis, and Keycloak in Docker (~2 GB RAM together). On 16 GB laptops, close other heavy apps while testing models. Laptops must be **plugged in** and on a high-performance power plan.

**Capstone demo:** the strongest team laptop plays the **company server**; other laptops on the same Wi-Fi sign in as different employees. Ollama is reachable from other machines with `OLLAMA_HOST=0.0.0.0` — only on a trusted network.

### 4.5 Measured so far

| Member | CPU | RAM | GPU / VRAM | Tier | Ollama installed |
| :---- | :---- | :---- | :---- | :---- | :---- |
| Laptop 1 (this repo's machine) | Intel i7-12650H (10C/16T) | 16 GB | NVIDIA RTX 3050 Laptop, **4 GB** | **B** | Not yet |
| Member 2 | | | | | |
| Member 3 | | | | | |
| Member 4 | | | | | |
| Member 5 | | | | | |
| Member 6 | | | | | |

**Laptop 1:** use Qwen3 4B + Qwen2.5-VL 3B (or Qwen3-VL 4B alone), `num_ctx` 4096, q8_0 KV cache, BGE-M3 on CPU. Fine for development; too small to be the demo "company server" if a Tier A laptop is available.

**Each member: collect your specs (Windows PowerShell)** and fill in the table:

```powershell
(Get-CimInstance Win32_Processor).Name; [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB); Get-CimInstance Win32_VideoController | % Name; nvidia-smi --query-gpu=name,memory.total --format=csv
```

macOS: Apple menu → About This Mac (chip and memory).

### 4.6 Benchmark protocol (M1 / early M2, repeated in M5)

1. **Single user:** 10 fixed English questions over 3 sample annual reports or financial statements (figures, explanations, comparisons, calculations, tables, charts). For each model candidate record: load time, time to first token, tokens per second (`ollama run <model> --verbose`), peak VRAM/RAM, `ollama ps` CPU/GPU split, whether the answer is correct (including the value, unit, and period), and whether it cites the right chunk. Add both cross-language directions for the final evaluation.
2. **Concurrent users (M5):** 3–5 simulated users asking at the same time on the demo machine (e.g. a small Python script with `httpx` + `asyncio`). Record median and slowest response time.
3. Save results to `docs/model-comparison.md` and set the defaults per tier in `.env.example`.

---

## 5. LangChain or Build It Ourselves?

### 5.1 What LangChain would actually replace in our system

| Our pipeline step | Our tool | Would LangChain help? |
| :---- | :---- | :---- |
| PDF layout, tables, OCR | Docling + PyMuPDF + Tesseract | **No** — LangChain just wraps these loaders, and we need page/bbox metadata it doesn't preserve well by default |
| Chunking | Docling HybridChunker or our own | Little — its text splitters ignore document structure |
| Embeddings | Sentence Transformers (BGE-M3) | Thin wrapper only |
| Vector + keyword hybrid search with document audience filtering | pgvector + Postgres FTS SQL | **No** — the LangChain PGVector store doesn't do our hybrid search, access rule, and cascading deletes the way our schema needs |
| Reranking | bge-reranker | Thin wrapper only |
| Visual routing (send figure to VLM) | Custom | **No** — custom logic either way |
| Prompt + LLM call + streaming | OpenAI-compatible client | Some convenience |
| Citation validation, strict not-covered blocking | Custom | **No** — custom logic either way |
| Conversation history | Our `messages` table | Small help, but we already store history ourselves |

Most of the difficult parts of this project (layout, OCR, visual routing, access control, page citations, evaluation) are **not things LangChain does for us**.

### 5.2 Comparison

| | Build with direct libraries | Use LangChain |
| :---- | :---- | :---- |
| Learning value for the capstone | High — every step is understood and explainable | Lower — many steps are hidden |
| Code size | ~300–500 lines for the core RAG | Somewhat less glue code |
| Debugging | Plain Python, easy to step through | Many abstraction layers |
| Custom citations / access filter / visual routing | Natural | Has to be built around the framework anyway |
| Stability | Our code changes only when we change it | Frequent API changes between versions |
| Swapping models | One `.env` line (OpenAI-compatible API) | Also easy |
| Tracing | Python logging + saved prompts, inside the company | LangSmith is a hosted service — sending prompts to it would break the on-premise promise unless self-hosted |

### 5.3 Recommendation

**Do not use LangChain as the foundation. Build the RAG pipeline from direct libraries.**

- The project's value is in the parts LangChain doesn't solve. Owning that code makes it easier to evaluate and defend at Capstone I/II.
- Keep each step a small, testable function: `parse → chunk → embed → store → retrieve (with access filter) → rerank → (vision) → generate → validate citations`.
- **Time-boxed re-check at the end of M3:** if a specific feature (e.g. query rewriting, multi-step agents) would take much longer by hand, try LangChain/LangGraph for *that feature only* in a 1–2 day spike, and keep it only if it clearly reduces code without hiding our citation and access logic.
- LlamaIndex was considered for the same reasons and gets the same answer.

---

## 6. Decisions and Next Actions

**Decisions proposed in this document**

| # | Decision |
| :---- | :---- |
| 1 | On-premise, one installation per company; nothing leaves the company network |
| 2 | Document audiences managed by the owning Editor or an Admin, enforced in SQL |
| 3 | Company SSO via Keycloak (OIDC); roles admin / editor / employee |
| 4 | Ollama for development, demo, and small companies; vLLM as the documented scale-up path |
| 5 | Server default models: Qwen3 8B + Qwen2.5-VL 7B; laptops use the 4B/3B tier |
| 6 | Embedding and reranker models on GPU when the server has room; CPU on small machines |
| 7 | No LangChain for the core; re-check at the end of M3 for specific features |

**Next actions**

- [ ] Every member fills in their row in §4.5.
- [ ] Every member installs Ollama and pulls the models for their tier.
- [ ] Run the single-user benchmark (§4.6) and record the results.
- [ ] Set up Keycloak in Docker with a demo realm: roles admin/editor/employee and three demo users.
- [ ] Test Qwen3-VL as a single model on Tier B machines.
- [ ] Choose the demo "company server" laptop (highest tier) and a fallback machine.
- [ ] Draw the final architecture diagram for the M1 report from §1.1.
