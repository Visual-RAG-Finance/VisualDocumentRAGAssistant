# Visual RAG benchmark — results from Hem's machine

Returned to Tin for SCRUM-199 and SCRUM-200. Run 7 December 2026.
**32 of 32 rows: eight cases × four models.**

## Machine

| | |
| :---- | :---- |
| CPU | AMD Ryzen 7 7435HS |
| RAM | 63.7 GB |
| GPU | NVIDIA GeForce RTX 4060 Laptop, 8,188 MiB VRAM, driver 591.66 |
| Ollama | 0.40.21 |
| Environment | Windows, `poc-visual/.venv` (Python 3.12) |

## Settings

| | |
| :---- | :---- |
| Temperature | 0 |
| `num_ctx` — text runs | 4096 |
| `num_ctx` — image runs | **8192** (see Finding 6) |
| Prompt | the case `question` with the bundle's evidence-only template; unmodified |
| Expected answers | never included in any prompt |
| Inputs | all crops and both MDF texts verified against `input-manifest.json` SHA-256 (11/11) |

## Summary

| Model | Input | Cases | Pass | Mean latency |
| :---- | :---- | ---: | ---: | ---: |
| qwen3:4b | Docling Markdown + Tesseract | 8 | **5** | 19.6 s |
| qwen3:8b | Docling Markdown + Tesseract | 8 | **5** | 23.4 s |
| qwen2.5vl:3b | crops | 8 | **7** | 5.9 s |
| qwen2.5vl:7b | crops | 8 | **7** | 33.8 s |

**24 of 32 pass** under strict scoring. The merged [visual-findings.md](visual-findings.md) is
authoritative for that rule: an answer must carry the fields the question asks for, including
sign, currency, unit and period. An earlier draft of this report scored 7B's Apple answer as a
pass on magnitude and sign alone; the merged findings score it as a fail for the missing
currency, and this report follows that.

## Text runs — qwen3:4b and qwen3:8b (SCRUM-199)

Six cases use Docling Markdown, two use the MDF Tesseract text.

| case_id | source | 4B | 8B | notes |
| :---- | :---- | :---- | :---- | :---- |
| apple-fy2024-other-income-fy2023 | docling | pass | pass | `-565` with sign and unit |
| beigene-fy2024-cash-flow-across-pages | docling | pass | pass | `52,818 USD'000`, both inputs and signs |
| el-paso-retirement-fy2024-private-equity-pie-chart | docling | **fail** | **fail** | answered `15.2%`; question asks whole percentage, expected `15` |
| msc-fy2024-free-cash-flow-bar-chart | docling | **fail** | **fail** | both refused: the Docling text carries no chart values |
| msci-fy2024-stock-performance-line-chart | docling | pass | pass | `MSCI Inc.` |
| rwanda-pfm-fy2024-bank-charges-bordered-table | docling | pass | pass | `11,987 Frw` with period |
| mdf-...-clean-scan | tesseract | pass | pass | `36,996,605 PKR` with date |
| mdf-...-tilted-scan | tesseract | **fail** | **fail** | 4B double-counts to 43,331,675; 8B reads only 6,335,070 |

Per-run timings, digests and evidence hashes: `results/handoff-text-qwen34b-qwen38b.csv`.

## Image runs — qwen2.5vl:3b (SCRUM-200)

| case_id | outcome | elapsed_ms | notes |
| :---- | :---- | ---: | :---- |
| apple-fy2024-other-income-fy2023 | **fail** | 8027 | answered `$269`; expected `-565` |
| beigene-fy2024-cash-flow-across-pages | pass | 9402 | `52,818 USD'000` |
| el-paso-retirement-fy2024-private-equity-pie-chart | pass | 3148 | `15%` |
| mdf-...-clean-scan | pass | 8108 | `36,996,605 PKR` |
| mdf-...-tilted-scan | pass | 8263 | `36,996,605 PKR` |
| msc-fy2024-free-cash-flow-bar-chart | pass | 3027 | `$311.3 million` |
| msci-fy2024-stock-performance-line-chart | pass | 3189 | `MSCI Inc.` |
| rwanda-pfm-fy2024-bank-charges-bordered-table | pass | 4404 | `11,987 RWF` |

## Image runs — qwen2.5vl:7b (SCRUM-200)

| case_id | outcome | elapsed_ms | notes |
| :---- | :---- | ---: | :---- |
| apple-fy2024-other-income-fy2023 | **fail** | 21139 | `-565 million`; sign and column correct but currency omitted, scored fail under strict rules |
| beigene-fy2024-cash-flow-across-pages | pass | 45109 | `52,818 USD'000` |
| el-paso-retirement-fy2024-private-equity-pie-chart | pass | 10108 | `15%` |
| mdf-...-clean-scan | pass | 68480 | `36,996,605 PKR` |
| mdf-...-tilted-scan | pass | 69779 | `36,996,605 PKR` |
| msc-fy2024-free-cash-flow-bar-chart | pass | 14122 | `$311.3 million` |
| msci-fy2024-stock-performance-line-chart | pass | 14575 | `MSCI Inc.` |
| rwanda-pfm-fy2024-bank-charges-bordered-table | pass | 27325 | `11,987 Frw` |

