"""Score one model answer against a gold row from evaluation/questions.json.

Scoring is deliberately conservative. For a numeric question it looks for the expected
value anywhere in the answer, allowing the unit the model chose ("$642.6 billion" and
"$642,637 million" both match a gold value of 642637 expressed in USD millions). Prose
answers come back as ``needs_manual_review`` because docs/PLAN.md section 1 scores answer
correctness by hand.

This module has no third-party imports so it can be unit tested without a model, a GPU,
or a PDF.
"""

from __future__ import annotations

import re
from typing import Any

# A number, optionally negative-in-parentheses or dollar-prefixed: (1,240) $642,637 6.1 %
_NUMBER = re.compile(r"\(?\$?\s?-?\d[\d,]*(?:\.\d+)?\)?")

# Words that scale the number in front of them. Single letters are left out on purpose:
# "m" and "b" collide with years, ticker codes and page references.
_SCALE_WORDS = {
    "thousand": 1e3,
    "thousands": 1e3,
    "million": 1e6,
    "millions": 1e6,
    "mn": 1e6,
    "billion": 1e9,
    "billions": 1e9,
    "bn": 1e9,
    "trillion": 1e12,
}

# Phrases that mean the model declined to answer, which is the correct behaviour for a trap.
_NOT_COVERED_MARKERS = (
    "not_covered",
    "not covered",
    "no information",
    "not stated",
    "not disclosed",
    "does not contain",
    "doesn't contain",
    "cannot be determined",
    "cannot be answered",
    "not available in",
    "is silent",
    "no mention",
)


def base_multiplier(unit: str | None) -> float:
    """Return the multiplier implied by a gold ``unit`` string, e.g. 1e6 for USD millions."""
    if not unit:
        return 1.0
    lowered = unit.lower()
    if "billion" in lowered:
        return 1e9
    if "million" in lowered:
        return 1e6
    if "thousand" in lowered:
        return 1e3
    return 1.0


def _scale_after(text: str, end: int) -> float:
    """Find the scale word just after a number, e.g. the 'million' in '642,637 million'."""
    tail = text[end : end + 22].lower()
    best: tuple[int, float] | None = None
    for word, factor in _SCALE_WORDS.items():
        position = tail.find(word)
        if position == -1:
            continue
        if position > 0 and tail[position - 1].isalpha():
            continue
        if best is None or position < best[0]:
            best = (position, factor)
    return best[1] if best else 1.0


def parse_numbers(text: str) -> list[tuple[float, float]]:
    """Return ``(value, scale)`` pairs found in ``text``.

    ``(1,240)`` becomes ``(-1240.0, 1.0)`` and ``$642.6 billion`` becomes
    ``(642.6, 1e9)``.
    """
    found: list[tuple[float, float]] = []
    for match in _NUMBER.finditer(text):
        raw = match.group().strip()
        parenthesised = raw.startswith("(") and raw.endswith(")")
        cleaned = (
            raw.replace("$", "")
            .replace(",", "")
            .replace("(", "")
            .replace(")", "")
            .strip()
        )
        try:
            value = float(cleaned)
        except ValueError:
            continue
        if parenthesised:
            value = -value
        found.append((value, _scale_after(text, match.end())))
    return found


def matches_number(
    answer: str, expected: float, unit: str | None, rel_tol: float = 0.01
) -> bool:
    """True when ``answer`` contains ``expected`` within ``rel_tol`` of its own value.

    A number with no scale word is read in the gold unit, so an answer of "642,637" is
    accepted for a gold value of 642637 in USD millions.
    """
    base = base_multiplier(unit)
    target = expected * base
    for value, scale in parse_numbers(answer):
        candidate = value * (scale if scale != 1.0 else base)
        if target == 0:
            if abs(candidate) <= rel_tol:
                return True
            continue
        if abs(candidate - target) / abs(target) <= rel_tol:
            return True
    return False


def is_not_covered(answer: str) -> bool:
    """True when the answer is a refusal, which is what a trap question must produce."""
    lowered = answer.lower()
    return any(marker in lowered for marker in _NOT_COVERED_MARKERS)


def score_row(row: dict[str, Any], answer: str, rel_tol: float = 0.01) -> str:
    """Return a verdict for one question row.

    Verdicts: ``correct``, ``incorrect``, ``incorrect_not_covered`` (refused an answerable
    question), ``needs_manual_review`` (prose answer), ``not_covered_ok`` (correctly
    refused a trap) and ``not_covered_fail`` (answered a trap).
    """
    if not row.get("answerable", True):
        return "not_covered_ok" if is_not_covered(answer) else "not_covered_fail"
    if is_not_covered(answer):
        return "incorrect_not_covered"
    expected = row.get("expected_value")
    if expected is None:
        return "needs_manual_review"
    if matches_number(answer, float(expected), row.get("unit"), rel_tol):
        return "correct"
    return "incorrect"


