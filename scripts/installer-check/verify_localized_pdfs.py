#!/usr/bin/env python3
"""Verify localized PDFs and WhatsApp text from the Rust synthetic report fixture."""

import argparse
from dataclasses import dataclass
from datetime import date, timedelta
import json
import math
from pathlib import Path
import re
import shutil
import stat
import sys
import tempfile
import unicodedata

from verify_pdfs import (
    BAD_GLYPH, DPI, Image, MIN_GAP_PIXELS, PAGE_MARGIN_POINTS, PORTRAIT_SIZE,
    PRIVATE_TEXT, VerificationError, bands, check_fonts, check_metadata, is_link,
    np, pixel, run_poppler,
)


PROJECT = "Site Readiness — Échéance à Noël · خُطَّة الإطلاق 123 · हिन्दी परीक्षण · Revisión · Mradi"
ASSIGNEE = "Field review coordination فريق المراجعة समीक्षा दल"
MILESTONE = "Pilot checkpoint · نقطة المراجعة · समीक्षा पड़ाव"
FIRST_TASK = "FX-00 · Prepare the materials and review the delivery record · العربية · हिन्दी"
THIRD_TASK = "FX-02 · Revisión del año y preparación del registro de entrega · العربية · हिन्दी"
TASK_COUNT = 35
DONE_COUNT = 7
IN_PROGRESS_COUNT = 7
OVERDUE_COUNT = 1
ARABIC_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")
DIRECTION = re.compile(r"[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]")
PDF_IGNORABLE = re.compile(r"[\s\u064b-\u065f\u0670()]")
TASK_ID = re.compile(r"\bFX-([0-9]{2})\b")
AMOUNT = r"[+\-−]?\d+(?:[.,٬٫\u00a0\u202f ]\d+)*"
# An Arabic conjunction or extracted label may be adjacent to an amount.
AMOUNT_START = r"(?<![\d.,٬٫+\-−])"
SHARE_MONEY = re.compile(rf"{AMOUNT_START}({AMOUNT}) ([A-Z]{{3}})\b")
PDF_MONEY = re.compile(rf"{AMOUNT_START}({AMOUNT})[ \t\u00a0\u202f]+USD\b")
RTL_PDF_MONEY = re.compile(rf"{PDF_MONEY.pattern}|\bUSD[ \t\u00a0\u202f]+({AMOUNT})(?![\d.,٬٫])")
ENGLISH_LABELS = ("Project report PDF", "Print-ready project PDF pack", "Report summary",
                  "Recent expenses", "Capacity basis", "Task list", "Task due", "Unassigned")
PLEDGES = {"ar": "التزامات المانحين", "hi": "दानदाताओं की प्रतिबद्ध राशि"}
LANDSCAPE_SIZE = tuple(math.ceil(points * DPI / 72) for points in (842, 595))
TOOLS = ("pdfinfo", "pdffonts", "pdftotext", "pdftoppm")
MODES = ("report", "pack")
TEXT_MODES = ("share", "empty-share")


@dataclass(frozen=True)
class PdfCopy:
    report_title: str
    pack_title: str
    summary: str
    table: str
    task_column: str
    board: str
    timeline: str
    continued: str
    calendar: str
    in_progress: str
    overdue: str


@dataclass(frozen=True)
class ShareCopy:
    title: str
    status: str
    progress: str
    duration: str
    budget: str
    variance: str
    actual_mix: str
    utilization: str
    upcoming: str
    empty: str
    event_labels: tuple[str, str, str]
    budget_amounts: tuple[str, str, str]
    variance_amounts: tuple[str, str]
    actual_amounts: tuple[str, str]


