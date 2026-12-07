# High-Signal Research Papers for PoC Stories & Capstone Defense

**Project:** Finance Visual Document RAG Assistant (Group 24)  
**Aligned Plan:** [`docs/POC_PLAN.md`](docs/POC_PLAN.md) (3 Independent Parallel PoCs + 6–10 PDF / 20–25 Question Stress Corpus)  
**Quality Standard:** The 6 Pillars of a Great CS & Software Engineering Paper  
**Recency Standard:** Prioritizes peer-reviewed & open-artifact research from **2022–2026** (retaining only foundational classics where mathematically required, paired with recent empirical evaluations).

---

## The 6 Pillars Evaluation Framework

Every paper in this list passes the **6 Pillars** and avoids common CS/SE rejection red flags:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        THE 6 PILLARS OF RIGOROUS CS & SE PAPERS                        │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ 1. Real, Sharply Defined Problem : Solves a concrete engineering bottleneck, not hype. │
│ 2. Clear Novelty & Significance  : Meaningful advance or trade-off that generalizes.   │
│ 3. Technical Soundness & Rigor   : Strong baselines, real workloads, ablation studies.  │
│ 4. Radical Honesty on Limits     : Explicit threats to internal/external/construct     │
│                                    validity and known failure modes.                   │
│ 5. Open Artifacts & Code         : Public weights, benchmarks, replication scripts.    │
│ 6. High-Signal Communication     : Clear running examples, self-contained figures, and │
│                                    synthesized related work over laundry lists.        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

**Red Flags Filtered Out:**
* *Overclaiming:* Excluded papers claiming general mastery while testing only on small or synthetic toy splits.
* *Missing/Weak Baselines:* Excluded papers not compared against strong recent open-weights models or BM25/hybrid baselines.
* *Under-specified Methodology:* Excluded closed-weight or closed-dataset papers that cannot be reproduced locally.
* *Salami Slicing:* Excluded incremental prompt-tweaking preprints lacking technical depth.

---

# STORY 1: Visual Reading PoC (`poc-visual/`)