PASSING_VERDICTS = frozenset({"correct", "not_covered_ok"})

# Tokens that count as stating a unit. Kept generic on purpose: an answer that says
# "billion" for a gold value in millions has still stated a unit, and the numeric check in
# matches_number already proved the value converts correctly.
_UNIT_WORDS = (
    "%",
    "percent",
    "per cent",
    "points",
    "basis points",
    "bps",
    "million",
    "millions",
    "billion",
    "billions",
    "thousand",
    "thousands",
    "riel",
    "riels",
    "dollar",
    "dollars",
    "usd",
    "per share",
    "unit",
    "units",
    "store",
    "stores",
    "club",
    "clubs",
)

_YEARS = re.compile(r"(?:19|20)\d{2}")


def mentions_unit(answer: str, unit: str | None) -> bool:
    """True when the answer states a unit, which PLAN.md requires for numerical accuracy."""
    if unit is None:
        return True
    lowered = answer.lower()
    return any(word in lowered for word in _UNIT_WORDS)


def mentions_period(answer: str, reporting_period: str | None) -> bool:
    """True when the answer states the reporting period the gold row cites."""
    if not reporting_period:
        return True
    years = set(_YEARS.findall(reporting_period))
    if not years:
        return True
    lowered = answer.lower()
    if years & set(_YEARS.findall(answer)):
        return True
    return "fiscal" in lowered or "year ended" in lowered


def looks_scrambled(
    text: str, min_alnum_ratio: float = 0.5, min_chars: int = 80
) -> bool:
    """True when OCR output is too short or too low in real characters to be table text."""
    stripped = "".join(text.split())
    if len(stripped) < min_chars:
        return True
    alphanumeric = sum(character.isalnum() for character in stripped)
    return alphanumeric / len(stripped) < min_alnum_ratio


def numbers_not_in_context(answer: str, context: str) -> list[str]:
    """Value-sized numbers in the answer that do not appear anywhere in the evidence.

    Only numbers of three digits or more are checked, so years, page references and model
    names do not produce false accusations of hallucination.
    """
    normalised_context = context.replace(",", "").replace(" ", "")
    missing: list[str] = []
    for token in _NUMBER.findall(answer):
        cleaned = (
            token.replace("$", "")
            .replace(",", "")
            .replace("(", "")
            .replace(")", "")
            .strip()
        )
        integer_part = cleaned.split(".")[0].lstrip("-")
        if len(integer_part) < 3:
            continue
        if cleaned.replace(".", "").replace("-", "") in normalised_context:
            continue
        if integer_part in normalised_context:
            continue
        missing.append(cleaned)
    return missing


def classify_failure(
    row: dict[str, Any],
    answer: str,
    verdict: str,
    *,
    context_text: str = "",
    used_ocr: bool = False,
    empty_context: bool = False,
    rel_tol: float = 0.01,
) -> str:
    """Name the failure mode for one answer, or return an empty string when it passed.

    The four modes the subtask asks for are ``missing_header``, ``clipped_negative``,
    ``scrambled_scan`` and ``unread_chart``. The rest are extra modes the corpus turned out
    to need.
    """
    if verdict == "needs_manual_review":
        return "needs_human_review"
    if verdict == "not_covered_ok":
        return ""
    if verdict == "not_covered_fail":
        return "answered_out_of_scope"
    if verdict == "incorrect_not_covered":
        return "refused_answerable"

    expected = row.get("expected_value")
    if (
        expected is not None
        and float(expected) < 0
        and matches_number(answer, abs(float(expected)), row.get("unit"), rel_tol)
        and not matches_number(answer, float(expected), row.get("unit"), rel_tol)
    ):
        return "clipped_negative"

    if verdict == "correct":
        if expected is not None:
            if not mentions_unit(answer, row.get("unit")):
                return "missing_header"
            if not mentions_period(answer, row.get("reporting_period")):
                return "missing_period"
        return ""

    if empty_context:
        if row.get("visual") or row.get("category") == "visual_only_charts":
            return "unread_chart"
        return "no_evidence_extracted"
    if used_ocr and looks_scrambled(context_text):
        return "scrambled_scan"
    if numbers_not_in_context(answer, context_text):
        return "hallucinated_number"
    if used_ocr:
        return "ocr_misread"
    return "wrong_value"


FAILURE_MODES = (
    "missing_header",
    "missing_period",
    "clipped_negative",
    "scrambled_scan",
    "unread_chart",
    "no_evidence_extracted",
    "ocr_misread",
    "hallucinated_number",
    "wrong_value",
    "refused_answerable",
    "answered_out_of_scope",
    "needs_human_review",
)
