"""Tests for answer scoring. No model, no GPU, no PDF required."""

import score


def test_parse_numbers_reads_parenthetical_negatives():
    assert score.parse_numbers("(1,240)") == [(-1240.0, 1.0)]


def test_parse_numbers_attaches_the_scale_word():
    assert score.parse_numbers("$642,637 million") == [(642637.0, 1e6)]
    assert score.parse_numbers("$60.9 billion") == [(60.9, 1e9)]


def test_parse_numbers_leaves_plain_percentages_alone():
    assert score.parse_numbers("up 6.07%") == [(6.07, 1.0)]


def test_matches_number_accepts_a_change_of_unit():
    assert score.matches_number("$642.6 billion", 642637, "USD millions")
    assert score.matches_number("$642,637 million", 642637, "USD millions")


def test_matches_number_reads_a_bare_number_in_the_gold_unit():
    assert score.matches_number("642,637", 642637, "USD millions")


def test_matches_number_rejects_a_neighbouring_period_value():
    assert not score.matches_number("$605,881 million", 642637, "USD millions")


def test_matches_number_accepts_rounding_inside_tolerance():
    assert score.matches_number("6.07%", 6.1, "percent")
    assert not score.matches_number("6.7%", 6.1, "percent")


def test_is_not_covered_detects_the_marker_and_plain_refusals():
    assert score.is_not_covered("NOT_COVERED")
    assert score.is_not_covered("The document does not contain that figure.")
    assert not score.is_not_covered("Revenue was $60.9 billion.")


def test_score_row_marks_a_refusal_of_a_trap_as_correct():
    trap = {"answerable": False}
    assert score.score_row(trap, "NOT_COVERED") == "not_covered_ok"
    assert score.score_row(trap, "It was $1.2 billion.") == "not_covered_fail"


def test_score_row_flags_a_refusal_of_an_answerable_question():
    row = {"answerable": True, "expected_value": 1.91, "unit": "USD per share"}
    assert score.score_row(row, "NOT_COVERED") == "incorrect_not_covered"


def test_score_row_sends_prose_answers_to_manual_review():
    row = {"answerable": True, "expected_value": None, "unit": None}
    assert score.score_row(row, "Because of price management.") == "needs_manual_review"


def test_score_row_accepts_and_rejects_a_numeric_answer():
    row = {"answerable": True, "expected_value": 152495, "unit": "USD millions"}
    assert (
        score.score_row(row, "$642,637 minus $490,142 = $152,495 million") == "correct"
    )
    assert score.score_row(row, "$152,495 thousand") != "correct"


def test_failure_missing_header_when_the_unit_is_dropped():
    row = {
        "answerable": True,
        "expected_value": 642637,
        "unit": "USD millions",
        "reporting_period": "FY2024",
    }
    assert score.classify_failure(row, "642,637", "correct") == "missing_header"
    assert score.classify_failure(row, "$642,637 million in FY2024", "correct") == ""


def test_failure_missing_period_when_the_year_is_dropped():
    row = {
        "answerable": True,
        "expected_value": 1.91,
        "unit": "USD per share",
        "reporting_period": "FY2024",
    }
    assert score.classify_failure(row, "$1.91 per share", "correct") == "missing_period"
    assert score.classify_failure(row, "$1.91 per share in FY2024", "correct") == ""


def test_failure_clipped_negative_when_the_parentheses_are_lost():
    row = {
        "answerable": True,
        "expected_value": 23239643,
        "unit": "Riel millions",
        "reporting_period": "2024",
    }
    row["expected_value"] = -23239643
    verdict = score.score_row(row, "23,239,643 million Riels in 2024", 0.01)
    assert score.classify_failure(row, "23,239,643 million Riels in 2024", verdict) == (
        "clipped_negative"
    )


def test_failure_scrambled_scan_on_unreadable_ocr():
    row = {"answerable": True, "expected_value": 26112570, "unit": "Riel millions"}
    scrambled = "|;;~ ## %% |  [[ ]] ||| .,, .. ~ ^^ ~~  ~~~ ###  ||| ,,, %%% ...  ;;"
    assert (
        score.classify_failure(
            row,
            "2,611,257 million Riels",
            "incorrect",
            context_text=scrambled,
            used_ocr=True,
        )
        == "scrambled_scan"
    )


def test_failure_unread_chart_when_a_chart_page_yields_nothing():
    row = {"answerable": True, "expected_value": 60.9, "visual": True}
    assert (
        score.classify_failure(
            row, "NOT_COVERED", "incorrect_not_covered", empty_context=True
        )
        == "refused_answerable"
    )
    assert score.classify_failure(
        row, "It was 12.", "incorrect", empty_context=True
    ) == ("unread_chart")


def test_failure_no_evidence_for_a_text_page_that_extracted_nothing():
    row = {"answerable": True, "expected_value": 1, "unit": "units"}
    assert score.classify_failure(row, "unknown", "incorrect", empty_context=True) == (
        "no_evidence_extracted"
    )


def test_failure_hallucinated_number_when_the_value_is_not_in_the_evidence():
    row = {"answerable": True, "expected_value": 642637, "unit": "USD millions"}
    assert (
        score.classify_failure(
            row,
            "Total revenue was $712,000 million.",
            "incorrect",
            context_text="Net sales 642,637",
        )
        == "hallucinated_number"
    )


def test_failure_answered_out_of_scope_for_a_trap():
    row = {"answerable": False}
    assert score.classify_failure(row, "It was 1.2 billion.", "not_covered_fail") == (
        "answered_out_of_scope"
    )


def test_failure_needs_human_review_for_prose():
    row = {"answerable": True, "expected_value": None}
    assert score.classify_failure(
        row, "Because of pricing.", "needs_manual_review"
    ) == ("needs_human_review")
