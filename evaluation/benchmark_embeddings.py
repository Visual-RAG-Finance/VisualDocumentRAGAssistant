"""Compare local text embedding models against a fixed set of PDF evidence labels."""

import argparse
import hashlib
import json
import math
import platform
import re
import statistics
import sys
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from importlib.metadata import version
from pathlib import Path
from time import perf_counter


@dataclass(frozen=True)
class Chunk:
    document: str
    page: int
    number: int
    text: str

    @property
    def id(self) -> str:
        return f"{self.document}#p{self.page}:{self.number}"


def chunk_pages(pages: Iterable[tuple[str, int, str]], size: int) -> list[Chunk]:
    chunks = []
    for document, page, text in pages:
        words = text.split()
        for number, start in enumerate(range(0, len(words), size), start=1):
            chunks.append(Chunk(document, page, number, " ".join(words[start : start + size])))
    return chunks


def pdf_pages(paths: list[Path]) -> Iterable[tuple[str, int, str]]:
    import pymupdf

    for path in paths:
        with pymupdf.open(path) as document:
            for number, page in enumerate(document, start=1):
                yield path.name, number, page.get_text(sort=True)


def load_questions(path: Path) -> tuple[list[dict], int]:
    rows = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(rows, list) or not rows or any(not isinstance(row, dict) for row in rows):
        raise ValueError("Question file must contain a non-empty JSON array of objects.")
    questions = []
    ids = set()
    for row in rows:
        question_id = row.get("id")
        if not isinstance(question_id, str) or not question_id.strip() or question_id in ids:
            raise ValueError(f"Expected a unique, non-empty question ID, got {question_id!r}.")
        ids.add(question_id)
        if row.get("answerable") is False:
            continue
        question = row.get("question")
        if not isinstance(question, str) or not question.strip():
            raise ValueError(f"{question_id}: question text is missing.")
        if question.startswith("Example:"):
            raise ValueError("Replace the example question with reviewed evidence labels.")
        pages = row.get("pages")
        if (
            not isinstance(pages, list)
            or not pages
            or any(type(p) is not int or p < 1 for p in pages)
        ):
            raise ValueError(f"{question_id}: pages must be positive, 1-based PDF page numbers.")
        if not isinstance(row.get("document"), str) or not row["document"].strip():
            raise ValueError(f"{question_id}: document must be a PDF filename.")
        gold_chunks = row.get("chunk_ids", [])
        if not isinstance(gold_chunks, list) or any(not isinstance(c, str) for c in gold_chunks):
            raise ValueError(f"{question_id}: chunk_ids must be a list of strings.")
        questions.append(row)
    if not questions:
        raise ValueError("The text retrieval comparison needs at least one answerable question.")
    return questions, len(rows) - len(questions)


def validate_labels(questions: list[dict], chunks: list[Chunk]) -> None:
    pages_with_text = {(chunk.document, chunk.page) for chunk in chunks}
    chunks_by_id = {chunk.id: chunk for chunk in chunks}
    for row in questions:
        document = row["document"]
        for page in row["pages"]:
            if (document, page) not in pages_with_text:
                raise ValueError(
                    f"{row['id']}: {document} page {page} is missing or has no PDF text."
                )
        for chunk_id in row.get("chunk_ids", []):
            chunk = chunks_by_id.get(chunk_id)
            if chunk is None or chunk.document != document or chunk.page not in row["pages"]:
                raise ValueError(
                    f"{row['id']}: gold chunk {chunk_id!r} is absent from the labeled pages."
                )


def score(question: dict, top_chunks: list[Chunk]) -> dict:
    gold_ids = set(question.get("chunk_ids", []))
    return {
        "id": question["id"],
        "page_hit": any(
            chunk.document == question["document"] and chunk.page in question["pages"]
            for chunk in top_chunks
        ),
        "chunk_hit": any(chunk.id in gold_ids for chunk in top_chunks) if gold_ids else None,
        "top_chunk_ids": [chunk.id for chunk in top_chunks],
    }


def summarize(rows: list[dict], metric: str) -> dict | None:
    values = [row[metric] for row in rows if row[metric] is not None]
    if not values:
        return None
    hits = sum(values)
    return {"hits": hits, "questions": len(values), "rate": hits / len(values)}


def timings_ms(samples: list[float]) -> dict:
    ordered = sorted(samples)
    return {
        "samples": len(ordered),
        "p50": statistics.median(ordered),
        "p95": ordered[math.ceil(0.95 * len(ordered)) - 1],
    }


def evaluate_queries(
    questions: list[dict],
    chunks: list[Chunk],
    retrieve: Callable[[str], list[int]],
    repeats: int,
) -> tuple[list[dict], dict]:
    retrieve(questions[0]["question"])
    samples = []
    scores = []
    for run in range(repeats):
        for row in questions:
            start = perf_counter()
            top = retrieve(row["question"])
            elapsed_ms = (perf_counter() - start) * 1000
            samples.append(elapsed_ms)
            if run == 0:
                scores.append(score(row, [chunks[index] for index in top]))
    return scores, timings_ms(samples)


