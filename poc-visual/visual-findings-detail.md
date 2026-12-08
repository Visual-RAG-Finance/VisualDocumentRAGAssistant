# Visual reading findings (SCRUM-195)

Status: **both legs measured.** SCRUM-199 (text baseline) and SCRUM-200 (crops plus Qwen2.5-VL)
have run on the same eight cases, so the routing rule below is two-sided and can be quoted.

> **Scoring note (8 Dec 2026).** The published verdict is [visual-findings.md](visual-findings.md),
> which applies strict scoring: an answer must carry the fields the question asks for. Under that
> rule Qwen2.5-VL 7B's Apple answer (`-565 million`, no currency) is a **fail**, so 7B is **7/8**
> and the four-model total is **24/32**. This detail document was written before that rule was
> agreed and records 8/8 for 7B in places.
Evidence: [handoff-results.md](handoff-results.md), 32 rows across four models.

Related: [docs/POC_PLAN.md](../docs/POC_PLAN.md) story 1,
[evaluation/README.md](../evaluation/README.md), [poc-visual/README.md](README.md),
[HARNESS.md](HARNESS.md).

## What was measured

Runs on 7 December 2026, Ollama 0.40.21, `temperature = 0`, `num_ctx = 4096`, Qwen3 with
reasoning enabled. 36 questions: 31 answerable, 5 out-of-scope traps.

| Route | Model | Correct / answerable | Traps refused | Mean latency |
| :---- | :---- | ---: | ---: | ---: |
| `ocr` (text layer + Tesseract) | qwen3:4b | **22 / 31 = 71%** | 1 / 5 | 31.2 s |
| `ocr` (text layer + Tesseract) | qwen3:8b | **18 / 31 = 58%** | **5 / 5** | 5.5 s |

Four rows in each run are prose answers that require manual scoring
(`needs_manual_review`). If all four are correct, 4B reaches **26 / 31 = 84%** and 8B
**22 / 31 = 71%**. Both figures are reported separately rather than folded into one number.

The 4B latency is inflated: that run overlapped with Docling diagnostics on the same machine.
The 8B run had the machine to itself. **Do not compare the two latency figures.**

### Per category (4B, OCR route)

| Category | Answerable | Correct | Pending review |
| :---- | ---: | ---: | ---: |
| Complex financial tables | 11 | 10 (91%) | 0 |
| Multi-value calculation | 5 | 5 (100%) | 0 |
| Digital prose and multi-page lookup | 10 | 5 (50%) | 4 |
| Scanned pages | 4 | 2 (50%) | 0 |
| Visual-only charts | 1 | 0 | 0 |

Tables are the **strongest** category, not the weakest. Plain Qwen3 over OCR'd text reads a
bordered financial table well; what it loses is the unit and the reporting period.

## Finding 4: a bigger text model is more cautious, not more accurate

8B fixed **zero** questions that 4B got wrong, and broke **four** that 4B had right
(`wmt-003`, `wmt-014` wrong value; `wmt-018`, `cam-032` hallucinated number).

What it buys is refusal: 8B correctly refused all five traps where 4B answered four of them.

The conclusion this supports is the important one for the project:

> The text-only ceiling is **not a model-size problem**. Scaling 4B → 8B moved 22 → 18 correct
> while fixing nothing. The information is not in the extracted text, so a stronger reader of
> the same text cannot recover it.

That is the argument for a vision step rather than for a larger server model.

## Failure-mode catalogue

Counts from the 4B OCR run; the 8B run is shown alongside where it differs.

| Mode | 4B | 8B | What it means |
| :---- | ---: | ---: | :---- |
| `missing_period` | 14 | 15 | Right number, no reporting period |
| `missing_header` | 4 | 2 | Right number, no unit — the column header was lost |
| `answered_out_of_scope` | 4 | 0 | Trap answered instead of refused |
| `needs_human_review` | 4 | 4 | Prose answer, scored by hand |
| `ocr_misread` | 2 | 2 | OCR produced a plausible but wrong value |
| `clipped_negative` | 1 | 2 | Parentheses lost, sign dropped |
| `wrong_value` | 1 | 2 | Wrong but context-plausible value |
| `hallucinated_number` | 1 | 2 | Number appearing nowhere in the evidence |
| `refused_answerable` | 0 | 1 | Refused a question the evidence could answer |

