"""Turn PDF pages into the text that gets sent to the answer model.

Three parsing routes are supported, matching the PoC question in docs/POC_PLAN.md:
``text`` is plain PyMuPDF text extraction, ``text+tables`` adds the ruled tables as
markdown, and ``ocr`` replaces the text layer with Tesseract for pages that have no text
layer at all (scans).

Tesseract is an optional dependency because it needs the Windows/Linux binary installed
as well as the ``pytesseract`` package. When it is missing, a scanned page is reported as
``no_text`` instead of crashing the run.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import tempfile
import time
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import Path

import pymupdf


@dataclass
class PageResult:
    """What one page yielded, and how long it took."""

    page: int
    method: str
    text: str
    seconds: float
    table_count: int = 0

    @property
    def chars(self) -> int:
        return len(self.text.strip())


@dataclass
class Context:
    """The concatenated evidence for one question, plus the per-page detail."""

    text: str
    route: str
    seconds: float
    pages: list[PageResult] = field(default_factory=list)

    @property
    def chars(self) -> int:
        return len(self.text.strip())

    @property
    def used_ocr(self) -> bool:
        return any(page.method == "ocr" for page in self.pages)

    @property
    def empty_pages(self) -> list[int]:
        return [page.page for page in self.pages if page.chars == 0]


def load_manifest(path: Path) -> dict[str, dict]:
    """Return manifest documents keyed by their ``id``."""
    manifest = json.loads(path.read_text(encoding="utf-8"))
    return {document["id"]: document for document in manifest["documents"]}


def document_path(manifest_entry: dict) -> Path:
    """Resolve the PDF path of a manifest entry from the repository root."""
    pdf_path = Path(manifest_entry["file"])
    if not pdf_path.is_absolute():
        pdf_path = Path(__file__).resolve().parents[1] / pdf_path
    if not pdf_path.exists():
        raise FileNotFoundError(
            f"{pdf_path} is missing. The PDFs are git-ignored; copy them into "
            f"evaluation/documents/ as described in evaluation/README.md."
        )
    return pdf_path


def open_document(manifest_entry: dict) -> pymupdf.Document:
    """Open the PDF named by a manifest entry."""
    return pymupdf.open(document_path(manifest_entry))


_TESSERACT_FALLBACKS = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
    "/usr/bin/tesseract",
    "/usr/local/bin/tesseract",
)


def tesseract_command() -> str | None:
    """Path to the tesseract binary, checking PATH first and the usual installs second.

    The Windows installer does not add itself to an already-open terminal's PATH, so the
    fallback list keeps the OCR route usable without asking anyone to restart their shell.
    """
    found = shutil.which("tesseract")
    if found:
        return found
    for candidate in _TESSERACT_FALLBACKS:
        if Path(candidate).exists():
            return candidate
    return None


def tesseract_available() -> bool:
    """True when a tesseract binary can be found and answers ``--version``."""
    command = tesseract_command()
    if command is None:
        return False
    try:
        completed = subprocess.run(
            [command, "--version"],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
    except (subprocess.SubprocessError, OSError):
        return False
    return completed.returncode == 0


def tables_available() -> tuple[bool, str]:
    """Whether PyMuPDF's table finder can run here, and why not when it cannot.

    ``page.find_tables()`` loads a helper that imports ``_socket``. On a machine where an
    Application Control policy blocks that DLL, the finder fails silently and reports zero
    tables, which would look like a parser result instead of a broken environment.
    """
    try:
        import _socket  # noqa: F401
    except ImportError as exc:
        return False, (
            f"table extraction unavailable: PyMuPDF's table finder needs _socket, which "
            f"this machine blocks ({exc}). Route downgraded to plain text."
        )
    return True, ""


def docling_available() -> tuple[bool, str]:
    """Whether Docling can be imported here, and why not when it cannot.

    Checked separately from ``tables_available`` because Docling has its own, larger import
    chain: it pulls in torch and the HTTP stack, so it can be blocked on a machine where
    PyMuPDF's table finder works.
    """
    try:
        import docling.document_converter  # noqa: F401
    except Exception as exc:  # noqa: BLE001 - any import failure means "not usable here"
        return False, f"Docling is not usable here: {exc}"
    return True, ""


def _docling_pages(document: object) -> dict[int, str]:
    """Group a Docling document's items into markdown keyed by 1-based PDF page number.

    Docling reports ``page_no`` zero-based in item provenance, so one is added here. Items
    with no provenance are skipped rather than guessed at.
    """
    pages: dict[int, list[str]] = {}
    for item, _level in document.iterate_items():  # type: ignore[attr-defined]
        provenance = getattr(item, "prov", None) or []
        page_no = getattr(provenance[0], "page_no", None) if provenance else None
        if page_no is None:
            continue
        text = ""
        export = getattr(item, "export_to_markdown", None)
        if callable(export):
            try:
                text = export(document)
            except TypeError:
                text = export()
        if not text.strip():
            text = getattr(item, "text", "") or ""
        if text.strip():
            pages.setdefault(int(page_no) + 1, []).append(text.strip())
    return {page: "\n\n".join(chunks) for page, chunks in pages.items()}


def docling_pages(
    pdf_path: Path, cache_dir: Path, only_pages: set[int] | None = None
) -> dict[int, str]:
    """Run Docling TableFormer on a PDF and return markdown per page, cached by content hash.

    Docling takes minutes on a long filing, so the result is cached under
    ``poc-visual/cache/docling/<sha256>.json``. Delete that file to force a re-parse.

    ``only_pages`` limits the parse to the given 1-based page numbers. The image fallback
    renders only those pages, which matters because a 60-page 10-K costs minutes per parse.

    When the native PDF backend cannot load (``docling-parse`` is a compiled extension that
    Application Control can block), the pages are rendered to images with PyMuPDF and fed to
    Docling's image backend instead. TableFormer still predicts table structure from the page
    image, which is what it does regardless of backend; the difference is that the text comes
    from Docling's own OCR rather than the PDF text layer.
    """
    import hashlib
    import json

    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import PdfPipelineOptions, TableFormerMode
    from docling.document_converter import DocumentConverter, PdfFormatOption

    digest = hashlib.sha256(pdf_path.read_bytes()).hexdigest()
    if only_pages:
        page_key = ",".join(str(page) for page in sorted(only_pages))
        digest = hashlib.sha256(f"{digest}:{page_key}".encode()).hexdigest()
    cache_path = cache_dir / "docling" / f"{digest}.json"
    if cache_path.exists():
        payload = json.loads(cache_path.read_text(encoding="utf-8"))
        return {int(page): text for page, text in payload.items()}

    pipeline = PdfPipelineOptions()
    pipeline.do_table_structure = True
    pipeline.table_structure_options.mode = TableFormerMode.ACCURATE
    converter = DocumentConverter(
        format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=pipeline)}
    )
    try:
        result = converter.convert(str(pdf_path))
        pages = _docling_pages(result.document)
        if only_pages:
            pages = {page: text for page, text in pages.items() if page in only_pages}
        if not pages:
            # Some builds do not expose provenance on every item; fall back to whole-document
            # markdown attached to page 1 so the run still produces evidence.
            pages = {1: result.document.export_to_markdown()}
    except Exception as exc:  # only the PDF backend failure is recoverable
        message = str(exc)
        if "docling-parse" not in message and "pdf_parsers" not in message:
            raise
        print(
            "Docling PDF backend unavailable (blocked compiled parser); "
            "falling back to rendered page images."
            + (f" Pages: {sorted(only_pages)}" if only_pages else ""),
            flush=True,
        )
        pages = _docling_pages_via_images(pdf_path, only_pages=only_pages)

    cache_path.parent.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(
        json.dumps(
            {str(page): text for page, text in pages.items()}, ensure_ascii=False
        ),
        encoding="utf-8",
    )
    return pages


def _docling_pages_via_images(
    pdf_path: Path, dpi: int = 200, only_pages: set[int] | None = None
) -> dict[int, str]:
    """Render PDF pages to PNG and run Docling's image backend over them.

    Used only when the native PDF backend cannot load. Returns markdown keyed by 1-based page
    number so the caller can treat it exactly like a normal Docling parse.
    """
    import tempfile

    from docling.datamodel.base_models import InputFormat
    from docling.document_converter import DocumentConverter

    converter = DocumentConverter(allowed_formats=[InputFormat.IMAGE])
    pages: dict[int, str] = {}
    document = pymupdf.open(pdf_path)
    try:
        with tempfile.TemporaryDirectory() as workdir:
            for index in range(document.page_count):
                page_no = index + 1
                if only_pages and page_no not in only_pages:
                    continue
                image_path = Path(workdir) / f"page-{page_no}.png"
                document[index].get_pixmap(dpi=dpi).save(image_path)
                result = converter.convert(str(image_path))
                pages[page_no] = result.document.export_to_markdown()
    finally:
        document.close()
    return pages


def page_text(page: pymupdf.Page) -> str:
    """Plain selectable text for one page."""
    return page.get_text("text") or ""


def page_tables_markdown(page: pymupdf.Page) -> tuple[str, int]:
    """Ruled tables on the page rendered as markdown, plus how many were found."""
    finder = page.find_tables()
    tables = list(getattr(finder, "tables", []))
    chunks: list[str] = []
    for index, table in enumerate(tables, start=1):
        try:
            markdown = table.to_markdown()
        except Exception:  # noqa: BLE001 - malformed tables should not stop a run
            # A table that cannot be rendered is skipped, but counted, so the run continues.
            markdown = ""
        if markdown.strip():
            chunks.append(f"[table {index}]\n{markdown}")
    return "\n\n".join(chunks), len(tables)


def page_ocr(
    document: pymupdf.Document, page_number: int, lang: str, dpi: int = 200
) -> str:
    """Render the page and read it with the tesseract binary.

    The binary is called directly instead of through pytesseract: pytesseract imports pandas
    eagerly, and pandas needs ``_ctypes``, which one team machine's Application Control
    policy blocks. One subprocess call is also easier to explain in a defence.
    """
    command = tesseract_command()
    if command is None:
        raise RuntimeError("tesseract binary not found; see tesseract_command()")
    page = document[page_number - 1]
    pixmap = page.get_pixmap(dpi=dpi)
    with tempfile.TemporaryDirectory() as workspace:
        image_path = Path(workspace) / f"page-{page_number}.png"
        pixmap.save(image_path)
        completed = subprocess.run(
            [command, str(image_path), "stdout", "-l", lang, "--psm", "3"],
            capture_output=True,
            text=True,
            timeout=300,
            check=False,
        )
    if completed.returncode != 0:
        raise RuntimeError(
            f"tesseract failed on page {page_number}: {completed.stderr.strip()}"
        )
    return completed.stdout


def build_context(
    document: pymupdf.Document,
    pages: Iterable[int],
    route: str = "text+tables",
    ocr_lang: str = "eng",
    ocr_dpi: int = 200,
    docling_text: dict[int, str] | None = None,
) -> Context:
    """Build the evidence text for ``pages`` using the requested route.

    ``docling_text`` is required when ``route`` is ``docling``: it comes from
    ``docling_pages`` and maps 1-based page numbers to markdown.
    """
    started = time.perf_counter()
    results: list[PageResult] = []
    blocks: list[str] = []

    for page_number in pages:
        page_started = time.perf_counter()
        page = document[page_number - 1]
        text = page_text(page)
        method = "text"
        table_markdown, table_count = ("", 0)

        if route == "docling":
            # Docling already rendered the tables as markdown, so no separate table pass.
            text = (docling_text or {}).get(page_number, "")
            method = "docling" if text.strip() else "no_text"
        elif route in {"text+tables", "tables"}:
            table_markdown, table_count = page_tables_markdown(page)
            method = "text+tables" if table_count else "text"

        if not text.strip() and route not in {"text", "docling"}:
            if tesseract_available():
                text = page_ocr(document, page_number, ocr_lang, ocr_dpi)
                method = "ocr"
            else:
                method = "no_text"

        # An empty page contributes nothing to the evidence. It is still recorded in
        # ``pages`` so the run can report which pages the route could not read, and so a
        # fully scanned document shows up as an empty context instead of free characters
        # from a page header.
        body_parts = [part for part in (text.strip(), table_markdown) if part]
        if body_parts:
            blocks.append(f"--- page {page_number} ---\n" + "\n\n".join(body_parts))
        results.append(
            PageResult(
                page=page_number,
                method=method,
                text=text,
                seconds=time.perf_counter() - page_started,
                table_count=table_count,
            )
        )

    return Context(
        text="\n\n".join(blocks),
        route=route,
        seconds=time.perf_counter() - started,
        pages=results,
    )
