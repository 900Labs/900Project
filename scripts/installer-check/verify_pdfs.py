#!/usr/bin/env python3
"""Verify the four synthetic PDF exports from one installer check."""

import argparse
from dataclasses import dataclass
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

try:
    import numpy as np
    from PIL import Image
except ImportError:
    np = Image = None


PDF_NAMES = ("report.pdf", "pack.pdf", "long-report.pdf", "long-pack.pdf")
DPI = 120
MIN_GAP_PIXELS = 2
PAGE_MARGIN_POINTS = 32
PORTRAIT_SIZE = (1020, 1404)
SUBTITLES = {"pack": "Print-ready project PDF pack", "report": "Project report PDF"}
TASK_HEADING = re.compile(r"Task list(?: \(continued\))?[ \t]*(?:\n|$)")
FONT_FACES = {
    f"NotoSans{script}-{style}"
    for script in ("", "Arabic", "Devanagari")
    for style in ("Bold", "Regular")
}
PDF_METADATA_FIELDS = {"title", "author", "subject", "keywords", "creator", "producer"}
XMP_FIELDS = {
    "{adobe:ns:meta/}xmpmeta",
    "{http://www.w3.org/1999/02/22-rdf-syntax-ns#}RDF",
    "{http://www.w3.org/1999/02/22-rdf-syntax-ns#}Description",
    "{http://purl.org/dc/elements/1.1/}format",
    "{http://ns.adobe.com/xap/1.0/mm/}InstanceID",
    "{http://ns.adobe.com/xap/1.0/mm/}DocumentID",
    "{http://ns.adobe.com/xap/1.0/mm/}RenditionClass",
    "{http://ns.adobe.com/xap/1.0/t/pg/}NPages",
    "{http://ns.adobe.com/pdf/1.3/}PDFVersion",
}
PRIVATE_TEXT = re.compile(
    r"(?i)@[a-z]+\.|/Users/|/home/|/tmp/|(?<!\w)[A-Z]:[\\/]"
)
BAD_GLYPH = re.compile(r"[\ufffd\u25a1]")
COMMON_MARKERS = ("Återställning", "Vérifier le café", "اختبار المهمة", "कार्य की जाँच", "Revisión", "Kazi")
SHORT_MARKERS = ("Synthetic QA", "خطة المشروع", "परियोजना योजना", "2026-06-10", "2026-06-12")
LONG_MARKERS = ("A deliberately long synthetic portfolio", "QA-001 Short task", "2026-12-12")


class VerificationError(Exception):
    """A safe-to-print failure with no external command output or path details."""


@dataclass(frozen=True)
class PdfResult:
    page_count: int
    font_count: int
    task_pages: int
    task_rows: int


def is_link(info):
    # Windows junctions and other reparse points may report a directory or file mode.
    return stat.S_ISLNK(info.st_mode) or bool(
        getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    )


def verify_inventory(folder):
    try:
        info = folder.lstat()
        if not stat.S_ISDIR(info.st_mode) or is_link(info):
            raise VerificationError("proofs folder must be a real directory without links")
        actual = {entry.name for entry in folder.iterdir()}
    except OSError:
        raise VerificationError("could not read proofs folder") from None
    expected = set(PDF_NAMES)
    if actual != expected:
        missing = ", ".join(sorted(expected - actual)) or "none"
        raise VerificationError(
            f"PDF names do not match (missing: {missing}; unexpected: {len(actual - expected)})"
        )
    for name in PDF_NAMES:
        try:
            info = (folder / name).lstat()
        except OSError:
            raise VerificationError(f"{name}: cannot read PDF file information") from None
        if not stat.S_ISREG(info.st_mode) or is_link(info) or info.st_nlink != 1:
            raise VerificationError(f"{name}: expected a regular PDF file without links")
        if info.st_size <= 5000:
            raise VerificationError(f"{name}: PDF file is unexpectedly small")


def run_poppler(tool, *args, capture_text=True):
    try:
        process = subprocess.run(
            [tool, *args],
            stdout=subprocess.PIPE if capture_text else subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
            timeout=30,
            encoding="utf-8",
            env={**os.environ, "LC_ALL": "C"},
        )
        return process.stdout
    except (OSError, subprocess.SubprocessError, UnicodeError):
        raise VerificationError(f"{tool} could not inspect the PDF") from None