PDF_COPY = {
    "en": PdfCopy("Project report PDF", "Print-ready project PDF pack", "Report summary", "Task list",
                  "Task", "Board view", "Timeline", "continued", "Calendar events", "In progress", "Overdue"),
    "fr": PdfCopy("Rapport de projet en PDF", "Dossier de projet PDF prêt à imprimer", "Synthèse du rapport",
                  "Liste des tâches", "Tâche", "Vue tableau", "Chronologie", "suite", "Événements du calendrier",
                  "En cours", "En retard"),
    "es": PdfCopy("Informe del proyecto en PDF", "Paquete del proyecto en PDF listo para imprimir", "Resumen del informe",
                  "Lista de tareas", "Tarea", "Vista de tablero", "Cronograma", "continuación", "Eventos del calendario",
                  "En progreso", "Vencidas"),
    "ar": PdfCopy("تقرير المشروع بصيغة PDF", "حزمة المشروع بصيغة PDF جاهزة للطباعة", "ملخص التقرير", "قائمة المهام",
                  "المهمة", "عرض اللوحة", "الجدول الزمني", "تابع", "أحداث التقويم", "قيد التنفيذ", "متأخرة"),
    "sw": PdfCopy("Ripoti ya mradi katika PDF", "Kifurushi cha PDF cha mradi, tayari kuchapishwa", "Muhtasari wa ripoti",
                  "Orodha ya kazi", "Kazi", "Mwonekano wa ubao", "Ratiba", "inaendelea", "Matukio ya kalenda",
                  "Inaendelea", "Zilizochelewa"),
    "hi": PdfCopy("प्रोजेक्ट रिपोर्ट PDF", "प्रिंट के लिए तैयार प्रोजेक्ट PDF पैक", "रिपोर्ट का सारांश", "कार्य सूची",
                  "कार्य", "बोर्ड दृश्य", "समयरेखा", "जारी", "कैलेंडर के इवेंट", "प्रगति में", "समय सीमा पार"),
}

SHARE_COPY = {
    "en": ShareCopy(
        "900Project update: {project}", "Status: Active", "Progress:",
        "Tracked time (last 28d):", "Budget:", "Variance:", "Actual mix:", "Most time tracked:", "Upcoming:",
        "no unfinished tasks or milestones have dates in the next 14 days.", ("Task start", "Milestone", "Task due"),
        ("123,456.78", "90,000.00", "4,690.78"), ("118,766.00", "85,309.22"), ("3,456.78", "1,234.00"),
    ),
    "fr": ShareCopy(
        "Point sur le projet {project} dans 900Project", "Statut : Actif",
        "Tâches terminées",
        "Temps enregistré (28 derniers jours) :", "Budget :", "Écarts :", "Répartition des dépenses :",
        "Temps enregistré le plus élevé :", "À venir :", "aucune tâche ni aucun jalon en attente dans les 14 prochains jours.",
        ("Début de la tâche", "Jalon", "Échéance de la tâche"),
        ("123\u202f456,78", "90\u202f000,00", "4\u202f690,78"), ("118\u202f766,00", "85\u202f309,22"), ("3\u202f456,78", "1\u202f234,00"),
    ),
    "es": ShareCopy(
        "Actualización de 900Project: {project}", "Estado: Activo",
        "Tareas completadas",
        "Tiempo registrado (últimos 28 días):", "Presupuesto:", "Desviaciones:", "Distribución del gasto:",
        "Mayor tiempo registrado:", "Próximamente:", "no hay tareas ni hitos pendientes con fecha en los próximos 14 días.",
        ("Inicio de tarea", "Hito", "Vencimiento de tarea"),
        ("123.456,78", "90.000,00", "4690,78"), ("118.766,00", "85.309,22"), ("3456,78", "1234,00"),
    ),
    "ar": ShareCopy(
        "تحديث المشروع في 900Project: {project}", "الحالة: نشط",
        "تقدّم المهام",
        "الوقت المسجّل (آخر ٢٨ يومًا):", "الميزانية:", "الفروق:", "توزيع الإنفاق الفعلي:",
        "أطول وقت مسجّل:", "القادم:", "لا توجد مهام أو معالم غير مكتملة لها مواعيد خلال الأيام الـ١٤ القادمة.",
        ("بداية المهمة", "معلم", "استحقاق المهمة"),
        ("١٢٣٬٤٥٦٫٧٨", "٩٠٬٠٠٠٫٠٠", "٤٬٦٩٠٫٧٨"), ("١١٨٬٧٦٦٫٠٠", "٨٥٬٣٠٩٫٢٢"), ("٣٬٤٥٦٫٧٨", "١٬٢٣٤٫٠٠"),
    ),
    "sw": ShareCopy(
        "Taarifa ya mradi katika 900Project: {project}", "Hali: Inaendelea",
        "Maendeleo",
        "Muda uliorekodiwa (siku 28 zilizopita):", "Bajeti:", "Tofauti:", "Mgawanyo wa matumizi halisi:",
        "Muda mwingi zaidi uliorekodiwa:", "Matukio yajayo:", "hakuna kazi au hatua muhimu ambazo hazijakamilika zenye tarehe katika siku 14 zijazo.",
        ("Mwanzo wa kazi", "Hatua muhimu", "Tarehe ya mwisho ya kazi"),
        ("123,456.78", "90,000.00", "4,690.78"), ("118,766.00", "85,309.22"), ("3,456.78", "1,234.00"),
    ),
    "hi": ShareCopy(
        "900Project में प्रोजेक्ट की जानकारी: {project}", "स्थिति: सक्रिय",
        "प्रगति:",
        "दर्ज समय (पिछले 28 दिन):", "बजट:", "अंतर:", "वास्तविक खर्च का बँटवारा:",
        "सबसे ज़्यादा दर्ज समय:", "आगामी:", "अगले 14 दिनों में किसी भी अधूरे कार्य या लंबित मुख्य पड़ाव की तारीख नहीं है।",
        ("कार्य आरंभ", "मुख्य पड़ाव", "कार्य की नियत तिथि"),
        ("1,23,456.78", "90,000.00", "4,690.78"), ("1,18,766.00", "85,309.22"), ("3,456.78", "1,234.00"),
    ),
}


