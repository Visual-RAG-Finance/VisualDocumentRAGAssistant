# Visual reading proof of concept

**7 December 2026 · SCRUM-198, SCRUM-199, and SCRUM-200**

Use Qwen3 4B when the extracted text preserves the values and headers the question needs. Use Qwen2.5-VL 3B on the relevant crop when the question depends on a chart label or the OCR loses the connection between a value and its row. In the eight cases tested, text answered the three digital-table questions, and both vision models recovered the two chart answers and the tilted scan answer that both text models missed.

## How we ran the test

- The [SCRUM-198 test pack](README.md) contains eight English cases from seven published financial PDFs. The clean and tilted MDF cases use the same question and content. The tilted copy applies a controlled 5-degree rotation.
- **SCRUM-199** fed Qwen3 4B and 8B the same extracted text for each case. The plan specified Docling 2.150.0 and its native PDF parser. Windows Application Control blocked that parser, so Hem rendered the six digital cases at **200 DPI** and ran the installed Docling **2.156.0** on the page images. Docling used OCR to read the images and TableFormer to reconstruct the tables. Both MDF cases used the existing Tesseract OCR text from pages rendered at **270 DPI**.
- **SCRUM-200** fed Qwen2.5-VL 3B and 7B the original crops. The BeiGene request included page 6 followed by page 7 in one call. The text path used the selected full pages as its source, so it could pick up nearby tables such as the one beneath the MSCI chart.
- All 32 runs completed on the same Windows machine using a Ryzen 7 7435HS, 63.7 GB RAM, an RTX 4060 Laptop GPU with 8,188 MiB VRAM, and Ollama 0.40.21. The recorded temperature was 0. The text runs used a 4,096-token context, and the image runs used 8,192 tokens after Ollama rejected some image requests at the smaller setting.
- Each run used the case question and its supplied evidence. Scoring required the fields requested by the question, including the sign, currency, unit or time period where applicable. The audit matched all 32 raw answers and timings to the summary and checked the saved prompts, text and crop hashes, and image order against the supplied inputs.

## Results

| Model and input | Strict passes | Mean request time | Median request time |
| --- | ---: | ---: | ---: |
| Qwen3 4B · extracted text | 5/8 | 19.6 s | 18.3 s |
| Qwen3 8B · extracted text | 5/8 | 23.4 s | 16.4 s |
| Qwen2.5-VL 3B · image crops | 7/8 | 5.9 s | 6.2 s |
| Qwen2.5-VL 7B · image crops | 7/8 | 33.8 s | 24.2 s |

Each model ran once per case. Request time comes from the saved harness records and can include model loading. It excludes document ingestion, OCR, and retrieval. Qwen2.5-VL 7B took about 5.7 times as long as 3B on average on this machine. During separate memory checks, Hem recorded a GPU memory increase of 4,267 MB for 3B and 6,493 MB for 7B above the idle reading. Ollama reported 3B running entirely on the GPU and 7B split 89% GPU and 11% CPU.

### Pass rates by case type

| Case type | Cases per model | Qwen3 4B | Qwen3 8B | Qwen2.5-VL 3B | Qwen2.5-VL 7B |
| --- | ---: | ---: | ---: | ---: | ---: |
| Digital tables | 3 | 3/3 | 3/3 | 2/3 | 2/3 |
| Charts | 3 | 1/3 | 1/3 | 3/3 | 3/3 |
| Clean scan | 1 | 1/1 | 1/1 | 1/1 | 1/1 |
| Tilted scan | 1 | 0/1 | 0/1 | 1/1 | 1/1 |

### What changed the answer

| Case | Pages | What the saved inputs and answers show |
| --- | --- | --- |
| [Apple borderless table](apple-fy2024-case.json) | 1 | Both text models preserved the full-year 2023 column, the negative sign, and USD millions. The 3B vision model selected the adjacent 2024 value of 269. The 7B vision model returned the correct signed amount, −565 million, and omitted the currency. Hem's summary counted the 7B answer as a pass. The strict result here counts it as a fail because the question requires the unit, making the 7B total 7/8. |
| [Rwanda bordered table](rwanda-pfm-fy2024-bank-charges-case.json) | 19 | All four models found the correct bank charges row and returned 11,987 Rwandan francs for the 2024 period. |
| [BeiGene split cash-flow table](beigene-fy2024-cash-flow-case.json) | 6–7 | All four models combined the two signed amounts correctly. The operating value was −140,631 and the financing value was +193,449, giving 52,818 in USD thousands. |
| [MSC bar chart](msc-fy2024-free-cash-flow-case.json) | 17 | The Docling export lacked the FY2024 bar value. Both text models said the answer was missing, which was appropriate for the evidence they received. Both vision models read $311.3 million from the crop. |
| [El Paso pie chart](el-paso-retirement-fy2024-pie-case.json) | 92 | The extracted table gave 15.2%, while the question asked for the whole percentage printed on the pie. Both text models used the table value. Both vision models read the 15% label from the crop. |
| [MSCI line chart](msci-fy2024-stock-performance-case.json) | 52 | All four models named MSCI Inc. The text models used the matching values in the table beneath the chart. |
| [MDF clean scan](mdf-fy2024-clean-scan-case.json) | 4 | The OCR kept the cash and bank balance label and the 2024 value together. All four models returned 36,996,605 rupees. |
| [MDF tilted scan](mdf-fy2024-tilted-scan-case.json) | 1, derived from MDF page 4 | The OCR retained the numbers but merged the row labels. Qwen3 4B added two unrelated amounts, and 8B selected the wrong row. Both vision models recovered 36,996,605 rupees from the crop. |

## Proposed routing for Prototype 1

1. **Use text when the needed evidence is intact.** Start with Qwen3 4B when a digital table or clean scan preserves the row, reporting period, sign, currency and scale. Keep evidence from every relevant page together for split tables. A data table can also answer a chart question when it contains the values the question needs, as in MSCI.
2. **Use the crop when the answer depends on a visual detail.** Route exact chart labels, missing bar values, and scans with broken row or column alignment to Qwen2.5-VL 3B. Use the bounded region from the retrieved page and keep its document ID, page number and coordinates for citation.
3. **Check the financially important fields before returning an answer.** The Apple result shows why column, sign and currency checks matter even when the crop is legible. A 7B retry is a candidate for a difficult crop after validation flags a problem. Use the existing insufficient-evidence response if the evidence still cannot support the answer.

This run tested reading with known evidence. End-to-end retrieval, automatic routing, citation accuracy, Khmer reading, and the originally planned native Docling PDF path still need separate evaluation. The eight cases support these routing choices as prototype candidates. The next check is to test the proposed routing on unseen English PDFs and measure both answer accuracy and total response time.

## Evidence record

The [PoC plan](../docs/POC_PLAN.md) defines the comparison. The [test pack](README.md) links the source PDFs, case fixtures and expected answers. The results ZIP contains the submitted scorecard, exact saved prompts, inputs and raw answers. The tables above use the strict Apple scoring decision documented in this report.

| Archive | SHA-256 |
| --- | --- |
| `Visual-RAG-Benchmark-Results.zip` | `c4bd8c08ae6057b55638bc90381d2bf510b2c93948b502a53b30dfc8b0680328` |
| `SCRUM-199-Docling-Outputs.zip` | `df616301c369b7d2bb97dd12750fa9efc079a10ea66f767fed380dd51a0db33b` |
| `Visual-RAG-Hem-Benchmark-Inputs.zip` | `e002f4bd854718a96b15561ad9b212fb7f81cfa2afe1fee82f7f2d7dfd572fef` |
