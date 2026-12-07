"""SCRUM-199 text-parsing baseline for the visual reading PoC.

What it measures: for each question in evaluation/questions.json, how well a text-only
pipeline (PyMuPDF text, optionally plus ruled tables as markdown, optionally Tesseract for
scanned pages) feeds a text-only model, and where that pipeline breaks. The head-to-head
against cropped images plus the vision model belongs to SCRUM-200.

Usage, from the repository root:

    # extraction only - no model, no GPU, run this first
    cd backend
    uv run --with pymupdf python ../poc-visual/benchmark.py --extract-only

    # full baseline against a local Ollama
    uv run --with pymupdf --with openai python ../poc-visual/benchmark.py --route text+tables

Results are written to poc-visual/results/baseline.csv.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import shutil
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import extract
import score

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_QUESTIONS = REPO_ROOT / "evaluation" / "questions.json"
DEFAULT_MANIFEST = REPO_ROOT / "evaluation" / "corpus_manifest.json"
DEFAULT_OUT = Path(__file__).resolve().parent / "results" / "baseline.csv"

FIELDNAMES = [
    "question_id",
    "document",
    "pages",
    "category",
    "type",
    "visual",
    "answerable",
    "route",
    "question",
    "expected_value",
    "unit",
    "answer",
    "verdict",
    "failure_mode",
    "context_chars",
    "tables_found",
    "used_ocr",
    "empty_pages",
    "extract_seconds",
    "model_seconds",
    "peak_rss_mb",
    "peak_vram_mb",
    "model",
]


def rss_mb() -> float | None:
    """Resident memory of this process in MB, or None when psutil is unavailable."""
    try:
        import psutil
    except ImportError:
        return None
    return round(psutil.Process().memory_info().rss / 1024 / 1024, 1)


def vram_mb() -> float | None:
    """Total GPU memory in use in MB, sampled with nvidia-smi; None without a GPU."""
    if not shutil.which("nvidia-smi"):
        return None
    try:
        completed = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=memory.used",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            timeout=10,
            check=True,
        )
    except (subprocess.SubprocessError, OSError):
        return None
    values = [
        line.strip() for line in completed.stdout.splitlines() if line.strip().isdigit()
    ]
    return round(sum(float(value) for value in values), 1) if values else None


def load_questions(path: Path) -> list[dict[str, Any]]:
    """Read the question matrix."""
    return json.loads(path.read_text(encoding="utf-8"))


def select_questions(
    rows: list[dict[str, Any]],
    documents: set[str] | None,
    categories: set[str] | None,
    answerable_only: bool,
    limit: int | None,
) -> list[dict[str, Any]]:
    """Filter the matrix by document, category, and answerability."""
    selected = []
    for row in rows:
        if documents and row["document"] not in documents:
            continue
        if categories and row["category"] not in categories:
            continue
        if answerable_only and not row.get("answerable", True):
            continue
        selected.append(row)
    return selected[:limit] if limit else selected


def docling_text_for(
    document_id: str, documents: dict[str, dict], cache: dict[str, dict[int, str]]
) -> dict[int, str]:
    """Docling markdown for a document, parsed once and cached on disk by content hash."""
    if document_id not in cache:
        path = extract.document_path(documents[document_id])
        cache[document_id] = extract.docling_pages(
            path, Path(__file__).resolve().parent / "cache"
        )
    return cache[document_id]


def run_extract_only(
    questions: list[dict[str, Any]],
    documents: dict[str, dict],
    route: str,
    ocr_lang: str,
) -> list[dict[str, Any]]:
    """Build every context without calling a model, so parsing can be checked first."""
    records = []
    cache: dict[str, Any] = {}
    docling_cache: dict[str, dict[int, str]] = {}
    for row in questions:
        document_id = row["document"]
        if document_id not in cache:
            cache[document_id] = extract.open_document(documents[document_id])
        docling_text = (
            docling_text_for(document_id, documents, docling_cache)
            if route == "docling"
            else None
        )
        context = extract.build_context(
            cache[document_id], row["pages"], route, ocr_lang, docling_text=docling_text
        )
        tables = sum(page.table_count for page in context.pages)
        if not row.get("answerable", True):
            # Trap rows cite no page by design, so there is nothing to extract.
            verdict = "extraction_not_applicable"
        else:
            verdict = "extracted" if context.chars else "empty_context"
        records.append(
            {
                **base_record(row, route),
                "answer": "",
                "verdict": verdict,
                "failure_mode": "no_evidence_extracted"
                if verdict == "empty_context"
                else "",
                "context_chars": context.chars,
                "tables_found": tables,
                "used_ocr": context.used_ocr,
                "empty_pages": " ".join(str(page) for page in context.empty_pages),
                "extract_seconds": round(context.seconds, 3),
                "model_seconds": "",
                "peak_rss_mb": "",
                "peak_vram_mb": "",
                "model": "",
            }
        )
    return records


def run_with_model(
    questions: list[dict[str, Any]],
    documents: dict[str, dict],
    route: str,
    ocr_lang: str,
    base_url: str,
    model: str,
    num_ctx: int,
    rel_tol: float,
    transport: str = "auto",
    progress_path: Path | None = None,
) -> list[dict[str, Any]]:
    """Build each context, ask the local model, and score its answer."""
    import ask

    records = []
    cache: dict[str, Any] = {}
    docling_cache: dict[str, dict[int, str]] = {}
    if route == "docling":
        # Parse only the pages the selected questions cite. The image fallback renders one
        # PNG per page, and a 60-page 10-K would otherwise cost minutes for no extra evidence.
        needed: dict[str, set[int]] = defaultdict(set)
        for row in questions:
            needed[row["document"]].update(int(page) for page in row.get("pages", []))
        for document_id, only_pages in needed.items():
            docling_cache[document_id] = extract.docling_pages(
                extract.document_path(documents[document_id]),
                Path(__file__).resolve().parent / "cache",
                only_pages=only_pages,
            )
    for row in questions:
        document_id = row["document"]
        if document_id not in cache:
            cache[document_id] = extract.open_document(documents[document_id])
        docling_text = (
            docling_text_for(document_id, documents, docling_cache)
            if route == "docling"
            else None
        )
        context = extract.build_context(
            cache[document_id], row["pages"], route, ocr_lang, docling_text=docling_text
        )
        tables = sum(page.table_count for page in context.pages)

        rss_before = rss_mb()
        vram_before = vram_mb()
        try:
            answer = ask.ask(
                row["question"],
                context.text,
                base_url,
                model,
                num_ctx,
                transport=transport,
            )
            answer_text = answer.text
            model_seconds = round(answer.seconds, 3)
            verdict = score.score_row(row, answer_text, rel_tol)
            failure_mode = score.classify_failure(
                row,
                answer_text,
                verdict,
                context_text=context.text,
                used_ocr=context.used_ocr,
                empty_context=context.chars == 0,
                rel_tol=rel_tol,
            )
        except Exception as exc:  # noqa: BLE001 - one bad call must not lose the run
            print(f"  ! {row['id']}: {exc}", file=sys.stderr)
            answer_text = f"model error: {exc}"[:500]
            model_seconds = ""
            verdict = "model_error"
            failure_mode = "model_error"

        peak_rss = max(
            [value for value in (rss_before, rss_mb()) if value is not None], default=""
        )
        peak_vram = max(
            [value for value in (vram_before, vram_mb()) if value is not None],
            default="",
        )

        records.append(
            {
                **base_record(row, route),
                "answer": answer_text.replace("\n", " ")[:500],
                "verdict": verdict,
                "failure_mode": failure_mode,
                "context_chars": context.chars,
                "tables_found": tables,
                "used_ocr": context.used_ocr,
                "empty_pages": " ".join(str(page) for page in context.empty_pages),
                "extract_seconds": round(context.seconds, 3),
                "model_seconds": model_seconds,
                "peak_rss_mb": peak_rss,
                "peak_vram_mb": peak_vram,
                "model": model,
            }
        )
        # Flush after every question: a long run is stoppable, and a crash costs one row
        # instead of the whole file.
        if progress_path is not None:
            write_csv(records, progress_path)
        print(
            f"  {len(records):3d}/{len(questions)} {row['id']} -> {verdict}", flush=True
        )
    return records


def base_record(row: dict[str, Any], route: str) -> dict[str, Any]:
    """Columns shared by both modes."""
    return {
        "question_id": row["id"],
        "document": row["document"],
        "pages": " ".join(str(page) for page in row["pages"]),
        "category": row["category"],
        "type": row["type"],
        "visual": row.get("visual", False),
        "answerable": row.get("answerable", True),
        "route": route,
        "question": row["question"],
        "expected_value": row["expected_value"],
        "unit": row["unit"] or "",
    }


def write_csv(records: list[dict[str, Any]], path: Path) -> None:
    """Write the run to CSV, overwriting any previous run."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDNAMES)
        writer.writeheader()
        writer.writerows(records)