def check_metadata(pdf, mode):
    info = run_poppler("pdfinfo", "-enc", "UTF-8", str(pdf))
    fields = {
        key.strip().lower(): value.strip()
        for line in info.splitlines()
        if ":" in line
        for key, value in [line.split(":", 1)]
    }
    if PDF_METADATA_FIELDS.intersection(fields) or fields.get("custom metadata") != "no":
        raise VerificationError("PDF contains unexpected document metadata")
    if fields.get("encrypted") != "no" or fields.get("javascript") != "no":
        raise VerificationError("PDF encryption or JavaScript status is unexpected")
    page_count = fields.get("pages", "")
    if not page_count.isdecimal() or int(page_count) < (5 if mode == "pack" else 2):
        raise VerificationError("PDF has too few pages or could not be counted")

    xmp = run_poppler("pdfinfo", "-meta", str(pdf))
    if xmp.strip():
        try:
            root = ET.fromstring(xmp)
        except ET.ParseError:
            raise VerificationError("PDF contains malformed XMP metadata") from None
        if any(node.tag not in XMP_FIELDS for node in root.iter()) or PRIVATE_TEXT.search(xmp):
            raise VerificationError("PDF contains unexpected XMP metadata")
    return int(page_count)


def check_fonts(pdf, long):
    output = run_poppler("pdffonts", str(pdf))
    faces = set()
    for line in output.splitlines()[2:]:
        parts = line.split()
        match = re.fullmatch(r"[A-Z]{6}\+([A-Za-z-]+)", parts[0]) if parts else None
        # The final columns are emb, sub, uni, object number and generation.
        if len(parts) < 8 or not match or parts[-5:-2] != ["yes", "yes", "yes"]:
            raise VerificationError("PDF contains an unembedded font, a non-subset font or missing Unicode mappings")
        faces.add(match[1])
    allowed_sets = [FONT_FACES, FONT_FACES - {"NotoSansDevanagari-Bold"}] if long else [FONT_FACES]
    if faces not in allowed_sets:
        raise VerificationError("PDF does not contain the expected embedded font faces")
    return len(faces)


def extract_text(pdf, long):
    text = run_poppler("pdftotext", "-layout", "-eol", "unix", "-enc", "UTF-8", str(pdf), "-")
    if PRIVATE_TEXT.search(text):
        raise VerificationError("PDF contains an unexpected email address or filesystem path")
    if BAD_GLYPH.search(text):
        raise VerificationError("PDF contains replacement characters")
    folded = re.sub(r"\s+|[\u200e\u200f\u2066-\u2069]", "", text)
    markers = COMMON_MARKERS + (LONG_MARKERS if long else SHORT_MARKERS)
    if any(marker.replace(" ", "") not in folded for marker in markers):
        raise VerificationError("PDF is missing expected multilingual fixture text")
    return text


def pixel(points):
    return round(points * DPI / 72)


def bands(mask):
    hits = np.flatnonzero(mask)
    return [
        (int(group[0]), int(group[-1]))
        for group in np.split(hits, np.flatnonzero(np.diff(hits) > 1) + 1)
        if group.size
    ]


def red_channel(pdf, page):
    try:
        # A file keeps binary raster bytes out of Windows stdout text handling.
        with tempfile.TemporaryDirectory(prefix="installer-pdf-") as temporary:
            raster = Path(temporary) / "page"
            run_poppler(
                "pdftoppm", "-r", str(DPI), "-f", str(page), "-l", str(page),
                "-png", "-singlefile", str(pdf), str(raster), capture_text=False,
            )
            with Image.open(raster.with_suffix(".png")) as image:
                if image.size != PORTRAIT_SIZE:
                    raise VerificationError(f"page {page}: unexpected portrait page dimensions")
                return np.asarray(image.convert("RGB"))[:, :, 0]
    except (OSError, ValueError, Image.DecompressionBombError):
        raise VerificationError(f"page {page}: could not decode rendered image") from None


def check_cover(pdf, cover_text, mode):
    red = red_channel(pdf, 1)
    # Locate the bottom of the blue banner in the empty left margin.
    edges = np.flatnonzero(np.median(red[:, pixel(8):pixel(24)], axis=1) > 120)
    if not edges.size or not pixel(120) <= edges[0] <= pixel(175):
        raise VerificationError("cover banner could not be located")
    body = red[:edges[0], pixel(36):red.shape[1] - pixel(38)]
    ink = bands(body.max(axis=1) > 110)
    errors = []
    if SUBTITLES[mode] not in cover_text or not re.search(r"Generated .+\| Status ", cover_text):
        errors.append("cover subtitle or status text is missing")
    if len(ink) != 4:
        errors.append(f"cover has {len(ink)} ink bands rather than four separate lines")
    else:
        gaps = [right[0] - left[1] - 1 for left, right in zip(ink, ink[1:])]
        if min(gaps) < MIN_GAP_PIXELS:
            errors.append(f"cover text clearance is below {MIN_GAP_PIXELS}px")
    return errors