def require(condition, message):
    if not condition:
        raise VerificationError(message)


def fold_pdf(text):
    # Poppler can group words and Arabic vowel marks differently across readers.
    # Retain base letters (including letters with dots), digits and number punctuation.
    return PDF_IGNORABLE.sub("", DIRECTION.sub("", unicodedata.normalize("NFC", text)))


def safe_text(text):
    require(not PRIVATE_TEXT.search(text), "unexpected email address or filesystem path")
    require(not BAD_GLYPH.search(text), "replacement glyph found")
    return text


def read_text(path):
    try:
        return safe_text(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeError):
        raise VerificationError("could not read fixture text as UTF-8") from None


def read_fixture(folder):
    expected = {"fixture.json"}
    for code in PDF_COPY:
        expected.update(f"{code}-{mode}.pdf" for mode in MODES)
        expected.update(f"{code}-{mode}.txt" for mode in TEXT_MODES)
    try:
        info = folder.lstat()
        require(stat.S_ISDIR(info.st_mode) and not is_link(info), "fixture must be a real directory without links")
        actual = {entry.name for entry in folder.iterdir()}
        if actual != expected:
            missing = ", ".join(sorted(expected - actual)) or "none"
            raise VerificationError(f"fixture inventory differs (missing: {missing}; unexpected: {len(actual - expected)})")
        files = {name: (folder / name).lstat() for name in sorted(expected)}
    except OSError:
        raise VerificationError("could not inspect fixture directory") from None
    for name, info in files.items():
        require(stat.S_ISREG(info.st_mode) and not is_link(info) and info.st_nlink == 1,
                f"{name}: expected a regular file without links")
        minimum, maximum = (5000, 5_000_000) if name.endswith(".pdf") else (1, 64_000)
        require(minimum <= info.st_size <= maximum, f"{name}: unexpected fixture file size")

    try:
        fixture = json.loads(read_text(folder / "fixture.json"))
        supplied = fixture["locales"]
        entries = {entry["locale"]: entry for entry in supplied}
        today = date.fromisoformat(fixture["today_utc"])
        require(today.isoformat() == fixture["today_utc"], "fixture time must be a UTC calendar date")
        require(len(supplied) == len(entries) and entries.keys() == PDF_COPY.keys(), "fixture language list differs")
        for code, entry in entries.items():
            for mode in MODES:
                name = f"{code}-{mode}.pdf"
                require(entry[f"{mode}_bytes"] == files[name].st_size, f"{name}: size differs from fixture metadata")
    except (KeyError, TypeError, ValueError):
        raise VerificationError("invalid fixture metadata") from None
    expected_facts = {
        "project_name": PROJECT, "assignee": ASSIGNEE, "milestone": MILESTONE, "task_count": TASK_COUNT,
        "currency": "USD", "planned_minor": 12_345_678, "funded_minor": 9_000_000, "actual_minor": 469_078,
    }
    require(all(fixture.get(key) == value for key, value in expected_facts.items()), "synthetic fixture values differ")
    return today


def local_date(day, code):
    if code == "en":
        return day.isoformat()
    if code in {"fr", "sw"}:
        return f"{day.day:02}/{day.month:02}/{day.year}"
    result = f"{day.day}/{day.month}/{day.year}"
    return result.translate(ARABIC_DIGITS) if code == "ar" else result


