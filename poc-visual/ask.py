"""Ask a local model through Ollama, using the same prompt the product will use.

The prompt mirrors the grounding rules in AGENTS.md section 4: answer only from the supplied
evidence, and reply with exactly ``NOT_COVERED`` when the evidence does not answer the
question. Reusing those rules means the PoC measures the behaviour the product will have.

Why the native ``/api/chat`` endpoint instead of the OpenAI-compatible one: Qwen3 reasons by
default, which spends hundreds of tokens before answering and makes latency meaningless for
a comparison. The native endpoint takes ``think: false``. The product will use the
OpenAI-compatible client, so this is a deliberate deviation and is recorded in the README.

Two transports are supported, because one team machine blocks ``_socket.pyd`` through
Application Control: ``httpx`` when Python can open a socket, else the system curl binary.
Both send byte-identical payloads.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import tempfile
import time
from dataclasses import dataclass

PROMPT_TEMPLATE = """You are answering a question about a financial document.

Rules:
- Use ONLY the evidence below. Do not use outside knowledge.
- If the evidence does not answer the question, reply with exactly NOT_COVERED and nothing else.
- Quote figures exactly as the document states them, with their unit and reporting period.
- For a calculation, show the arithmetic using only the figures in the evidence.
- Keep the answer to three sentences or fewer.
- Finish with one line that starts with FINAL: and contains only the answer.

Evidence:
{evidence}

Question: {question}
"""

SYSTEM_PROMPT = "You answer only from supplied evidence."


@dataclass
class Answer:
    """One model answer, with the timing and token counts the scorecard needs."""

    text: str
    seconds: float
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    raw_text: str = ""

    @property
    def total_tokens(self) -> int | None:
        if self.prompt_tokens is None or self.completion_tokens is None:
            return None
        return self.prompt_tokens + self.completion_tokens

    @property
    def reasoned(self) -> bool:
        """True when the model produced reasoning before its FINAL line."""
        return bool(self.raw_text) and self.raw_text.strip() != self.text.strip()


_FINAL_MARKER = re.compile(r"\bfinal\s*:\s*", re.IGNORECASE)


def extract_final(text: str) -> str:
    """Return the text after the last ``FINAL:`` marker, or the whole reply if absent.

    Qwen3 on this Ollama build reasons into ``content`` even with ``think: false``, so the
    prompt asks for a marked final line and scoring reads only that line. Without the marker
    the whole reply is used, which the findings file treats as a formatting failure.
    """
    matches = list(_FINAL_MARKER.finditer(text))
    if not matches:
        return text.strip()
    return text[matches[-1].end() :].strip()


class ModelUnavailable(RuntimeError):
    """Raised when the local model server cannot be reached."""


def python_http_available() -> bool:
    """True when this interpreter can open a socket at all.

    Some managed Windows machines block ``_socket.pyd`` through Application Control, which
    stops ``httpx``, ``requests`` and the ``openai`` client before they can start.
    """
    try:
        import _socket  # noqa: F401
    except ImportError:
        return False
    return True


def build_prompt(question: str, evidence: str) -> str:
    """Assemble the grounded prompt for one question."""
    return PROMPT_TEMPLATE.format(evidence=evidence.strip(), question=question.strip())


def chat_payload(
    question: str, evidence: str, model: str, num_ctx: int, temperature: float
) -> dict:
    """The request body for ``/api/chat``. Kept as a function so both transports share it."""
    return {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": build_prompt(question, evidence)},
        ],
        "stream": False,
        "think": False,
        "options": {"num_ctx": num_ctx, "temperature": temperature},
    }


def _http_via_python(url: str, payload: dict | None, timeout: float) -> dict:
    import httpx

    if payload is None:
        response = httpx.get(url, timeout=timeout)
    else:
        response = httpx.post(url, json=payload, timeout=timeout)
    response.raise_for_status()
    return response.json()


def _http_via_curl(url: str, payload: dict | None, timeout: float) -> dict:
    curl = shutil.which("curl")
    if curl is None:
        raise ModelUnavailable("neither Python sockets nor curl are available")

    with tempfile.TemporaryDirectory() as workspace:
        command = [
            curl,
            "--silent",
            "--show-error",
            "--max-time",
            str(int(timeout)),
            url,
        ]
        if payload is not None:
            body_path = f"{workspace}/body.json"
            with open(body_path, "w", encoding="utf-8") as handle:
                json.dump(payload, handle)
            command[1:1] = [
                "--request",
                "POST",
                "--header",
                "Content-Type: application/json",
            ]
            command.append(f"--data-binary=@{body_path}")
        completed = subprocess.run(
            command, capture_output=True, text=True, timeout=timeout, check=False
        )

    if completed.returncode != 0:
        raise ModelUnavailable(
            f"curl failed with code {completed.returncode}: {completed.stderr.strip()}"
        )
    try:
        return json.loads(completed.stdout)
    except json.JSONDecodeError as exc:
        raise ModelUnavailable(
            f"model server returned non-JSON: {completed.stdout[:200]}"
        ) from exc


def _request(url: str, payload: dict | None, timeout: float, transport: str) -> dict:
    """Send one request with the transport the caller asked for, or whichever works."""
    use_python = transport == "python" or (
        transport == "auto" and python_http_available()
    )
    try:
        if use_python:
            return _http_via_python(url, payload, timeout)
        return _http_via_curl(url, payload, timeout)
    except ModelUnavailable:
        raise
    except Exception as exc:
        raise ModelUnavailable(f"Request to {url} failed: {exc}") from exc


def native_base(base_url: str) -> str:
    """Turn the OpenAI-style base URL into the native Ollama root."""
    return base_url.removesuffix("/v1").removesuffix("/")


def list_models(
    base_url: str, timeout: float = 10.0, transport: str = "auto"
) -> list[str]:
    """Names of the models the local server has pulled."""
    payload = _request(f"{native_base(base_url)}/api/tags", None, timeout, transport)
    return [entry["name"] for entry in payload.get("models", [])]


def ask(
    question: str,
    evidence: str,
    base_url: str,
    model: str,
    num_ctx: int = 4096,
    temperature: float = 0.0,
    timeout: float = 300.0,
    transport: str = "auto",
) -> Answer:
    """Send one grounded question to the model and time the answer."""
    payload = chat_payload(question, evidence, model, num_ctx, temperature)
    started = time.perf_counter()
    response = _request(
        f"{native_base(base_url)}/api/chat", payload, timeout, transport
    )
    elapsed = time.perf_counter() - started
    message = response.get("message") or {}
    raw = (message.get("content") or "").strip()
    return Answer(
        text=extract_final(raw),
        seconds=elapsed,
        prompt_tokens=response.get("prompt_eval_count"),
        completion_tokens=response.get("eval_count"),
        raw_text=raw,
    )
