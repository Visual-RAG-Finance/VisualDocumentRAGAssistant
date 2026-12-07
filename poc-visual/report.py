"""Turn the benchmark CSVs into the tables that go into visual-findings.md.

Reads every ``results/*.csv`` written by ``benchmark.py`` and prints markdown:

    .venv/Scripts/python.exe report.py
    .venv/Scripts/python.exe report.py --results results --out findings-tables.md

Nothing here calls a model, so it is safe to re-run while a benchmark is in flight.
"""

from __future__ import annotations

import argparse
import csv
from collections import Counter, defaultdict
from pathlib import Path

PASSING = {"correct", "not_covered_ok"}


def load(results_dir: Path) -> list[dict]:
    """Read every CSV in the results folder, skipping the extraction-only reports."""
    rows: list[dict] = []
    for path in sorted(results_dir.glob("*.csv")):
        with path.open(encoding="utf-8-sig") as handle:
            for row in csv.DictReader(handle):
                if not row.get("model"):
                    continue
                row["_source"] = path.stem
                rows.append(row)
    return rows


def table_accuracy(rows: list[dict]) -> str:
    """Accuracy by route, model and category."""
    buckets: dict[tuple[str, str, str], list[str]] = defaultdict(list)
    for row in rows:
        buckets[(row["route"], row["model"], row["category"])].append(row["verdict"])

    lines = [
        "| Route | Model | Category | Questions | Correct | Rate |",
        "| :---- | :---- | :---- | ---: | ---: | ---: |",
    ]
    for (route, model, category), verdicts in sorted(buckets.items()):
        correct = sum(1 for verdict in verdicts if verdict in PASSING)
        lines.append(
            f"| {route} | {model} | {category} | {len(verdicts)} | {correct} "
            f"| {correct / len(verdicts):.0%} |"
        )
    return "\n".join(lines)


def table_failures(rows: list[dict]) -> str:
    """Failure-mode counts per route and model."""
    buckets: dict[tuple[str, str], Counter] = defaultdict(Counter)
    for row in rows:
        mode = row.get("failure_mode") or "none"
        buckets[(row["route"], row["model"])][mode] += 1

    modes = sorted({mode for counter in buckets.values() for mode in counter})
    header = "| Failure mode | " + " | ".join(
        f"{route} / {model}" for route, model in buckets
    )
    divider = "| :---- |" + " ---: |" * len(buckets)
    lines = [header, divider]
    for mode in modes:
        cells = " | ".join(str(buckets[key][mode]) for key in buckets)
        lines.append(f"| {mode} | {cells} |")
    return "\n".join(lines)


def table_examples(rows: list[dict], limit: int = 12) -> str:
    """Concrete failures with the question id and the answer, for the findings narrative."""
    lines = [
        "| Question | Route | Model | Failure | Answer |",
        "| :---- | :---- | :---- | :---- | :---- |",
    ]
    seen: set[tuple[str, str]] = set()
    for row in rows:
        mode = row.get("failure_mode") or ""
        if not mode or mode == "needs_human_review":
            continue
        key = (row["question_id"], mode)
        if key in seen:
            continue
        seen.add(key)
        answer = (row["answer"] or "").replace("|", "/")[:110]
        lines.append(
            f"| {row['question_id']} | {row['route']} | {row['model']} | {mode} | {answer} |"
        )
        if len(lines) > limit + 2:
            break
    return "\n".join(lines)


def table_latency(rows: list[dict]) -> str:
    """Mean and max latency plus peak VRAM, per route and model."""
    buckets: dict[tuple[str, str], list[float]] = defaultdict(list)
    vram: dict[tuple[str, str], list[float]] = defaultdict(list)
    for row in rows:
        if row.get("model_seconds"):
            buckets[(row["route"], row["model"])].append(float(row["model_seconds"]))
        if row.get("peak_vram_mb"):
            vram[(row["route"], row["model"])].append(float(row["peak_vram_mb"]))

    lines = [
        "| Route | Model | Mean s | Max s | Peak VRAM MB |",
        "| :---- | :---- | ---: | ---: | ---: |",
    ]
    for key in sorted(buckets):
        times = buckets[key]
        peak = max(vram.get(key, [0.0]))
        lines.append(
            f"| {key[0]} | {key[1]} | {sum(times) / len(times):.1f} | {max(times):.1f} "
            f"| {peak:.0f} |"
        )
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--results", type=Path, default=Path(__file__).parent / "results"
    )
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()

    rows = load(args.results)
    if not rows:
        print(f"No model runs found in {args.results}. Run benchmark.py first.")
        return 1

    report = "\n\n".join(
        [
            "## Accuracy by route and model\n\n" + table_accuracy(rows),
            "## Failure modes\n\n" + table_failures(rows),
            "## Example failures\n\n" + table_examples(rows),
            "## Latency and memory\n\n" + table_latency(rows),
        ]
    )
    print(report)
    if args.out:
        args.out.write_text(report + "\n", encoding="utf-8")
        print(f"\nWrote {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