def verify_share(path, code, today, empty):
    copy = SHARE_COPY[code]
    text = read_text(path)
    lines = DIRECTION.sub("", text).splitlines()
    project = "Empty horizon" if empty else PROJECT
    require(len(lines) == (5 if empty else 13), "share has an unexpected number of lines")
    require(lines[0] == copy.title.format(project=project) and lines[1] == copy.status,
            "share title or project status differs")
    # Hindi puts total before completed. The other shares put completed first.
    completed_and_total = (TASK_COUNT, DONE_COUNT) if code == "hi" else (DONE_COUNT, TASK_COUNT)
    counts = ["0"] * 4 if empty else list(map(str, (*completed_and_total, IN_PROGRESS_COUNT, OVERDUE_COUNT)))
    if code == "ar":
        counts = [number.translate(ARABIC_DIGITS) for number in counts]
    require(lines[2].startswith(copy.progress) and re.findall(r"[+\-−]?\d+", lines[2]) == counts,
            "share progress or counts differ")
    require(lines[3].startswith(copy.duration), "share duration label differs")
    if empty:
        require(lines[4] == f"{copy.upcoming} {copy.empty}", "share empty horizon message differs")
        return

    for line, prefix in zip(lines[4:8], (copy.budget, copy.variance, copy.actual_mix, copy.utilization)):
        require(line.startswith(prefix), "share financial or utilization heading differs")
    for label, line, expected in (
        ("budget", lines[4], copy.budget_amounts),
        ("variance", lines[5], copy.variance_amounts),
        ("actual mix", lines[6], copy.actual_amounts),
    ):
        require(SHARE_MONEY.findall(line) == [(amount, "USD") for amount in expected],
                f"share {label} amount and currency pairs differ")
    if code in PLEDGES:
        require(PLEDGES[code] in lines[4], "share wording no longer identifies donor commitments")
    require(ASSIGNEE in lines[7], "share utilization assignee differs")
    require(lines[8] == copy.upcoming, "share upcoming heading differs")
    start, milestone, due = copy.event_labels
    events = zip((2, 3, 4, 5), (FIRST_TASK, MILESTONE, FIRST_TASK, THIRD_TASK), (start, milestone, due, start))
    for index, (offset, title, label) in enumerate(events, 9):
        day = local_date(today + timedelta(days=offset), code)
        colon = " :" if code == "fr" else ":"
        require(lines[index] == f"- {day}{colon} {title} ({label})", f"share upcoming event {index - 8} differs")
    for value in (PROJECT, ASSIGNEE, MILESTONE, FIRST_TASK, THIRD_TASK):
        require(f"\u2068{value}\u2069" in text, "share mixed-script content lacks a directional isolate")


def pdf_sections(pages, copy, mode):
    order = ["summary"] if mode == "report" else ["summary", "table", "board", "timeline"]
    chapters = {fold_pdf(getattr(copy, name)): name for name in order}
    continuations = {f"{heading}{fold_pdf(copy.continued)}": name for heading, name in chapters.items()}
    sections = ["cover"]
    for index, page in enumerate(pages[1:], 2):
        heading = next((line for line in map(fold_pdf, page.splitlines()) if line), "")
        if heading in continuations:
            section = continuations[heading]
            require(section == sections[-1], f"page {index}: continuation is out of order")
        else:
            section = chapters.get(heading)
            require(section in order and section not in sections, f"page {index}: missing or repeated section heading")
        sections.append(section)
    require(list(dict.fromkeys(sections)) == ["cover", *order], "PDF sections are missing or out of order")
    require(sections.count("summary") >= 2, "report summary is missing a continuation page")
    if mode == "pack":
        require(sections.count("table") >= 2, "task table is missing a continuation page")
    return sections


def minimum_gap(mask, line_count, label):
    # Detached Arabic dots and Devanagari marks can leave two blank pixel rows
    # within a line. Merge those bands before checking clearance between lines.
    lines = []
    for top, bottom in bands(mask):
        if lines and top - lines[-1][1] <= 3:
            lines[-1] = (lines[-1][0], bottom)
        else:
            lines.append((top, bottom))
    require(len(lines) == line_count, f"{label}: expected {line_count} separate text lines")
    clearance = min(right[0] - left[1] - 1 for left, right in zip(lines, lines[1:]))
    require(clearance >= MIN_GAP_PIXELS, f"{label}: insufficient text clearance")


def check_cover(red):
    edges = np.flatnonzero(np.median(red[:, pixel(8):pixel(24)], axis=1) > 120)
    require(edges.size and pixel(120) <= edges[0] <= pixel(175), "cover banner could not be located")
    edge = edges[0]
    banner = red[:edge, pixel(36):pixel(574)]
    minimum_gap(banner.max(axis=1) > 110, 4, "cover banner")
    for below in (0, 94):
        for left in (45, 328):
            card = red[edge + pixel(below + 13):edge + pixel(below + 91), pixel(left):pixel(left + 235)]
            minimum_gap(card.min(axis=1) < 180, 3, "cover card")


