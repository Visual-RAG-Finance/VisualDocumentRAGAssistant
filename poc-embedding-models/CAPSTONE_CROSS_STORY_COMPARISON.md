# Group 24 — Capstone I Cross-Story PoC Comparison (`450`-Page Shared Corpus)

> **Shared Benchmark:** 7 Financial PDFs (`450` pages) · **24 Shared Questions** (`data/questions.json`, commit `b102fee`)  
> **Pairs:**
> - **Story 1 — Pair A (`poc-visual/`):** Taing Sothyvan, Hem Eamsocheat *(Parsing + `Qwen3` vs. Visual Crops + `Qwen2.5-VL`)*
> - **Story 2 — Pair B (`poc-retrieval/`):** Seu PuthPissoth, Yeat David *(Hybrid `BGE-M3 + BM25 + RRF + bge-reranker-v2-m3`)*
> - **Story 3 — Pair C (`poc-vision-rag/`):** Saoly Thang, Tiek Chhunhour *(Vision-First `ColQwen2` + `Qwen2.5-VL`)* — **Pre-filled**

---

## How to Fill This Out (For Pair A & Pair B)

1. Confirm you ran against the **exact same 7 PDFs (`450` pages)** and **24 questions (`Q01–Q24`)** from `data/questions.json`.
2. Fill in your `[TBD]` cells in Tables 1–3 and add 2–3 key takeaways in Section 4.
3. Send the updated Markdown back so we can merge it into the final Capstone I slide deck and `vision-first-findings.md`.

---

## 1. Overall Cross-Story Scorecard

| Dimension | Story 1 *(Pair A — Visual Reading)* | Story 2 *(Pair B — Hybrid Retrieval)* | Story 3 *(Pair C — Vision-First `ColQwen2`)* |
| :--- | :---: | :---: | :--- |
| **Core Stack** | `PyMuPDF + Docling + Tesseract + Qwen3` vs. `Crops + Qwen2.5-VL` | `BGE-M3 + BM25/FTS + RRF + bge-reranker-v2-m3` | `ColQwen2` (4-bit NF4) + `Qwen2.5-VL:3b` (`768 px`) |
| **Retrieval Hit@1** | *N/A or TBD* | **`45.0%`** (`9/20` reranked) · **`55.0%`** (`11/20` RRF) | **`90.0%`** (`18/20`) |
| **Retrieval Hit@5 / Recall@5** | *N/A or TBD* | **`75.0%` Hit@5** (`15/20`) · **`70.0%` Rec@5** *(**`88.2%`** `15/17` excl. 3 zero-text scan Qs)* | **`95.0%`** (`19/20`) |
| **Retrieval MRR** | *N/A or TBD* | **`0.575`** reranked · **`0.613`** pre-rerank RRF | **`0.925`** |
| **QA Accuracy (20 Answerable)** | *[TBD — Text vs. Crop VLM]* | *N/A (retrieval-only PoC; no LLM generation)* | **`30.0%` strict** (`6/20`) · `50.0%` w/ partial (`+4` partial) |
| **Out-of-Scope Refusal (`Q21–Q24`)** | *[TBD]* | **`50.0%`** (`2/4` at `MIN_RELEVANCE_SCORE = 0.50`; `Q21`/`Q23` refused, `Q22`/`Q24` year traps) | **`75.0%`** (`3/4` `NOT_COVERED`; `Q24` year trap) |
| **Peak VRAM / RAM** | *[TBD]* | **`2.56 GB` VRAM** (`fp16` alloc; `3.82 GB` resv.) · **`3.48 GB` RAM** | **`2.93 GB` VRAM** (4-bit GPU) · `82.8 MB` index RAM |
| **Index / Parse Time (`450p`)** | *[TBD]* | **`19.29s`** (`1.10s` parse + `18.11s` `BGE-M3` + `0.09s` idx; `421/450p` extracted) | **`16.69 min`** (4-bit GPU) · `40.50s` PNG render |
| **Index Disk Size (`450p`)** | *[TBD]* | **`3.20 MB`** (`2.04 MB` `embeddings.npy` + `1.16 MB` `chunks.json`) | **`83.02 MB`** (`339,142` patch vectors) |
| **Avg Query Latency** | *[TBD]* | **`0.32s/query`** (`0.021s` Hybrid RRF + `0.300s` Reranker, `top_k=10`) | **`20.12s/query`** (`1.29s` ret + `18.83s` GPU VLM) |
| **Role in Final System** | *[TBD]* | **Core retrieval backbone (`52×` faster index, `26×` smaller disk); pair with Story 1 OCR/Docling** | **Defer full-page VLM to Phase 2; use selective crop/scan routing** |

