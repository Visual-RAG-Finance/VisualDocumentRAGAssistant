# `poc-visual/` ΓÇö SCRUM-199 text-parsing baseline

The text half of the visual-reading PoC (docs/POC_PLAN.md story 1, subtask 2). It measures
where **PyMuPDF / Docling TableFormer + Tesseract + a text-only Qwen3** succeeds on the shared
corpus, and names the failure mode when it does not, so that SCRUM-200 has a baseline to beat
with **cropped images + Qwen2.5-VL**.

This folder is a standalone sandbox. It imports nothing from `backend/` and shares no
database or schema with it, as required by docs/POC_PLAN.md section 1.

## What it does

For every row in `evaluation/questions.json`:

1. builds the evidence text for the row's cited pages, using the chosen route
2. asks a local model through Ollama with a grounded prompt that reuses the rules in
   AGENTS.md section 4 (evidence only, `NOT_COVERED` when the evidence does not answer)
3. scores the answer against the gold value, allowing for unit conversion
4. classifies the failure mode when the answer is wrong
5. writes one CSV row per question with latency, memory and the failure mode

## Running it

Run from `poc-visual/` with its own venv. The project venv is built from a uv-managed Python
whose DLLs are blocked by this machine's Application Control policy, so `uv run` from the
repository root fails here; `poc-visual/.venv` is built from a normal Python 3.12 install and
works.

```powershell
cd poc-visual
py -3.12 -m venv .venv                              # once, if .venv is missing
uv pip install --python .venv/Scripts/python.exe pymupdf pytest httpx

# 1. Extraction only: no model, no GPU. Do this first.
.venv/Scripts/python.exe benchmark.py --extract-only

# 2. The two routes that work here, one model at a time.
.venv/Scripts/python.exe benchmark.py --route text --model qwen3:4b
.venv/Scripts/python.exe benchmark.py --route ocr  --model qwen3:4b

# 3. Both models in one file, for the 4b vs 8b comparison.
.venv/Scripts/python.exe benchmark.py --route text --model qwen3:4b --model qwen3:8b
```

On a machine without the DLL policy, `uv run --with pymupdf python benchmark.py ...` from
`backend/` works too.

Output goes to `poc-visual/results/<route>.csv` (git-ignored), one file per route with a
model column, so `--model qwen3:4b --model qwen3:8b` produces a directly comparable file.

### Routes

| Route | Parser | Use it for |
| :---- | :---- | :---- |
| `text` | `page.get_text()` | Lower bound: what a plain PDF text layer gives you |
| `text+tables` | text plus PyMuPDF `find_tables()` as markdown | Born-digital tables (blocked on this machine) |
| `ocr` | text, falling back to Tesseract when a page has no text layer | The realistic pipeline: digital pages parsed, scans OCR'd |
| `docling` | Docling TableFormer, exported to markdown per page | The subtask's named parser; slow, cached by PDF hash |

`ocr` is the route to quote as "the text baseline", because it is what the product would
actually do: use the text layer where it exists and OCR where it does not.

### Options worth knowing

| Flag | Why it exists |
| :---- | :---- |
| `--extract-only` | Skips the model entirely; proves parsing before spending GPU time |
| `--model` | Repeatable: `--model qwen3:4b --model qwen3:8b` compares in one file |
| `--answerable-only` | Skips the five trap rows when you only care about numeric accuracy |
| `--rel-tol` | Numeric tolerance, default 0.01 (1 %) |
| `--transport` | `auto` uses Python sockets when available, else the curl binary |

Configuration comes from the environment, matching `backend/app/config.py`:
`LLM_BASE_URL`, `LLM_MODEL`, `LLM_NUM_CTX`, `OCR_LANGS`. Nothing is hardcoded.

## Scoring and failure modes

`score.py` grades each answer: `correct`, `incorrect`, `incorrect_not_covered`,
`needs_manual_review` (prose, scored by hand per docs/PLAN.md section 1), and
`not_covered_ok` / `not_covered_fail` for the traps.

`classify_failure` names why an answer failed. The four modes the subtask asks for, plus the
extra ones the corpus needed:

| Mode | Meaning |
| :---- | :---- |
| `missing_header` | Right number, no unit ΓÇö the column header was lost |
| `missing_period` | Right number and unit, no reporting period |
| `clipped_negative` | Parentheses lost: `(1,240)` reported as `1,240` |
| `scrambled_scan` | OCR output too short or too low in real characters to be table text |
| `unread_chart` | A chart page produced no evidence or no number |
| `no_evidence_extracted` | A text page yielded nothing |
| `ocr_misread` | OCR produced plausible but wrong values |
| `hallucinated_number` | A value-sized number that appears nowhere in the evidence |
| `wrong_value` | A wrong but context-plausible value |
| `refused_answerable` | The model refused a question it could have answered |
| `answered_out_of_scope` | The model answered a trap |
| `needs_human_review` | Prose answer awaiting manual scoring |

