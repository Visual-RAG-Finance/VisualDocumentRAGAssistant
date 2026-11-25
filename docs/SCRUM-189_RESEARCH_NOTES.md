# SCRUM-189 — Research Notes and Work Record

**Task:** Literature Review — Visual RAG & Multimodal Document AI
**Epic:** SCRUM-183 — Research & Literature Review
**Sprint:** SCRUM Sprint 2 (goal: *Literature review*)
**Owner:** Hem Eamsocheat
**Status:** Sections written, references verified, committed to `docs/LITERATURE_REVIEW.md`

This file records what was researched, what was written, what was corrected, and what still needs the team's decision. It exists so the work is defensible at a defence: every claim in the literature review can be traced to a verified source, and every judgement call is written down with its reason.

---

## 1. What the task asked for

The Jira description for SCRUM-189 listed three deliverables:

> Survey multimodal RAG methods (ColPali, vision-in-the-loop, text-OCR), open-source VLMs (Qwen2.5-VL, Llama-Vision), and visual query routing strategies.

Before writing anything, the existing `docs/LITERATURE_REVIEW.md` (added by SCRUM-185) was audited to find overlap. Result:

| SCRUM-189 item | Already covered before this task | Action taken |
| :--- | :--- | :--- |
| ColPali | ✅ §3.2 Paradigm B, with late-interaction formula | Left as is; author list corrected in references |
| vision-in-the-loop | ✅ §3.2 Paradigm B | Left as is |
| text-OCR | ✅ §3.2 Paradigm A vs B trade-off | Left as is |
| VisRAG | ✅ mentioned twice, no citation | Now properly cited (Yu et al., 2025) |
| **Visual query routing** | ❌ **zero mentions** | **Written: §3.3** |
| **Llama-Vision** | ❌ **zero mentions** | **Written: §3.4** |
| VLM comparison | ❌ no table | **Written: §3.4.1** |
| ColQwen2 | ❌ no mention | Added in §3.4.4 and references |

Roughly half the task was already satisfied by the earlier revision. The gap was concentrated in **routing** — which happens to be the part the advisor will probe hardest, because it is where our architecture actually differs from the papers.

---

## 2. Sources verified