**Pair A:** Taing Sothyvan, Hem Eamsocheat ([SCRUM-195](https://visual-rag.atlassian.net/browse/SCRUM-195))  
**Core PoC Question:** Where do `PyMuPDF + Docling TableFormer + Tesseract OCR -> normal text Qwen3` extract financial values cleanly, and where do we strictly need `visual crops -> Qwen2.5-VL` (charts, borderless/split tables, skewed scans)?  
**Edge Cases Targeted:** Multi-column tables, borderless grids, multi-page balance sheets, negative parentheses `(1,240)`, bar/line/pie charts, and skewed scans.

---

### 1. Docling Technical Report
* **Authors & Venue:** Auer, Lysak, Nassar, Dolfi, et al. (IBM Research) — *2024*
* **Link / Artifact:** [arXiv:2408.09869](https://arxiv.org/abs/2408.09869) | [GitHub: DS4SD/docling](https://github.com/DS4SD/docling)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* General PDF parsers shred tabular layout into linear strings, while full-page VLM parsing is too slow for multi-hundred-page enterprise ingestion.
  * *Pillar 2 (Novelty):* Unifies fast PDF backend parsing with layout detection (DocLayNet) and table structure recovery (TableFormer) into clean Markdown/JSON with bounding boxes.
  * *Pillar 3 (Evaluation):* Benchmarked on enterprise PDFs showing 2–4× higher throughput than deep end-to-end pipelines while preserving structural layout.
  * *Pillar 4 (Limitations):* Degraded scans fail without an explicit OCR fallback, and non-textual charts produce image regions without extracted data values.
  * *Pillar 5 (Open Artifacts):* Fully open-source local Python library under MIT license.
* **PoC 1 Application:** Primary parsing engine in the `Docling -> normal Qwen3` baseline (`SCRUM-199`).

---

### 2. TableFormer: Table Structure Understanding with Transformers
* **Authors & Venue:** Nassar, Livathinos, Lysak, & Staar (IBM Research) — *CVPR 2022*
* **Link / Artifact:** [arXiv:2203.01017](https://arxiv.org/abs/2203.01017) | Integrated in Docling
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Earlier heuristic or vision-mask table parsers lose row/column span alignments on nested financial headers.
  * *Pillar 2 (Novelty):* End-to-end transformer predicting structural cell tags while directly regressing exact 2D cell bounding boxes.
  * *Pillar 3 (Evaluation):* Evaluated via Tree-Edit-Distance similarity (TEDS) on PubTabNet across both bordered and complex span tables.
  * *Pillar 4 (Limitations):* Candidly documents degraded accuracy on borderless financial tables with implicit whitespace alignment and slower CPU runtime.
  * *Pillar 5 (Open Artifacts):* Open weights embedded directly inside Docling.
* **PoC 1 Application:** Explains why Docling fails on certain borderless/split balance sheets during Pair A's failure cataloging (`SCRUM-199`).

---

### 3. PubTables-1M: Towards Comprehensive Table Extraction from Unstructured Documents
* **Authors & Venue:** Smock, Rohrer, & Smith (Microsoft) — *CVPR 2022*
* **Link / Artifact:** [arXiv:2110.00061](https://arxiv.org/abs/2110.00061) | [GitHub: microsoft/table-transformer](https://github.com/microsoft/table-transformer)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Legacy table datasets suffered from misaligned bounding boxes and noisy headers, inflating error rates when measuring TSR accuracy.
  * *Pillar 2 (Novelty):* Introduces a 1M-table canonicalized benchmark plus the **GriTS** (Grid Table Similarity) metric separating structural accuracy from OCR text errors.
  * *Pillar 3 (Evaluation):* Thorough DETR-based Table-Transformer (TATR) ablations across cell, column, and spanning-header metrics.
  * *Pillar 4 (Limitations):* Multi-page spanning financial statements and rotated pages remain challenging failure cases.
  * *Pillar 5 (Open Artifacts):* MIT-licensed models, dataset, and GriTS evaluation scripts.
* **PoC 1 Application:** Gives Pair A a clean way to separate *table structure* errors from *OCR character* errors when evaluating `Docling` vs `Qwen2.5-VL`.

---

### 4. OmniDocBench: Benchmarking Diverse PDF Document Parsing with Comprehensive Annotations
* **Authors & Venue:** Ouyang, Qu, Zhou, Zhu, et al. (Shanghai AI Lab) — *CVPR 2025*
* **Link / Artifact:** [arXiv:2412.07626](https://arxiv.org/abs/2412.07626) | [GitHub: opendatalab/OmniDocBench](https://github.com/opendatalab/OmniDocBench)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Parsing benchmarks evaluated single document types (only academic PDFs or only receipts), hiding cross-domain fragility on financial reports, magazines, and scans.
  * *Pillar 2 (Novelty):* Comprehensive multi-domain benchmark covering 9 document sources with dense component-level annotations (tables, charts, formulas, reading order, scans).
  * *Pillar 3 (Evaluation):* Systematically compares pipeline parsers (MinerU, Marker, Docling/Mathpix) head-to-head against end-to-end VLMs across clean, fuzzy, and complex layouts.
  * *Pillar 4 (Limitations):* High annotation overhead; component-by-component evaluation requires careful matching of reading order variations.
  * *Pillar 5 (Open Artifacts):* Public dataset and standardized evaluation scripts on GitHub.
* **PoC 1 Application:** Direct methodological template for Pair A's `visual-findings.md` scorecard comparing `Docling/Tesseract` vs `Qwen2.5-VL` per category (`SCRUM-201`).

---

### 5. MinerU: An Open-Source Solution for Precise Document Content Extraction
* **Authors & Venue:** Wang, Xu, He, et al. (OpenDataLab / Shanghai AI Lab) — *2024*
* **Link / Artifact:** [arXiv:2409.18839](https://arxiv.org/abs/2409.18839) | [GitHub: opendatalab/MinerU](https://github.com/opendatalab/MinerU)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Open-source PDF extractors fail unpredictably on multi-column academic/financial layouts, header/footer noise, and embedded equations.
  * *Pillar 2 (Novelty):* Combines layout detection, formula parsing (UniMERNet), table recognition, and reading-order post-processing via `PDF-Extract-Kit` to emit clean Markdown/JSON.
  * *Pillar 3 (Evaluation):* Evaluated across diverse multi-column and formula-dense PDFs against Marker and PyMuPDF heuristics.
  * *Pillar 4 (Limitations):* Heavy GPU model stack compared to pure PyMuPDF; still fails on distorted scans or borderless implicit tables.
  * *Pillar 5 (Open Artifacts):* Open-source codebase (`magic-pdf` / `MinerU`) widely used as a modern parsing baseline.
* **PoC 1 Application:** Optional sanity-check comparator if Docling breaks on multi-column reading order in Pair A's edge-case PDFs.

---

### 6. DocLayNet: A Large Human-Annotated Dataset for Document-Layout Analysis
* **Authors & Venue:** Pfitzmann, Auer, Dolfi, et al. (IBM Research) — *KDD 2022*
* **Link / Artifact:** [arXiv:2206.01062](https://arxiv.org/abs/2206.01062) | [GitHub: DS4SD/DocLayNet](https://github.com/DS4SD/DocLayNet)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Scientific-paper layout datasets (PubLayNet) generalize poorly to financial annual reports with wide tables, footnotes, and irregular headers.
  * *Pillar 2 (Novelty):* 80,863 human-annotated pages across 6 document types—explicitly featuring **Financial Reports**—with 11 semantic region classes (`Table`, `Picture`, `Footnote`, `Text`).
  * *Pillar 3 (Evaluation):* Benchmarks Mask R-CNN and YOLOv5 per class, exposing exactly where financial table and footnote boxes overlap.
  * *Pillar 4 (Limitations):* High annotation ambiguity on dense multi-level financial footnotes.
  * *Pillar 5 (Open Artifacts):* Publicly licensed dataset and training splits.
* **PoC 1 Application:** Defines the exact layout region boundaries (`Table` vs `Picture` vs `Footnote`) used when PyMuPDF crops regions (`SCRUM-198`).

---

### 7. LORE: Logical Location Regression Network for Table Structure Recognition
* **Authors & Venue:** Huang, Chen, Lv, et al. — *AAAI 2023*
* **Link / Artifact:** [arXiv:2303.03730](https://arxiv.org/abs/2303.03730)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Visual bounding boxes alone do not define logical cell relationships when financial tables contain empty spacer cells or multi-row/column spans.
  * *Pillar 2 (Novelty):* Jointly regresses both spatial cell coordinates and logical row/column grid indices `(r1, r2, c1, c2)`.
  * *Pillar 3 (Evaluation):* Outperforms prior structural baselines on complex multi-span tables (FinTabNet / TableBank) with clear ablations.
  * *Pillar 4 (Limitations):* Sensitive to skewed/rotated scans if page deskewing is omitted.
  * *Pillar 5 (Open Artifacts):* Open-source PyTorch training/evaluation code.
* **PoC 1 Application:** Explains why skewed scans (`SCRUM-198`) break spatial-to-logical table parsing and justify falling back to `Qwen2.5-VL`.

---

### 8. Qwen2.5-VL Technical Report
* **Authors & Venue:** Bai, Chen, Liu, Wang, et al. (Alibaba Group) — *2025*
* **Link / Artifact:** [arXiv:2502.13923](https://arxiv.org/abs/2502.13923) | [GitHub: QwenLM/Qwen2.5-VL](https://github.com/QwenLM/Qwen2.5-VL)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Fixed-resolution vision encoders downsample high-DPI financial tables and charts into blurry thumbnails, erasing decimal digits and axis labels.
  * *Pillar 2 (Novelty):* Native dynamic-resolution Vision Transformer with windowed attention, document HTML/Markdown structure parsing, and explicit 2D bounding-box localization (`3B` / `7B` / `72B`).
  * *Pillar 3 (Evaluation):* Strong open-weights performance on DocVQA, ChartQA, InfoVQA, and complex document parsing benchmarks.
  * *Pillar 4 (Limitations):* Processing full high-DPI pages consumes thousands of vision tokens and VRAM; passing **cropped regions** keeps memory bounded on 4–8 GB GPUs.
  * *Pillar 5 (Open Artifacts):* Apache-2.0 weights directly pullable in Ollama (`qwen2.5vl:3b`, `qwen2.5vl:7b`).
* **PoC 1 Application:** Core VLM candidate evaluated head-to-head against `Docling/Tesseract + normal Qwen3` (`SCRUM-200`).

---

### 9. Qwen3 Technical Report
* **Authors & Venue:** Yang, Li, Yang, Zhang, et al. (Qwen Team, Alibaba Cloud) — *2025*
* **Link / Artifact:** [arXiv:2505.09388](https://arxiv.org/abs/2505.09388) | [GitHub: QwenLM/Qwen3](https://github.com/QwenLM/Qwen3)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Small open-weights models (~4B–8B) historically struggled with multi-step arithmetic and instruction adherence compared to frontier models.
  * *Pillar 2 (Novelty):* Unified dense/MoE architecture (`4B`, `8B`, `14B`, `32B`) featuring seamless toggling between fast non-thinking mode and explicit step-by-step reasoning (`thinking`) mode.
  * *Pillar 3 (Evaluation):* Rigorous benchmarks across mathematical reasoning (MATH, AIME), instruction following, and multilingual accuracy under fair compute controls.
  * *Pillar 4 (Limitations):* Completely text-only (`Qwen3` cannot inspect PNGs); thinking mode significantly increases latency on 4B local CPUs/GPUs if enabled unconditionally.
  * *Pillar 5 (Open Artifacts):* Open-weights under Apache-2.0 (`ollama run qwen3:4b` / `qwen3:8b`).
* **PoC 1 Application:** The exact **text-only baseline (`normal Qwen3`)** receiving Docling Markdown and Tesseract OCR strings (`SCRUM-199`) to prove when VLM is unnecessary vs mandatory.

---

### 10. Qwen3-VL Technical Report
* **Authors & Venue:** Qwen Team (Alibaba Group) — *2025*
* **Link / Artifact:** [arXiv:2511.21631](https://arxiv.org/abs/2511.21631)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Prior VLMs lost long-document visual continuity and suffered token inflation on dense document HTML conversions.
  * *Pillar 2 (Novelty):* Expands compact VLM tiers (`2B` / `4B` / `8B`) with 256K native context, token-efficient Markdown document parsing, and 32-language OCR.
  * *Pillar 3 (Evaluation):* Strong gains on MMLongBench-Doc, ChartQA, and DocVQA relative to Qwen2.5-VL at comparable parameter sizes.
  * *Pillar 4 (Limitations):* Newer quantization/Ollama runtime maturity must be validated locally against `qwen2.5vl:3b` before replacing defaults.
  * *Pillar 5 (Open Artifacts):* Apache-2.0 open weights (`qwen3-vl`).
* **PoC 1 Application:** Optional upgrade comparator in `SCRUM-200` (testing whether `qwen3-vl:4b` outperforms `qwen2.5vl:3b` on skewed financial scans and charts).

---

### 11. olmOCR: Unlocking Trillions of Tokens in PDFs with Vision Language Models
* **Authors & Venue:** Poznanski, Borchardt, Dunkelberger, Lo, Soldaini, et al. (Allen Institute for AI / Ai2) — *2025*
* **Link / Artifact:** [arXiv:2502.18443](https://arxiv.org/abs/2502.18443) | [GitHub: allenai/olmocr](https://github.com/allenai/olmocr)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Traditional OCR pipelines (Tesseract, heuristic PDF extraction) drop multi-column reading order, equations, and complex tables on messy real-world PDFs.
  * *Pillar 2 (Novelty):* Combines PDF metadata ("document anchoring"—passing digital coordinates/snippets alongside the rendered page image) into a fine-tuned 7B VLM (followed by RL unit-test rewards in *olmOCR 2*, `arXiv:2510.19817`).
  * *Pillar 3 (Evaluation):* Rigorous head-to-head comparison against MinerU, Marker, and proprietary APIs on diverse noisy PDFs, complete with latency and dollar/compute cost curves.
  * *Pillar 4 (Limitations):* High GPU inference requirement per page compared to CPU digital text extraction; confirms why VLM-everywhere is slow on small GPUs.
  * *Pillar 5 (Open Artifacts):* Complete Apache-2.0 toolkit, training recipe, and benchmark suite.
* **PoC 1 Application:** Directly informs how passing lightweight PyMuPDF cues alongside a visual crop improves VLM reading accuracy (`SCRUM-200`).

---

### 12. RAG-Anything: All-in-One RAG Framework
* **Authors & Venue:** Guo, Ren, Xu, Zhang, & Huang (HKUDS / University of Hong Kong) — *2025*
* **Link / Artifact:** [arXiv:2510.12323](https://arxiv.org/abs/2510.12323) | [GitHub: HKUDS/RAG-Anything](https://github.com/HKUDS/RAG-Anything)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Conventional RAG pipelines split documents into homogeneous flat text, severing figures, tables, and equations from surrounding prose context.
  * *Pillar 2 (Novelty):* Open-source unified framework integrating layout parsers (MinerU/Docling) with dedicated modality-specific processors for tables, images, and equations, linked via dual-graph cross-modal indexing.
  * *Pillar 3 (Evaluation):* Benchmarked on **DocBench** and **MMLongBench-Doc**, outperforming text-only RAG and naive long-context VLM baselines on multi-page multimodal queries.
  * *Pillar 4 (Limitations — Critical Pillar 4 Audit):* Upstream parser errors in MinerU/Docling propagate directly into the index, and aggressive cross-modal entity linking can trigger over-association on unanswerable queries unless paired with strict grounding thresholds.
  * *Pillar 5 (Open Artifacts):* Active, modern open-source GitHub repository (`HKUDS/RAG-Anything`) that Group 24 can spin up directly as a practical testing reference for parser-to-VLM crop routing.
* **PoC 1 Application:** Practical open-source reference codebase to inspect/run alongside `poc-visual/` when comparing Docling/MinerU parsing + VLM multimodal handling (`SCRUM-199`, `SCRUM-200`).

---

### 13. FinChart-Bench: Benchmarking Financial Chart Comprehension in Vision-Language Models
* **Authors & Venue:** FinChart-Bench Authors — *2025*
* **Link / Artifact:** [arXiv:2507.14823](https://arxiv.org/abs/2507.14823)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* General chart datasets (PlotQA, synthetic matplotlib figures) lack the dense temporal labels, dual y-axes, and domain terminology found in corporate financial charts.
  * *Pillar 2 (Novelty):* Curates **1,200 real-world financial chart images (2015–2024)** with **7,016 QA/TF/MC evaluation items** testing authentic financial visual literacy.
  * *Pillar 3 (Evaluation):* Systematically evaluates open and proprietary VLMs, revealing steep error rates on unannotated bars, small multi-series legends, and dense time-series trends.
  * *Pillar 4 (Limitations):* Focuses on standalone chart comprehension rather than end-to-end multi-document retrieval.
  * *Pillar 5 (Open Artifacts):* Publicly released financial chart benchmark dataset.
* **PoC 1 Application:** Direct reference for designing Pair A's chart edge cases and grading `Qwen2.5-VL` (`SCRUM-198`, `SCRUM-200`).

---

### 14. ChartBench: A Benchmark for Complex Visual Reasoning in Charts
* **Authors & Venue:** Xu, Du, Guo, et al. — *2023 / 2024*
* **Link / Artifact:** [arXiv:2312.15915](https://arxiv.org/abs/2312.15915) | [GitHub: ChartBench](https://github.com/ChartBench/ChartBench)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Older chart benchmarks (like ChartQA) often have explicit data labels printed on top of bars—letting OCR shortcuts cheat without actually reading the chart geometry!
  * *Pillar 2 (Novelty):* Separates **annotated** vs **unannotated** charts (bar, line, radar, pie, box) and introduces **Acc+** to test genuine visual value estimation without OCR crutches.
  * *Pillar 3 (Evaluation):* Demonstrates huge accuracy drops across VLMs whenever explicit numbers are missing from bars/lines.
  * *Pillar 4 (Limitations):* Synthetic styling diversity varies from real audited annual reports.
  * *Pillar 5 (Open Artifacts):* Open benchmark scripts and chart suite on GitHub.
* **PoC 1 Application:** Ensures Pair A tests **unannotated** financial charts (not only charts with bar numbers printed on top!) so `Tesseract` failure vs `Qwen2.5-VL` value estimation is honestly measured.

---

### 15. DePlot: One-shot Visual Language Reasoning by Plot-to-Table Translation
* **Authors & Venue:** Liu, Eisenschlos, Piccinno, et al. (Google Research) — *ACL 2023 Findings*
* **Link / Artifact:** [arXiv:2212.10505](https://arxiv.org/abs/2212.10505)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* End-to-end VLMs struggle to simultaneously read chart pixels AND perform multi-step arithmetic reasoning accurately in a single pass.
  * *Pillar 2 (Novelty):* Decouples chart QA into two steps: (1) translate the chart crop image into a linearized Markdown/CSV table, then (2) hand the extracted table to a strong text LLM for arithmetic reasoning.
  * *Pillar 3 (Evaluation):* Outperformed heavily fine-tuned end-to-end chart models on PlotQA and ChartQA using zero/one-shot text LLM prompting.
  * *Pillar 4 (Limitations):* Fails when a chart omits numeric labels or has complex visual overlays that cannot convert cleanly to a 2D table.
  * *Pillar 5 (Open Artifacts):* Open weights (`google/deplot`) on Hugging Face.
* **PoC 1 Application:** Gives Pair A a clever engineering design pattern to test: prompting `Qwen2.5-VL` to extract a **clean Markdown table** from a chart crop first before downstream arithmetic (`SCRUM-200`).

---

# STORY 2: Hybrid Retrieval, Reranking & Score Calibration PoC (`poc-retrieval/`)

**Pair B:** Seu PuthPissoth, Yeat David ([SCRUM-196](https://visual-rag.atlassian.net/browse/SCRUM-196))  
**Core PoC Question:** Does `BGE-M3` dense + `BM25/FTS` keyword + `RRF` + `bge-reranker-v2-m3` reliably retrieve exact financial terms & paraphrased prose across 6–10 competing company PDFs, and can sigmoid-normalized reranker scores calibrate `MIN_RELEVANCE_SCORE` to separate answerable chunks from near-miss traps?  
**Deferred Intentionally:** Production SQL RBAC `WHERE` filtering (handled during backend integration after PoC).

---

### 1. M3-Embedding (BGE-M3): Multi-Linguality, Multi-Functionality, Multi-Granularity Text Embeddings Through Self-Knowledge Distillation
* **Authors & Venue:** Chen, Xiao, Zhang, Luo, Lian, & Liu (BAAI / USTC) — *ACL 2024 Findings*
* **Link / Artifact:** [arXiv:2402.03216](https://arxiv.org/abs/2402.03216) | [Hugging Face: BAAI/bge-m3](https://huggingface.co/BAAI/bge-m3)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Existing embedding models forced teams to choose between dense semantic matching, lexical keyword search, short sequence limits (512 tokens), or single-language silos.
  * *Pillar 2 (Novelty):* Introduces self-knowledge distillation to unify dense (1024-dim), learned sparse lexical weights, and multi-vector scoring in one forward pass up to **8,192 tokens** across **100+ languages**.
  * *Pillar 3 (Evaluation):* Thorough ablations across MIRACL, MKQA, and BEIR/MLDR proving strong hybrid gains over dense-only retrieval.
  * *Pillar 4 (Limitations):* 568M parameter footprint (~2.2 GB FP32 / ~1.1 GB FP16) requires careful memory budgeting on 4 GB VRAM laptops alongside a cross-encoder reranker.
  * *Pillar 5 (Open Artifacts):* MIT-licensed weights and training scripts under `FlagEmbedding`.
* **PoC 2 Application:** Exact embedding backbone evaluated in `SCRUM-203` and `SCRUM-205` (including RAM/VRAM benchmarking).

---

### 2. An Analysis of Fusion Functions for Hybrid Retrieval
* **Authors & Venue:** Bruch, Gai, & Ingber (Pinecone) — *ACM Transactions on Information Systems (TOIS 2023)*
* **Link / Artifact:** [arXiv:2210.11934](https://arxiv.org/abs/2210.11934)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* RRF is treated in engineering blogs as universally optimal and parameter-free, without testing whether rank-only fusion discards valuable score magnitude signals.
  * *Pillar 2 (Novelty):* Formal mathematical and empirical comparison of **Reciprocal Rank Fusion (RRF)** against **Convex Combination (CC)** with min-max / z-score normalization.
  * *Pillar 3 (Evaluation):* Evaluates in-domain (MS MARCO) and zero-shot out-of-domain (BEIR) benchmarks, proving that simple score normalization + Convex Combination consistently outperforms RRF and generalizes cleanly with minimal tuning.
  * *Pillar 4 (Limitations):* Convex Combination requires bounded/normalized score ranges (e.g., bounding unbounded BM25 scores), whereas RRF needs zero score calibration.
  * *Pillar 5 (Open Artifacts):* Reproducible formulation and evaluation methodology.
* **PoC 2 Application:** Directly challenges the default assumption that `RRF (k=60)` is unbeatable—Pair B can benchmark RRF vs simple normalized score fusion in `SCRUM-204`!

---

### 3. Reciprocal Rank Fusion Outperforms Condorcet and Individual Rank Learning Methods
* **Authors & Venue:** Cormack, Clarke, & Büttcher (University of Waterloo) — *ACM SIGIR 2009*
* **Link / Artifact:** [ACM DOI: 10.1145/1571941.1572014](https://dl.acm.org/doi/10.1145/1571941.1572014)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Merging ranked lists from incompatible scoring scales (e.g., unbounded BM25 scores vs bounded cosine similarities) fails with naive raw addition.
  * *Pillar 2 (Novelty):* Proposes positional rank inversion $\sum 1/(k + r_m(d))$ with $k = 60$, requiring zero training data.
  * *Pillar 3 (Evaluation):* Multi-year TREC empirical validation demonstrating high robustness over single retrievers.
  * *Pillar 4 (Limitations):* Discards confidence margins between rank 1 and rank 2 (which is why pairing it with Bruch et al., 2023 and a cross-encoder reranker is critical).
  * *Pillar 5 (Open Artifacts):* 5-line parameter-free algorithm.
* **PoC 2 Application:** Primary hybrid fusion baseline tested in `SCRUM-204`.

---

### 4. T²-RAGBench: Text-and-Table Benchmark for Evaluating Retrieval-Augmented Generation
* **Authors & Venue:** Strich, Isgorur, Trescher, Biemann, & Semmann — *EACL 2026*
* **Link / Artifact:** [arXiv:2506.12071](https://arxiv.org/abs/2506.12071)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Standard QA benchmarks isolate either plain prose or standalone JSON tables, failing to capture real corporate financial documents where answers span interwoven text and Markdown tables.
  * *Pillar 2 (Novelty):* Specifically constructs a financial text-and-table benchmark evaluating **retrieval** separately from **generation**, exposing hybrid search weaknesses across mixed formats.
  * *Pillar 3 (Evaluation):* Systematic evaluation of sparse BM25, dense embeddings, and **Hybrid BM25** pipelines on realistic financial filings.
  * *Pillar 4 (Limitations):* Focuses on pre-parsed text-and-table corpora rather than raw PDF visual layouts.
  * *Pillar 5 (Open Artifacts):* Open benchmark dataset and evaluation protocols.
* **PoC 2 Application:** Validates Pair B's exact PoC design: building a **clean text + Markdown table** corpus (`SCRUM-202`) rather than sloppy raw PDF dumps.

---

### 5. From BM25 to Corrective RAG: Benchmarking Retrieval Strategies for Text-and-Table Documents
* **Authors & Venue:** Financial Text-and-Table IR Study — *2026*
* **Link / Artifact:** [arXiv:2604.04154](https://arxiv.org/abs/2604.04154)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Teams routinely deploy dense-only embeddings assuming semantic vectors always beat lexical BM25 on financial RAG.
  * *Pillar 2 (Novelty):* Controlled evaluation of BM25, dense retrieval, and hybrid pipelines across thousands of text-and-table financial filings.
  * *Pillar 3 (Evaluation):* **Crucial empirical finding:** BM25 outperforms strong dense models on exact financial tickers, account codes, line items, and monetary values—proving why keyword search is non-negotiable in finance.
  * *Pillar 4 (Limitations):* Exact BM25 drops sharply on semantic paraphrases where exact words differ, proving neither dense nor BM25 suffices alone.
  * *Pillar 5 (Open Artifacts):* Reproducible benchmark setup over public financial QA collections.
* **PoC 2 Application:** Directly guides `SCRUM-203`: specifically testing `$14,200`, `(1,240)`, `10-K`, and `FY2024` tokenization in BM25 vs `BGE-M3`.

---

### 6. TableRAG: Million-Token Table Understanding with Language Models
* **Authors & Venue:** Chen, Miculicich, Eisenschlos, Pfister, et al. (Google Cloud AI / NTU) — *NeurIPS 2024*
* **Link / Artifact:** [arXiv:2410.04739](https://arxiv.org/abs/2410.04739)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Feeding large financial or operational tables into LLMs hits token limits and retrieval noise when every row is embedded together.
  * *Pillar 2 (Novelty):* Separates table retrieval into **schema retrieval** (column headers/descriptions) and **cell retrieval** (unique values/frequencies), avoiding destructive naive chunk splitting.
  * *Pillar 3 (Evaluation):* Outperforms naive markdown chunking across massive multi-table benchmarks with clear ablations on table size scaling.
  * *Pillar 4 (Limitations):* Assumes tables have well-structured headers rather than irregular multi-level indented financial footnotes.
  * *Pillar 5 (Open Artifacts):* Open-source implementation and benchmark splits.
* **PoC 2 Application:** Teaches Pair B why splitting a long Markdown balance sheet mid-table destroys retrieval—tables must preserve header context inside chunks (`SCRUM-202`).

---

### 7. SPLADE-v3: New Baselines for SPLADE
* **Authors & Venue:** Lassance, Déjean, Formal, & Clinchant (Naver Labs Europe / Cohere) — *2024*
* **Link / Artifact:** [arXiv:2403.06789](https://arxiv.org/abs/2403.06789)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Classical BM25 fails on synonyms (e.g. `"earnings"` vs `"net income"`), while dense embeddings fail on rare exact numbers/acronyms.
  * *Pillar 2 (Novelty):* Updates neural learned sparse retrieval with refined KL-divergence distillation and FLOPS regularization so inverted indexes support semantic expansion.
  * *Pillar 3 (Evaluation):* Strong zero-shot BEIR gains over BM25 and dense baselines with explicit latency-vs-sparsity tradeoffs.
  * *Pillar 4 (Limitations):* Relies on subword WordPiece tokenizers that still fragment arbitrary decimal financial numbers compared to custom lexical preprocessing.
  * *Pillar 5 (Open Artifacts):* Open weights and reproducible BEIR baselines on Hugging Face.
* **PoC 2 Application:** Explains the sparse-retrieval design space when comparing pure BM25/FTS vs `BGE-M3`'s learned sparse mode (`SCRUM-203`).

---

### 8. Passage Re-ranking with BERT (monoBERT Cross-Encoder Foundation)
* **Authors & Venue:** Nogueira & Cho (University of Waterloo / NYU) — *2019*
* **Link / Artifact:** [arXiv:1901.04085](https://arxiv.org/abs/1901.04085)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Bi-encoders compress query and chunk into separate vectors before matching, blinding them to fine-grained token interactions (like `FY2023` matching the wrong column).
  * *Pillar 2 (Novelty):* Establishes the **Cross-Encoder** architecture (`[CLS] Query [SEP] Passage`) applying full cross-attention to produce high-precision relevance logits.
  * *Pillar 3 (Evaluation):* Massive MRR@10 jumps on MS MARCO over first-stage retrievers, establishing the two-stage `retrieve-20 -> rerank-5` paradigm.
  * *Pillar 4 (Limitations):* $O(N)$ query-time forward passes make whole-corpus reranking impossible AND **raw logits are uncalibrated** across queries without sigmoid scaling (`normalize=True`).
  * *Pillar 5 (Open Artifacts):* Standard architecture directly used inside `BAAI/bge-reranker-v2-m3`.
* **PoC 2 Application:** Explains the exact mechanics and raw-logit calibration caveat behind `bge-reranker-v2-m3` in `SCRUM-204`.

---

### 9. RankZephyr: Effective and Robust Zero-Shot Listwise Reranking
* **Authors & Venue:** Pradeep, Sharifymoghaddam, & Lin (University of Waterloo) — *2023*
* **Link / Artifact:** [arXiv:2312.02724](https://arxiv.org/abs/2312.02724) | [GitHub: castorini/rank_llm](https://github.com/castorini/rank_llm)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Pointwise cross-encoders score chunks independently without comparing candidates side by side (e.g., comparing Company A's FY2024 table against Company B's FY2024 table).
  * *Pillar 2 (Novelty):* Distills listwise GPT-4 ranking behavior into an open-weights 7B model using sliding windows and permutation stability.
  * *Pillar 3 (Evaluation):* Matches/beats proprietary listwise rankers across BEIR and TREC DL with thorough robustness tests.
  * *Pillar 4 (Limitations):* 7B LLM reranker is far heavier and slower on local 4–8 GB laptops than a 568M cross-encoder like `bge-reranker-v2-m3`, justifying why PoC 2 tests lightweight cross-encoders first.
  * *Pillar 5 (Open Artifacts):* Open weights and `rank_llm` evaluation suite.
* **PoC 2 Application:** Lets Pair B defend why we use a 568M cross-encoder (`bge-reranker-v2-m3`) rather than a 7B LLM reranker on constrained local VRAM (`SCRUM-205`).

---

### 10. RankRAG: Unifying Context Ranking with Retrieval-Augmented Generation in LLMs
* **Authors & Venue:** Yu, Ping, Liu, et al. (Georgia Tech / NVIDIA) — *NeurIPS 2024*
* **Link / Artifact:** [arXiv:2407.02485](https://arxiv.org/abs/2407.02485)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Standard RAG retrievers struggle with subtle distractor chunks that share keywords ("revenue", "2024") without actually answering the question.
  * *Pillar 2 (Novelty):* Shows that training a model jointly on **context ranking** and **RAG QA** drastically improves resistance to near-miss distractors.
  * *Pillar 3 (Evaluation):* Rigorous ablations showing ranking supervision yields large gains across 9 knowledge-intensive benchmarks.
  * *Pillar 4 (Limitations):* Requires instruction-tuning custom LLM weights rather than off-the-shelf models.
  * *Pillar 5 (Open Artifacts):* Benchmark setup and prompts published.
* **PoC 2 Application:** Highlights the exact **near-miss distractor** failure mode Pair B must test when calibrating `MIN_RELEVANCE_SCORE` (`SCRUM-204`).

---

### 11. BEIR: A Heterogeneous Benchmark for Zero-shot Evaluation of Information Retrieval Models
* **Authors & Venue:** Thakur, Reimers, Daxenberger, & Gurevych (TU Darmstadt) — *NeurIPS 2021*
* **Link / Artifact:** [arXiv:2104.08663](https://arxiv.org/abs/2104.08663) | [GitHub: beir-cellar/beir](https://github.com/beir-cellar/beir)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Models benchmarked in-domain (MS MARCO) hide catastrophic drops when moved zero-shot into finance, law, or biomedical filings.
  * *Pillar 2 (Novelty):* Standardized 18-dataset zero-shot IR benchmark including **FiQA-2018** (financial QA).
  * *Pillar 3 (Evaluation):* Demonstrates clearly that BM25 beats many pure dense models zero-shot on domain-specific corpora.
  * *Pillar 4 (Limitations):* Relies on binary/graded document labels without negative unanswerable query traps.
  * *Pillar 5 (Open Artifacts):* Standard Python IR evaluation toolkit (`beir`).
* **PoC 2 Application:** Standard baseline methodology for reporting Recall@5 and MRR cleanly in `retrieval-findings.md` (`SCRUM-205`).

---

### 12. MTEB: Massive Text Embedding Benchmark
* **Authors & Venue:** Muennighoff, Tazi, Magne, & Reimers (Hugging Face) — *EACL 2023*
* **Link / Artifact:** [arXiv:2210.07316](https://arxiv.org/abs/2210.07316) | [GitHub: embeddings-benchmark/mteb](https://github.com/embeddings-benchmark/mteb)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Semantic textual similarity (STS) scores fail to predict actual retrieval and reranking quality.
  * *Pillar 2 (Novelty):* Evaluates embeddings across 8 distinct tasks (Retrieval, Reranking, Clustering, Classification, etc.) and 58 datasets.
  * *Pillar 3 (Evaluation):* Exhaustive empirical leaderboard proving model parameter vs accuracy scaling laws.
  * *Pillar 4 (Limitations):* High compute cost to run the entire suite; retrieval performance differs across domain shifts.
  * *Pillar 5 (Open Artifacts):* Open-source Python harness (`mteb`).
* **PoC 2 Application:** Grounds Pair B's selection of `BGE-M3` + `bge-reranker-v2-m3` in empirical leaderboard evidence (`SCRUM-205`).

---

### 13. LLaRA: Making Large Language Models A Better Foundation Model for Dense Retrieval
* **Authors & Venue:** Li, Liu, Xiao, & Shao (BAAI / BUPT) — *2023 / 2024*
* **Link / Artifact:** [arXiv:2312.15503](https://arxiv.org/abs/2312.15503) | [GitHub: FlagOpen/FlagEmbedding](https://github.com/FlagOpen/FlagEmbedding)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Standard causal decoder LLMs generate next tokens poorly suited as whole-passage dense representations without adaptation.
  * *Pillar 2 (Novelty):* Introduces Embedding-Based Auto-Encoding (EBAE) and Auto-Regression (EBAR) post-hoc pre-training inside BAAI's `FlagEmbedding` ecosystem.
  * *Pillar 3 (Evaluation):* Strong gains across zero-shot BEIR retrieval tasks vs non-adapted LLM embeddings.
  * *Pillar 4 (Limitations):* Multi-billion LLM embedding models (7B) demand far more VRAM/latency than 568M encoder models like `BGE-M3`.
  * *Pillar 5 (Open Artifacts):* Integrated directly into BAAI's `FlagEmbedding` codebase.
* **PoC 2 Application:** Helps Pair B explain the compute vs accuracy trade-off between lightweight `BGE-M3` (568M) and 7B LLM embedders (`SCRUM-205`).

---

### 14. E5: Text Embeddings by Weakly-Supervised Contrastive Pre-training
* **Authors & Venue:** Wang, Yang, Huang, Wei, et al. (Microsoft) — *2022 / 2024*
* **Link / Artifact:** [arXiv:2212.03533](https://arxiv.org/abs/2212.03533)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* High-quality general dense retrievers required scarce human-annotated query-passage pairs.
  * *Pillar 2 (Novelty):* Weakly supervised contrastive training over 1B curated web pairs (CCPairs) using explicit asymmetric `query:` vs `passage:` instruction prefixes.
  * *Pillar 3 (Evaluation):* Competitive MTEB & BEIR results across multiple model sizes (`small` / `base` / `large` / `multilingual`).
  * *Pillar 4 (Limitations):* Omitting or mismatching asymmetric prefixes silently drops retrieval accuracy; shorter context windows (512 tokens) than BGE-M3.
  * *Pillar 5 (Open Artifacts):* Open weights on Hugging Face.
* **PoC 2 Application:** Reminds Pair B to check query/passage prefix conventions and chunk token lengths when embedding financial tables (`SCRUM-203`).

---

### 15. HNSW: Efficient and Robust Approximate Nearest Neighbor Search Using Hierarchical Navigable Small World Graphs
* **Authors & Venue:** Malkov & Yashunin — *IEEE TPAMI 2020*
* **Link / Artifact:** [arXiv:1603.09320](https://arxiv.org/abs/1603.09320) | [GitHub: nmslib/hnswlib](https://github.com/nmslib/hnswlib)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Brute-force $O(N)$ cosine scan degrades as corpus pages scale, while naive trees fail in high-dimensional (`1024-dim`) spaces.
  * *Pillar 2 (Novelty):* Multi-layer proximity graph combining long-range greedy routing with dense local neighborhoods for $O(\log N)$ search.
  * *Pillar 3 (Evaluation):* Benchmark latency-vs-recall curves on SIFT/GIST/GloVe proving strong speedups at >95% recall.
  * *Pillar 4 (Limitations):* Index graph resides in RAM for maximum speed; recall drops under uncalibrated `ef_search` settings.
  * *Pillar 5 (Open Artifacts):* Production backbone of `hnswlib`, FAISS, Qdrant, and `pgvector`.
* **PoC 2 Application:** Lets Pair B compare exact brute-force search vs HNSW ANN recall/RAM behavior cleanly (`SCRUM-205`).

---

# STORY 3: Vision-First RAG Feasibility PoC (`poc-vision-rag/`)

**Pair C:** Saoly Thang, Tiek Chhunhour ([SCRUM-197](https://visual-rag.atlassian.net/browse/SCRUM-197))  
**Core PoC Question:** Does **Vision-First RAG** (`ColPali` / `ColQwen2` multi-vector page-image retrieval + direct VLM QA—skipping Docling, OCR, and text chunking completely) outperform Stories 1 & 2 on the **20–25 edge-case financial questions**, and can it physically run on our 4–12 GB team hardware across **6–10 PDFs (~150–300+ pages)**?

---

### 1. ColPali: Efficient Document Retrieval with Vision Language Models
* **Authors & Venue:** Faysse, Sibille, Wu, Omrani, Viaud, Hudelot, & Colombo — *ICLR 2025*
* **Link / Artifact:** [arXiv:2407.01449](https://arxiv.org/abs/2407.01449) | [GitHub: illuin-tech/colpali](https://github.com/illuin-tech/colpali)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Document RAG pipelines waste engineering time and lose charts/tables due to brittle PDF parsing and OCR errors.
  * *Pillar 2 (Novelty):* Passes document page PNGs directly through a Vision-Language Model (PaliGemma-3B) to emit multi-vector patch embeddings (~1,024 tokens/page) scored via ColBERT MaxSim.
  * *Pillar 3 (Evaluation):* Introduces **ViDoRe**, showing massive accuracy gains over text-only OCR+dense baselines on visually complex pages.
  * *Pillar 4 (Limitations):* Generates >1,000 high-dimensional vectors per page, causing severe index storage/memory growth and ~3B model indexing overhead on consumer laptops.
  * *Pillar 5 (Open Artifacts):* Open-source `colpali-engine`, checkpoints, and ViDoRe datasets.
* **PoC 3 Application:** Primary Vision-First model evaluated across 150–300+ financial pages (`SCRUM-206`, `SCRUM-207`).

---

### 2. Qwen2-VL: Enhancing Vision-Language Model's Perception of the World at Any Resolution
* **Authors & Venue:** Wang, Bai, Tan, Wang, Fan, et al. (Alibaba Group) — *2024*
* **Link / Artifact:** [arXiv:2409.12191](https://arxiv.org/abs/2409.12191) | Backbone of `ColQwen2`
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Fixed-square vision encoders distort tall/wide financial statements and blur dense multi-column numbers.
  * *Pillar 2 (Novelty):* Introduces **Naive Dynamic Resolution** + Multimodal Rotary Position Embedding (M-RoPE), letting the ViT encode arbitrary aspect ratios cleanly (`2B` / `7B`).
  * *Pillar 3 (Evaluation):* Top open-weights results across DocVQA, ChartQA, InfoVQA, and OCRBench.
  * *Pillar 4 (Limitations):* High-DPI native-resolution pages generate variable, potentially large activation caches on 4–8 GB GPUs.
  * *Pillar 5 (Open Artifacts):* Apache-2.0 weights directly powering `vidore/colqwen2-v1.0`.
* **PoC 3 Application:** Architecture behind **`ColQwen2`**, the higher-accuracy Apache-2.0 sibling tested alongside ColPali in `SCRUM-206` and `SCRUM-207`.

---

### 3. ViDoRe Benchmark V2: Raising the Bar for Visual Retrieval
* **Authors & Venue:** Macé, Loison, & Faysse — *2025*
* **Link / Artifact:** [arXiv:2505.17166](https://arxiv.org/abs/2505.17166) | [Hugging Face: vidore](https://huggingface.co/vidore)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* ViDoRe v1 saturated (>90% nDCG@5) on simple extractive single-page queries, giving an overly rosy view of Vision-First retrievers.
  * *Pillar 2 (Novelty):* Introduces realistic non-extractive, cross-document, multilingual, and dense economic/financial report queries where top SOTA models drop into the ~60% range.
  * *Pillar 3 (Evaluation):* Benchmarks ColPali, ColQwen2, and binary-quantized variants against text-hybrid pipelines without cherry-picked extractive queries.
  * *Pillar 4 (Limitations):* Multi-page arithmetic aggregation remains hard to measure through single-page retrieval alone.
  * *Pillar 5 (Open Artifacts):* Open benchmark and evaluation runner.
* **PoC 3 Application:** Prevents Pair C from overclaiming Vision-First perfection; guides hard non-extractive query design (`SCRUM-208`).

---

### 4. VisRAG: Vision-based Retrieval-augmented Generation on Multi-modality Documents
* **Authors & Venue:** Yu, Tang, Xu, Cui, Sun, et al. (Tsinghua University) — *ICLR 2025*
* **Link / Artifact:** [arXiv:2410.10594](https://arxiv.org/abs/2410.10594) | [GitHub: open-compass/VisRAG](https://github.com/open-compass/VisRAG)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Evaluating visual retrieval separately from visual VLM generation hides end-to-end context overload errors.
  * *Pillar 2 (Novelty):* Unified end-to-end Vision RAG (`VisRAG-Ret` + `VisRAG-Gen`) passing retrieved page images directly to a multimodal generator without OCR.
  * *Pillar 3 (Evaluation):* Outperforms text-RAG baselines across ChartQA, DocVQA, and InfoVQA with ablations on top-$k$ page image counts.
  * *Pillar 4 (Limitations):* Latency and VRAM blow up rapidly when passing 3–5 full high-DPI page images into the VLM for multi-page synthesis.
  * *Pillar 5 (Open Artifacts):* Full pipeline code and checkpoints on GitHub.
* **PoC 3 Application:** Architectural pattern for wiring retrieved `ColPali`/`ColQwen2` page images into final VLM QA (`SCRUM-208`).

---

### 5. M3DocRAG: Multi-modal Retrieval is What You Need for Multi-page Multi-document Understanding
* **Authors & Venue:** Cho, Mahata, İrsoy, He, & Bansal (UNC Chapel Hill / Bloomberg) — *2024*
* **Link / Artifact:** [arXiv:2411.04952](https://arxiv.org/abs/2411.04952)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Single-document VLMs fail across **thousands of pages across multiple PDFs**, while text-only RAG is blind to visual charts/tables.
  * *Pillar 2 (Novelty):* Pairs **`ColPali` page-image indexing** with inverted-file approximate search and **`Qwen2-VL`** multi-page answering across >3,000 PDFs (**M3DocVQA** benchmark, 40,000+ pages).
  * *Pillar 3 (Evaluation):* Benchmarked on M3DocVQA, MMLongBench-Doc, and MP-DocVQA against OCR-based RAG and long-context VLMs.
  * *Pillar 4 (Limitations):* Explicitly exposes multi-document indexing compute, storage footprint, and multi-image VLM context limits.
  * *Pillar 5 (Open Artifacts):* Open-source benchmark and evaluation code.
* **PoC 3 Application:** Closest blueprint to Pair C's exact experiment (`ColPali`/`ColQwen2` + `Qwen2.5-VL` across multi-PDF financial filings, `SCRUM-206` & `SCRUM-208`).

---

### 6. DSE: Unifying Multimodal Retrieval via Document Screenshot Embedding
* **Authors & Venue:** Ma, Lin, Li, Chen, & Lin (University of Waterloo) — *EMNLP 2024*
* **Link / Artifact:** [arXiv:2406.11251](https://arxiv.org/abs/2406.11251)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Multi-vector late interaction (ColPali) inflates storage by producing ~1,000 vectors per page.
  * *Pillar 2 (Novelty):* Encodes each document screenshot into a **single dense vector** via a VLM bi-encoder (Phi-3-vision), eliminating both OCR and multi-vector storage blowup.
  * *Pillar 3 (Evaluation):* Beats BM25 by +17 top-1 accuracy on Wiki-SS and outperforms OCR baselines on slide/mixed-modality retrieval.
  * *Pillar 4 (Limitations):* Compressing an entire dense 2-column financial balance sheet into one vector risks losing fine-grained cell specificity compared to ColQwen2.
  * *Pillar 5 (Open Artifacts):* Publicly released under Tevatron / Waterloo IR codebases.
* **PoC 3 Application:** Crucial baseline comparison inside `vision-first-findings.md` explaining **single-vector** vs **multi-vector** page indexing trade-offs (`SCRUM-209`).

---

### 7. ViDoRAG: Visual Document Retrieval-Augmented Generation via Dynamic Iterative Reasoning Agents
* **Authors & Venue:** Wang, Ding, Chen, Wu, et al. (Alibaba Tongyi Lab / USTC) — *2025*
* **Link / Artifact:** [arXiv:2502.18017](https://arxiv.org/abs/2502.18017) | [GitHub: Alibaba-NLP/ViDoRAG](https://github.com/Alibaba-NLP/ViDoRAG)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Single-shot visual RAG often fails on multi-page dense financial documents when top-$k$ retrieval grabs noisy distractor pages.
  * *Pillar 2 (Novelty):* Combines hybrid visual-text retrieval (GMM filtering) with an iterative actor-critic exploration/summarization/reflection VLM loop, plus the **ViDoSeek** multi-page benchmark.
  * *Pillar 3 (Evaluation):* Strong gains over naive single-pass VisRAG on multi-hop visual reasoning tasks.
  * *Pillar 4 (Limitations):* Iterative multi-agent VLM loops compound latency (tens of seconds per query), unsuitable for fast interactive responses on 4 GB laptops.
  * *Pillar 5 (Open Artifacts):* Open-source framework and ViDoSeek dataset on GitHub.
* **PoC 3 Application:** Demonstrates both the upper-bound accuracy and the latency penalty of iterative VLM reasoning over full pages (`SCRUM-208`).

---

### 8. VisDoM: Multi-Document QA with Visually Rich Elements Using Multimodal RAG
* **Authors & Venue:** Suri, Mathur, Dernoncourt, Goswami, Rossi, & Manocha (Adobe / UMD) — *2024 / 2025*
* **Link / Artifact:** [arXiv:2412.10704](https://arxiv.org/abs/2412.10704)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Real multi-document collections mix dense textual prose, tables, charts, and slides, where neither pure text RAG nor pure visual RAG excels across all document formats.
  * *Pillar 2 (Novelty):* Introduces **VisDoMBench** (2,271 QA across 1,277 documents with distractors) and **VisDoMRAG**, fusing parallel OCR-text and visual-page retrieval chains via consistency checks.
  * *Pillar 3 (Evaluation):* Achieves 12%–20% improvements over single-modality RAG and long-context LLMs.
  * *Pillar 4 (Limitations):* Running dual retrieval + dual reasoning chains increases indexing and inference compute.
  * *Pillar 5 (Open Artifacts):* Benchmark and methodology open-sourced.
* **PoC 3 Application:** Ideal comparative anchor for Pair C's Go/No-Go scorecard (`SCRUM-209`): comparing **pure Vision-First (Story 3)** against **hybrid text+visual (Stories 1 & 2)**.

---

### 9. ColFlor: Towards BERT-Size Vision-Language Document Retrieval Models
* **Authors & Venue:** Masry & Hoque (York University) — *IEEE MLSP 2025*
* **Link / Artifact:** [Hugging Face: ahmed-masry/ColFlor](https://huggingface.co/ahmed-masry/ColFlor)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* ColPali (~3B parameters) and ColQwen2 (~2B) are too heavy for CPU/low-VRAM indexing on developer laptops.
  * *Pillar 2 (Novelty):* Replaces the 3B VLM backbone with a **174M parameter** Florence-2 (DaViT + BART encoder) late-interaction retriever—17× smaller than ColPali.
  * *Pillar 3 (Evaluation):* On text-rich ViDoRe English benchmarks, delivers **5.25× faster page indexing** and **9.8× faster queries** with only ~1.8% NDCG@5 drop.
  * *Pillar 4 (Limitations):* Loses performance relative to 2B–3B VLMs on complex visual diagrams, non-English scripts, and heavily graphical infographics.
  * *Pillar 5 (Open Artifacts):* Open weights, training scripts, and ViDoRe evaluation code.
* **PoC 3 Application:** Crucial lightweight fallback to test inside `SCRUM-207` if 3B ColPali / 2B ColQwen2 OOMs on 4 GB VRAM laptops!

---

### 10. MUVERA: Multi-Vector Retrieval via Fixed Dimensional Encodings
* **Authors & Venue:** Dhulipala, Hadian, Jayaram, Lee, & Mirrokni (Google Research / UMD) — *NeurIPS 2024*
* **Link / Artifact:** [arXiv:2405.19504](https://arxiv.org/abs/2405.19504)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Multi-vector models (`ColPali`/`ColBERT`) generate ~1,000 vectors per page, breaking standard HNSW/MIPS single-vector databases and blowing up memory.
  * *Pillar 2 (Novelty):* Mathematically reduces Chamfer/MaxSim multi-vector similarity into **Fixed Dimensional Encodings (FDEs)**—single proxy vectors searchable by standard MIPS/HNSW indices, followed by multi-vector re-ranking.
  * *Pillar 3 (Evaluation):* Provides formal $\epsilon$-approximation proofs alongside BEIR benchmarks showing up to 90% latency reductions with matching recall.
  * *Pillar 4 (Limitations):* High-dimensional FDEs still require careful dimensionality vs compression tuning when paired with binary quantization.
  * *Pillar 5 (Open Artifacts):* Clean algorithm specification adopted in modern vector engines (Weaviate/Qdrant implementations).
* **PoC 3 Application:** Explains mathematically *why* naive `ColPali` vector storage explodes at 150–300+ pages (`SCRUM-207`) and how production Vision-First systems mitigate it (`SCRUM-209`).

---

### 11. QLoRA: Efficient Finetuning of Quantized LLMs (NF4 / 4-bit Memory Compression)
* **Authors & Venue:** Dettmers, Pagnoni, Holtzman, & Zettlemoyer (University of Washington) — *NeurIPS 2023 (Oral)*
* **Link / Artifact:** [arXiv:2305.14314](https://arxiv.org/abs/2305.14314) | [GitHub: bitsandbytes-foundation/bitsandbytes](https://github.com/bitsandbytes-foundation/bitsandbytes)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* 16-bit floating-point model weights exceed consumer 4–8 GB GPU VRAM even for 2B–7B backbones plus activation caches.
  * *Pillar 2 (Novelty):* Introduces 4-bit NormalFloat (`NF4`), double quantization of scaling constants, and paged memory management via `bitsandbytes`, fitting multi-billion models into small GPUs with near-lossless accuracy.
  * *Pillar 3 (Evaluation):* Proves rigorously across benchmarks that 4-bit quantized weights preserve nearly 100% of 16-bit accuracy while cutting VRAM ~3–4×.
  * *Pillar 4 (Limitations):* Dequantization on the fly adds compute overhead, making 4-bit inference slightly slower per token than native FP16 on GPUs with excess memory.
  * *Pillar 5 (Open Artifacts):* Universal `bitsandbytes` open-source library used by Hugging Face Transformers.
* **PoC 3 Application:** Exact technical foundation for Pair C's **FP16 vs. 4-bit VRAM ceiling experiment** (`SCRUM-207`) on 4 GB laptops (RTX 3050 tier).

---

### 12. mPLUG-DocOwl2: High-resolution Compressing for OCR-free Multi-page Document Understanding
* **Authors & Venue:** Hu, Xu, Zhang, Ye, Yan, Zhou, et al. (Alibaba Group) — *2024*
* **Link / Artifact:** [arXiv:2409.03420](https://arxiv.org/abs/2409.03420)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Passing 5–10 high-resolution PDF pages directly to a VLM floods attention memory because each page produces thousands of visual patch tokens.
  * *Pillar 2 (Novelty):* Introduces High-resolution DocCompressor, shrinking each full page image down to **324 tokens** while preserving OCR-free layout and text fidelity across multi-page PDFs.
  * *Pillar 3 (Evaluation):* Strong speedups (50%+ faster first-token latency) and competitive multi-page VQA accuracy on MP-DocVQA and DUDE.
  * *Pillar 4 (Limitations):* Aggressive token compression can still blur tiny footnote numbers in dense SEC balance sheets.
  * *Pillar 5 (Open Artifacts):* Open-source weights and code on Hugging Face / GitHub.
* **PoC 3 Application:** Explains the multi-page token bottleneck Pair C will hit when feeding multiple top-$k$ retrieved financial page PNGs to a VLM (`SCRUM-208`).

---

### 13. FinRAGBench-V: A Benchmark for Multimodal RAG with Visual Citation in the Financial Domain
* **Authors & Venue:** Zhao, Jin, Li, & Gao — *EMNLP 2025*
* **Link / Artifact:** [arXiv:2505.17471](https://arxiv.org/abs/2505.17471)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Prior financial benchmarks ignored visual charts and never tested whether multimodal retrievers find the exact financial page AND localize the citing block.
  * *Pillar 2 (Novelty):* Bilingual multimodal financial RAG benchmark (**51,219 English pages**) measuring both **ColQwen2 vs BGE-M3** retrieval and **block-level visual citation recall**.
  * *Pillar 3 (Evaluation):* **Blockbuster finding for Story 3:** `ColQwen2` scores **85.86 Recall@10** vs `BGE-M3`'s **36.36** on financial pages, yet even GPT-4o reaches only **43.41% answer accuracy** and collapses to **20–61% block citation recall**.
  * *Pillar 4 (Limitations):* Running the full 51K-page benchmark exceeds single-laptop compute budgets.
  * *Pillar 5 (Open Artifacts):* Publicly released dataset and evaluation harness.
* **PoC 3 Application:** The core empirical reason Pair C is running Story 3 (`SCRUM-206`–`SCRUM-209`)—testing whether `ColQwen2`'s published +49-point financial retrieval lead reproduces on our 6–10 PDFs and survives laptop VRAM!

---

### 14. MMLongBench-Doc: Benchmarking Long-context Document Understanding with Visualizations
* **Authors & Venue:** Ma, Zang, Chen, et al. (NTU / Shanghai AI Lab) — *2024*
* **Link / Artifact:** [arXiv:2407.01523](https://arxiv.org/abs/2407.01523) | [GitHub: yubo2333/MMLongBench-Doc](https://github.com/yubo2333/MMLongBench-Doc)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Single-page DocVQA benchmarks fail to test multi-page cross-reference reasoning (~47–49 pages/PDF) or hallucination refusal when evidence is absent.
  * *Pillar 2 (Novelty):* 1,000+ expert-annotated questions over lengthy real PDFs, with **33% cross-page evidence** and **22%–23% explicitly unanswerable questions**.
  * *Pillar 3 (Evaluation):* Proves that even top VLMs score ~42%–45% F1 overall and often lose to OCR+text pipelines on dense long-range prose.
  * *Pillar 4 (Limitations):* Extremely challenging cross-page layout dependencies; raw OCR vs VLM differences vary sharply by document density.
  * *Pillar 5 (Open Artifacts):* Open-source benchmark and scoring harness on GitHub/Hugging Face.
* **PoC 3 Application:** Models Pair C's **multi-page & unanswerable edge cases** inside the 20–25 benchmark question set (`SCRUM-208`).

---

### 15. DocFinQA: A Long-Context Financial Reasoning Dataset
* **Authors & Venue:** Reddy, Koncel-Kedziorski, Lai, Krumdick, Lovering, & Tanner (Kensho) — *ACL 2024*
* **Link / Artifact:** [arXiv:2401.06915](https://arxiv.org/abs/2401.06915) | [ACL Anthology](https://aclanthology.org/2024.acl-short.42/)
* **Pillars Analysis:**
  * *Pillar 1 (Problem):* Short financial QA datasets (like FinQA at <700 words) pre-cropped the exact relevant table, hiding the retrieval needle-in-a-haystack failure of real 10-K filings.
  * *Pillar 2 (Novelty):* Extends FinQA questions onto full, unabridged SEC filings averaging **123,000 words per document**, forcing systems to retrieve AND execute multi-step financial math at full document scale.
  * *Pillar 3 (Evaluation):* Demonstrates huge accuracy drops when models must locate the right page across 100+ page filings rather than reading a pre-cut paragraph.
  * *Pillar 4 (Limitations):* Text-focused filings; omits visual bar/line charts (which Story 3 evaluates alongside FinRAGBench-V).
  * *Pillar 5 (Open Artifacts):* Openly published on ACL Anthology & Hugging Face.
* **PoC 3 Application:** Validates why Pair C must test full **150–300+ page PDFs** rather than pre-cropped 2-page excerpts when judging Vision-First retrieval feasibility (`SCRUM-206`, `SCRUM-208`).

---

## Team Reading Order by PoC Milestone

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                       PRIORITY READING ORDER (PER PARALLEL POC)                        │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ TIER 1 (Read First — 3 per pair) : Directly sets up tools, baselines, & test designs.  │
│ TIER 2 (Read During PoC — 6/pair): Guides edge cases, score calibration, & VRAM hacks. │
│ TIER 3 (Capstone I Defense — 6)  : Defends architecture choices & trade-offs to judges.│
└────────────────────────────────────────────────────────────────────────────────────────┘
```

| PoC Story | Tier 1 (Read Before Running) | Tier 2 (Edge Cases & Tuning) | Tier 3 (Capstone Defense & Alternatives) |
| :--- | :--- | :--- | :--- |
| **Story 1 (Pair A)**<br>*`poc-visual/`* | 1. Docling (`2408.09869`)<br>2. Qwen2.5-VL (`2502.13923`)<br>3. Qwen3 (`2505.09388`) | 4. RAG-Anything (`2510.12323`)<br>5. OmniDocBench (`CVPR 2025`)<br>6. TableFormer (`CVPR 2022`)<br>7. FinChart-Bench (`2507.14823`)<br>8. ChartBench (`2312.15915`)<br>9. olmOCR (`2502.18443`) | 10. PubTables-1M (`CVPR 2022`)<br>11. MinerU (`2409.18839`)<br>12. DocLayNet (`KDD 2022`)<br>13. LORE (`AAAI 2023`)<br>14. Qwen3-VL (`2511.21631`)<br>15. DePlot (`ACL 2023`) |
| **Story 2 (Pair B)**<br>*`poc-retrieval/`* | 1. BGE-M3 (`ACL 2024`)<br>2. Fusion Analysis (`TOIS 2023`)<br>3. T²-RAGBench (`EACL 2026`) | 4. From BM25 to CRAG (`2604.04154`)<br>5. TableRAG (`NeurIPS 2024`)<br>6. monoBERT (`1901.04085`)<br>7. RankRAG (`NeurIPS 2024`)<br>8. RRF (`SIGIR 2009`)<br>9. BEIR (`NeurIPS 2021`) | 10. SPLADE-v3 (`2403.06789`)<br>11. RankZephyr (`2312.02724`)<br>12. MTEB (`EACL 2023`)<br>13. LLaRA (`2312.15503`)<br>14. E5 (`2212.03533`)<br>15. HNSW (`TPAMI 2020`) |
| **Story 3 (Pair C)**<br>*`poc-vision-rag/`* | 1. ColPali (`ICLR 2025`)<br>2. FinRAGBench-V (`EMNLP 2025`)<br>3. QLoRA 4-bit (`NeurIPS 2023`) | 4. Qwen2-VL (`2409.12191`)<br>5. ViDoRe V2 (`2505.17166`)<br>6. M3DocRAG (`2411.04952`)<br>7. ColFlor (`MLSP 2025`)<br>8. MMLongBench-Doc (`2407.01523`)<br>9. DocFinQA (`ACL 2024`) | 10. VisRAG (`ICLR 2025`)<br>11. DSE (`EMNLP 2024`)<br>12. ViDoRAG (`2502.18017`)<br>13. VisDoM (`2412.10704`)<br>14. MUVERA (`NeurIPS 2024`)<br>15. mPLUG-DocOwl2 (`2409.03420`) |


---

## Ready-to-Use Open Financial Datasets, PDFs & Question Sets (All 3 PoCs)

Instead of manually hunting for 6–10 corporate PDFs and inventing 20–25 questions from scratch, pull real SEC/financial PDFs, scanned filings, financial charts, and analyst-verified QA sets directly from these verified open benchmarks:

### 1. Multi-Purpose Financial PDF + Question Benchmarks (Use Across All 3 Stories)

| Dataset | What You Get (Files & Format) | Direct Download / Repo | Best PoC Use |
| :--- | :--- | :--- | :--- |
| **FinanceBench** *(Patronus AI)* | Raw SEC 10-K/10-Q/8-K corporate **PDFs** (`pdfs/` folder) + human-verified financial questions, exact answers, evidence strings, and page numbers | [GitHub: patronus-ai/financebench](https://github.com/patronus-ai/financebench)<br>[HF: `PatronusAI/financebench`](https://huggingface.co/datasets/PatronusAI/financebench) | **All 3 PoCs:** Pick 4–6 multi-company 10-K/10-Q PDFs + copy real lookup & calculation questions directly |
| **FinRAGBench-V** *(EMNLP 2025)* | Raw financial **PDFs** (`pdf_for_QA/`), page PNGs (`corpus/`), multimodal **queries** (`queries/`), and relevance `qrels/` with visual block citations | [GitHub: zhaosuifeng/FinRAGBench-V](https://github.com/zhaosuifeng/FinRAGBench-V)<br>[HF: `zhaosuifeng/FinRAGBench-V`](https://huggingface.co/datasets/zhaosuifeng/FinRAGBench-V) | **Story 1 & Story 3:** Native financial chart/table PDFs + pre-built `qrels/` for `ColQwen2` / `Qwen2.5-VL` evaluation |
| **MMLongBench-Doc** *(NTU / Shanghai AI Lab)* | Full long-context multi-page **PDFs** (`documents/`, avg ~47–49 pages including financial reports) + 1,000+ QA pairs (33% cross-page, **22%–23% explicitly unanswerable**) | [GitHub: mayubo2333/MMLongBench-Doc](https://github.com/mayubo2333/MMLongBench-Doc)<br>[HF: `yubo2333/MMLongBench-Doc`](https://huggingface.co/datasets/yubo2333/MMLongBench-Doc) | **Story 2 & Story 3:** Ready-made **unanswerable / near-miss traps** + multi-page PDF edge cases |

### 2. Story-Specific Datasets (Edge Cases: Scans, Charts, Tables & Retrieval)

| Target Story | Dataset | What It Solves / Adds | Verified Source |
| :--- | :--- | :--- | :--- |
| **Story 1 (Pair A)**<br>*Scans & Parsing* | **TheFinAI English Financial OCR** (`en-ocr`, `FinCriticalED`, `multi-ocr-source-pdfs`) | Real SEC EDGAR financial PDFs + page-level financial OCR images with numeric/temporal ground truth | [HF: `TheFinAI/en-ocr`](https://huggingface.co/datasets/TheFinAI/en-ocr)<br>[HF: `TheFinAI/FinCriticalED`](https://huggingface.co/datasets/TheFinAI/FinCriticalED)<br>[HF: `TheFinAI/multi-ocr-source-pdfs`](https://huggingface.co/datasets/TheFinAI/multi-ocr-source-pdfs) |
| **Story 1 (Pair A)**<br>*PDF Layout Edge Cases* | **OmniDocBench** *(CVPR 2025)* | Diverse real-world PDFs (financial reports, multi-column scans, nested tables) with full component annotations | [GitHub: opendatalab/OmniDocBench](https://github.com/opendatalab/OmniDocBench)<br>[HF: `MinerU25Pro-NIPS26/OmniDocBench-v1.6`](https://huggingface.co/datasets/MinerU25Pro-NIPS26/OmniDocBench-v1.6) |
| **Story 1 & Story 3**<br>*Financial Charts* | **FinChart-Bench** *(2025)* | **1,200 real financial chart images (2015–2024)** + **7,016 questions** (QA / True-False / Multiple Choice) | [GitHub: Tizzzzy/FinChart-Bench](https://github.com/Tizzzzy/FinChart-Bench)<br>[HF: `Tizzzzy/FinChart-Bench`](https://huggingface.co/datasets/Tizzzzy/FinChart-Bench) |
| **Story 2 (Pair B)**<br>*Text + Table IR* | **$\text{T}^2$-RAGBench** *(EACL 2026)* | Pre-paired financial **prose + structured tables** with explicit retrieval `qrels` and numerical QA | [HF: `G4KMU/t2-ragbench`](https://huggingface.co/datasets/G4KMU/t2-ragbench) |
| **Story 2 (Pair B)**<br>*Long 10-K Retrieval* | **DocFinQA** *(ACL 2024)* | Full-filing 10-K numerical reasoning (~123k words/doc, ~7.44k rows) testing needle-in-a-haystack table retrieval | [HF: `kensho/DocFinQA`](https://huggingface.co/datasets/kensho/DocFinQA) |
| **Story 3 (Pair C)**<br>*Visual Page Retrieval* | **ViDoRe TAT-DQA & ViDoRe V2** | Page-image visual retrieval benchmarks over real financial annual reports (`tatdqa_test`) and hard non-extractive economic reports (V2) | [HF: `vidore/tatdqa_test`](https://huggingface.co/datasets/vidore/tatdqa_test)<br>[HF Organization: `vidore`](https://huggingface.co/vidore) |

### 3. Quick Python Pull Snippets (Day 1 Setup — Zero Waiting)

```python
from datasets import load_dataset

# 1. FinanceBench (SEC 10-K/10-Q questions + page evidence; PDFs in github.com/patronus-ai/financebench/tree/main/pdfs)
fb = load_dataset("PatronusAI/financebench", split="train")

# 2. Financial Charts (1,200 chart images + 7,016 questions — Story 1 & Story 3)
charts = load_dataset("Tizzzzy/FinChart-Bench")

# 3. Clean Financial Text + Table RAG (Story 2)
t2 = load_dataset("G4KMU/t2-ragbench")

# 4. Financial Page Images for ColPali/ColQwen2 (Story 3)
tatdqa = load_dataset("vidore/tatdqa_test", split="test")

# 5. Long-context PDFs + Unanswerable Traps (PDFs in documents/ on HF)
mmlong = load_dataset("yubo2333/MMLongBench-Doc", split="train")
```

### 4. Practical Tip: Building the Team's Shared 20–25 Question Benchmark from These Sets

To keep all 3 PoCs apples-to-apples without writing questions manually:
1. Pull **4–5 SEC 10-K/10-Q PDFs** from `patronus-ai/financebench/pdfs/` + take **10–12 verified lookup & YoY calculation questions** directly from `PatronusAI/financebench`.
2. Pull **2–3 multimodal/chart PDFs** from `zhaosuifeng/FinRAGBench-V` (`pdf_for_QA/`) + add **5 visual chart questions** from `FinRAGBench-V` or `Tizzzzy/FinChart-Bench`.
3. Pull **1–2 scanned/OCR financial PDFs** from `TheFinAI/multi-ocr-source-pdfs` (or rasterize 1 FinanceBench report at 150 DPI + slight rotation for a realistic skewed scan) for **4 scanned-page questions**.
4. Take **4 unanswerable / near-miss traps** patterned after `yubo2333/MMLongBench-Doc` (or swap the company/fiscal year on 4 FinanceBench questions to create instant out-of-scope traps).