def check_task_page(pdf, page):
    red = red_channel(pdf, page)
    area = red[:, pixel(36):red.shape[1] - pixel(38)]
    # Horizontal row rules are pale gray lines spanning most of the table body.
    rule_hits = ((area > 208) & (area < 254)).mean(axis=1) > 0.80
    rule_hits[:pixel(114)] = False
    rules = bands(rule_hits)
    if len(rules) < 2:
        return [f"page {page}: could not locate a complete task row"], 0

    errors = []
    if rules[-1][1] > red.shape[0] - pixel(PAGE_MARGIN_POINTS) + 1:
        errors.append(f"page {page}: final task rule enters the bottom margin")
    for row, (top, bottom) in enumerate(zip(rules, rules[1:]), 1):
        above = bottom[0] - MIN_GAP_PIXELS
        below = bottom[1] + MIN_GAP_PIXELS + 1
        if np.any(area[above:below] < 175):
            errors.append(f"page {page}, row {row}: text touches/crosses task rule")
        # A visible rule without visible task-name ink is not a successful row.
        name = red[top[1] + 1:bottom[0], pixel(38):pixel(205)]
        if not np.any(name < 175):
            errors.append(f"page {page}, row {row}: no task-name ink inside the row")
    if np.any(area[rules[-1][1] + MIN_GAP_PIXELS + 1:] < 175):
        errors.append(f"page {page}: text extends below the final rule")
    return errors, len(rules) - 1


def verify_pdf(pdf):
    mode = pdf.stem.removeprefix("long-")
    long = pdf.name.startswith("long-")
    page_count = check_metadata(pdf, mode)
    font_count = check_fonts(pdf, long)
    text = extract_text(pdf, long)
    pages = text.removesuffix("\f").split("\f")
    if len(pages) != page_count:
        raise VerificationError("extracted page count does not match PDF metadata")
    errors = check_cover(pdf, pages[0], mode)
    table_counts = []
    task_numbers = []
    for page, page_text in enumerate(pages, 1):
        if not TASK_HEADING.match(page_text.lstrip()):
            continue
        if mode == "report":
            errors.append(f"page {page}: report unexpectedly contains a task table")
            continue
        table_errors, row_count = check_task_page(pdf, page)
        errors.extend(table_errors)
        table_counts.append(row_count)
        task_numbers.extend(int(number) for number in re.findall(r"\bQA-(\d{3})\b", page_text))

    task_rows = sum(table_counts)
    if mode == "pack":
        expected_rows = 72 if long else 1
        if task_rows != expected_rows:
            errors.append(f"task tables contain {task_rows} rows, expected {expected_rows}")
        if long and (len(table_counts) < 2 or task_numbers != list(range(1, expected_rows + 1))):
            errors.append("long task table must span pages and contain each numbered task in order")
    if errors:
        raise VerificationError("; ".join(errors))
    return PdfResult(page_count, font_count, len(table_counts), task_rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("proofs_folder", type=Path, help="directory containing only the four synthetic PDFs")
    proofs_folder = parser.parse_args().proofs_folder.absolute()

    try:
        verify_inventory(proofs_folder)
        missing_tools = [name for name in ("pdfinfo", "pdffonts", "pdftotext", "pdftoppm") if not shutil.which(name)]
        if missing_tools:
            raise VerificationError(f"missing Poppler tools: {', '.join(missing_tools)}")
        if np is None or Image is None:
            raise VerificationError("Python requires NumPy and Pillow")
    except VerificationError as error:
        print(f"PDF verification failed: {error}", file=sys.stderr)
        return 1

    failed = 0
    for name in PDF_NAMES:
        try:
            result = verify_pdf(proofs_folder / name)
        except VerificationError as error:
            print(f"FAIL {name}: {error}", file=sys.stderr)
            failed += 1
            continue
        print(
            f"PASS {name}: {result.page_count} pages, {result.font_count} embedded faces, "
            f"{result.task_rows} task rows across {result.task_pages} task pages"
        )
    if failed:
        print(f"PDF verification failed: {failed} of {len(PDF_NAMES)} PDFs did not pass", file=sys.stderr)
        return 1
    print(f"Verified {len(PDF_NAMES)} synthetic PDFs.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