---

## 2. Per-Category Accuracy Comparison (`24` Shared Questions)

| Category | Qs | Story 1 — Text (`Qwen3`) | Story 1 — Visual Crop (`Qwen2.5-VL`) | Story 2 — Hybrid (`Recall@5 / MRR`) | Story 3 — Retrieval (`Hit@1 / Hit@5`) | Story 3 — VLM QA (`Strict`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`digital_prose`** (`Q01–Q04`) | 4 | *[TBD]* | *[TBD]* | **100% Hit@5 · 87.5% Rec@5 (`0.875`)** | **100% / 100%** (`1.000`) | **75.0%** (`3/4`, `1` partial) |
| **`complex_table`** (`Q05–Q08`) | 4 | *[TBD]* | *[TBD]* | **75.0% / `0.417`** (`3/4` Hit@5) | **100% / 100%** (`1.000`) | **25.0%** (`1/4`, `3` false refusal) |
| **`visual_chart`** (`Q09–Q13`) | 5 | *[TBD]* | *[TBD]* | **100% / `1.000`** (`5/5` Hit@1 via slide text) | **100% / 100%** (`1.000`) | **20.0%** (`1/5`, `2` partial) |
| **`scanned_page`** (`Q14–Q17`) | 4 | *[TBD]* | *[TBD]* | **25.0% / `0.125`** (`1/4`; `Q14–Q15` 0-text PDF) | **75.0% / 100%** (`0.875`) | **25.0%** (`1/4`, `1` partial) |
| **`calculation`** (`Q18–Q20`) | 3 | *[TBD]* | *[TBD]* | **66.7% Hit@5 · 50.0% Rec@5 (`0.278`)** *(`2/2` non-scan)* | **66.7% / 66.7%** (`0.667`) | **0.0%** (`0/3`) |
| **`out_of_scope`** (`Q21–Q24`) | 4 | *[TBD]* | *[TBD]* | **50.0% refusal** (`2/4` at `>= 0.50`) | — | **75.0% refusal** (`3/4`) |
| **Overall** | **24** | *[TBD]* | *[TBD]* | **75.0% Hit@5 · 70.0% Rec@5 (`0.575`)** *(**88.2%** non-scan)* | **90.0% / 95.0% (`0.925`)** | **30.0% ans. (`6/20`) · 37.5% total (`9/24`)** |

---

## 3. Hardware, Storage & Latency Comparison (`450` Pages)

| Track & Hardware Tier | Precision / Setup | Prep / Index Time (`450p`) | Peak VRAM / RAM | Disk Footprint | Avg Query Latency | Fits 4 GB Laptop? |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Story 1 (Pair A)** — *[Hardware]* | *[TBD]* | *[TBD]* | *[TBD]* | *[TBD]* | *[TBD]* | *[TBD]* |
| **Story 2 (Pair B)** — RTX 4050 6 GB | `BGE-M3` + `bge-reranker-v2-m3` **FP16** + `FAISS` + `BM25` (`top_k=10 → 5`) | **`19.29s`** (`1.10s` parse + `18.11s` embed + `0.09s` idx) | **`2.56 GB` VRAM** (`3.82 GB` resv.) · `3.48 GB` RAM | **`3.20 MB`** idx + `1.01 MB` JSONs | **`0.32s`** (`0.021s` RRF + `0.300s` Rerank) | **Yes** (`fp16` fits 4 GB; `fp32` spills at `5.97 GB`) |
| **Story 3 (Pair C)** — RTX 3050 4 GB | `ColQwen2` **4-bit NF4** + `qwen2.5vl:3b` (`768 px`) | `40.50s` render + **`16.69 min`** index | **`2.93 GB` VRAM** | `142.1 MB` PNG + **`83.02 MB`** idx | **`20.12s`** (`1.29s` ret + `18.83s` VLM) | **Yes** (`0` OOM, `~1.17 GiB` free) |
| **Story 3 (Pair C)** — RTX 3050 4 GB | `ColQwen2` **FP16** *(20p probe)* | `~2.44 hrs` projected (`8.76×` slower) | **`4.97 GB` VRAM** *(spill / OOM)* | `~83 MB` idx | — | **No** (exceeds 4 GB at load) |
| **Story 3 (Pair C)** — CPU-only | `ColQwen2` **BF16** *(4p probe)* + CPU VLM | `~17.24 hrs` projected (`62.0×` slower) | CPU RAM | `~83 MB` idx | `67.7–86.5s` VLM (1 img) | N/A (too slow) |

---

## 4. Key Failure Modes & Architecture Takeaway (Per Pair)

### Story 1 — Pair A (`poc-visual/`)
- **Where `Docling + Tesseract + Qwen3` succeeded / failed:** *[TBD]*
- **Where `Visual Crops + Qwen2.5-VL` helped:** *[TBD]*
- **Recommended routing rule:** *[TBD]*

### Story 2 — Pair B (`poc-retrieval/`)
- **Dense vs. BM25 vs. Hybrid+Reranker impact:** On the `20` answerable shared questions (`top_k=10 → 5`), `BGE-M3` Dense alone reached `65.0%` Hit@5 (`MRR 0.558`), `BM25` reached `70.0%` Hit@5 (`MRR 0.610`), `Hybrid RRF` reached `70.0%` Hit@5 with the highest **`MRR 0.613`** (`55.0%` Hit@1), and `Hybrid + bge-reranker-v2-m3` achieved the highest **Hit@5 (`75.0%`, `15/20`; `70.0%` Recall@5)** by lifting `complex_table` from `50% → 75%`. Three of the `5` misses (`Q14`, `Q15`, `Q20`) come from `Annual-Audit-Report-2023-2024.pdf` (21-page zero-text scan skipped by PyMuPDF); excluding those `3` unscanned questions, Hybrid+Reranker achieves **`88.2%` Hit@5 (`15/17`)** and **`100%` Hit@1 (`5/5`)** on `visual_chart` pages (matched via slide titles/axis labels).
- **Recommended `MIN_RELEVANCE_SCORE` threshold:** **`0.50`** on `bge-reranker-v2-m3` sigmoid probability (`[0, 1]`). All `15` answerable hits scored `0.767–1.000` (lowest hit `0.767` on `Q10`), whereas absent-entity out-of-scope queries scored `0.206` (`Q21` Tesla) and `0.069` (`Q23` NVIDIA)—yielding `100%` (`2/2`) absent-entity refusal with `0%` false refusals on answerable hits. However, in-corpus future-year traps (`Q22` MSCI FY2026 = `0.945`, `Q24` El Paso FY2025 = `0.998`) still score high because the entity matches FY2024 passages, proving retrieval thresholds must be paired with LLM-side date/scope checking.
- **Financial punctuation / table token findings:** Regex BM25 tokenization preserving numbers, percentages, and hyphenated terms (`[a-zA-Z]+(?:['-][a-zA-Z]+)*|\d+(?:[.,]\d+)*%?`) tripled `complex_table` Hit@5 over Dense-only (`25.0% → 75.0%`). The two non-scan misses (`Q08` MSC slide 28 cash-flow table; `Q17` Rwanda Appendix 2 OCR-noisy table) show raw PyMuPDF text loses multi-column table alignment and cannot read image-only scans—confirming Story 2 should sit downstream of Story 1's `Docling + Tesseract` parser and serve as the ultra-fast (`19.3s` index, `3.2 MB` disk, `0.32s/query`) core retrieval engine.

### Story 3 — Pair C (`poc-vision-rag/`) *(Pre-filled)*
- **`ColQwen2` 4-bit retrieval is strong (`95.0%` Hit@3/5, `MRR 0.925`):** Placed the exact target page in Top-3 for `19/20` answerable questions (including `4/4` on zero-text & image-heavy scans) while fitting inside `2.93 GB` VRAM.
- **`qwen2.5vl:3b` @ `768 px` full-page reading is the bottleneck (`30.0%` strict QA):** Shrinking full pages to `768 px` to avoid 4 GB VRAM OOM blurred dense tables and scans, causing `7` false `NOT_COVERED` refusals and `6` chart/column/math errors (`13/14` total failures).
- **Verdict (`SCRUM-209`):** **Defer full end-to-end Vision-First RAG to Phase 2.** Use Story 1 + Story 2 as the core text/table pipeline and route only visual charts and zero-text scanned pages as **high-resolution cropped regions** (not `768 px` full pages) to `Qwen2.5-VL`.