def fingerprint(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def peak_process_rss_bytes() -> int:
    if sys.platform != "win32":
        import resource

        rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        return rss if sys.platform == "darwin" else rss * 1024

    import ctypes

    class MemoryCounters(ctypes.Structure):
        _fields_ = [
            ("size", ctypes.c_ulong),
            ("page_faults", ctypes.c_ulong),
            ("peak_working_set", ctypes.c_size_t),
            ("other_counters", ctypes.c_size_t * 7),
        ]

    counters = MemoryCounters()
    counters.size = ctypes.sizeof(counters)
    current_process = ctypes.windll.kernel32.GetCurrentProcess
    current_process.restype = ctypes.c_void_p
    read_memory = ctypes.windll.psapi.GetProcessMemoryInfo
    read_memory.argtypes = [ctypes.c_void_p, ctypes.POINTER(MemoryCounters), ctypes.c_ulong]
    if not read_memory(current_process(), ctypes.byref(counters), counters.size):
        raise OSError("Windows could not read the process peak working set.")
    return counters.peak_working_set


def run(args: argparse.Namespace) -> dict:
    questions, skipped = load_questions(args.questions)
    paths = sorted(args.documents.glob("*.pdf"))
    if not paths:
        raise ValueError(f"No PDFs found in {args.documents}.")
    chunks = chunk_pages(pdf_pages(paths), args.chunk_words)
    validate_labels(questions, chunks)

    import numpy as np
    import torch
    from sentence_transformers import SentenceTransformer

    start = perf_counter()
    model = SentenceTransformer(
        args.model, revision=args.revision, device=args.device, local_files_only=True
    )
    load_ms = (perf_counter() - start) * 1000
    start = perf_counter()
    index = model.encode_document(
        [chunk.text for chunk in chunks], batch_size=args.batch_size, normalize_embeddings=True
    )
    index_ms = (perf_counter() - start) * 1000

    def retrieve(question: str) -> list[int]:
        vector = model.encode_query(question, normalize_embeddings=True)
        return np.argsort(-(index @ vector), kind="stable")[:5].tolist()

    rows, latency = evaluate_queries(questions, chunks, retrieve, args.repeats)
    return {
        "model": args.model,
        "revision": args.revision,
        "platform": platform.platform(),
        "python": platform.python_version(),
        "packages": {name: version(name) for name in ("sentence-transformers", "torch", "pymupdf")},
        "device": str(model.device),
        "chunk_words": args.chunk_words,
        "batch_size": args.batch_size,
        "repeats": args.repeats,
        "question_sha256": fingerprint(args.questions),
        "pdf_sha256": {path.name: fingerprint(path) for path in paths},
        "chunk_count": len(chunks),
        "embedding_dimensions": int(index.shape[1]),
        "unanswerable_skipped": skipped,
        "page_hit_at_5": summarize(rows, "page_hit"),
        "chunk_recall_at_5": summarize(rows, "chunk_hit"),
        "model_load_ms": load_ms,
        "index_build_ms": index_ms,
        "warm_query_ms": latency,
        "peak_process_rss_bytes": peak_process_rss_bytes(),
        "peak_torch_cuda_allocated_bytes": (
            torch.cuda.max_memory_allocated(model.device) if model.device.type == "cuda" else None
        ),
        "results": rows,
    }


def positive_int(value: str) -> int:
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("must be a positive integer")
    return number


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True, help="cached Hugging Face repository ID")
    parser.add_argument("--revision", required=True, help="full 40-character model commit SHA")
    parser.add_argument("--questions", required=True, type=Path)
    parser.add_argument("--documents", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--device", default="cpu")
    parser.add_argument("--chunk-words", type=positive_int, default=180)
    parser.add_argument("--batch-size", type=positive_int, default=8)
    parser.add_argument("--repeats", type=positive_int, default=3)
    args = parser.parse_args()
    if not re.fullmatch(r"[a-f0-9]{40}", args.revision):
        parser.error("--revision must be a full 40-character model commit SHA")
    if args.output.exists():
        parser.error(f"Output already exists: {args.output}")
    try:
        result = run(args)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with args.output.open("x", encoding="utf-8") as stream:
            json.dump(result, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
    except ImportError as error:
        parser.exit(
            2, f"Missing benchmark dependency ({error}). Run uv sync --extra ml in backend.\n"
        )
    except (ValueError, OSError, RuntimeError) as error:
        parser.exit(2, f"Benchmark failed: {error}\n")
    summary = result["page_hit_at_5"]
    print(f"Page Hit@5: {summary['hits']}/{summary['questions']}. Results: {args.output}")


if __name__ == "__main__":
    main()
