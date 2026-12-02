---
name: visual-rag-embedding-benchmark
description: Prepare, run, or review a reproducible English financial PDF embedding comparison in VisualDocumentRAGAssistant. Use when comparing BGE-M3 with another encoder, measuring dense retrieval, or reviewing evidence for an embedding model recommendation.
---

# Visual RAG embedding benchmark

1. Read `AGENTS.md`, `evaluation/README.md`, and the evaluation section in `docs/PLAN.md`. The benchmark measures text retrieval in isolation. Use the project plan for product and final evaluation requirements.
2. Freeze the selected public PDFs and reviewed question labels before running candidates. Use a development set for tuning and a separate set for the final comparison. If a question needs visual or OCR evidence, cover it in a separate pipeline evaluation.
3. Use the local benchmark command from `evaluation/README.md`. Run one model per process with the same PDF set, questions, chunk size, batch size, device, and repeat count. Pin exact model revisions. Verify that the input hashes and settings match before comparing results.
4. Report raw hit counts and rates, timing, memory, and examples of missed evidence. Describe the differences in plain English. Label page-level and chunk-level metrics separately, and report missing inputs or failed runs directly.
5. Present the model recommendation with its tradeoffs and link the output JSON. Let the team decide whether to change the product's model or evaluation thresholds.

For a full-pipeline verification, use the supported upload and ask paths once wired. Check a known answer against the cited PDF page. Verify that an unsupported question returns `not_covered` and that a user without a grant cannot retrieve a restricted document. Record which paths were actually exercised.
