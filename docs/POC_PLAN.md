# Proof of Concept (PoC) Plan — 3 Independent Parallel Experiments

**Team:** Group 24  
**Target Milestone:** M3 (Pre-Capstone I Validation)  
**Strategy:** **3 Zero-Blocker Parallel PoCs** in fresh standalone sandbox folders (no shared code, no shared database schema, no cross-team waiting).

---

## 1. Purpose & Non-Coupling Rules

A PoC proves whether candidate technical solutions actually work on messy financial PDFs **before** locking in the final production architecture, folder layout, or database schema.

**Hard Rules for Zero Blockers:**
1. **Fresh Sandbox per PoC:** Build each PoC inside its own isolated directory (e.g., `poc-visual/`, `poc-retrieval/`, `poc-vision-rag/`). Do **not** couple work to incomplete repository scaffolding or unvalidated draft schemas (`models.py`).
2. **Related Technology Stays Together:** Do not split visual cropping away from VLM reading, and do not add fake cross-story stubs.
3. **Only Shared Raw Inputs:** All 3 pairs pull from the same raw public **Edge-Case PDF Pack (6–10 PDFs)** and **20–25 Question Benchmark Matrix** so findings compare apples-to-apples—with **zero code or runtime dependency** between pairs.

```mermaid
flowchart TB
    CORPUS["Shared Raw Inputs (Day 1 Download Only · Zero Shared Code/DB)<br/>6-10 Diverse Financial PDFs (~150-300+ pages) + 20-25 Edge-Case Questions"]

    CORPUS --> S1["Story 1 — Pair A [poc-visual/]<br/>Visual Reading: PyMuPDF + Docling + Tesseract + normal Qwen3<br/>vs. Visual Crops + Qwen2.5-VL"]
    CORPUS --> S2["Story 2 — Pair B [poc-retrieval/]<br/>Hybrid Retrieval: BGE-M3 + BM25/FTS + RRF<br/>+ bge-reranker-v2-m3 + MIN_RELEVANCE_SCORE"]
    CORPUS --> S3["Story 3 — Pair C [poc-vision-rag/]<br/>Vision-First RAG Feasibility: ColPali / ColQwen2<br/>Full-Page Indexing + VLM QA + VRAM/Storage Ceiling"]

    S1 --> DEC["Capstone I Decision & Scorecard<br/>Compare accuracy, edge-case failures, VRAM, and latency -> lock M3/M4 architecture"]
    S2 --> DEC
    S3 --> DEC
```

---

## 2. Shared Edge-Case Corpus & Question Matrix (Apples-to-Apples Stress Test)

Using only 2–3 clean PDFs hides parsing failures, makes retrieval artificially easy, and fails to expose `ColPali`/`ColQwen2` memory blowup. All 3 PoCs evaluate against a richer edge-case set:

### 2.1 PDF Edge-Case Corpus (6–10 Financial PDFs, ~150–300+ Pages)
- **Born-digital annual reports (2–3 companies):** Multi-column prose and cross-company terminology overlap to create real retrieval distractors.
- **Complex table edge cases:** Borderless footnote tables, landscape financial statements, multi-page split balance sheets, parenthetical negatives `(1,240)`, and mixed unit headers (`$ in thousands` vs `$ in millions`).
- **Chart-heavy investor reports:** Bar, grouped-bar, line-trend, and pie/waterfall charts where key values exist **only** inside pixels.
- **Scanned financial PDFs:** At least 1 clean high-DPI scan and 1 skewed/low-DPI or photographed financial statement page.

### 2.2 Question Matrix (20–25 Questions)
| Category | Count | What It Stress-Tests |
| :--- | :---: | :--- |
| **Digital prose & multi-page lookup** | 4 | Narrative retrieval across dense multi-column filings |
| **Complex financial tables** | 4 | Borderless grids, multi-page split headers, negative `(1,240)`, unit precision |
| **Visual-only charts** | 5 | Bar/line/pie/waterfall values absent from body text |
| **Scanned PDF pages** | 4 | Clean scans vs. skewed/degraded scans without embedded digital text |
| **Multi-value calculations** | 3 | YoY deltas, sums, and ratios across cells with explicit units & periods |
| **Out-of-scope / near-miss traps** | 4–5 | Wrong year, wrong company, missing metric, or future forecast |