### The four modes the card names

| Card wording | Mode value | Occurrences (4B) | Evidence |
| :---- | :---- | ---: | :---- |
| Missing headers | `missing_header` | 4 | see below |
| Clipped negative parentheses `(1,240)` | `clipped_negative` | 1 | `wmt-016` |
| Scrambled scans | `scrambled_scan` | **0 tagged** | `syn-036`, tagged `hallucinated_number` |
| Unread charts | `unread_chart` | **0 tagged** | `syn-035`, tagged `ocr_misread` |

**Two of the four phenomena are real but mis-tagged.** The classifier did not fire the
`scrambled_scan` or `unread_chart` rules; the underlying failures are visible in the answers:

- `syn-035` (rasterised chart). Expected `60.9`. Answered: `"$10 billion (FY24)"`. The chart's
  values exist only as pixels, so no text reached the model and it invented a figure.
- `syn-036` (degraded scan). Expected `26112570`. The answer quotes the corrupted OCR back:
  *"Sravenct IMl-Conanisan or Bungie ako ACTUAN AMOUNTS"*. The scan is unreadable by OCR, and
  the model treated the gibberish as a table header.

Reporting these as "zero occurrences" would be wrong; reporting them as the named modes without
the caveat would also be wrong. The honest form is: *the phenomena occurred twice; the
classifier tagged them differently; the answers are quoted above.*

### One flagged failure is a scorer limitation, not a model failure

`wmt-016` is tagged `clipped_negative`: expected `-1684`, answered
*"Walmart's inventories **fell by** $1,684 million"*. The sign is carried by the word "fell";
the scorer wants a numeric minus. This is a false positive and should be excluded from any
"sign errors" claim.

## Finding 1: vector charts are not a vision-only case

SCRUM-195 assumes chart values "exist only inside pixels", and the corpus was expected to
provide that case through NVIDIA's annual report. It does not.

Page 13 of `2024-Nvidia_Annual_Report.pdf` shows three bar charts (Revenue, Gross margin,
EPS). A plain text search finds `60.9` and `72.7` on that page: **the chart data labels are
live vector text**, not pixels. A text-only pipeline reads them with no vision step.

Consequence: the routing rule cannot say "if it looks like a chart, use the VLM". It has to
say "if the chart is **rasterised**, use the VLM". The corpus still has no rasterised chart,
because none of the six annual reports contains one - the SEC filings have no chart pages at
all, and the glossy report ships vector graphics. `poc-nvidia-raster-chart.pdf` was generated
to fill the gap, and `syn-035` measures it.

## Finding 2: scanned statements have no text layer, so the text path returns nothing

`cambodia-fs-2024` (Financial Statements of the Royal Government of Cambodia, FY2024) has
five pages with zero text: 5, 18, 20, 21 and 23. They are scans with an official seal and
wet signatures.

- Page 18 (Statement I, Statement of Cash Flow) and page 21 (Statement III, Comparison of
  Budget and Actual Amounts) carry real financial tables inside the image.
- Those pages also contain the edge cases docs/POC_PLAN.md asks for: parenthetical
  negatives such as `(189,413)` and `(114,414)`, rules without vertical borders, and a unit
  header of `Amount in million Riels`.

On those pages the text route does not degrade, it returns **empty**. `cam-031` to `cam-034`
are the rows that measure it: with Tesseract added, 2 of 4 are answered correctly.

## Finding 3: the corpus is thin exactly where the VLM is supposed to win

| PoC category | Status |
| :---- | :---- |
| Digital prose and multi-page lookup | Covered - six companies, real cross-company distractors |
| Complex financial tables | Covered and measured - 10 / 11 correct on 4B |
| Multi-value calculation | Covered - 5 / 5 correct on 4B |
| Scanned pages | Partially - one clean scan, one deliberately degraded scan |
| Visual-only charts | One synthetic case (`syn-035`); no rasterised chart in any real report |

26 of 36 questions come from a single Walmart 10-K, so any aggregate figure is mostly a
statement about that one filing's formatting. Per-document reporting is required.

## Table extraction (Docling TableFormer)