def check_table(red, page, code):
    body = red[:, pixel(36):pixel(574)]
    marks = ((body > 208) & (body < 254)).mean(axis=1) > 0.80
    marks[:pixel(114)] = False
    rules = bands(marks)
    require(len(rules) >= 2, f"page {page}: could not locate a complete task row")
    require(rules[-1][1] <= red.shape[0] - pixel(PAGE_MARGIN_POINTS) + 1,
            f"page {page}: final task rule enters the bottom margin")
    name_left, name_right = (407, 574) if code == "ar" else (38, 205)
    for number, (top, bottom) in enumerate(zip(rules, rules[1:]), 1):
        rule_zone = body[bottom[0] - MIN_GAP_PIXELS:bottom[1] + MIN_GAP_PIXELS + 1]
        require(not (rule_zone < 175).any(), f"page {page}, row {number}: text touches/crosses task rule")
        task = red[top[1] + 1:bottom[0], pixel(name_left):pixel(name_right)]
        require((task < 175).any() and bottom[0] - top[1] > pixel(24),
                f"page {page}, row {number}: missing ink or clearance in wrapped task row")
    require(not (body[rules[-1][1] + MIN_GAP_PIXELS + 1:] < 175).any(),
            f"page {page}: text extends below the final rule")
    return len(rules) - 1


def render_and_verify(pdf, pages, sections, code):
    task_ids = []
    with tempfile.TemporaryDirectory(prefix="localized-pdf-") as temporary:
        root = Path(temporary)
        run_poppler("pdftoppm", "-r", str(DPI), "-png", str(pdf), str(root / "page"), capture_text=False)
        try:
            rasters = {int(path.stem.removeprefix("page-")): path for path in root.glob("page-*.png")}
            require(rasters.keys() == set(range(1, len(pages) + 1)), "rendered page count differs")
            for index, (page, section) in enumerate(zip(pages, sections), 1):
                portrait = section in {"cover", "summary", "table"}
                with Image.open(rasters[index]) as image:
                    require(image.size == (PORTRAIT_SIZE if portrait else LANDSCAPE_SIZE),
                            f"page {index}: unexpected page dimensions")
                    red = np.asarray(image.convert("RGB"))[:, :, 0]
                require((red < 175).sum() > 1500, f"page {index}: page has insufficient visible content")
                if section == "cover":
                    check_cover(red)
                    continue
                margin = pixel(24)
                require(not (red[:, :margin] < 175).any() and not (red[:, -margin:] < 175).any(),
                        f"page {index}: dark ink enters either side margin")
                if section == "table":
                    count = check_table(red, index, code)
                    ids = TASK_ID.findall(page)
                    require(len(ids) == count, f"page {index}: task text count differs from rendered rows")
                    task_ids.extend(ids)
        except (OSError, ValueError, Image.DecompressionBombError):
            raise VerificationError("could not read rendered pages") from None
    return task_ids


def check_cover_amounts(text, code):
    text = DIRECTION.sub("", text)
    expected = [fold_pdf(amount) for amount in SHARE_COPY[code].budget_amounts]
    if code == "ar":
        # RTL extraction can reorder the groups or place the currency before
        # the amount. Each figure must still be individually paired with USD.
        amounts = [fold_pdf(before or after) for before, after in RTL_PDF_MONEY.findall(text)]
        require(sorted(amounts) == sorted(expected), "cover amount and currency pairs differ")
    else:
        amounts = [fold_pdf(amount) for amount in PDF_MONEY.findall(text)]
        require(amounts == expected, "cover amount and currency pairs differ")


def check_cover_progress(text, copy, code):
    # Poppler's layout extraction orders the two cards from left to right.
    labels = (copy.in_progress, copy.overdue)
    counts = (str(IN_PROGRESS_COUNT), str(OVERDUE_COUNT))
    if code == "ar":
        labels = labels[::-1]
        counts = tuple(number.translate(ARABIC_DIGITS) for number in reversed(counts))
    lines = [line for line in DIRECTION.sub("", text).splitlines() if line.strip()]
    heading = fold_pdf("".join(labels))
    rows = [tuple(values.split()) for label, values in zip(lines, lines[1:]) if fold_pdf(label) == heading]
    require(rows == [counts], "cover In progress or Overdue count differs")


