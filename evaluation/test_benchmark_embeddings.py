import json
import tempfile
import unittest
from pathlib import Path

from benchmark_embeddings import (
    chunk_pages,
    evaluate_queries,
    load_questions,
    peak_process_rss_bytes,
    score,
    summarize,
    timings_ms,
    validate_labels,
)


class EmbeddingBenchmarkTest(unittest.TestCase):
    def setUp(self) -> None:
        self.chunks = chunk_pages(
            [("a.pdf", 2, "revenue in scope 400"), ("b.pdf", 2, "revenue elsewhere")], 2
        )
        self.question = {
            "id": "q1",
            "question": "What is in scope?",
            "document": "a.pdf",
            "pages": [2],
            "chunk_ids": ["a.pdf#p2:2"],
        }

    def test_page_and_chunk_metrics_can_disagree(self) -> None:
        validate_labels([self.question], self.chunks)
        result = score(self.question, [self.chunks[0], self.chunks[2]])
        self.assertTrue(result["page_hit"])
        self.assertFalse(result["chunk_hit"])
        self.assertFalse(score(self.question, [self.chunks[2]])["page_hit"])

    def test_invalid_gold_chunk_is_rejected(self) -> None:
        with self.assertRaisesRegex(ValueError, "absent from the labeled pages"):
            validate_labels([{**self.question, "chunk_ids": ["b.pdf#p2:1"]}], self.chunks)

    def test_reports_exclude_warmup_and_unlabeled_chunks(self) -> None:
        unlabeled = {**self.question, "id": "q2", "chunk_ids": []}
        calls = []

        def retrieve(question: str) -> list[int]:
            calls.append(question)
            return [1]

        rows, latency = evaluate_queries([self.question, unlabeled], self.chunks, retrieve, 3)
        self.assertEqual(len(calls), 7)
        self.assertEqual(latency["samples"], 6)
        self.assertEqual(summarize(rows, "chunk_hit"), {"hits": 1, "questions": 1, "rate": 1.0})
        self.assertEqual(timings_ms(list(range(1, 21)))["p95"], 19)

    def test_placeholder_is_rejected_and_unanswerable_question_is_excluded(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "questions.json"
            path.write_text(json.dumps([{**self.question, "question": "Example: test"}]))
            with self.assertRaisesRegex(ValueError, "Replace the example question"):
                load_questions(path)
            path.write_text(json.dumps([self.question, {"id": "q2", "answerable": False}]))
            self.assertEqual(load_questions(path), ([self.question], 1))

    def test_process_memory_is_available(self) -> None:
        self.assertGreater(peak_process_rss_bytes(), 0)


if __name__ == "__main__":
    unittest.main()
