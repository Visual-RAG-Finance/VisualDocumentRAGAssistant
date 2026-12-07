# /// script
# requires-python = ">=3.12"
# dependencies = ["pymupdf"]
# ///
"""Read-only PDF inspection helper for building the evaluation set.

Run it with uv so the PyMuPDF dependency stays out of the project lockfile:

    uv run evaluation/inspect_pdf.py map   <pdf> [--limit 12]
    uv run evaluation/inspect_pdf.py page  <pdf> 54,55,56
    uv run evaluation/inspect_pdf.py scan  <pdf>
    uv run evaluation/inspect_pdf.py find  <pdf> "operating income"

`map` lists pages that look like financial statements or MD&A so you can find the
statement pages quickly. `page` prints the text of the pages you name, which is how
expected answers and page numbers in questions.json are verified. `scan` flags pages
that are mostly image or have no selectable text, i.e. candidates for the
scanned / chart-only categories. `find` searches all pages for a phrase and prints the
page numbers that match.

PyMuPDF is already the parser chosen in docs/TECH_STACK.md; this script only reads.
"""

import argparse
import re
import sys

import pymupdf

# Headings that indicate a page worth reading for ground truth.
STATEMENT_PATTERNS = [
    r"consolidated statements? of income",
    r"consolidated balance sheets?",
    r"consolidated statements? of cash flows?",
    r"consolidated statements? of shareholders",
    r"consolidated statements? of comprehensive income",
    r"management.s discussion",
    r"results of operations",
    r"net sales",
    r"operating income",
    r"diluted",
]


def first_line(text: str) -> str:
    return next((line.strip() for line in text.splitlines() if line.strip()), "")


def cmd_map(doc: pymupdf.Document, limit: int) -> None:
    print("page  hits  first-line")
    shown = 0
    for number, page in enumerate(doc, start=1):
        text = (page.get_text("text") or "").lower()
        hits = sum(1 for pattern in STATEMENT_PATTERNS if re.search(pattern, text))
        if hits >= 3:
            print(f"{number:4d} {hits:5d}  {first_line(text)[:70]}")
            shown += 1
            if shown >= limit:
                break


def cmd_page(doc: pymupdf.Document, pages: str) -> None:
    for number in (int(part) for part in pages.split(",")):
        if not 1 <= number <= doc.page_count:
            print(f"page {number} out of range (1-{doc.page_count})", file=sys.stderr)
            continue
        print(f"\n########## PAGE {number} ##########")
        print(doc[number - 1].get_text("text"))


def cmd_scan(doc: pymupdf.Document) -> None:
    print("page  chars  images  drawings  first-line")
    for number, page in enumerate(doc, start=1):
        text = page.get_text("text") or ""
        chars = len(text.strip())
        if chars < 200 or (page.get_images(full=True) and chars < 2600):
            print(
                f"{number:4d} {chars:6d} {len(page.get_images(full=True)):7d}"
                f" {len(page.get_drawings()):9d}  {first_line(text)[:50]}"
            )


def cmd_find(doc: pymupdf.Document, phrase: str) -> None:
    needle = phrase.lower()
    hits = 0
    for number, page in enumerate(doc, start=1):
        if needle in (page.get_text("text") or "").lower():
            print(f"page {number}: {first_line(page.get_text('text'))[:60]}")
            hits += 1
    print(f"\n{hits} page(s) contain {phrase!r}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["map", "page", "scan", "find"])
    parser.add_argument("pdf")
    parser.add_argument("argument", nargs="?", default="")
    parser.add_argument("--limit", type=int, default=20)
    args = parser.parse_args()

    doc = pymupdf.open(args.pdf)
    print(f"# {args.pdf}: {doc.page_count} pages\n")

    if args.command == "map":
        cmd_map(doc, args.limit)
    elif args.command == "page":
        if not args.argument:
            parser.error("page needs a page list, e.g. 54,55,56")
        cmd_page(doc, args.argument)
    elif args.command == "scan":
        cmd_scan(doc)
    else:
        if not args.argument:
            parser.error("find needs a phrase to search for")
        cmd_find(doc, args.argument)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