This machine's Application Control policy blocks four native extensions, which removes both
table-structure routes by default:

| Blocked binary | Package | Effect |
| :---- | :---- | :---- |
| `pandas/_libs/tslibs/tzconversion` | pandas 3.1.2 | Docling cannot import — fixed by pinning `pandas<3` |
| `kernels/_rust.pyd` | kernels 0.19.1 | transformers kernelization — fixed by `USE_HUB_KERNELS=0` |
| `docling_parse/pdf_parsers` | docling-parse 7.28.0 | **native PDF backend unavailable**; `docling` requires `>=7.28.0`, so it cannot be downgraded |
| `pymupdf/_features` | pymupdf | `find_tables()` fails, so `--route text+tables` **silently degrades to plain text** |

Because `docling-parse` cannot load, `docling_pages()` renders each cited page to a 200 dpi PNG
and feeds it to Docling's `InputFormat.IMAGE` backend. TableFormer predicts table structure from
the page image either way, so the table recognition is genuine; the text, however, comes from
Docling's OCR rather than the PDF text layer. The run prints
`Docling PDF backend unavailable ... falling back to rendered page images` so every CSV can be
traced to its backend.

Any `text+tables` number produced before this was understood is a **text** number and must not
be quoted as a table result.

### Measured result

16 table-bearing questions (`complex_tables` + `multi_value_calculation`), Qwen3 4B:

| Route | Correct | Rate | Notes |
| :---- | ---: | ---: | :---- |
| `ocr` (text layer + Tesseract) | 15 / 16 | 94% | the text baseline |
| `docling` (TableFormer, image backend) | 13 / 16 | 81% | Mean latency 29.5 s, extraction 0.01 s (cached) |

**Docling is slightly worse here, and that is expected.** The native PDF backend is blocked, so
Docling received 200 dpi page renders and had to OCR them, whereas the `ocr` route read the
PDF's own embedded text layer. This compares *OCR-of-an-image* against *digital text*, which is
not the comparison the card intends.

So this row **must not** be read as "TableFormer is worse than plain text". The honest statement
is: TableFormer produced 13/16 through a substituted backend, and the native-parser comparison
remains unmeasured on this machine.

Three questions (`wmt-020` to `wmt-022`) yielded no usable parse on the first attempt; the
completed run covered all 16.

## Vision results (SCRUM-200)

Eight cases, four models, same questions. Text rows use Docling Markdown or MDF Tesseract text;
image rows use the SCRUM-198 crops.

| Case | qwen3 4B | qwen3 8B | VL 3B | VL 7B |
| :---- | :---- | :---- | :---- | :---- |
| Apple other income | pass | pass | **fail** | pass |
| BeiGene cash flow, 2 pages | pass | pass | pass | pass |
| El Paso private equity pie | **fail** | **fail** | pass | pass |
| MSC free cash flow bar | **fail** | **fail** | pass | pass |
| MSCI stock performance | pass | pass | pass | pass |
| Rwanda bank charges | pass | pass | pass | pass |
| MDF clean scan | pass | pass | pass | pass |
| MDF tilted scan | **fail** | **fail** | pass | pass |
| **Total** | **5 / 8** | **5 / 8** | **7 / 8** | **8 / 8** |

### Finding 5: the rasterised chart is a clean vision-only win

MSC page 17. Both text models **refused** — 4B said *"the answer is missing"*, 8B said the
evidence *"does not include the specific numerical value"*. Both were correct: the Docling
Markdown carries the surrounding narrative but not the bar values. Both vision models answered
`$311.3 million`. This is the case the routing rule exists for.

### Finding 6: the degraded scan separates the two families

MDF tilted scan. Both text models fail — 4B sums Cash + Bank into 43,331,675, 8B reports only
the cash row. Both vision models return the correct 36,996,605 from the same page. The clean
scan passes on all four, so the tilt is what discriminates, not the scan itself.

### Finding 7: vision is not uniformly better

Apple needs `-565` read from `(565)` in the full-year 2023 column. **Both text models got it
right.** Qwen2.5-VL **3B answered `+269`** — the wrong column — and only 7B answered `-565`.
So on a digital table with a live text layer, text beat the smaller vision model outright.