def print_summary(records: list[dict[str, Any]]) -> None:
    """Print per-category results, the numbers the findings file needs."""
    verdicts = Counter(record["verdict"] for record in records)
    print("\nVerdicts:", dict(verdicts))

    by_category: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for record in records:
        by_category[record["category"]].append(record)

    extraction_only = not any(record["model_seconds"] != "" for record in records)
    if extraction_only:
        print(f"\n{'category':40} {'rows':>4} {'chars':>8} {'tables':>6} {'empty':>5}")
        for category, rows in sorted(by_category.items()):
            usable = [row for row in rows if row["verdict"] == "extracted"]
            chars = sum(row["context_chars"] for row in usable)
            tables = sum(row["tables_found"] for row in usable)
            empty = sum(1 for row in rows if row["verdict"] == "empty_context")
            print(f"{category:40} {len(rows):4d} {chars:8d} {tables:6d} {empty:5d}")
    else:
        models_seen = sorted({record["model"] for record in records})
        print(f"\n{'category':40} {'rows':>4} {'correct':>7} {'rate':>6}")
        for category, rows in sorted(by_category.items()):
            correct = sum(1 for row in rows if row["verdict"] in score.PASSING_VERDICTS)
            print(
                f"{category:40} {len(rows):4d} {correct:7d} {correct / len(rows):6.1%}"
            )

        if len(models_seen) > 1:
            print(f"\n{'model':20} {'rows':>4} {'correct':>7} {'rate':>6}")
            for model_name in models_seen:
                rows = [record for record in records if record["model"] == model_name]
                correct = sum(
                    1 for row in rows if row["verdict"] in score.PASSING_VERDICTS
                )
                print(
                    f"{model_name:20} {len(rows):4d} {correct:7d} {correct / len(rows):6.1%}"
                )

        failures = Counter(
            record["failure_mode"] for record in records if record["failure_mode"]
        )
        if failures:
            print("\nFailure modes:")
            for mode, count in failures.most_common():
                print(f"  {mode:24} {count}")
        manual = sum(
            1 for record in records if record["verdict"] == "needs_manual_review"
        )
        if manual:
            print(
                f"\n{manual} prose row(s) need human review before they go in the findings file."
            )

    answered = [record for record in records if record["model_seconds"] != ""]
    if answered:
        mean = sum(float(record["model_seconds"]) for record in answered) / len(
            answered
        )
        print(f"\nMean answer latency: {mean:.2f} s over {len(answered)} questions")
    extract_seconds = [float(record["extract_seconds"]) for record in records]
    if extract_seconds:
        print(
            f"Mean extraction time: {sum(extract_seconds) / len(extract_seconds):.2f} s"
        )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--questions", type=Path, default=DEFAULT_QUESTIONS)
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="CSV path. Defaults to results/<route>.csv.",
    )
    parser.add_argument(
        "--route",
        choices=["text", "text+tables", "ocr", "docling"],
        default="text+tables",
        help="Parsing route for the evidence. Default: text+tables (PyMuPDF tables as markdown).",
    )
    parser.add_argument(
        "--document", action="append", help="Only these manifest document ids."
    )
    parser.add_argument(
        "--category", action="append", help="Only these PoC categories."
    )
    parser.add_argument(
        "--answerable-only", action="store_true", help="Skip the trap rows."
    )
    parser.add_argument("--limit", type=int, help="Stop after this many questions.")
    parser.add_argument(
        "--extract-only",
        action="store_true",
        help="Build the evidence and stop; no model call, no GPU needed.",
    )
    parser.add_argument(
        "--rel-tol", type=float, default=0.01, help="Numeric tolerance."
    )
    parser.add_argument("--ocr-lang", default=os.environ.get("OCR_LANGS", "eng"))
    parser.add_argument(
        "--base-url",
        default=os.environ.get("LLM_BASE_URL", "http://localhost:11434/v1"),
    )
    parser.add_argument(
        "--model",
        action="append",
        help="Model name; repeat it to compare several, e.g. --model qwen3:4b --model qwen3:8b. "
        "Defaults to LLM_MODEL.",
    )
    parser.add_argument(
        "--num-ctx", type=int, default=int(os.environ.get("LLM_NUM_CTX", "4096"))
    )
    parser.add_argument(
        "--transport",
        choices=["auto", "python", "curl"],
        default="auto",
        help="auto uses the openai client unless Python sockets are blocked, then curl.",
    )
    return parser


