# English embedding pilot

This pilot compares dense text retrieval on English annual reports and financial statements. It uses the same Sentence Transformers runtime as the planned worker. Start with `BAAI/bge-m3` and `Qwen/Qwen3-Embedding-0.6B`, two candidates from the advisor discussion. The product's embedding default is a separate team decision.

## Prepare the inputs

1. Put the agreed public PDFs in `evaluation/documents/`. Include the same distractor documents for both runs. The benchmark indexes every PDF in the directory, including PDFs without an expected answer.
2. Assign answerable text questions to a development set and a held-out set. Use the schema in `questions.json` to create `evaluation/results/questions.dev.json` and `evaluation/results/questions.heldout.json`. Give each question an `id`, `question`, `document`, and `pages`. `document` is the exact PDF filename, and `pages` uses the PDF viewer's one-based page index. Tag optional unsupported questions with `"answerable": false` so the benchmark excludes them. Keep scans, charts, or tables that need visual evidence for the pipeline evaluation.
3. Ask a teammate to check the question labels against the PDFs. For the page-level pilot, document and page are enough. For chunk-level results, add `chunk_ids` such as `annual-report.pdf#p12:2`, where `2` means the second chunk on that page. Confirm that each labeled chunk contains relevant evidence. Keep the chunk size fixed after labeling.
4. Use Python 3.12 and run `uv sync --extra ml` from `backend/`. On a machine with access to Hugging Face, run `uv run --no-sync hf download BAAI/bge-m3 --revision MODEL_COMMIT_SHA` and repeat for Qwen with its own SHA. Make the resulting model cache available to the benchmark machine. The runner reads only cached models. Find the full SHA in the chosen model's version history. [BGE-M3](https://huggingface.co/BAAI/bge-m3) · [Qwen3-Embedding-0.6B](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B)

## Run the comparison

From `backend/`, run the command twice with a different output file for each model. Replace `MODEL_COMMIT_SHA` with the candidate's actual SHA. Start with the development question file, freeze the settings, then run each candidate against the held-out file. Use the same device and avoid running both candidates at once.

```powershell
uv run --no-sync python ../evaluation/benchmark_embeddings.py --model BAAI/bge-m3 --revision MODEL_COMMIT_SHA --questions ../evaluation/results/questions.dev.json --documents ../evaluation/documents --output ../evaluation/results/bge-m3.dev.json --device cpu
```

Repeat with `--model Qwen/Qwen3-Embedding-0.6B`, its own SHA, and `--output ../evaluation/results/qwen3.dev.json`. Use names ending in `.heldout.json` for the final runs. The runner refuses to overwrite an existing report. Read the output alongside [the evaluation plan](../docs/PLAN.md) and record the selected settings in [the model comparison document](../docs/model-comparison.md).

| Output | Meaning |
| --- | --- |
| `page_hit_at_5` | Questions whose top five chunks include a chunk on any labeled page. For questions needing several pages, a hit establishes that at least one page was found. |
| `chunk_recall_at_5` | Questions with a labeled gold chunk in the top five, divided by questions with chunk labels. This follows the project plan's per-question retrieval definition. |
| `warm_query_ms` | Time to embed a question and rank chunks in memory. The default collects three samples per question and excludes the initial warm-up. |
| `peak_process_rss_bytes` | High-water mark for process RAM, including model loading and index construction. |
| `peak_torch_cuda_allocated_bytes` | Peak memory allocated by PyTorch on the selected CUDA device, when applicable. This counts PyTorch allocations and excludes other processes. |

PyMuPDF reads the existing text layer. Chunks stay on one page and are created with a fixed word count. Sentence Transformers uses the model's query or document configuration. The benchmark ranks normalized embeddings by cosine similarity and builds a fresh in-memory index per model. Reported timings exclude OCR, reranking, database retrieval, answer generation, and citation verification. The full pipeline evaluation covers those stages.

## Record the decision

Before comparing, check that the question and PDF hashes, chunk counts, settings, package versions, and device match. Share the number of questions, hit counts, p50 and p95 latency, memory, and a few missed cases. Keep the raw JSON for reproducibility. Base model selection on the held-out comparison, and revisit the decision when Khmer is in scope.