---

## 3. PoC Scope Boundaries

| In Scope (Prove Now) | Out of Scope (Defer to Production Build) |
| :--- | :--- |
| 6–10 diverse financial PDFs (~150–300+ pages) + 20–25 test questions | Production backend repo layout & final SQLAlchemy/Alembic schema |
| Head-to-head local model & tool accuracy, VRAM, and latency benchmarks | Keycloak SSO, RBAC enforcement in SQL, and collection UI |
| Standalone Python scripts / notebooks per PoC track | FastAPI SSE streaming, Redis + RQ worker queues, React wiring |
| Local execution only (Ollama + local Hugging Face checkpoints) | Khmer / bilingual Q&A (Prototype 2) |

---

## 4. The 3 Independent Parallel PoCs (6 Members = 2 per Story)

### Story 1 — Visual Document Reading PoC (Parsing + `Qwen3` vs. Visual Crops + `Qwen2.5-VL`)
* **Pair A (2 Members):** Taing Sothyvan, Hem Eamsocheat
* **Fresh Sandbox:** `poc-visual/`
* **Core Question:** Where do `PyMuPDF + Docling TableFormer + Tesseract` paired with a **text-only LLM (`normal Qwen3`)** extract financial values accurately, and where do we strictly need **cropped images + `Qwen2.5-VL`** (charts, borderless tables, skewed scans)?
* **Subtasks:**
  1. **Setup page rendering, region crops & edge-case PDF test pack (`PyMuPDF`):** Collect the 6–10 PDFs covering bordered/borderless/multi-page tables, charts, and clean/skewed scans; extract page PNGs and crop regions with coordinates.
  2. **Benchmark `Docling TableFormer` + `Tesseract OCR` -> `normal Qwen3`:** Parse digital/scanned pages into Markdown/OCR text and test answering table & scan questions using text-only `Qwen3` (`4b`/`8b`); catalog exact header, negative-sign `(1,240)`, or alignment breaks.
  3. **Benchmark visual crops -> `Qwen2.5-VL` (`3b` vs `7b`) head-to-head:** Run `Qwen2.5-VL` via Ollama on chart crops and complex/scanned table crops; compare accuracy, VRAM footprint, and latency directly against the Docling/Tesseract + `normal Qwen3` baseline.
  4. **Publish Visual Reading Verdict (`visual-findings.md`):** Document per-category pass rates (digital tables, borderless/split tables, charts, clean/skewed scans), VRAM, speed, and the recommended routing boundary between text parsing and VLM.
* **Done When (100% Independent):**
  - Head-to-head metrics recorded across all table, chart, and scan edge cases using both paths.
  - Clear evidence showing which cases `normal Qwen3` handles vs. where `Qwen2.5-VL` is strictly necessary.

---

### Story 2 — Hybrid Retrieval & Reranking PoC
* **Pair B (2 Members):** Seu PuthPissoth, Yeat David
* **Fresh Sandbox:** `poc-retrieval/`
* **Core Question:** Does Hybrid Retrieval (`BGE-M3` dense + `BM25/FTS` keyword + `RRF`) + Cross-Encoder Reranking (`bge-reranker-v2-m3`) reliably surface the right financial chunks across a multi-company corpus, and can normalized reranker scores separate answerable queries from near-miss out-of-scope traps?
* **Safeguards Built Into This PoC:**
  - *Clean chunk fixture quality:* Avoid sloppy naive PDF dumps that shred tables; prepare clean prose + structured Markdown table chunks from the 6–10 PDFs (using `Docling`/`pymupdf4llm` or curated extractions) plus cross-company distractors.
  - *Dual-model memory check:* Measure RAM/VRAM with `bge-m3` (~560M params) and `bge-reranker-v2-m3` (~560M params) separated between index time vs. query time.
  - *Normalized score calibration:* Apply sigmoid (`normalize=True`) to raw reranker logits to evaluate `MIN_RELEVANCE_SCORE` on near-miss traps (wrong year / missing metric).
  - *Financial tokenization tests:* Explicitly test exact numbers (`$14,200`, `(1,240)`), form codes (`10-K`), and periods (`FY2024`) in BM25/FTS.
  - *(Note: Production SQL RBAC `WHERE` filtering is intentionally deferred to backend integration after PoC.)*