def route_slug(route: str) -> str:
    """Filename-safe route name, e.g. text+tables -> text_tables."""
    return route.replace("+", "_").replace(" ", "_")


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    documents = extract.load_manifest(args.manifest)
    questions = select_questions(
        load_questions(args.questions),
        set(args.document) if args.document else None,
        set(args.category) if args.category else None,
        args.answerable_only,
        args.limit,
    )
    if not questions:
        print("No questions matched the filters.", file=sys.stderr)
        return 2

    missing = sorted({row["document"] for row in questions} - set(documents))
    if missing:
        print(f"Unknown document ids in the question file: {missing}", file=sys.stderr)
        return 2

    print(
        f"Route: {args.route} | questions: {len(questions)} | documents: "
        f"{len({row['document'] for row in questions})}"
    )

    if "table" in args.route:
        usable, reason = extract.tables_available()
        if not usable:
            print(f"WARNING: {reason}", file=sys.stderr)
            args.route = "text"
    if args.route == "docling":
        usable, reason = extract.docling_available()
        if not usable:
            print(f"ERROR: {reason}", file=sys.stderr)
            print(
                "Run the docling route on a machine where Docling imports, or fall back to "
                "--route text+tables and record the deviation in visual-findings.md.",
                file=sys.stderr,
            )
            return 2
    if args.route == "ocr" and not extract.tesseract_available():
        print(
            "ERROR: Tesseract is not usable here: pytesseract is missing or the binary is not "
            "on PATH. Install tesseract plus pytesseract, or use another route.",
            file=sys.stderr,
        )
        return 2

    models = args.model or [os.environ.get("LLM_MODEL", "qwen3:4b")]

    try:
        out_path = args.out or (DEFAULT_OUT.parent / f"{route_slug(args.route)}.csv")
        if args.extract_only:
            records = run_extract_only(questions, documents, args.route, args.ocr_lang)
        else:
            records = []
            for model_name in models:
                print(f"\n=== {model_name} ===")
                records.extend(
                    run_with_model(
                        questions,
                        documents,
                        args.route,
                        args.ocr_lang,
                        args.base_url,
                        model_name,
                        args.num_ctx,
                        args.rel_tol,
                        args.transport,
                        progress_path=out_path,
                    )
                )
    except FileNotFoundError as exc:
        print(exc, file=sys.stderr)
        return 2
    except Exception as exc:  # noqa: BLE001 - the model server is the usual failure here
        print(f"Run failed: {exc}", file=sys.stderr)
        return 1

    write_csv(records, out_path)
    print(f"\nWrote {len(records)} rows to {out_path}")
    print_summary(records)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