That matters for the routing rule: the decision is not "text or vision", it is "which page
condition", and a text layer with correct structure is still the cheaper correct answer.

### Finding 8: 7B does not fit an 8 GB laptop GPU

Measured on an RTX 4060 Laptop (8,188 MiB), GPU idle at 1,246 MB:

| Model | Loaded | Footprint | `ollama ps` | Split |
| :---- | ---: | ---: | ---: | :---- |
| qwen2.5vl:3b | 5,513 MB | **+4,267 MB** | 3.0 GB | **100% GPU** |
| qwen2.5vl:7b | 7,739 MB | **+6,493 MB** | 6.2 GB | **11% / 89% CPU/GPU** |

7B spills 11% to CPU, which is why it averaged 33.8 s against 3B's 5.9 s — 5.7× slower for one
extra correct answer out of eight. On this hardware 3B is the only vision model that runs
entirely on the GPU.

## Routing rule

Two-sided, each row backed by a measured case.

| Page condition | Route | Measured evidence |
| :---- | :---- | :---- |
| Selectable text, ruled tables | Text layer (+ table structure) | 10 / 11 table questions correct on 4B |
| Selectable text, vector chart labels | Text layer | Finding 1: `60.9` / `72.7` are live text |
| **Rasterised chart** | **VLM (3B sufficient)** | Finding 5: text refused both models; vision answered `$311.3m` |
| Clean scan | Tesseract **or** VLM | MDF clean passes on all four models |
| **Degraded / skewed scan** | **VLM** | Finding 6: text fails both, vision passes both |
| Multi-period table with a negative, text layer present | **Text**, or 7B if VRAM allows | Finding 7: text correct, 3B wrong column, 7B correct |
| Answer absent from the accessible documents | Refuse | **4 / 5 traps answered on 4B** — a prompt-level refusal is not reliable |

Two rows carry the most weight. The **rasterised chart** row is the case where only vision works.
The **refusal** row is the strongest result in the PoC: a prompt-level refusal instruction failed
four times out of five, which is direct evidence for enforcing the refusal in the backend, as the
architecture already specifies, rather than trusting the model to decline.

The **VRAM** constraint decides which vision model: 3B where the GPU is 8 GB, 7B only where it
fits, because 7B's extra accuracy buys one case and costs 5.7× the latency.

## Caveats

- **Latency is not comparable across models.** The 4B run shared the machine with Docling
  diagnostics; the 8B run did not.
- **Four prose rows per run are unscored.** Accuracy is reported as `correct` and `pending`
  separately; the combined figure is an upper bound.
- **`correct` is a loose verdict.** A correct number anywhere in the answer counts even if the
  model also states a wrong one, so surprising passes should be spot-checked.
- **Two of the four named failure modes were never tagged**, though both phenomena occurred.
  See the catalogue above.
- **`wmt-016` is a scorer false positive**, not a sign error.
- **Docling ran through its image backend**, not its native PDF parser, because of the policy
  block. The table structure is TableFormer's; the text is Docling's OCR. The head-to-head text
  runs therefore saw OCR'd page text, not the embedded text layer — a weaker input than a
  native parse would give.
- **Docling version is 2.156.0**, not the 2.150.0 the SCRUM-199 bundle pins. The export records
  the real version in `docling.json` and `DEVIATIONS.md` rather than passing validation by
  rewriting the field.
- **El Paso is a scoring judgement.** Text models answered `15.2%`, the precise table value; the
  question asks for the whole percentage and the gold answer is `15`. Scored `fail`, but the
  text models were arguably more accurate and less instruction-following. The vision models
  rounded correctly.

## Next

1. Re-run 4B alone for a clean latency figure; its timing overlapped with Docling diagnostics.
2. Resolve the two corpora: `poc-visual/storage/` (the SCRUM-198 case pack used for the
   head-to-head) and `evaluation/documents/` (the 36-question corpus used for the failure-mode
   catalogue). They measure different documents and must not be merged in one table.
3. Decide whether `classify_failure` should be extended so `scrambled_scan` and `unread_chart`
   fire, or whether the four named modes should be reported as phenomena rather than labels.
4. Implement the routing rule as the Gate 3 content-type check in the product pipeline.