* **Subtasks:**
  1. **Prepare clean multi-PDF retrieval corpus & 20–25 query-target pairs:** Extract clean prose + Markdown table chunks from the 6–10 PDFs into a simple local store (SQLite/in-memory/FAISS or lightweight PG) and map expected pages/chunks for all queries including near-miss out-of-scope traps.
  2. **Compare Dense (`BGE-M3`) vs. Keyword (`BM25/FTS`) on financial tokens:** Benchmark dense-only vs. keyword-only search, explicitly testing punctuation/number edge cases (`$14,200`, `(1,240)`, `10-K`, `FY2024`).
  3. **Implement RRF (`k=60`) + `bge-reranker-v2-m3` & calibrate `MIN_RELEVANCE_SCORE`:** Fuse top candidates, rerank top-20 -> top-5 with normalized sigmoid scores, measure score separation between relevant hits vs. near-miss traps, and log peak RAM/VRAM.
  4. **Publish Retrieval Verdict (`retrieval-findings.md`):** Report Recall@5, MRR, per-query latency, CPU vs. GPU runtime, memory usage, and recommended `MIN_RELEVANCE_SCORE` range.
* **Done When (100% Independent):**
  - Dense vs. BM25 vs. Hybrid+Reranked Recall@5 and MRR measured across all 20–25 queries on the multi-company corpus.
  - Financial punctuation edge cases, RAM/VRAM footprint, and calibrated `MIN_RELEVANCE_SCORE` behavior documented.

---

### Story 3 — Vision-First RAG Feasibility PoC (`ColPali` / `ColQwen2`)
* **Pair C (2 Members):** Saoly Thang, Tiek Chhunhour
* **Fresh Sandbox:** `poc-vision-rag/`
* **Core Question:** Does **Vision-First RAG** (`ColPali` / `ColQwen2` multi-vector page-image retrieval + direct VLM answering—skipping Docling, OCR, and text chunking completely) beat our parsing + text-hybrid stack on accuracy, and can it physically survive on our 4–12 GB team hardware at **150–300+ pages**?
* **Subtasks:**
  1. **Index the full 6–10 PDFs (150–300+ pages) as page images (`ColPali` / `ColQwen2`):** Render pages directly to images and build the multi-vector visual patch index with zero text parsing, OCR, or chunking.
  2. **Stress-test indexing speed, storage & VRAM limits:** Measure indexing minutes per PDF, total index RAM/disk footprint (`vectors/page × total pages`), and peak VRAM (comparing FP16 vs. 4-bit quantization on team laptops, including 4 GB VRAM tiers).
  3. **Evaluate visual page retrieval & VLM QA on the 20–25 edge-case questions:** Run top-$k$ page retrieval + direct VLM answering across dense balance sheets, multi-page split tables, visual charts, clean/skewed scans, and near-miss unanswerable traps.
  4. **Publish Vision-First Verdict (`vision-first-findings.md`):** Present a quantitative Go/No-Go scorecard comparing Vision-First (`ColPali`/`ColQwen2`) vs. Parsing + Hybrid Text/Selective-VLM (Stories 1 & 2) across accuracy by category, hardware feasibility, and latency.
* **Done When (100% Independent):**
  - All 150–300+ pages indexed (or exact OOM/scaling ceiling measured and documented).
  - Full 20–25 question edge-case benchmark completed with per-category accuracy, index size, VRAM, and latency recorded.

---

## 5. Summary: What the Team Gains After All 3 PoCs Finish

Instead of forcing one unverified pipeline onto draft scaffolding, Group 24 gets empirical evidence across three parallel tracks to make final Capstone I architectural decisions:
- **Story 1 proves** when cheap `Docling + Tesseract + normal Qwen3` works and where `Qwen2.5-VL` crops are mandatory.
- **Story 2 proves** hybrid retrieval precision on dense multi-company filings, RAM/VRAM budget for `BGE-M3` + reranker, and whether `MIN_RELEVANCE_SCORE` blocks out-of-scope traps.
- **Story 3 proves** whether Vision-First (`ColPali`/`ColQwen2`) wins cleanly enough—and fits local VRAM/disk—or whether our hardware ceiling justifies deferring it in favor of Story 1 + Story 2.
