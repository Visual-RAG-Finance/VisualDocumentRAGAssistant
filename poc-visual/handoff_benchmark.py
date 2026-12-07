"""SCRUM-199/200 handoff benchmark: run the eight SCRUM-198 cases across four models.

Inputs come from Tin's handoff ZIP (crops, two Tesseract texts, input-manifest.json).
Expected answers stay out of the prompts; scoring happens afterwards from the case files.

Usage:
    python handoff_benchmark.py --inputs <dir> --models qwen3:4b qwen3:8b
    python handoff_benchmark.py --inputs <dir> --models qwen2.5vl:3b qwen2.5vl:7b
"""

from __future__ import annotations

import argparse
import base64
import csv
import hashlib
import json
import subprocess
import time
import urllib.request
from pathlib import Path

BASE_URL = "http://localhost:11434"
OUT_DIR = Path(__file__).resolve().parent / "results"


def ollama_digests() -> dict[str, str]:
    """Map model tag -> short digest from `ollama list`."""
    out = subprocess.run(
        ["ollama", "list"], capture_output=True, text=True, check=False
    ).stdout
    digests: dict[str, str] = {}
    for line in out.splitlines()[1:]:
        parts = line.split()
        if len(parts) >= 2:
            digests[parts[0]] = parts[1]
    return digests


def ollama_processor(model: str) -> str:
    """GPU/CPU split as reported by `ollama ps` for a loaded model."""
    out = subprocess.run(
        ["ollama", "ps"], capture_output=True, text=True, check=False
    ).stdout
    for line in out.splitlines():
        if line.startswith(model):
            return " ".join(line.split()[3:5]) or "unknown"
    return "not loaded"


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def chat(
    model: str, prompt: str, images: list[Path], num_ctx: int = 4096
) -> tuple[str, float]:
    """One non-streaming /api/chat call. Returns (answer text, elapsed ms)."""
    message: dict = {"role": "user", "content": prompt}
    if images:
        message["images"] = [base64.b64encode(p.read_bytes()).decode() for p in images]
    payload = {
        "model": model,
        "messages": [message],
        "stream": False,
        "options": {"temperature": 0, "num_ctx": num_ctx},
    }
    data = json.dumps(payload).encode()
    request = urllib.request.Request(
        f"{BASE_URL}/api/chat", data=data, headers={"Content-Type": "application/json"}
    )
    started = time.perf_counter()
    with urllib.request.urlopen(request, timeout=1800) as response:
        body = json.loads(response.read().decode())
    elapsed_ms = (time.perf_counter() - started) * 1000
    return (body.get("message", {}) or {}).get("content", ""), elapsed_ms


def warm(model: str) -> float:
    """Load the model with a trivial request; return load time in ms."""
    try:
        _, ms = chat(model, "Reply with the single word: ready", [], num_ctx=512)
        return ms
    except Exception:  # noqa: BLE001 - a failed warm-up is recorded, not raised
        return -1.0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--inputs", required=True, help="Extracted handoff ZIP directory"
    )
    parser.add_argument("--models", nargs="+", required=True)
    parser.add_argument("--num-ctx", type=int, default=4096)
    parser.add_argument("--only", nargs="*", help="Restrict to these case ids")
    args = parser.parse_args()

    inputs = Path(args.inputs)
    manifest = json.loads((inputs / "input-manifest.json").read_text(encoding="utf-8"))
    cases = manifest["cases"]
    if args.only:
        cases = [c for c in cases if c["case_id"] in args.only]

    digests = ollama_digests()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw_dir = OUT_DIR / "handoff-raw"
    raw_dir.mkdir(parents=True, exist_ok=True)

    rows: list[dict] = []
    for model in args.models:
        is_vision = "vl" in model.lower()
        print(f"\n=== {model} ({'images' if is_vision else 'text'}) ===", flush=True)
        load_ms = warm(model)
        print(f"    warm-up load: {load_ms:.0f} ms", flush=True)

        for case in cases:
            case_id = case["case_id"]
            if is_vision:
                images = [inputs / img["file"] for img in case.get("images", [])]
                prompt = case["image_prompt"]
                evidence = "+".join(img["sha256"] for img in case.get("images", []))
            else:
                text_info = case.get("text")
                if not text_info:
                    rows.append(
                        {
                            "case_id": case_id,
                            "model_tag": model,
                            "model_digest": digests.get(model, ""),
                            "evidence_sha256": "",
                            "outcome": "blocked",
                            "elapsed_ms": "",
                            "load_ms": round(load_ms),
                            "processor": "",
                            "notes": f"text export pending ({case.get('text_status')})",
                        }
                    )
                    print(f"    {case_id:52} blocked (no text export)", flush=True)
                    continue
                text_path = inputs / text_info["file"]
                prompt = case["text_prompt"] + text_path.read_text(encoding="utf-8")
                images = []
                evidence = text_info["text_sha256"]

            try:
                answer, elapsed = chat(model, prompt, images, num_ctx=args.num_ctx)
                outcome = "pass" if answer.strip() else "error"
                note = ""
                if not answer.strip():
                    note = "empty response"
            except Exception as exc:  # noqa: BLE001 - record any transport failure
                answer, elapsed, outcome, note = "", -1.0, "error", str(exc)[:200]

            raw_path = raw_dir / f"{case_id}__{model.replace(':', '-')}.json"
            raw_path.write_text(
                json.dumps(
                    {
                        "case_id": case_id,
                        "model": model,
                        "prompt": prompt,
                        "images": [str(p) for p in images],
                        "evidence_sha256": evidence,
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
                    "case_id": case_id,
                    "model_tag": model,
                    "model_digest": digests.get(model, ""),
                    "evidence_sha256": evidence,
                    "outcome": outcome,
                    "elapsed_ms": round(elapsed),
                    "load_ms": round(load_ms),
                    "processor": ollama_processor(model),
                    "notes": note,
                }
            )
            print(f"    {case_id:52} {outcome:6} {elapsed / 1000:6.1f}s", flush=True)

    out_path = (
        OUT_DIR / f"handoff-{'-'.join(m.replace(':', '') for m in args.models)}.csv"
    )
    with out_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    print(f"\nwrote {len(rows)} rows to {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
