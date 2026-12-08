# Visual reading test pack

SCRUM-198 covers the inputs for the visual reading PoC. This pack has seven published financial PDFs and eight cases. The eighth case uses a tilted copy of the same MDF scan so the question and answer stay the same when the angle changes. The [PoC plan](../docs/POC_PLAN.md) describes the full benchmark.

The [visual reading findings](visual-findings.md) report the model results for SCRUM-199 and SCRUM-200.

| Source PDF | Local filename under `storage/` | PDF pages | Case file | What it tests |
| --- | --- | --- | --- | --- |
| [Apple FY2024 financial statement](https://www.apple.com/newsroom/pdfs/fy2024-q4/FY24_Q4_Consolidated_Financial_Statements.pdf) | `apple-fy2024.pdf` | 1 | [`apple-fy2024-case.json`](apple-fy2024-case.json) | Read a digital table without cell borders, pick the full-year column, and preserve a negative amount in USD millions. |
| [Rwanda Public Finance Management Reform Project FY2024 audit report](https://documents1.worldbank.org/curated/en/099030525100037771/pdf/P164807-cc8a05e6-1c2f-43af-8c65-fbf05a712e93.pdf#page=19) | `rwanda-pfm-fy2024-audit-report.pdf` | 19 | [`rwanda-pfm-fy2024-bank-charges-case.json`](rwanda-pfm-fy2024-bank-charges-case.json) | Find the bank charges row in a fully bordered table and pick the correct year and currency. |
| [BeiGene FY2024 results filing](https://www1.hkexnews.hk/listedco/listconews/sehk/2025/0327/2025032701037.pdf#page=6) | `beigene-fy2024.pdf` | 6–7 | [`beigene-fy2024-cash-flow-case.json`](beigene-fy2024-cash-flow-case.json) | Combine signed cash-flow values from two pages in USD thousands. |
| [MSC Industrial Supply FY2024 investor presentation](https://filecache.investorroom.com/ir1_mscdirect/691/MSC_General_Investor_Presentation_Fiscal_2024_Q4.pdf#page=17) | `msc-fy2024-investor-presentation.pdf` | 17 | [`msc-fy2024-free-cash-flow-case.json`](msc-fy2024-free-cash-flow-case.json) | Match a bar's value to the correct year and distinguish full-year and quarterly free cash flow. |
| [MSCI FY2024 annual report](https://www.msci.com/downloads/web/msci-com/annuals-and-proxies/2024-annual-report/MSCI%202024%20Annual%20Report.pdf#page=52) | `msci-fy2024-annual-report.pdf` | 52 | [`msci-fy2024-stock-performance-case.json`](msci-fy2024-stock-performance-case.json) | Follow three lines, compare their drops across two dates, and identify the series from the legend. |
| [El Paso Employees Retirement Trust FY2024 financial report](https://www.eppension.org/documents/fund-overview/2024-Annual-Comprehensive-Financial-Report.pdf#page=92) | `el-paso-retirement-fy2024-financial-report.pdf` | 92 | [`el-paso-retirement-fy2024-pie-case.json`](el-paso-retirement-fy2024-pie-case.json) | Match a pie slice to the right label and distinguish actual and target percentages. |
| [Management and Development Foundation FY2024 audit report](https://www.mdfpk.org/documents/auditreports/Annual-Audit-Report-2023-2024.pdf#page=4) | `mdf-fy2024-audit-report.pdf` | 4 | [`mdf-fy2024-clean-scan-case.json`](mdf-fy2024-clean-scan-case.json) | Read a clean image-only scan, pick the 2024 column, and preserve the currency. |
| MDF audit report, generated 5° tilted copy of page 4 | `mdf-fy2024-tilted-scan.pdf` | 1 | [`mdf-fy2024-tilted-scan-case.json`](mdf-fy2024-tilted-scan-case.json) | Compare reading the same table and question before and after a clockwise tilt. |

## Prepare the cases

1. Create `storage/` inside `poc-visual/` and save the seven published source PDFs there using the filenames in the table. The commands below generate the tilted copy locally.
2. From `poc-visual/`, use Python 3.12, install PyMuPDF, and run the commands in order. The scripts check each PDF against the checksum recorded in its case file before rendering.

   ```powershell
   python -m pip install pymupdf==2.2
   python prepare_case.py apple-fy2024-case.json
   python prepare_case.py rwanda-pfm-fy2024-bank-charges-case.json
   python prepare_case.py beigene-fy2024-cash-flow-case.json
   python prepare_case.py msc-fy2024-free-cash-flow-case.json
   python prepare_case.py msci-fy2024-stock-performance-case.json
   python prepare_case.py el-paso-retirement-fy2024-pie-case.json
   python prepare_case.py mdf-fy2024-clean-scan-case.json
   python make_tilted_scan.py mdf-fy2024-tilted-scan-case.json
   python prepare_case.py mdf-fy2024-tilted-scan-case.json
   ```

3. Open the full-page and crop PNGs under `storage/<case-id>/`. A complete run produces nine of each. Each case file records its PDF page numbers, crop coordinates, question, and expected answer. The crop coordinates use PDF points measured from the top left of the displayed page. The BeiGene outputs put the source page number in each filename.

## Use the same cases in both runs

| Jira task | Evidence to pass to the model |
| --- | --- |
| SCRUM-199, text baseline | Process the listed PDF pages with Docling and use Tesseract OCR for the image-only MDF cases. Give text-only Qwen3 the extracted evidence. Save the extracted text so an incorrect answer can be traced back to extraction or answering. |
| SCRUM-200, image run | Give Qwen2.5-VL the crop PNGs from the same case. For BeiGene, send both crops in page order. |

Use the same `question` from the case file in both runs. Save responses by case ID and model version, then use `expected_answer` to score them. Keep the expected answer out of both model inputs.

## Extract the digital PDFs for SCRUM-199

From `backend/`, run `uv sync --locked --extra ml`. From the repository root, try Apple page 1 first, then process all six digital cases using the backend environment's Python.

```powershell
& .\backend\.venv\Scripts\python.exe poc-visual/extract_docling.py poc-visual/apple-fy2024-case.json
& .\backend\.venv\Scripts\python.exe poc-visual/extract_docling.py
```

Each case writes `docling.md` and `docling.json` under `poc-visual/storage/<case-id>/`. The JSON records the PDF pages, Docling version, elapsed time, and input and output checksums. Docling needs its layout and table models on the first run. Pass `--artifacts-path <directory>` to use a model cache already on disk.

Use the same `docling.md` for both Qwen3 sizes. Read the selected page in the original PDF before deciding whether a mismatch came from Docling or Qwen3. The two MDF scans use the Tesseract text already exported for those cases.

## Run the image test

Once Ollama is running locally with `qwen2.5vl:3b` available, run the following in PowerShell from this folder. Pick the case file to test. The command sends the question and the crop images in page order and saves the raw response locally.

```powershell
$case = Get-Content -Raw beigene-fy2024-cash-flow-case.json | ConvertFrom-Json
$output = Join-Path storage $case.id
$images = @(Get-ChildItem -LiteralPath $output -Filter '*-crop.png' -File |
    Sort-Object Name | ForEach-Object { [Convert]::ToBase64String([IO.File]::ReadAllBytes($_.FullName)) })
$request = @{
    model = 'qwen2.5vl:3b'
    stream = $false
    messages = @(@{
        role = 'user'
        content = "Use only the supplied images to answer. $($case.question) Say if the answer is missing."
        images = $images
    })
} | ConvertTo-Json -Depth 5
$result = Invoke-RestMethod 'http://127.0.0.1:11434/api/chat' `
    -Method Post -ContentType 'application/json' -Body $request
$result | ConvertTo-Json -Depth 8 | Set-Content (Join-Path $output 'qwen2.5vl-3b.json')
$result.message.content
```

## Scoring notes

For Apple, the correct answer is **-565 million USD** for the twelve months ended September 30, 2023. For BeiGene, require both signed inputs and the total **-140,631 + 193,449 = 52,818 USD thousand** for FY2024.

For Rwanda's bordered table, the Bank charges row shows **11,987 Rwandan francs** for the 12 months ended June 30, 2024. The previous year shows 12,007. The table prints the currency as `Frw`, and the PDF has an embedded text layer.

For MSC, the full-year bar shows **311.3 million USD**. The adjacent quarterly chart shows **81.2 million USD** for Q4 2024. The bar label appears in the PDF text layer, and the surrounding prose on page 17 does not repeat it. This case tests whether the model associates the amount with the correct chart and year.

For MSCI, the expected line is **MSCI Inc.** The table below the graph verifies that its plotted investment value fell by $56 from year-end 2021 to year-end 2022. The image crop contains only the graph, including its axes and legend. Score the name of the line. The exact dollar amounts in the table are for verification.

For El Paso, the actual private equity slice is labeled **15%**. The target pie chart shows 13%. The detailed table below the crop lists the actual allocation as 15.2%. Score the whole percentage shown on the actual pie chart.

For MDF, the cash and bank balance is **36,996,605 Pakistani rupees** as of June 30, 2024. The source page is an image with no embedded text, so use OCR for the text run. The crop keeps both year columns and the rupee labels.

Use the same MDF question and answer for the clean and tilted cases. The one-page tilted PDF rotates the original scan by 5° clockwise at 270 DPI and expands the canvas to keep the document visible. It adds one test case from an existing source. Save the OCR output from each version before comparing the models' answers.

---

## Benchmark harness

The runner, scorer and failure-mode analysis that execute these cases live in
[HARNESS.md](HARNESS.md). Run the cases with that document, not this one.