Known limitation: a correct number anywhere in the answer counts, even if the model also
states a wrong one. Spot-check surprising `correct` verdicts before they reach the findings
file.

## Model behaviour notes

- **Reasoning is always on.** This Ollama build ignores `think: false` for Qwen3, so replies
  open with a reasoning trace. The prompt therefore asks for a closing `FINAL:` line and
  scoring reads only that line. `Answer.reasoned` records whether reasoning appeared.
- **Native `/api/chat`, not `/v1/chat/completions`.** Chosen so both transports send the same
  payload. The product will use the OpenAI-compatible client; this is a deliberate PoC
  deviation, recorded here and in `visual-findings.md`.

## Fixtures

Two synthetic documents exist because the corpus could not cover two cases. Re-create them
with `uv run --with pymupdf --with pillow python ../evaluation/make_fixtures.py`:

- `poc-nvidia-raster-chart.pdf` ΓÇö NVIDIA's GAAP bar charts rendered to pixels, so the numbers
  exist only as image. The real report's charts carry live text labels and cannot test the
  vision route.
- `poc-cambodia-degraded-scan.pdf` ΓÇö the Cambodia budget statement rotated 3┬░, downscaled and
  JPEG-crushed, i.e. the photographed-page case.

## Tests

`tests/test_score.py` covers scoring and every failure rule, with no model, GPU or PDF.

```powershell
cd backend
uv run pytest ../poc-visual/tests
```

`pytest` cannot start in `backend/.venv` on this machine (`unicodedata.pyd` is blocked), so
use the sandbox venv instead:

```powershell
cd poc-visual
.venv/Scripts/python.exe -m pytest tests -q
```

## Environment status

Diagnosed on this machine; the policy blocks unsigned binary extensions, which is why three
tools behave differently here than on a normal laptop.

| Tool | State |
| :---- | :---- |
| Tesseract 5.4 | Installed and working; found via `tesseract_command()` even without a PATH entry |
| Ollama 0.40 | Installed; `qwen3:4b` and `qwen3:8b` pulled |
| Python sockets | Working in `poc-visual/.venv` (built from Python 3.12.10). **Blocked** in the uv-managed Python that `backend/.venv` uses, which is why the curl transport exists |
| pytest | Working in `poc-visual/.venv`. **Blocked** in `backend/.venv` (`unicodedata.pyd`) |
| PyMuPDF `find_tables()` | **Blocked in `poc-visual/.venv` as well** (`_features`). The `text+tables` route therefore degrades to plain text, logs `find_tables: exception occurred`, and must **not** be reported as a table baseline |
| Docling (image backend) | **Works.** Render pages with PyMuPDF and feed the PNGs to `InputFormat.IMAGE`; TableFormer still predicts table structure. Used automatically when the PDF backend is blocked |
| Docling | **Cannot parse PDFs here.** Three separate native extensions are blocked by policy; see below. The route is implemented and cached, so it runs unchanged on a machine without this policy |

### Application Control blocks (diagnosed 7 Dec 2026)

The policy blocks individual unsigned native extensions, not whole packages, which is why the
failures look unrelated. Three were found, with different outcomes:

| Blocked binary | Package | Workaround |
| :---- | :---- | :---- |
| `pandas/_libs/tslibs/tzconversion` | pandas 3.1.2 | **Pin `pandas<3`** (2.2.3 imports cleanly) |
| `kernels/_rust.pyd` | kernels 0.19.1 | **Set `USE_HUB_KERNELS=0`**; do not install `kernels`. transformers then skips kernelization with a warning instead of raising |
| `docling_parse/pdf_parsers` | docling-parse 7.28.0 | **Render pages to images** — see below |
| `pymupdf/_features` | pymupdf | **No workaround.** `find_tables()` fails and `text+tables` silently falls back to text |

Consequence: `--route docling` used to fail at PDF parse time with
`The 'docling-parse' package is required to parse PDF files with this backend.` The message is
misleading — the package *is* installed; its compiled parser is blocked.

**Docling still runs.** `docling_pages()` catches that specific failure and renders each page
to a 200 dpi PNG with PyMuPDF, then feeds the images to Docling's `InputFormat.IMAGE` backend.
TableFormer predicts table structure from the page image either way, so the table recognition
is genuine; the only difference is that the text comes from Docling's OCR rather than the PDF
text layer. The run prints `Docling PDF backend unavailable ... falling back to rendered page
images` so a CSV can always be traced to the backend that produced it.

**`text+tables` is not a substitute.** With `_features` blocked, `find_tables()` throws per
page, the route logs `find_tables: exception occurred`, and the evidence is plain page text.
Any number from that route is a text number, not a table number.

The practical consequence: the `text`, `text+tables` and `ocr` routes all run here, and only
the `docling` route has to be run on another machine. That is a machine limit, not a code
limit.

