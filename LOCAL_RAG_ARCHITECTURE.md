# Group 24 — Architecture, Local LLMs, Hardware, and LangChain

**Project:** Visual Document RAG Assistant
**Phase:** 1 (English first)
**Date:** 30 October 2026
**Companion to:** [TECH_STACK.md](TECH_STACK.md)

This document answers the five open team concerns:

1. [Pipeline & architecture](#1-pipeline--architecture)
2. [Local RAG implementation](#2-local-rag-implementation)
3. [Suitable local models](#3-suitable-local-models)
4. [Hardware considerations](#4-hardware-considerations)
5. [LangChain or build it ourselves?](#5-langchain-or-build-it-ourselves)

---

## 1. Pipeline & Architecture

### 1.1 System overview

Everything runs on one machine for development and the demo.

```mermaid
flowchart TB
    subgraph Browser
        UI[React app<br/>upload · chat · PDF viewer]
    end

    subgraph Backend["FastAPI backend (Python)"]
        API[API layer<br/>auth · documents · chat]
        ING[Ingestion service<br/>background task]
        RET[Retrieval service<br/>hybrid search + rerank]
        GEN[Generation service<br/>prompt · citations · SSE]
        VIS[Vision service<br/>crop · VLM calls]
        EMB[Embedding + reranker<br/>BGE-M3 · bge-reranker<br/>runs on CPU]
    end

    subgraph Local services
        PG[(PostgreSQL + pgvector<br/>Docker)]
        FS[(Local file storage<br/>PDFs · page PNGs · crops)]
        OL[Ollama<br/>LLM / VLM on GPU]
    end

    UI -- REST + SSE --> API
    API --> ING
    API --> RET
    API --> GEN
    ING --> EMB
    ING --> VIS
    RET --> EMB
    GEN --> VIS
    ING --> PG
    ING --> FS
    RET --> PG
    GEN --> PG
    VIS --> FS
    VIS --> OL
    GEN --> OL
```

**Layering rule:** API routers only validate input and call services. Services hold the logic. Only the `database/` and `storage/` modules talk to PostgreSQL and disk. This keeps each part testable on its own and lets team members work in parallel.

### 1.2 Upload → ready (ingestion)

```mermaid
sequenceDiagram
    actor U as User
    participant F as Frontend
    participant A as API
    participant J as Background job
    participant P as PyMuPDF / Docling / Tesseract
    participant M as Ollama (VLM)
    participant D as PostgreSQL

    U->>F: Drop PDF
    F->>A: POST /documents (multipart)
    A->>D: documents.status = uploaded
    A-->>F: 202 Accepted {document_id}
    A->>J: start ingestion
    J->>P: count pages, detect scanned pages, render PNGs
    J->>P: layout + text (OCR only on scanned pages)
    J->>J: chunk text (~500 tokens, keep page + bbox)
    J->>M: describe each figure/table crop (1–2 sentences)
    J->>J: embed chunks + descriptions (BGE-M3, CPU)
    J->>D: insert pages, chunks, vectors
    J->>D: documents.status = ready (or failed + error)
    loop every 2 s
        F->>A: GET /documents/{id}
        A-->>F: status + progress
    end
```

### 1.3 Question → answer

```mermaid
sequenceDiagram
    actor U as User
    participant F as Frontend
    participant A as API
    participant R as Retrieval
    participant V as VLM
    participant L as LLM
    participant D as PostgreSQL

    U->>F: Ask question
    F->>A: POST /conversations/{id}/messages
    A->>R: search(question, user_id)
    R->>D: vector top 20 + keyword top 20 (user's docs only)
    R->>R: merge (RRF) → rerank → top 5
    alt a top hit is a figure / table / scanned page
        A->>V: cropped image + question
        V-->>A: visual reading
    end
    A->>L: prompt = rules + evidence [chunk ids] + question
    L-->>F: streamed tokens (SSE)
    A->>A: keep only citations that match retrieved chunks
    A->>D: save message + citations
    A-->>F: final citations / insufficient-evidence flag
```

### 1.4 Processing budget on a local machine

The GPU can only run one model well at a time, so the pipeline is designed around that:

| Step | Runs on | When |
| :---- | :---- | :---- |
| PDF parsing, OCR | CPU | Upload time |
| Figure descriptions (VLM) | GPU | Upload time, once per figure |
| Embeddings, reranker (small encoder models, see §3.4) | CPU (GPU optional at upload) | Upload time + each question (small) |
| Visual QA (VLM) | GPU | Only if a top hit is visual |
| Answer generation (LLM) | GPU | Every question |

Set `OLLAMA_NUM_PARALLEL=1` and `OLLAMA_MAX_LOADED_MODELS=1` on small GPUs so two models never fight for VRAM.

---

## 2. Local RAG Implementation

### 2.1 What "local" means for us

| Component | Local? | Notes |
| :---- | :---- | :---- |
| PDF parsing / OCR | Yes | Docling, PyMuPDF, Tesseract — all offline |
| Embeddings + reranker | Yes | Downloaded once from Hugging Face, then offline |
| Vector DB | Yes | PostgreSQL + pgvector in Docker |
| LLM + VLM | Yes (default) | Ollama |
| Cloud LLM | **Optional fallback only** | For a demo machine that is too slow. Turned on by `.env`; data then leaves the machine |

**Benefits:** no API cost, documents stay private, works offline at the demo.
**Costs:** slower answers, smaller models (weaker reasoning), setup per laptop.

### 2.2 Why Ollama

- One installer on Windows/macOS/Linux; uses an NVIDIA GPU automatically and **spills to CPU/RAM** when VRAM is too small.
- Serves models over an **OpenAI-compatible API** (`http://localhost:11434/v1`), so our code uses one client for local and cloud.
- Supports vision models (image input) through the same chat endpoint.
- Alternatives considered: **LM Studio** (good GUI, same idea — fine for individual testing), **llama.cpp server** (more control, more setup), **vLLM** (needs Linux and a large GPU; not suitable for laptops).

### 2.3 Getting started (each member)

1. Install Ollama from https://ollama.com/download.
2. Pull the models for your hardware tier (see §4.3), for example:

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

### 2.4 Settings that matter on small machines

| Setting | Value | Why |
| :---- | :---- | :---- |
| Context length (`num_ctx`) | **4096–6144** | 5 chunks × 500 tokens + instructions + answer fit; larger context costs VRAM |
| Quantization | **Q4_K_M** (Ollama default) | ~4× smaller than full precision with small quality loss |
| `OLLAMA_FLASH_ATTENTION=1` | on | Less memory for long prompts |
| `OLLAMA_KV_CACHE_TYPE=q8_0` | on | Halves context memory |
| Image size to VLM | longest side ≤ **1024 px** | Fewer image tokens → faster, less VRAM |
| Qwen3 "thinking" mode | **off** for answers | Thinking tokens add a lot of delay; turn on only for experiments |

---

## 3. Suitable Local Models

Shortlist for an English-first, evidence-only RAG assistant on laptops. All are open-weight and available in Ollama. **Check each model's license and Ollama tag before use** — the model landscape changes monthly.

### 3.1 Answer LLM (text)

| Model | Size on disk (Q4) | Strengths | Weak points |
| :---- | :---- | :---- | :---- |
| **Qwen3 4B** ⭐ default for ≤ 6 GB VRAM | ~2.5 GB | Very strong for its size, good instruction following, multilingual (helps Khmer later) | Can be verbose; disable thinking mode |
| **Qwen3 8B** ⭐ default for ≥ 8 GB VRAM | ~5.2 GB | Noticeably better reasoning and summaries | Doesn't fit fully in 4 GB VRAM |
| Llama 3.2 3B | ~2.0 GB | Fast, stable | Weaker at following "only use evidence" rules |
| Gemma 3 4B | ~3.3 GB | Also accepts images (one model for both roles) | Larger than Qwen3 4B for text-only use |
| Phi-4-mini (3.8B) | ~2.5 GB | Good reasoning per size | English-centric; weak for Khmer later |

### 3.2 Vision-language model (charts, tables, scanned figures)

| Model | Size on disk (Q4) | Notes |
| :---- | :---- | :---- |
| **Qwen2.5-VL 3B** ⭐ default for ≤ 6 GB VRAM | ~3.2 GB | Good at documents, tables, chart labels |
| **Qwen2.5-VL 7B** ⭐ default for ≥ 8 GB VRAM | ~6 GB | Clearly better at reading numbers off charts |
| Qwen3-VL 4B / 8B | ~3.3 / ~6 GB | Newer; can also act as the answer LLM — **test as a single-model option** |
| Gemma 3 4B | ~3.3 GB | Handles text and images; weaker at dense document images than Qwen-VL |

### 3.3 One model or two?

| Option | Pros | Cons |
| :---- | :---- | :---- |
| **Two models** (Qwen3 + Qwen2.5-VL) | Each one is best at its job | On a 4 GB GPU, switching models costs a few seconds of loading each time |
| **One multimodal model** (Qwen3-VL 4B or Gemma 3 4B) | No model switching; simpler setup | Text answers may be slightly weaker |

**Recommendation:** start with two models (the defaults above). On 4 GB GPUs, run the M1/M2 test (§4.4) on **Qwen3-VL 4B as a single model**. If its text answers are close to Qwen3 4B, use the single model on small machines.

### 3.4 Embeddings and reranker (small models, not run in Ollama)

Embedding and reranking **also use language models**. They are a different, much smaller kind than the answer LLM.

#### All models in the system

| Step | Model | Model type | Size | Loaded by | Runs on |
| :---- | :---- | :---- | :---- | :---- | :---- |
| Text chunk → vector | BAAI/bge-m3 | **Encoder** — reads text once, outputs 1024 numbers | ~568M params, ~2.3 GB (fp32) | Sentence Transformers, inside the Python backend | CPU (GPU optional at upload, see below) |
| Re-score top 20 chunks | BAAI/bge-reranker-v2-m3 | **Cross-encoder** — reads question + chunk together, outputs one relevance score | ~568M params, ~2.3 GB | Sentence Transformers (`CrossEncoder`) | CPU |
| Write the answer | Qwen3 4B / 8B | **Generative LLM** — writes text one token at a time | 4B / 8B params | Ollama | GPU |
| Read charts / tables | Qwen2.5-VL 3B / 7B | **Generative VLM** — image + text in, text out | 3B / 7B params | Ollama | GPU |

#### Why encoders can run on the CPU but the LLM can't (on our laptops)

- A **generative LLM** runs the whole model once per output token, so a 300-word answer is about 400 passes through the model. That needs a GPU to feel responsive.
- An **embedding model** runs **once per chunk** and returns a single vector. There is no word-by-word generation, and the model is about 7× smaller than Qwen3 4B.
- A **reranker** also runs once per (question, chunk) pair, and only for the top 20 candidates.

```python
from sentence_transformers import SentenceTransformer, CrossEncoder

embedder = SentenceTransformer("BAAI/bge-m3", device="cpu")   # downloaded once, then offline
vectors = embedder.encode(["chunk 1 text...", "chunk 2 text..."], normalize_embeddings=True)  # shape (2, 1024)

reranker = CrossEncoder("BAAI/bge-reranker-v2-m3", device="cpu")
scores = reranker.predict([("What was 2025 revenue?", "Revenue in 2025 was $4M.")])
```

#### Why the CPU on a 4 GB GPU

On a 4 GB GPU, Qwen3 4B already needs ~3.6 GB. Putting BGE-M3 on the GPU as well (~1.1 GB in fp16) would push part of the answer LLM into system RAM and make **every answer** slower. On the CPU, the embedding cost is small:

| Task | When | Rough CPU cost (i7-12650H, estimate — to be measured) |
| :---- | :---- | :---- |
| Embed the question | Every question | well under 1 s |
| Rerank 20 chunks | Every question | ~1–3 s |
| Embed all chunks of a PDF | Once, at upload (background job) | seconds to a few minutes, depending on page count |

#### GPU use when it helps

| Machine | Upload (bulk embedding) | Question time (embed + rerank) |
| :---- | :---- | :---- |
| Tier A (≥ 8 GB VRAM) | GPU | GPU — everything fits together |
| Tier B (4–6 GB VRAM) | **GPU, if the LLM is not loaded at the time** — then free the VRAM (to be benchmarked) | CPU |
| Tier C (CPU only) | CPU | CPU |

The device is a config value (`EMBEDDING_DEVICE=cpu|cuda`), so each machine can choose without code changes.

---

## 4. Hardware Considerations

### 4.1 How to estimate memory for a model

```
VRAM needed ≈ model file size (Q4)  +  context memory  +  ~0.5 GB overhead
context memory ≈ 0.6 GB per 4k tokens for 4B–8B models (halved with q8_0 KV cache)
```

| Model (Q4_K_M) | Weights | + 4k context | Total ≈ |
| :---- | :---- | :---- | :---- |
| Qwen3 4B | 2.5 GB | 0.6 GB | **~3.6 GB** |
| Qwen2.5-VL 3B (+1 image) | 3.2 GB | 0.6 GB | **~4.3 GB** |
| Qwen3 8B | 5.2 GB | 0.6 GB | **~6.3 GB** |
| Qwen2.5-VL 7B (+1 image) | 6.0 GB | 0.6 GB | **~7.1 GB** |

If the total is larger than the GPU's VRAM, Ollama puts the remaining layers in system RAM. **It still works, but slower** — often 2–5× slower, depending on how much spills.

### 4.2 Requirements by component

| Component | CPU | RAM | GPU | Disk |
| :---- | :---- | :---- | :---- | :---- |
| Backend + Docling + Tesseract | 4+ cores | 4–6 GB while parsing | Not needed | ~3 GB for Docling models |
| BGE-M3 + reranker | 4+ cores | ~3 GB | Optional | ~5 GB |
| PostgreSQL | any | ~0.5 GB | — | grows with documents |
| Frontend dev server | any | ~0.5 GB | — | ~0.5 GB node_modules |
| LLM + VLM (Ollama) | 6+ cores if CPU-only | RAM ≥ model size if spilling | **Most important part** | 6–12 GB of model files |
| **Total minimum** | 6 cores | **16 GB** | 4 GB VRAM (NVIDIA) recommended | **~30 GB free** |

**Notes:**
- RAM is the second limit after VRAM. With 16 GB, avoid running Docker Desktop, Chrome with many tabs, and Ollama all at full load at the same time.
- On **Intel/AMD integrated graphics**, Ollama runs on CPU. It works, just slower.
- On **Apple Silicon**, unified memory is shared: a 16 GB Mac behaves roughly like a 10–12 GB GPU.
- Laptops must be **plugged in** and on a high-performance power plan; on battery the GPU slows down a lot.

### 4.3 Hardware tiers and model choices

| Tier | Typical machine | Answer LLM | VLM | Expected answer time* |
| :---- | :---- | :---- | :---- | :---- |
| **A** | NVIDIA ≥ 8 GB VRAM, 16–32 GB RAM | Qwen3 8B | Qwen2.5-VL 7B | ~3–8 s |
| **B** | NVIDIA 4–6 GB VRAM, 16 GB RAM · Apple Silicon 16 GB | Qwen3 4B | Qwen2.5-VL 3B (or Qwen3-VL 4B for both) | ~5–15 s |
| **C** | CPU only / integrated GPU, 16 GB RAM | Qwen3 4B (or Llama 3.2 3B) | Qwen2.5-VL 3B | ~20–60 s |
| **D** | < 16 GB RAM | Development of UI/backend only; use a Tier A/B teammate's Ollama over the LAN, or the cloud fallback | — | — |

\* Rough estimates for a ~300-word answer with 5 chunks of evidence. **Measure on our machines** — these numbers are for planning, not promises.

Tier D tip: Ollama can serve other laptops on the same Wi-Fi (`OLLAMA_HOST=0.0.0.0`), and teammates just change `LLM_BASE_URL` in `.env`. Only do this on a trusted network.

### 4.4 Measured so far

| Member | CPU | RAM | GPU / VRAM | Tier | Ollama installed |
| :---- | :---- | :---- | :---- | :---- | :---- |
| Laptop 1 (this repo's machine) | Intel i7-12650H (10C/16T) | 16 GB | NVIDIA RTX 3050 Laptop, **4 GB** | **B** | Not yet |
| Member 2 | | | | | |
| Member 3 | | | | | |
| Member 4 | | | | | |
| Member 5 | | | | | |
| Member 6 | | | | | |

**What this means for Laptop 1:** use Qwen3 4B + Qwen2.5-VL 3B (or Qwen3-VL 4B alone) with `num_ctx` 4096 and the q8_0 KV cache. Qwen3 8B will run, but with layers spilled to RAM it will be noticeably slower. Run BGE-M3 on CPU.

**Each member: collect your specs (Windows PowerShell)** and fill in the table:

```powershell
(Get-CimInstance Win32_Processor).Name; [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB); Get-CimInstance Win32_VideoController | % Name; nvidia-smi --query-gpu=name,memory.total --format=csv
```

macOS: Apple menu → About This Mac (chip and memory).

### 4.5 Benchmark protocol (M1 / early M2)

Run the same test on every machine so the results can be compared:

1. 10 fixed English questions over 3 sample PDFs (text, table, chart).
2. For each model candidate in your tier, record: load time, time to first token, tokens per second (`ollama run <model> --verbose` prints this), peak VRAM/RAM, `ollama ps` CPU/GPU split, and whether the answer is correct and cites the right chunk.
3. Save the results to `docs/model-comparison.md`.
4. Pick the defaults per tier and put them in `.env.example`.

---

## 5. LangChain or Build It Ourselves?

### 5.1 What LangChain would actually replace in our system

| Our pipeline step | Our tool | Would LangChain help? |
| :---- | :---- | :---- |
| PDF layout, tables, OCR | Docling + PyMuPDF + Tesseract | **No** — LangChain just wraps these loaders, and we need page/bbox metadata it doesn't preserve well by default |
| Chunking | Docling HybridChunker or our own | Little — its text splitters ignore document structure |
| Embeddings | Sentence Transformers (BGE-M3) | Thin wrapper only |
| Vector + keyword hybrid search, user filter | pgvector + Postgres FTS SQL | **No** — the LangChain PGVector store doesn't do our hybrid search, per-user filter, and cascading deletes the way our schema needs |
| Reranking | bge-reranker | Thin wrapper only |
| Visual routing (send figure to VLM) | Custom | **No** — custom logic either way |
| Prompt + LLM call + streaming | OpenAI-compatible client | Some convenience |
| Citation validation, insufficient-evidence rule | Custom | **No** — custom logic either way |
| Conversation history | Our `messages` table | Small help (memory helpers), but we already store history ourselves |

Most of the difficult parts of this project (layout, OCR, visual routing, page citations, evaluation) are **not things LangChain does for us**. It would mainly save time on the simple glue code.

### 5.2 Comparison

| | Build with direct libraries | Use LangChain |
| :---- | :---- | :---- |
| Learning value for the capstone | High — every step is understood and explainable in the report and defense | Lower — many steps are hidden |
| Code size | ~300–500 lines for the core RAG | Somewhat less glue code |
| Debugging | Plain Python, easy to step through | Many abstraction layers; error messages are harder to trace |
| Custom citations / visual routing | Natural | Has to be built around the framework anyway |
| Stability | Our code changes only when we change it | Frequent API changes between versions |
| Swapping models | One `.env` line (OpenAI-compatible API) | Also easy |
| Tracing / observability | Python logging + saved prompts | LangSmith (a hosted service — sends data out unless self-hosted) |

### 5.3 Recommendation

**Do not use LangChain as the foundation. Build the RAG pipeline from direct libraries.**

- The project's value is in the parts LangChain doesn't solve. Owning that code makes it easier to evaluate and defend at Capstone I/II.
- Keep code organized so each step is a small, testable function: `parse → chunk → embed → store → retrieve → rerank → (vision) → generate → validate citations`.
- **Time-boxed re-check at the end of M3:** if a specific feature (e.g. multi-step agents, query rewriting) would take much longer to build by hand, try LangChain/LangGraph for *that feature only* in a 1–2 day spike, and keep it only if it clearly reduces code without hiding our citation logic.
- LlamaIndex was considered for the same reasons and gets the same answer.

---

## 6. Decisions and Next Actions

**Decisions proposed in this document**

| # | Decision |
| :---- | :---- |
| 1 | Single-machine architecture: React → FastAPI services → PostgreSQL/pgvector + local files + Ollama |
| 2 | Fully local by default; cloud LLM is an `.env` fallback for the demo only |
| 3 | Models chosen per hardware tier (§4.3); default Tier B = Qwen3 4B + Qwen2.5-VL 3B |
| 4 | Embedding and reranker models (small encoders) run in the Python backend on CPU by default; GPU reserved for the LLM/VLM, with optional GPU embedding at upload time |
| 5 | No LangChain for the core; re-check at the end of M3 for specific features |

**Next actions**

- [ ] Every member fills in their row in §4.4.
- [ ] Every member installs Ollama and pulls the models for their tier.
- [ ] Run the benchmark protocol (§4.5) and record the results.
- [ ] Test Qwen3-VL 4B as a single model on Tier B machines.
- [ ] Choose the demo machine (highest tier available) and plan a fallback (second machine or cloud).
- [ ] Draw the final architecture diagram for the M1 report from §1.1.