Every reference below was opened and checked against a primary source (arXiv abstract page, ACL Anthology, NeurIPS proceedings, or the vendor's own model card). Nothing in this list was written from memory.

| # | Source | Identifier | Used for |
| :--- | :--- | :--- | :--- |
| 1 | Jeong et al., *Adaptive-RAG*, NAACL 2024 | arXiv:2403.14403 · DOI 10.18653/v1/2024.naacl-long.389 | Strategy 1; T5-large complexity classifier |
| 2 | Li et al., *Self-Route*, 2024 | arXiv:2407.16833 | Strategy 2; 81.74% answered at retrieval step, ~61% token reduction |
| 3 | Zhang et al., *RAGRouter*, NeurIPS 2025 | arXiv:2505.23052 | Strategy 4; contrastive router, latency threshold θ |
| 4 | Wu et al., *Self-Routing RAG*, 2025 | arXiv:2504.01018 | Strategy 5; 26/40/21% fewer retrievals; rejected for grounding reasons |
| 5 | Zhao et al., *FinRAGBench-V*, EMNLP 2025 | arXiv:2505.17471 · pp. 4215–4249 | Counter-evidence §3.3.4; citation-granularity collapse |
| 6 | Yu et al., *VisRAG*, ICLR 2025 | arXiv:2410.10594 | §3.2 Paradigm B; 20–40% end-to-end gain over text RAG |
| 7 | Faysse et al., *ColPali*, ICLR 2025 | arXiv:2407.01449 | §3.2 Paradigm B; ViDoRe benchmark |
| 8 | Auer et al., *Docling Technical Report*, IBM Research 2024 | arXiv:2408.09869 | §3.2 Paradigm A; TableFormer, DocLayNet |
| 9 | Bai et al., *Qwen2.5-VL Technical Report*, 2025 | arXiv:2502.13923 | §3.4; sizes, dynamic resolution, bounding-box localisation |
| 10 | Qwen Team, *Qwen3-VL Technical Report*, 2025 | arXiv:2511.21631 | §3.4.4; 256K context, Markdown parsing, 32-language OCR |
| 11 | Meta AI, *Llama 3.2* model card, Sept 2024 | Model card + release blog | §3.4.3; DocVQA 88.4, ChartQA 83.4, MMMU 50.7 (11B instruct) |
| 12 | Vidore / ILLUIN, *ColQwen2* | HF Transformers docs | §3.4.4; Qwen2-VL backbone variant |
| 13 | Nassar et al., *TableFormer*, CVPR 2022 | pp. 4614–4623 | Cited inside Docling reference chain |

### Key numbers extracted and used

| Claim | Value | Source |
| :--- | :--- | :--- |
| Vision vs text retrieval, English financial pages | ColQwen2 Recall@10 **85.86** vs BGE-M3 **36.36** | FinRAGBench-V, Table 4 |
| Vision vs text retrieval, Chinese financial pages | **90.13** vs **42.71** | FinRAGBench-V, Table 4 |
| Page-level citation recall (best systems) | **75–93%** | FinRAGBench-V |
| Block-level citation recall (best systems) | **20–61%** | FinRAGBench-V |
| GPT-4o answer accuracy, English | **43.41%** | FinRAGBench-V |
| Self-Route queries answered at retrieval step | **81.74%**, ~61% fewer tokens | arXiv:2407.16833 |
| Self-Routing RAG retrieval reduction | **26 / 40 / 21%** fewer | arXiv:2504.01018 |
| Llama 3.2 11B Vision, DocVQA / ChartQA / MMMU | 88.4 ANLS / 83.4 / 50.7 | Meta model card |
| Qwen3-VL-235B, MMLongBench-Doc | 56.2% | arXiv:2511.21631 |

---

## 3. What was written

### §3.3 — Visual Query Routing Strategies (new)
Roughly 90 lines. Contents:

1. **§3.3.1 Why routing is the central question.** An explicit cost-asymmetry block (≈10–50 ms text vs ≈2–8 s VLM, 0 vs 3–8 GB VRAM), framing routing as an architectural decision rather than a late optimisation.
2. **§3.3.2 Taxonomy of five routing families**, each with mechanics, published evidence, and a "transfer to finance" judgement:
   - Query-complexity (Adaptive-RAG)
   - Self-reflective escalation (Self-Route)
   - Content-type / metadata routing
   - Learned multi-model routing (RAGRouter)
   - Self-routing over knowledge sources (SR-RAG)
3. **§3.3.3 Comparison table**, including a *"compatible with strict grounding?"* column — this is the column that matters for us, and it is why Strategy 5 is rejected.
4. **§3.3.4 Counter-evidence.** The FinRAGBench-V result that vision retrieval beats BGE-M3 by ~49 points on English financial pages, stated plainly, with three honest responses and an explicit commitment to measure the cost of deferring it.
5. **§3.3.5 Our adopted policy.** A four-gate decision flow (retrieval → confidence → content-type → citation validation), matching the rules in `AGENTS.md` §3.9, §4, and Gap 2/Gap 3.
6. **Known weakness**, written down rather than hidden: content-type routing inherits parser errors, and two mitigations are specified (OCR-confidence override; low-text-density escalation).

### §3.4 — Open-Source Vision-Language Models (new)
Roughly 75 lines. Contents:

1. **§3.4.1 Candidate table** — Qwen2.5-VL, Qwen3-VL, Llama 3.2 Vision, plus a deferred row for InternVL / MiniCPM-V / Gemma 3. Columns: sizes, approximate Q4 VRAM, document evidence, licence, multilingual coverage, verdict.
2. **§3.4.2 Why Qwen2.5-VL remains the default** — fits the smallest GPU tier; localises (emits bounding boxes, which citations need); Apache-2.0.
3. **§3.4.3 Why Llama 3.2 Vision is rejected** — four numbered reasons: no sub-11B variant; custom licence that excludes the EU for multimodal; **no Khmer**, which disqualifies it against the Phase 2 roadmap; single-image-only attention in common implementations.
4. **§3.4.4 Why Qwen3-VL is the M4 upgrade path** — same family, 2B floor, 256K context, Markdown parsing, 32-language OCR, Apache-2.0; deferred for stability, with `VLM_MODEL` as the configuration switch.

### §6 — Synthesis matrix (updated)
Two rows added so the matrix now scores **routing**, not just retrieval:

- **Visual Routing Policy** — Group 24: deterministic content-type gate + reranker confidence cutoff.
- **VLM Invocation Cost** — ColPali column pays a full VLM per page; Group 24 pays on demand only.

This closes a real gap: the previous matrix compared retrieval quality but never compared *when vision is invoked*, which is the actual architectural difference.

### §8 — Scope statement (new)
A short traceability table mapping each SCRUM-189 requirement to the section that satisfies it, plus a record of the corrections below. This is what makes the card closeable.

---

## 4. Corrections made to pre-existing content

These were found while verifying references. They are listed here so the team knows exactly what changed and why.

| Location | Was | Now | Reason |
| :--- | :--- | :--- | :--- |
| Ref. 7 (ColPali) | "Févry, T., Saulnier, L., & Mitchell, M. (2024)" | "Faysse, M., Sibille, H., Wu, T., Omrani, B., Viaud, G., Hudelot, C., & Colombo, P. (2025)", ICLR 2025 | Author list was wrong — those are not the ColPali authors. Verified at arXiv:2407.01449. |
| Ref. 8 (Docling) | "Docling Technical Team (2024)", no identifier | Auer, Lysak, Nassar, Dolfi, … Staar (2024), arXiv:2408.09869 | Placeholder attribution replaced with the real author list and identifier. |
| Ref. 9 | "VisR-RAG-Fin Authors (2024) — An Empirical Study of RAG over Visually Rich Enterprise Financial Documents" | Yu et al., *VisRAG* (2025), ICLR 2025, arXiv:2410.10594 | **Could not be located in any index under any spelling.** Replaced with the verified paper on the same topic. It was not cited anywhere in the body text, so nothing broke. |
| Ref. 10 (FinRAGBench-V) | "FinRAGBench-V Authors (2024)", *ACL Anthology* | Zhao, Jin, Li, & Gao (2025), EMNLP 2025, pp. 4215–4249 | Real paper, placeholder author names and wrong year. |
| Ref. 11 | "RGenCite Authors (2024) — Evaluating and Mitigating Citation Hallucination" | Ye, Sun, Arık, & Pfister (2024), NAACL 2024, pp. 6237–6251 | RGenCite is a *baseline inside* the FinRAGBench-V paper, not a separate publication. Replaced with a real citation-grounding paper. |
| Gap 3 | "citation hallucination rate of up to **22% to 28%**" attributed to RGenCite | Measured FinRAGBench-V ranges: page-level recall 75–93%, block-level 20–61% | **The 22–28% figure had no traceable source.** Replaced with numbers that do, and the argument is stronger for it. |

### Why these corrections matter
At a Capstone defence, a single unverifiable citation is enough to undermine the whole review. Three of the original references used placeholder author names ("… Authors"), one paper could not be found at all, and one statistic had no source. All of these are now either verified or replaced. The substance of the original arguments was sound; only the attribution was weak.

---

## 5. Decisions recorded

| Decision | Choice | Reason |
| :--- | :--- | :--- |
| Router type for Prototype 1 | Deterministic content-type gate, not a learned classifier | Auditable field lookup; no extra model to train, version, or benchmark; explainable at a defence |
| Where the refusal gate sits | *Before* the routing gate | A query that would be refused should never pay 8 seconds of VLM cost |
| Llama 3.2 Vision | Rejected | No sub-11B variant; EU-excluding licence; **no Khmer support** |
| Qwen3-VL | Deferred to M4, not adopted now | No independent financial-table benchmark yet; stability before Capstone I; `VLM_MODEL` makes it a config change |
| Vision-first retrieval (ColQwen2) | Deferred, not dismissed | Hardware cost on Tier B/C laptops; the deferral must be *measured*, and our own §4.6 benchmark protocol is the instrument |
| Strategy 5 (answer from parametric memory) | Rejected outright | Violates strict grounding / Gap 2 |

---

## 6. What this does **not** prove

Stated so nobody mistakes the literature review for an experiment.

- **No model was run.** Every performance number in §3.3 and §3.4 is quoted from a published report, not measured by us.
- **No financial-table benchmark of our own exists yet.** `docs/model-comparison.md` still has an empty results table, and its "before M2 ends (13 Nov 2026)" deadline has passed.
- **The routing policy in §3.3.5 is a design, not an implementation.** `backend/app/vision/` is currently an empty `__init__.py`; nothing routes yet.
- **The Q4 VRAM figures are approximations** from model size, not measurements on our machines.

These four items are exactly what the advisor's PoC request (item 3) and benchmark request (item 5) are meant to close.

---

## 7. Recommended next steps

| Priority | Action | Blocks |
| :--- | :--- | :--- |
| 1 | Run the PoC on one real annual report (parse → chunk → embed → retrieve → cite) | Everything; produces the benchmark harness |
| 2 | Fill the single-user benchmark table, including the 3B vs 4B/8B Qwen comparison from §3.4.1 | Confirms or overturns the §3.4 default |
| 3 | Measure the text-retrieval vs vision-retrieval gap on our own PDFs (§3.3.4 response 3) | Turns a deferral into a decision with a number |
| 4 | Implement Gate 3 (`content_type` routing) and Gate 4 (citation validation) as unit-tested functions | M3 prototype |
| 5 | Re-run the Qwen3-VL comparison at M4 | Upgrade path |

---

## 8. How to verify this work

```bash
# Read the deliverable
code docs/LITERATURE_REVIEW.md      # sections 3.3, 3.4, 6, 7, 8

# Confirm the branch state
git log --oneline -3
git diff main --stat

# Check every reference resolves (spot check)
#   arXiv:2403.14403  Adaptive-RAG      -> arxiv.org/abs/2403.14403
#   arXiv:2410.10594  VisRAG            -> arxiv.org/abs/2410.10594
#   arXiv:2505.17471  FinRAGBench-V     -> arxiv.org/abs/2505.17471
#   arXiv:2502.13923  Qwen2.5-VL        -> arxiv.org/abs/2502.13923
#   arXiv:2511.21631  Qwen3-VL          -> arxiv.org/abs/2511.21631
```
