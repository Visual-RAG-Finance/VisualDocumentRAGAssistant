"""Run Qwen3 4B and 8B over the six Docling exports plus the two MDF Tesseract texts.

Same request shape and prompt template as handoff_benchmark.py so the rows are directly
comparable. Expected answers stay out of the prompts; scoring happens afterwards.
"""

from __future__ import annotations

import argparse
import csv
import json
import subprocess
import time
import urllib.request
from pathlib import Path

BASE_URL = "http://localhost:11434"
RESULTS = Path(__file__).resolve().parent / "results"

DOCLING_DIR = Path(r"C:\Users\HemEamsocheat\AppData\Local\Temp\opencode\docling-run")
INPUTS_DIR = Path(r"C:\Users\HemEamsocheat\AppData\Local\Temp\opencode\hem-inputs")

TEXT_PROMPT = "Use only the supplied evidence to answer. {question} Say if the answer is missing.\n\nEvidence:\n"


def digests() -> dict[str, str]:
    out = subprocess.run(
        ["ollama", "list"], capture_output=True, text=True, check=False
    ).stdout
    table: dict[str, str] = {}
    for line in out.splitlines()[1:]:
        parts = line.split()
        if len(parts) >= 2:
            table[parts[0]] = parts[1]
    return table


def processor(model: str) -> str:
    out = subprocess.run(
        ["ollama", "ps"], capture_output=True, text=True, check=False
    ).stdout
    for line in out.splitlines():
        if line.startswith(model):
            return " ".join(line.split()[3:5]) or "unknown"
    return "not loaded"


def chat(model: str, prompt: str, num_ctx: int) -> tuple[str, float]:
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "stream": False,
        "options": {"temperature": 0, "num_ctx": num_ctx},
    }
    req = urllib.request.Request(
        f"{BASE_URL}/api/chat",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
    )
    start = time.perf_counter()
    with urllib.request.urlopen(req, timeout=1800) as response:
        body = json.loads(response.read().decode())
    return (body.get("message", {}) or {}).get("content", ""), (
        time.perf_counter() - start
    ) * 1000


def collect() -> list[dict]:
    """Six Docling cases plus the two MDF Tesseract cases."""
    cases: list[dict] = []

    docling_manifest = json.loads(
        (DOCLING_DIR / "input-manifest.json").read_text(encoding="utf-8")
    )
    for row in docling_manifest["cases"]:
        case = json.loads((DOCLING_DIR / row["case_file"]).read_text(encoding="utf-8"))
        evidence = (DOCLING_DIR / "storage" / row["case_id"] / "docling.md").read_text(
            encoding="utf-8"
        )
        meta = json.loads(
            (DOCLING_DIR / "storage" / row["case_id"] / "docling.json").read_text(
                encoding="utf-8"
            )
        )
        cases.append(
            {
                "case_id": row["case_id"],
                "question": case["question"],
                "evidence": evidence,
                "evidence_sha256": meta["text_sha256"],
                "source": "docling",
            }
        )

    inputs_manifest = json.loads(
        (INPUTS_DIR / "input-manifest.json").read_text(encoding="utf-8")
    )
    for case in inputs_manifest["cases"]:
        if not case.get("text"):
            continue
        evidence = (INPUTS_DIR / case["text"]["file"]).read_text(encoding="utf-8")
        cases.append(
            {
                "case_id": case["case_id"],
                "question": case["question"],
                "evidence": evidence,
                "evidence_sha256": case["text"]["text_sha256"],
                "source": "tesseract",
            }
        )
    return cases


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--models", nargs="+", required=True)
    parser.add_argument("--num-ctx", type=int, default=4096)
    args = parser.parse_args()

    cases = collect()
    print(f"cases: {len(cases)}")
    table = digests()
    RESULTS.mkdir(parents=True, exist_ok=True)
    raw_dir = RESULTS / "handoff-raw"
    raw_dir.mkdir(parents=True, exist_ok=True)

    rows: list[dict] = []
    for model in args.models:
        print(f"\n=== {model} ===", flush=True)
        try:
            _, load_ms = chat(model, "Reply with the single word: ready", 512)
        except Exception:  # noqa: BLE001
            load_ms = -1.0
        print(f"    warm-up: {load_ms:.0f} ms", flush=True)

        for case in cases:
            prompt = TEXT_PROMPT.format(question=case["question"]) + case["evidence"]
            try:
                answer, elapsed = chat(model, prompt, args.num_ctx)
                outcome = "pass" if answer.strip() else "error"
                note = "" if answer.strip() else "empty response"
            except Exception as exc:  # noqa: BLE001
                answer, elapsed, outcome, note = "", -1.0, "error", str(exc)[:200]

            (raw_dir / f"{case['case_id']}__{model.replace(':', '-')}.json").write_text(
                json.dumps(
                    {
                        "case_id": case["case_id"],
                        "model": model,
                        "source": case["source"],
                        "prompt": prompt,
                        "evidence_sha256": case["evidence_sha256"],
                        "answer": answer,
                        "elapsed_ms": elapsed,
                        "load_ms": load_ms,
                    },
                    ensure_ascii=False,
                    indent=2,
                ),
                encoding="utf-8",
            )
            rows.append(
                {
                    "case_id": case["case_id"],
                    "model_tag": model,
                    "model_digest": table.get(model, ""),
                    "evidence_sha256": case["evidence_sha256"],
                    "source": case["source"],
                    "outcome": outcome,
                    "elapsed_ms": round(elapsed),
                    "load_ms": round(load_ms),
                    "processor": processor(model),
                    "notes": note,
                }
            )
            print(
                f"    {case['case_id']:52} {case['source']:9} {outcome:5} {elapsed / 1000:6.1f}s",
                flush=True,
            )

    out = (
        RESULTS
        / f"handoff-text-{'-'.join(m.replace(':', '') for m in args.models)}.csv"
    )
    with out.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    print(f"\nwrote {len(rows)} rows to {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