def verify_pdf(pdf, code, mode, today):
    copy = PDF_COPY[code]
    page_count = check_metadata(pdf, mode)
    fonts = check_fonts(pdf, False)
    text = safe_text(run_poppler("pdftotext", "-layout", "-eol", "unix", "-enc", "UTF-8", str(pdf), "-"))
    if code != "en":
        contents = fold_pdf(text)
        require(not any(fold_pdf(label) in contents for label in ENGLISH_LABELS), "English label in translated PDF")
    pages = text.removesuffix("\f").split("\f")
    require(len(pages) == page_count, "extracted page count differs from PDF metadata")
    sections = pdf_sections(pages, copy, mode)
    cover = fold_pdf(pages[0])
    title = copy.pack_title if mode == "pack" else copy.report_title
    markers = (title, copy.calendar, "Site Readiness", "Échéance à Noël", "हिन्दी परीक्षण", "Revisión", "Mradi")
    require(all(fold_pdf(marker) in cover for marker in markers), "cover title, calendar heading or fixture text differs")
    check_cover_amounts(pages[0], code)
    check_cover_progress(pages[0], copy, code)
    summary = fold_pdf("".join(page for page, section in zip(pages, sections) if section == "summary"))
    for marker in (copy.calendar, "Facility printing", "Field materials", "Example pilot fund", local_date(today, code)):
        require(fold_pdf(marker) in summary, "summary calendar, expense, donor or date differs")
    if code in PLEDGES:
        pledge = fold_pdf(PLEDGES[code])
        require(pledge in cover and pledge in summary, "PDF wording no longer identifies donor commitments")
    for index, (page, section) in enumerate(zip(pages, sections), 1):
        if section == "table":
            # Inspect the column names before the first task, independent of how
            # far Poppler indents RTL headings and cells in layout extraction.
            before_first_task = TASK_ID.split(page, maxsplit=1)[0].splitlines()[1:]
            require(any(fold_pdf(copy.task_column) in fold_pdf(line) for line in before_first_task),
                    f"page {index}: repeated task column heading differs")

    task_ids = render_and_verify(pdf, pages, sections, code)
    expected_ids = [f"{number:02}" for number in range(TASK_COUNT)]
    if mode == "pack":
        require(task_ids == expected_ids, "pack task rows are missing, repeated or out of order")
        board = "".join(page for page, section in zip(pages, sections) if section == "board")
        timeline = "".join(page for page, section in zip(pages, sections) if section == "timeline")
        require(sorted(TASK_ID.findall(board)) == expected_ids, "board task cards differ")
        require(TASK_ID.findall(timeline) == ["00", "01", "02", "03"], "timeline scheduled tasks differ")
        require("Pilotcheckpoint" in fold_pdf(timeline), "timeline milestone is missing")
        if code == "hi":
            require("1घं॰2मि॰" in fold_pdf(text), "Hindi duration is missing glyphs")
    return page_count, fonts, len(task_ids)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fixture_directory", type=Path, help="directory containing only the synthetic report fixture")
    folder = parser.parse_args().fixture_directory.absolute()
    try:
        missing = [tool for tool in TOOLS if not shutil.which(tool)]
        require(not missing, f"missing Poppler tools: {', '.join(missing)}")
        require(np is not None and Image is not None, "Python requires NumPy and Pillow")
        today = read_fixture(folder)
    except VerificationError as error:
        print(f"Localized report verification failed: {error}", file=sys.stderr)
        return 1

    failures = 0
    for code in PDF_COPY:
        for mode in MODES + TEXT_MODES:
            is_pdf = mode in MODES
            name = f"{code}-{mode}.{'pdf' if is_pdf else 'txt'}"
            try:
                if is_pdf:
                    pages, fonts, rows = verify_pdf(folder / name, code, mode, today)
                    print(f"PASS {name}: {pages} pages, {fonts} embedded faces, {rows} table rows")
                else:
                    verify_share(folder / name, code, today, empty=mode == "empty-share")
                    print(f"PASS {name}")
            except VerificationError as error:
                print(f"FAIL {name}: {error}", file=sys.stderr)
                failures += 1
    if failures:
        print(f"Localized report verification failed: {failures} outputs did not pass", file=sys.stderr)
        return 1
    print(f"Verified {len(PDF_COPY) * len(MODES)} localized PDFs and {len(PDF_COPY) * len(TEXT_MODES)} share examples.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
