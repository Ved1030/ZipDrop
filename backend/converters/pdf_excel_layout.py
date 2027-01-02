"""Bounded, coordinate-based table reconstruction for the PDF-to-XLSX tool.

All measurements stay in PDF points. Existing pdfplumber grid detection remains
the preferred source of cell boundaries; whitespace is a fallback, not a text
delimiter. This module has no OCR or external-service dependency.
"""
from __future__ import annotations

from bisect import bisect_right
from collections import Counter
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from math import atan2, ceil, pi
from statistics import median
import re

from pdfplumber import utils
from pdfplumber.table import TableFinder
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter


HEADER = re.compile(r"\b(code|item|description|qty|quantity|amount|date|balance|debit|credit|account|reference|name|status|price|rate|total|value)\b", re.I)
IDENTIFIER = re.compile(r"\b(code|account|iban|routing|reference|identifier|id|sku|number)\b", re.I)
NUMBER = re.compile(r"^\(?[+\-\u2212]?(?:[$€£₹¥]|USD|EUR|GBP|INR|CAD|AUD|JPY|CHF)?\s*[+\-\u2212]?\d[\d,.\s\u00a0]*(?:%|[$€£₹¥]|USD|EUR|GBP|INR|CAD|AUD|JPY|CHF)?\)?$", re.I)


class TableStructureError(ValueError):
    """Evidence of a table exists, but exporting guessed cells is inappropriate."""


def clustered(values, tolerance=1.5):
    groups = []
    for value in sorted(values):
        if groups and value - groups[-1][-1] <= tolerance:
            groups[-1].append(value)
        else:
            groups.append([value])
    return [median(group) for group in groups]


def contains(box, x, y):
    return box[0] <= x < box[2] and box[1] <= y < box[3]


class GeometryPage:
    """An upright view, without changing the source PDF or rasterizing text."""
    def __init__(self, page):
        self.page_number = page.page_number
        self.rotation = Counter(
            round(atan2(-c.get("matrix", (1, 0))[1], c.get("matrix", (1, 0))[0]) / (pi / 2)) % 4
            for c in page.chars if c.get("text", "").strip()
        ).most_common(1)
        turn = self.rotation[0][0] if self.rotation else 0
        width, height = page.width, page.height
        self.width, self.height = (height, width) if turn % 2 else (width, height)
        self.bbox = (0, 0, self.width, self.height)
        ox, oy = page.bbox[:2]

        def point(x, y):
            x, y = x - ox, y - oy
            return ((x, y), (y, width - x), (width - x, height - y), (height - y, x))[turn]

        def transform(obj):
            points = [point(x, y) for x in (obj["x0"], obj["x1"]) for y in (obj["top"], obj["bottom"])]
            xs, ys = zip(*points)
            return {**obj, "x0": min(xs), "x1": max(xs), "top": min(ys), "bottom": max(ys),
                    "width": max(xs) - min(xs), "height": max(ys) - min(ys), "doctop": min(ys)}

        chars = []
        for original in page.chars:
            char = transform(original)
            char.update(upright=True, size=char["height"] or original.get("size", 10))
            chars.append(char)
        self.chars = utils.dedupe_chars(chars, tolerance=0.5)
        self.edges = []
        self.edge_index = {}
        for original in page.edges:
            edge = transform(original)
            if edge["width"] <= 1.5:
                edge["orientation"] = "v"
            elif edge["height"] <= 1.5:
                edge["orientation"] = "h"
            else:
                continue
            self.edges.append(edge)
            coordinate = edge["x0"] if edge["orientation"] == "v" else edge["top"]
            self.edge_index.setdefault((edge["orientation"], round(coordinate)), []).append(edge)
        self.rects = [transform(rect) for rect in page.rects if rect.get("fill")]
        self.words = self.extract_words()

    def extract_words(self, **kwargs):
        return utils.extract_words(self.chars, **{"x_tolerance": 2, "y_tolerance": 2, **kwargs})


@dataclass
class Table:
    data: list
    columns: list
    rows: list
    bbox: tuple
    page_width: float
    page_height: float
    start_page: int
    end_page: int
    meta: dict = field(default_factory=dict)
    merges: list = field(default_factory=list)
    header_rows: int = 0
    method: str = "grid"


