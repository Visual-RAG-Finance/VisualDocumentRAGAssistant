# Model Comparison Results

**Benchmark protocol:** [LOCAL_RAG_ARCHITECTURE.md §4.6](LOCAL_RAG_ARCHITECTURE.md#46-benchmark-protocol-m1--early-m2-repeated-in-m5).
Run the same 10 English questions over 3 sample annual reports on every machine. Record all columns honestly — do not skip a row if the result is slow.

For the text embedding comparison, use the [English embedding pilot](../evaluation/README.md).

---

## Why we chose these models (pre-benchmark rationale)

Before running the benchmarks we evaluated candidates against three criteria: (1) fits in team laptop VRAM without full CPU spill, (2) follows evidence-only instructions reliably, and (3) supports multilingual use for the Phase 2 Khmer extension without swapping the whole stack.

### Answer LLM candidates

| Model | Size (Q4) | Key reason kept / dropped |
| :---- | :---- | :---- |
| **Qwen3 4B** ✅ laptop default | ~2.5 GB | Fits Tier B/C laptops; strong instruction following for its size; multilingual |
| **Qwen3 8B** ✅ server default | ~5.2 GB | Clearly better reasoning; fits a 12 GB server GPU; multilingual |
| Qwen3 14B | ~9 GB | Needs ≥ 24 GB VRAM — out of reach for most team laptops; kept as server stretch |
| Llama 3.2 3B | ~2.0 GB | Dropped: weaker at "only answer from evidence" rules in quick tests |
| Gemma 3 4B/12B | ~3.3/8 GB | Dropped as default: license needs confirmation for business use; Qwen3 covers the same VRAM tier |

### Vision-language model candidates

| Model | Size (Q4) | Key reason kept / dropped |
| :---- | :---- | :---- |
| **Qwen2.5-VL 3B** ✅ laptop default | ~3.2 GB | Good table/chart reading; fits alongside Qwen3 4B on a 8 GB laptop |
| **Qwen2.5-VL 7B** ✅ server default | ~6.0 GB | Noticeably better number extraction from charts; server GPU has headroom |
| **Qwen3-VL 4B/8B** 🔬 to benchmark | ~3.3/6 GB | Newer; can act as both answer LLM and VLM — test as a one-model option on Tier B |

### Embedding & reranker (not in Ollama — run via Sentence Transformers)

| Model | Role | Why chosen |
| :---- | :---- | :---- |
| **BAAI/bge-m3** | Dense embeddings (1024-dim) | Strongest open multilingual model; avoids re-embedding when Khmer is added in Phase 2 |
| **BAAI/bge-reranker-v2-m3** | Cross-encoder reranker | Pairs with BGE-M3; also multilingual; added in late M3 |

### Why not LangChain / separate vector DB / cloud APIs

See [LOCAL_RAG_ARCHITECTURE.md §5](LOCAL_RAG_ARCHITECTURE.md#5-langchain-or-build-it-ourselves) and [TECH_STACK.md §6](TECH_STACK.md#6-why-we-did-not-choose-these) for the full comparison. Short version: custom citations, SQL access control, and on-premise deployment are easier to own directly than to fight around a framework.

---

## Team machine specs

Collect your specs and fill in your row. Windows PowerShell command:

```powershell
(Get-CimInstance Win32_Processor).Name
[math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB)
Get-CimInstance Win32_VideoController | % Name
nvidia-smi --query-gpu=name,memory.total --format=csv
```

macOS: Apple menu → About This Mac.

| Member | CPU | RAM | GPU / VRAM | Tier | OS | Ollama installed |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| Chhunhour | Intel i7-12650H (10C/16T) | 16 GB | NVIDIA RTX 3050 Laptop, 4 GB | **B** | Windows 11 | Done |
| Saoly | 13th Gen Intel i5-13420H (8+4) @ 4.60 GHz | 16 GB | Intel UHD (integrated) — no dedicated GPU | **C** | Ubuntu 26.04.1 LTS | Done |
| David | | | | | | Done |
| PuthPissoth | | | | | | Done |
| Sothyvan | | | | | |  |
| Eamsocheat | | | | | | |

---

## Single-user benchmark results

Questions: 10 fixed English questions (figures, explanations, comparisons, calculations, 2 visual/table).
PDFs: 3 sample English annual reports (to be agreed on the team channel).

| Date | Member | Model tag | Load time (s) | TTFT (s) | Tokens/s | Peak VRAM/RAM | `ollama ps` split | Correct (/10) | Correct citation (/10) | Notes |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| — | — | — | — | — | — | — | — | — | — | Fill after running |

---

## Concurrent-user results (M5 — to be filled later)

| Date | Machine | Model tag | Users | Median response (s) | Slowest response (s) | Notes |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| — | — | — | — | — | — | Fill at M5 |

---

## Decisions (confirmed defaults)

| Tier | Answer LLM | VLM | Notes |
| :---- | :---- | :---- | :---- |
| **Company server (≥ 12 GB VRAM)** | `qwen3:8b` | `qwen2.5vl:7b` | Both stay loaded; `OLLAMA_MAX_LOADED_MODELS=2` |
| **Tier B laptop (4–8 GB VRAM)** | `qwen3:4b` | `qwen2.5vl:3b` or `qwen3-vl:4b` (single model — benchmark first) | May need to swap models; q8_0 KV cache on |
| **Tier C (CPU only)** | `qwen3:4b` | `qwen2.5vl:3b` | Slow but functional for dev/test |
| **Tier D (< 16 GB RAM)** | Point `LLM_BASE_URL` at a teammate's machine | — | No local model needed |

**Embedding device:** CPU on Tier B/C (keeps VRAM for the LLM); GPU on the server when VRAM allows.

**Pending:** run the single-user benchmark on each member's machine and fill in the results table above before M2 ends (13 Nov 2026).
