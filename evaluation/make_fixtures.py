"""Generate the two fixture documents the corpus is missing.

Both are derived from documents already in evaluation/documents/, so they add no new
licensing question. They exist because docs/POC_PLAN.md asks for cases the originals cannot
provide:

1. A **rasterised chart**. Every chart in the pack is a vector graphic whose data labels are
   selectable text, so the text path reads them and nothing tests the vision route. This
   fixture renders NVIDIA's GAAP Results panel to pixels, so the numbers exist only as
   image.
2. A **degraded scan**. The Cambodia statements are clean straight scans. This fixture
   rotates, downscales and JPEG-compresses page 21 until it looks like a photographed
   page, which is the case Tesseract is expected to fail.

Run it once; the output PDFs are git-ignored like every other document.

    cd backend
    uv run --with pymupdf --with pillow python ../evaluation/make_fixtures.py
"""

# /// script
# requires-python = ">=3.12"
# dependencies = ["pymupdf", "pillow"]
# ///

from __future__ import annotations

import io
from pathlib import Path

import pymupdf
from PIL import Image

DOCUMENTS = Path(__file__).resolve().parent / "documents"

# Fractions of NVIDIA page 13 that hold the three "GAAP Results" bar charts.
CHART_CLIP = (0.02, 0.73, 0.30, 0.98)


def _page_image(page: pymupdf.Page, clip: pymupdf.Rect | None, dpi: int) -> Image.Image:
    pixmap = page.get_pixmap(dpi=dpi, clip=clip)
    return Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)


def _save_single_page_image(image: Image.Image, out_path: Path, jpeg_quality: int = 90) -> None:
    """Wrap one raster image in a one-page PDF with no text layer."""
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=jpeg_quality)
    width = image.width * 72 / 150
    height = image.height * 72 / 150
    document = pymupdf.open()
    page = document.new_page(width=width, height=height)
    page.insert_image(pymupdf.Rect(0, 0, width, height), stream=buffer.getvalue())
    document.save(out_path)
    document.close()


def make_raster_chart() -> Path:
    """NVIDIA's GAAP Results charts, rendered to pixels with no text layer."""
    source = pymupdf.open(DOCUMENTS / "2024-Nvidia_Annual_Report.pdf")
    page = source[12]  # page 13, 1-based
    rect = page.rect
    left, top, right, bottom = CHART_CLIP
    clip = pymupdf.Rect(
        rect.x0 + left * rect.width,
        rect.y0 + top * rect.height,
        rect.x0 + right * rect.width,
        rect.y0 + bottom * rect.height,
    )
    image = _page_image(page, clip, dpi=200)
    out_path = DOCUMENTS / "poc-nvidia-raster-chart.pdf"
    _save_single_page_image(image, out_path, jpeg_quality=95)
    source.close()
    return out_path


def make_degraded_scan() -> Path:
    """Cambodia statement III, rotated, downscaled and crushed to look photographed."""
    source = pymupdf.open(DOCUMENTS / "FS_2024.pdf")
    page = source[20]  # page 21, 1-based
    image = _page_image(page, None, dpi=150)

    image = image.rotate(3.0, resample=Image.BICUBIC, expand=True, fillcolor="white")
    # Downscale then let the JPEG step destroy the thin rules, as a phone photo would.
    small = (int(image.width * 0.45), int(image.height * 0.45))
    image = image.resize(small, Image.BILINEAR)

    out_path = DOCUMENTS / "poc-cambodia-degraded-scan.pdf"
    _save_single_page_image(image, out_path, jpeg_quality=25)
    source.close()
    return out_path


def main() -> int:
    for builder in (make_raster_chart, make_degraded_scan):
        path = builder()
        size_kb = path.stat().st_size // 1024
        pages = pymupdf.open(path).page_count
        print(f"{path.name}: {pages} page(s), {size_kb} KB, no text layer")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