def rgb(value):
    if value is None or isinstance(value, str):
        return None
    parts = (value,) if isinstance(value, (int, float)) else value
    if len(parts) == 1:
        parts = parts * 3
    elif len(parts) == 4:
        c, m, y, k = parts
        parts = ((1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k))
    if len(parts) != 3:
        return None
    try:
        return "".join(f"{round(max(0, min(1, float(v))) * 255):02X}" for v in parts)
    except (TypeError, ValueError):
        return None  # Unsupported pattern/spot colours must not lose cell data.


def cell_meta(view, box, chars):
    text_chars = [c for c in chars if c.get("text", "").strip()]
    result = {"font": {}, "align": "left", "fill": None, "borders": {}}
    if text_chars:
        family = Counter(c.get("fontname", "Arial").split("+")[-1] for c in text_chars).most_common(1)[0][0]
        name = re.sub(r"[-, ]?(BoldItalic|BoldOblique|Bold|Italic|Oblique|Regular)$", "", family, flags=re.I)
        name = {"Helvetica": "Arial", "Times-Roman": "Times New Roman", "Times": "Times New Roman", "Courier": "Courier New"}.get(name, name)
        result["font"] = {"name": name, "size": round(median(c.get("size", 10) for c in text_chars), 1),
                          "bold": sum(bool(re.search(r"bold|demi|black", c.get("fontname", ""), re.I)) for c in text_chars) > len(text_chars) / 2,
                          "italic": sum(bool(re.search(r"italic|oblique", c.get("fontname", ""), re.I)) for c in text_chars) > len(text_chars) / 2}
        color = Counter(rgb(c.get("non_stroking_color")) for c in text_chars).most_common(1)[0][0]
        if color:
            result["font"]["color"] = color
        left, right = min(c["x0"] for c in text_chars) - box[0], box[2] - max(c["x1"] for c in text_chars)
        if abs(left - right) < 3 and left > 4:
            result["align"] = "center"
        elif right < left and right <= 12:
            result["align"] = "right"
    center = ((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)
    fills = [r for r in view.rects if contains((r["x0"], r["top"], r["x1"], r["bottom"]), *center)]
    if fills:
        fill = min(fills, key=lambda r: r["width"] * r["height"])
        result["fill"] = rgb(fill.get("non_stroking_color"))
    for side, orientation, position, start, end in (
        ("left", "v", box[0], box[1], box[3]), ("right", "v", box[2], box[1], box[3]),
        ("top", "h", box[1], box[0], box[2]), ("bottom", "h", box[3], box[0], box[2]),
    ):
        candidates = [edge for key in range(round(position) - 3, round(position) + 4) for edge in view.edge_index.get((orientation, key), [])]
        for edge in candidates:
            coordinate = edge["x0"] if orientation == "v" else edge["top"]
            e0, e1 = (edge["top"], edge["bottom"]) if orientation == "v" else (edge["x0"], edge["x1"])
            if edge["orientation"] == orientation and abs(coordinate - position) <= 2 and min(e1, end) - max(e0, start) >= (end - start) * 0.8:
                width = edge.get("linewidth", 0.5)
                result["borders"][side] = {"style": "thick" if width >= 2.5 else "medium" if width >= 1.5 else "thin", "color": rgb(edge.get("stroking_color")) or "000000"}
                break
    return result


def build_table(view, columns, rows, cells=None, method="coordinates"):
    count_r, count_c = len(rows) - 1, len(columns) - 1
    if count_r < 1 or count_c < 1:
        return None
    if count_r > 1048576 or count_c > 16384:
        raise TableStructureError("The detected table exceeds Excel's row or column limits.")
    owners, boxes, merges = {}, {}, []
    if cells:
        for box in cells:
            r0 = min(range(len(rows)), key=lambda i: abs(rows[i] - box[1]))
            r1 = min(range(len(rows)), key=lambda i: abs(rows[i] - box[3]))
            c0 = min(range(len(columns)), key=lambda i: abs(columns[i] - box[0]))
            c1 = min(range(len(columns)), key=lambda i: abs(columns[i] - box[2]))
            if r1 <= r0 or c1 <= c0:
                continue
            boxes[r0, c0] = box
            for r in range(r0, r1):
                for c in range(c0, c1):
                    owners[r, c] = (r0, c0)
            if r1 - r0 > 1 or c1 - c0 > 1:
                merges.append((r0, c0, r1 - 1, c1 - 1))
    buckets = {}
    bbox = (columns[0], rows[0], columns[-1], rows[-1])
    for char in view.chars:
        x, y = (char["x0"] + char["x1"]) / 2, (char["top"] + char["bottom"]) / 2
        if contains(bbox, x, y):
            index = (bisect_right(rows, y) - 1, bisect_right(columns, x) - 1)
            buckets.setdefault(owners.get(index, index), []).append(char)
    data, meta = [], {}
    for r in range(count_r):
        values = []
        for c in range(count_c):
            chars = buckets.get((r, c), [])
            text = utils.extract_text(chars, x_tolerance=2, y_tolerance=2) if chars else ""
            values.append(text.strip())
            box = boxes.get((r, c), (columns[c], rows[r], columns[c + 1], rows[r + 1]))
            meta[r, c] = cell_meta(view, box, chars)
        data.append(values)
    header_rows = 0
    for r, values in enumerate(data[:4]):
        populated = [c for c, value in enumerate(values) if value]
        if not populated:
            break
        if r and any(NUMBER.fullmatch(values[c]) for c in populated):
            break
        bold = sum(meta[r, c]["font"].get("bold", False) for c in populated) >= len(populated) / 2
        if bold or any(HEADER.search(values[c]) for c in populated):
            header_rows += 1
        else:
            break
    return Table(data, columns, rows, bbox, view.width, view.height, view.page_number, view.page_number,
                 meta, merges, header_rows, method)


def text_lines(words):
    lines = []
    for word in sorted(words, key=lambda w: (w["top"], w["x0"])):
        center = (word["top"] + word["bottom"]) / 2
        if lines and abs(center - lines[-1]["center"]) <= max(2, word["height"] * 0.4):
            lines[-1]["words"].append(word)
            lines[-1]["top"] = min(lines[-1]["top"], word["top"])
            lines[-1]["bottom"] = max(lines[-1]["bottom"], word["bottom"])
        else:
            lines.append({"words": [word], "top": word["top"], "bottom": word["bottom"], "center": center})
    for line in lines:
        line["words"].sort(key=lambda w: w["x0"])
    return lines


def gaps(line, minimum):
    return [(a["x1"], b["x0"]) for a, b in zip(line["words"], line["words"][1:]) if b["x0"] - a["x1"] >= minimum]


def infer_columns(lines, bbox):
    size = median(w["height"] for line in lines for w in line["words"])
    minimum = max(8, size * 1.1)
    structured = [line for line in lines if gaps(line, minimum)]
    if len(structured) < 2:
        return None
    header = structured[0]
    is_header = any(HEADER.search(w["text"]) for w in header["words"]) and not any(NUMBER.fullmatch(w["text"]) for w in header["words"])
    body = structured[1:] if is_header and len(structured) >= 3 else structured
    intervals = [(a, b) for line in body for a, b in gaps(line, minimum)]
    positions = sorted({v for interval in intervals for v in interval} | {v for line in body for w in line["words"] for v in (w["x0"], w["x1"])})
    needed = max(2, ceil(len(body) * 0.6))
    bands = []
    # A sweep over interval endpoints avoids a page-width pixel grid. Word
    # occupancy blocks separators even when most other rows have an empty cell.
    events = []
    for start, end in intervals:
        events.extend([(start, 1, 0), (end, -1, 0)])
    for line in body:
        for word in line["words"]:
            events.extend([(word["x0"], 0, 1), (word["x1"], 0, -1)])
    counts = {}
    for x, gap, occupied in events:
        old = counts.get(x, (0, 0))
        counts[x] = (old[0] + gap, old[1] + occupied)
    active = occupied = 0
    for a, b in zip(positions, positions[1:]):
        delta = counts.get(a, (0, 0))
        active += delta[0]
        occupied += delta[1]
        if active >= needed and occupied == 0:
            if bands and abs(bands[-1][1] - a) < 0.01:
                bands[-1] = (bands[-1][0], b)
            else:
                bands.append((a, b))
    bands = [(a, b) for a, b in bands if b - a >= minimum]
    # Left-aligned labels above right-aligned figures must not create extra
    # columns inside the whitespace preceding those figures. Infer from body
    # rows first, then intersect with the header gaps when its groups agree.
    header_gaps = gaps(header, minimum) if is_header else []
    if len(header_gaps) == len(bands):
        bands = [(max(a, h0), min(b, h1)) if min(b, h1) > max(a, h0) else (a, b)
                 for (a, b), (h0, h1) in zip(bands, header_gaps)]
        padding = max(2, min(12, header["words"][0]["x0"] - bbox[0]))
        separators = [max(a + 0.1, min(b - 0.1, h1 - padding)) for (a, b), (_, h1) in zip(bands, header_gaps)]
    else:
        separators = [(a + b) / 2 for a, b in bands]
    if not separators:
        return None
    return [bbox[0], *separators, bbox[2]]


def coordinate_table(view, words, bbox=None, ruled_rows=None):
    lines = text_lines(words)
    if len(lines) < 2:
        return None
    size = median(w["height"] for w in words)
    bbox = bbox or (min(w["x0"] for w in words) - 4, lines[0]["top"] - 3,
                    max(w["x1"] for w in words) + 4, lines[-1]["bottom"] + 3)
    columns = infer_columns(lines, bbox)
    if columns is None:
        return None
    if ruled_rows:
        rows = ruled_rows
    else:
        grouped = []
        for line in lines:
            occupied = {}
            for word in line["words"]:
                c = bisect_right(columns, (word["x0"] + word["x1"]) / 2) - 1
                occupied.setdefault(c, []).append(word["text"])
            continuation = False
            if grouped and len(occupied) == 1:
                c = next(iter(occupied))
                text = " ".join(occupied[c])
                continuation = c > 0 and c in grouped[-1]["occupied"] and not NUMBER.fullmatch(text) and line["top"] - grouped[-1]["bottom"] <= size * 0.65
            if continuation:
                grouped[-1]["bottom"] = line["bottom"]
            else:
                grouped.append({"top": line["top"], "bottom": line["bottom"], "occupied": occupied})
        rows = [bbox[1], *[(a["bottom"] + b["top"]) / 2 for a, b in zip(grouped, grouped[1:])], bbox[3]]
    table = build_table(view, columns, rows)
    if not table or len(table.data) < 2:
        return None
    populated = [row for row in table.data if sum(bool(v) for v in row) >= 2]
    numeric = sum(bool(NUMBER.fullmatch(v)) for row in populated[1:] for v in row if v)
    short_text = len(columns) >= 4 and populated and median(len(v) for row in populated for v in row if v) < 35
    if len(populated) < 2 or not (numeric or table.header_rows or short_text):
        return None
    return table


def document_details(view, tables):
    """Keep source text outside table bounds, without guessing bank-specific fields."""
    remaining = [word for word in view.words if not any(
        contains(table.bbox, (word["x0"] + word["x1"]) / 2, (word["top"] + word["bottom"]) / 2)
        for table in tables)]
    result = []
    for line in text_lines(remaining):
        # A printed vertical bar is a field delimiter; ordinary spaces are not.
        text = " ".join(word["text"] for word in line["words"])
        for segment in re.split(r"\s*\|\s*", text):
            label, separator, value = segment.partition(":")
            if segment.strip():
                result.append((view.page_number, label.strip() if separator else "", value.strip() if separator else segment.strip()))
    return result


def extract_page_tables(page, details=None):
    view = GeometryPage(page)
    if not any(char.get("text", "").strip() for char in view.chars):
        return [], False
    findings = TableFinder(view, {"vertical_strategy": "lines", "horizontal_strategy": "lines",
                                  "snap_tolerance": 3, "join_tolerance": 3, "intersection_tolerance": 3}).tables
    tables, covered = [], []
    for finding in findings:
        columns = clustered([x for cell in finding.cells for x in (cell[0], cell[2])])
        rows = clustered([y for cell in finding.cells for y in (cell[1], cell[3])])
        if len(rows) < 3:
            continue
        words = [w for w in view.words if contains(finding.bbox, (w["x0"] + w["x1"]) / 2, (w["top"] + w["bottom"]) / 2)]
        table = None
        if len(columns) == 2:
            table = coordinate_table(view, words, finding.bbox, rows) if words else None
            if table is None and words and infer_columns(text_lines(words), finding.bbox):
                raise TableStructureError("Multiple text columns are visible, but their row/cell relationships could not be established reliably.")
        if table is None:
            table = build_table(view, columns, rows, finding.cells, "grid")
        if table and any(any(row) for row in table.data):
            tables.append(table)
            covered.append(table.bbox)
    remaining = [w for w in view.words if not any(contains(box, (w["x0"] + w["x1"]) / 2, (w["top"] + w["bottom"]) / 2) for box in covered)]
    lines = text_lines(remaining)
    if lines:
        size = median(w["height"] for w in remaining)
        structured = [line for line in lines if gaps(line, max(8, size * 1.1))]
        regions = []
        for line in structured:
            if regions and line["top"] - regions[-1][-1]["bottom"] <= size * 4.5:
                regions[-1].append(line)
            else:
                regions.append([line])
        for region in regions:
            if len(region) < 2:
                continue
            top, bottom = region[0]["top"], region[-1]["bottom"]
            selected = [w for w in remaining if top - 1 <= w["top"] and w["bottom"] <= bottom + size * 1.5]
            table = coordinate_table(view, selected)
            if table:
                tables.append(table)
    if details is not None:
        details.extend(document_details(view, tables))
    return sorted(tables, key=lambda t: (t.bbox[1], t.bbox[0])), bool(view.chars)


def merge_continuations(tables):
    result = []
    for table in tables:
        previous = result[-1] if result else None
        if previous and previous.end_page + 1 == table.start_page and previous.header_rows and previous.header_rows == table.header_rows and len(previous.columns) == len(table.columns):
            headers_equal = previous.data[:previous.header_rows] == table.data[:table.header_rows]
            old = [(x - previous.columns[0]) / (previous.columns[-1] - previous.columns[0]) for x in previous.columns]
            new = [(x - table.columns[0]) / (table.columns[-1] - table.columns[0]) for x in table.columns]
            aligned = max(abs(a - b) for a, b in zip(old, new)) < 0.04
            near_break = previous.bbox[3] >= previous.page_height * 0.7 and table.bbox[1] <= table.page_height * 0.3
            if headers_equal and aligned and near_break:
                skip, offset = table.header_rows, len(previous.data) - table.header_rows
                previous.data.extend(table.data[skip:])
                base = previous.rows[-1]
                previous.rows.extend(base + y - table.rows[skip] for y in table.rows[skip + 1:])
                previous.meta.update({(r + offset, c): m for (r, c), m in table.meta.items() if r >= skip})
                previous.merges.extend((r0 + offset, c0, r1 + offset, c1) for r0, c0, r1, c1 in table.merges if r0 >= skip)
                previous.end_page = table.end_page
                previous.bbox = (previous.bbox[0], previous.bbox[1], previous.bbox[2], table.bbox[3])
                previous.page_height = table.page_height
                continue
        result.append(table)
    return result


def number_value(text, identifier=False):
    """Never coerce identifiers, ambiguous dates, or >15-digit Excel numbers."""
    if identifier or not NUMBER.fullmatch(text) or "\n" in text:
        return text, None
    raw = text.strip().replace("\u2212", "-")
    currency = re.search(r"[$€£₹¥]|USD|EUR|GBP|INR|CAD|AUD|JPY|CHF", raw, re.I)
    symbol = currency.group() if currency else ""
    raw = re.sub(r"[$€£₹¥]|USD|EUR|GBP|INR|CAD|AUD|JPY|CHF", "", raw, flags=re.I).replace("\u00a0", "").replace(" ", "")
    percent = raw.endswith("%") or "%" in raw
    raw = raw.replace("%", "")
    negative = raw.startswith("(") and raw.endswith(")")
    raw = raw.strip("()")
    if re.match(r"^[+\-]?0\d", raw) or len(re.sub(r"\D", "", raw)) > 15:
        return text, None
    if "," in raw and "." in raw:
        decimal = "," if raw.rfind(",") > raw.rfind(".") else "."
        raw = raw.replace("." if decimal == "," else ",", "").replace(decimal, ".")
    elif "," in raw:
        if re.fullmatch(r"[+\-]?\d{1,3}(?:,\d{3})+", raw):
            raw = raw.replace(",", "")
        elif raw.count(",") == 1:
            raw = raw.replace(",", ".")
        else:
            return text, None
    if not re.fullmatch(r"[+\-]?\d+(?:\.\d+)?", raw):
        return text, None
    try:
        value = Decimal(raw) * (-1 if negative else 1)
        if percent:
            value /= 100
    except InvalidOperation:
        return text, None
    places = len(raw.partition(".")[2])
    fmt = "#,##0" + ("." + "0" * places if places else "")
    if symbol:
        fmt = '"' + symbol + '" ' + fmt
    if percent:
        fmt += "%"
    if negative:
        fmt += ";(" + fmt + ")"
    return value, fmt


def write_workbook(tables, output_path, details=None):
    wb = Workbook()
    wb.remove(wb.active)
    for i, table in enumerate(tables, 1):
        ws = wb.create_sheet(f"Table_{i}_p{table.start_page}-{table.end_page}")
        identifiers = {c for row in table.data[:table.header_rows] for c, value in enumerate(row) if IDENTIFIER.search(value)}
        for r, row in enumerate(table.data):
            for c, text in enumerate(row):
                text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", text)
                value, fmt = number_value(text, r < table.header_rows or c in identifiers)
                cell = ws.cell(r + 1, c + 1, value)
                if isinstance(value, str):
                    cell.data_type = "s"  # Literal text, including =, +, - and @.
                    if value.lstrip().startswith(("=", "+", "-", "@")):
                        cell.quotePrefix = True
                elif fmt:
                    cell.number_format = fmt
                meta = table.meta.get((r, c), {})
                cell.font = Font(**meta.get("font", {}))
                cell.alignment = Alignment(horizontal=meta.get("align", "left") if isinstance(value, str) else "right", vertical="center", wrap_text=True)
                if meta.get("fill"):
                    cell.fill = PatternFill("solid", fgColor=meta["fill"])
                cell.border = Border(**{side: Side(**settings) for side, settings in meta.get("borders", {}).items()})
            height = table.rows[r + 1] - table.rows[r]
            lines = max((value.count("\n") + 1 for value in row), default=1)
            size = max((table.meta.get((r, c), {}).get("font", {}).get("size", 10) for c in range(len(row))), default=10)
            ws.row_dimensions[r + 1].height = min(409, max(height, lines * size * 1.2 + 4))
        for c, (left, right) in enumerate(zip(table.columns, table.columns[1:]), 1):
            ws.column_dimensions[get_column_letter(c)].width = min(255, max(3, ((right - left) * 96 / 72 - 5) / 7))
        for r0, c0, r1, c1 in table.merges:
            ws.merge_cells(start_row=r0 + 1, start_column=c0 + 1, end_row=r1 + 1, end_column=c1 + 1)
        if table.header_rows:
            ws.freeze_panes = f"A{table.header_rows + 1}"
            ws.print_title_rows = f"1:{table.header_rows}"
        ws.sheet_view.showGridLines = False
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        ws.page_setup.orientation = "landscape" if table.page_width > table.page_height else "portrait"
        ws.page_setup.fitToWidth = 1
        ws.page_setup.fitToHeight = 0
        ws.print_options.horizontalCentered = True
        ws.print_area = ws.dimensions
    if details:
        ws = wb.create_sheet("Document Details")
        for c, heading in enumerate(("Page", "Field", "Value"), 1):
            ws.cell(1, c, heading).font = Font(bold=True)
        seen = set()
        for page, label, text in details:
            identity = (label, text)
            if identity in seen:
                continue  # Repeated page headings/account details are recorded once.
            seen.add(identity)
            row = ws.max_row + 1
            value, fmt = number_value(text, bool(IDENTIFIER.search(label)))
            for c, item in enumerate((page, label, value), 1):
                if isinstance(item, str):
                    item = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", item)
                cell = ws.cell(row, c, item)
                if isinstance(item, str):
                    cell.data_type = "s"
                    if item.lstrip().startswith(("=", "+", "-", "@")):
                        cell.quotePrefix = True
                cell.alignment = Alignment(vertical="top", wrap_text=True)
            if fmt:
                ws.cell(row, 3).number_format = fmt
        for c in (1, 2, 3):
            length = max(len(str(ws.cell(r, c).value or "")) for r in range(1, ws.max_row + 1))
            ws.column_dimensions[get_column_letter(c)].width = min(88, max(8, length + 2))
        ws.freeze_panes = "A2"
        ws.sheet_view.showGridLines = False
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
        ws.print_area = ws.dimensions
    wb.save(output_path)
