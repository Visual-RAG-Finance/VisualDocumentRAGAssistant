# Visual reading findings (SCRUM-195)

Status: **in progress**. The text-parsing baseline (SCRUM-199) has been measured on the
shared corpus. The vision leg (SCRUM-200: PyMuPDF crops plus Qwen2.5-VL 3b vs 7b) has not
run yet, so the routing rule below is **one-sided** and must not be quoted as final.

Related: [docs/POC_PLAN.md](../docs/POC_PLAN.md) story 1,
[evaluation/README.md](../evaluation/README.md), [poc-visual/README.md](README.md).

## What was measured

Run: `benchmark.py --extract-only --route text+tables`, 34 questions, 3 documents.

| | Value |
| :---- | :---- |
| Questions covered | 34 (29 answerable, 5 traps) |
| Contexts that produced text | 26 / 29 answerable |
| Contexts that produced nothing | 3 - all scanned pages, as expected |
| Total evidence characters | 125,050 |
| Mean extraction time per question | 0.01 s |
| Tables extracted | **0** - blocked by the environment, see the caveat below |
| Text-path answer accuracy | **not measured yet** - no Ollama on this machine |

Per category:

| Category | Questions | Evidence chars | Empty contexts |
| :---- | ---: | ---: | ---: |
| Complex financial tables | 11 | 30,692 | 0 |
| Digital prose and multi-page lookup | 10 | 71,779 | 0 |
| Multi-value calculation | 5 | 22,579 | 0 |
| Visual-only charts | 0 | - | - |
| Scanned pages | 3 | 0 | 3 (the finding, not a failure) |
| Out-of-scope traps | 5 | - | not applicable |

## Finding 1: vector charts are not a vision-only case

SCRUM-195 assumes chart values "exist only inside pixels", and the corpus was expected to
provide that case through NVIDIA's annual report. It does not.

Page 13 of `2024-Nvidia_Annual_Report.pdf` shows three bar charts (Revenue, Gross margin,
EPS). A plain text search finds `60.9` and `72.7` on that page: **the chart data labels are
live vector text**, not pixels. A text-only pipeline reads them with no vision step.

Consequence: the routing rule cannot say "if it looks like a chart, use the VLM". It has to
say "if the chart is rasterised, use the VLM". The corpus still has no rasterised chart,
because none of the six annual reports contains one - the SEC filings have no chart pages at
all, and the glossy report ships vector graphics.

## Finding 2: scanned statements have no text layer, so the text path returns nothing

`cambodia-fs-2024` (Financial Statements of the Royal Government of Cambodia, FY2024) has
five pages with zero text: 5, 18, 20, 21 and 23. They are scans with an official seal and
wet signatures.

- Page 18 (Statement I, Statement of Cash Flow) and page 21 (Statement III, Comparison of
  Budget and Actual Amounts) carry real financial tables inside the image.
- Those pages also contain the edge cases docs/POC_PLAN.md asks for: parenthetical
  negatives such as `(189,413)` and `(114,414)`, rules without vertical borders, and a unit
  header of `Amount in million Riels`.

This is the strongest evidence in the corpus for keeping a vision or OCR step: on those
pages the text route does not degrade, it returns **empty**. `cam-031` to `cam-034` in
`evaluation/questions.json` are the rows that measure it.

## Finding 3: the corpus is thin exactly where the VLM is supposed to win

| PoC category | Status |
| :---- | :---- |
| Digital prose and multi-page lookup | Covered - six companies, real cross-company distractors |
| Complex financial tables | Covered, but table extraction could not be measured on this machine |
| Multi-value calculation | Covered |
| Scanned pages | Partially - clean scans only, no skewed or low-DPI page |
| Visual-only charts | **Missing** - no rasterised chart anywhere in the pack |

## Routing rule (draft, single-sided)

The rule can only be completed once SCRUM-200 produces the VLM side.

| Page condition | Route | Evidence so far |
| :---- | :---- | :---- |
| Selectable text, ruled tables | PyMuPDF text, tables as markdown | 26 / 26 contexts non-empty |
| Selectable text, vector charts | PyMuPDF text | Finding 1: labels are live text |
| No text layer (scan) | Tesseract, or the VLM if Tesseract fails | Finding 2: text route returns nothing |
| Rasterised chart | **VLM - unproven, no such page in the corpus** | No evidence yet |

## Caveats

- The `tables found: 0` result is an environment failure, not a parser result.
  `page.find_tables()` needs `_socket`, which this machine's Application Control policy
  blocks. Re-run on a machine where the finder works before quoting any table number.
- The text-path accuracy is unmeasured: Ollama is not installed on the machine that ran this.
- Prose rows return `needs_manual_review` by design, so "accuracy" will mix automatic and
  manual scores. Report them separately.

## Next

1. Re-run on a machine with Ollama, Tesseract and working table extraction; fill the accuracy
   column above.
2. SCRUM-200: crops plus Qwen2.5-VL 3b vs 7b on the same questions, same corpus, same prompt.
3. Fill the "Rasterised chart" row only after adding a rasterised chart to the corpus.