## Findings

**1. Text extraction covers five of eight cases and fails on exactly the three visual ones.**
Text passes Apple, BeiGene, MSCI, Rwanda and the clean MDF scan. It fails the bar chart, the
degraded scan and the pie chart. That split is the PoC's main result: the text path is not
generally weak, it is weak on specific page types.

**2. The MSC bar chart is a clean vision-only win.** Both text models refused it — 4B said
*"the answer is missing"*, 8B said the evidence *"does not include the specific numerical
value"*. Both were right: the Docling Markdown for page 17 has the surrounding narrative but
not the bar values. Both vision models answered `$311.3 million` in 3–14 s.

**3. The tilted scan separates the two families.** Both text models fail — 4B sums Cash + Bank
into 43,331,675, 8B reports the cash row only. Both vision models return the correct
36,996,605 from the same page.

**4. El Paso is a scoring judgement, not a clean model error.** Both text models answered
`15.2%`, which is the precise table value; the question asks for the *whole* percentage, and the
gold answer is `15`. The vision models rounded to `15%`. Recorded as `fail` against the gold,
but the text models were arguably more accurate and less instruction-following. Tin should
decide which reading the write-up takes.

**5. 7B reads the Apple column correctly; 3B does not.** Apple needs `-565` read from `(565)`
in the full-year 2023 column. 3B answered `+269` — the wrong column. 7B answered `-565 million`,
correct magnitude and sign but **no currency**, so under strict scoring (the question asks for
the unit) that row is a `fail` even though the reading was right. Vision model size matters for
column selection, not for reading a clean table.

**6. Image prompts need `num_ctx` ≥ 8192.** At 4096, Ollama rejects three cases with
`request (4096 tokens) exceeds the available context size`. A first 3B run recorded three
apparent "model failures" that were purely configuration. Any future image run should pin 8192.

**7. Latency trade-off.** Text runs average 19.6 s (4B) and 23.4 s (8B). Vision averages 5.9 s
on 3B and 33.8 s on 7B — 7B is 5.7× slower than 3B for one extra correct answer out of eight.

**8. VRAM footprint, measured on an 8 GB RTX 4060 Laptop.** GPU idle is 1,246 MB.

| Model | Loaded | Footprint | `ollama ps` | Split |
| :---- | ---: | ---: | ---: | :---- |
| qwen2.5vl:3b | 5,513 MB | **+4,267 MB** | 3.0 GB | **100% GPU** |
| qwen2.5vl:7b | 7,739 MB | **+6,493 MB** | 6.2 GB | **11% / 89% CPU/GPU** |

**7B does not fit an 8 GB GPU.** It spills 11% to CPU, which explains the 5.7× slowdown. On this
hardware 3B is the only vision model that runs entirely on the GPU; 7B is usable but its latency
is dominated by the spill, not by the model.

## Docling run — deviations

The bundle's `extract_docling.py` fails on this machine:

```
ImportError: The 'docling-parse' package is required to parse PDF files with this backend.
Install it with `pip install 'docling-slim[format-pdf-docling]'`.
```

The package is installed; its compiled extension `docling_parse/pdf_parsers` is blocked by
Application Control, and `docling` requires `docling-parse>=7.28.0,<8.0.0`, so it cannot be
downgraded. Pages were therefore rendered to PNG at 200 dpi and parsed with Docling's image
backend. TableFormer still predicts table structure; the text comes from Docling's OCR rather
than the PDF text layer.

Docling version used: **2.156.0**, not the pinned 2.150.0. `collect_outputs.py` rejects the
export on that field; the ZIP was built with the real version plus a `DEVIATIONS.md` rather than
rewriting the version to pass validation.

**Apple page 1 check (requested):** the full-year column and the negative amount are preserved.

```
| Three Months Ended - September 30, 2023 | Twelve Months Ended - September 30, 2023 |
| Other income/(expense), net | 19 | 29 | 269 | (565) |
```

Minor artefact: in the `Products` row the dollar sign lands in the wrong cell
(`$ 294,866 $ | 298,085`). Left uncorrected so the output stays reproducible.

## Files

| Path | Contents |
| :---- | :---- |
| `SCRUM-199-Docling-Outputs.zip` | six `docling.md` + `docling.json` + `DEVIATIONS.md` |
| `results/handoff-text-qwen34b-qwen38b.csv` | 16 text rows |
| `results/handoff-qwen2.5vl3b.csv` | 8 image rows |
| `results/handoff-qwen2.5vl7b.csv` | 8 image rows |
| `results/handoff-raw/` | 32 raw JSONs: exact prompt, evidence hash, answer, timings |
| `handoff_benchmark.py` | image + MDF runner |
| `handoff_text_docling.py` | Docling-text runner |

## Reproduce

```powershell
cd poc-visual
.venv\Scripts\python.exe handoff_text_docling.py --models qwen3:4b qwen3:8b --num-ctx 4096
.venv\Scripts\python.exe handoff_benchmark.py --inputs <inputs ZIP> --models qwen2.5vl:3b --num-ctx 8192
.venv\Scripts\python.exe handoff_benchmark.py --inputs <inputs ZIP> --models qwen2.5vl:7b --num-ctx 8192
```
