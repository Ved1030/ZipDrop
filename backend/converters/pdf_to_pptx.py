#!/usr/bin/env python3
"""
PDF to PowerPoint (PPTX) conversion using PyMuPDF (fitz) for extraction
and python-pptx for PPTX generation.

Two modes:
1. Visual Fidelity: Each PDF page rendered as high-res image, set as slide background
2. Editable: Extract text, images, and basic shapes as editable PowerPoint objects
"""

import sys
import os
import json
import platform
import traceback
import tempfile
import math
import re
from functools import lru_cache
from importlib.metadata import version, PackageNotFoundError
from io import BytesIO

try:
    import fitz  # PyMuPDF
    PYMUPDF_IMPORT_ERROR = None
except Exception as exc:
    fitz = None
    PYMUPDF_IMPORT_ERROR = exc

try:
    from pptx import Presentation
    from pptx.util import Inches, Pt, Emu
    from pptx.oxml.xmlchemy import OxmlElement
    from pptx.oxml.ns import qn
    from pptx.enum.text import MSO_AUTO_SIZE
    from pptx.dml.color import RGBColor
    from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
    from pptx.enum.shapes import MSO_SHAPE
    PPTX_IMPORT_ERROR = None
except Exception as exc:
    Presentation = None
    PPTX_IMPORT_ERROR = exc

try:
    from PIL import Image
    PIL_IMPORT_ERROR = None
except Exception as exc:
    Image = None
    PIL_IMPORT_ERROR = exc


def check_environment():
    """Report the interpreter and dependency status without converting."""
    errors = []
    warnings = []

    if fitz is None:
        errors.append(f"PyMuPDF: {type(PYMUPDF_IMPORT_ERROR).__name__}: {PYMUPDF_IMPORT_ERROR}")

    if Presentation is None:
        errors.append(f"python-pptx: {type(PPTX_IMPORT_ERROR).__name__}: {PPTX_IMPORT_ERROR}")

    if Image is None:
        warnings.append(f"PIL: {type(PIL_IMPORT_ERROR).__name__}: {PIL_IMPORT_ERROR} (optional for image handling)")

    if errors:
        return {
            "success": False,
            "executable": sys.executable,
            "python_version": platform.python_version(),
            "error": "; ".join(errors),
            "warnings": warnings,
        }

    try:
        pymupdf_version = version("pymupdf")
    except PackageNotFoundError:
        pymupdf_version = "unknown"

    try:
        pptx_version = version("python-pptx")
    except PackageNotFoundError:
        pptx_version = "unknown"

    return {
        "success": True,
        "executable": sys.executable,
        "python_version": platform.python_version(),
        "pymupdf_version": pymupdf_version,
        "pptx_version": pptx_version,
        "warnings": warnings,
    }


def pdf_point_to_emu(points):
    """Convert PDF points (1/72 inch) to EMU (English Metric Units used by python-pptx)."""
    # 1 inch = 72 points = 914400 EMU
    return int(points * 914400 / 72)


def rgb_to_hex(rgb):
    """Convert RGB tuple (0-1 or 0-255) to hex string."""
    if isinstance(rgb, (list, tuple)):
        if max(rgb) <= 1.0:
            rgb = tuple(int(c * 255) for c in rgb)
        return "{:02X}{:02X}{:02X}".format(*rgb[:3])
    return "000000"


def resolve_font(name):
    """Normalize subset names before matching known PostScript font families."""
    name = re.sub(r"^[A-Z]{6}[+]", "", name)
    compact = re.sub(r"[^a-z]", "", name.lower())
    for prefix, family in (("helvetica", "Arial"), ("arial", "Arial"),
                           ("timesnewroman", "Times New Roman"), ("times", "Times New Roman"),
                           ("courier", "Courier New"), ("calibri", "Calibri"),
                           ("cambria", "Cambria"), ("verdana", "Verdana")):
        if compact.startswith(prefix):
            return family
    return re.sub(r"[- ,]?(BoldItalic|BoldOblique|Bold|Italic|Oblique|Regular|PSMT|MT)$", "", name)


@lru_cache(maxsize=128)
def presentation_font(name, bold, italic):
    """Measure the actual substitute face, rather than a PDF glyph bounding box."""
    from PIL import ImageFont
    family = resolve_font(name)
    stems = {"Arial": "arial", "Times New Roman": "times", "Courier New": "cour",
             "Calibri": "calibri", "Cambria": "cambria", "Verdana": "verdana"}
    stem = stems.get(family)
    if stem:
        suffix = ("bi" if bold and italic else "bd" if bold else "i" if italic else "")
        if stem == "calibri" and bold:
            suffix = "z" if italic else "b"
        candidates = [os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts", stem + suffix + ".ttf")]
    else:
        candidates = []
    # Linux deployments normally provide Liberation's metric-compatible substitutes.
    linux_family = {"Arial": "LiberationSans", "Times New Roman": "LiberationSerif",
                    "Courier New": "LiberationMono"}.get(family, "LiberationSans")
    variant = "BoldItalic" if bold and italic else "Bold" if bold else "Italic" if italic else "Regular"
    for directory in ("/usr/share/fonts/truetype/liberation2", "/usr/share/fonts/truetype/liberation"):
        candidates.append(os.path.join(directory, linux_family + "-" + variant + ".ttf"))
    for candidate in candidates:
        if os.path.exists(candidate):
            face = ImageFont.truetype(candidate, 1000)
            return face.getname()[0], face
    # Explicit fallback must be measured and named consistently, never an arbitrary theme face.
    for filename in ("arial.ttf", "DejaVuSans.ttf"):
        try:
            face = ImageFont.truetype(filename, 1000)
            return face.getname()[0], face
        except OSError:
            continue
    raise ValueError("A measurable presentation font is required (Arial or Liberation fonts).")


def span_metrics(span):
    bold, italic = bool(span["flags"] & 16), bool(span["flags"] & 2)
    family, face = presentation_font(span["font"], bold, italic)
    unit = span["size"] / 1000
    ascent, descent = face.getmetrics()
    return family, face.getlength(span["text"]) * unit, ascent * unit, descent * unit


def paragraph_groups(block):
    """Merge aligned source lines, but never bridge columns or unrelated cell text."""
    groups = []
    for line in block["lines"]:
        spans = [s for s in line["spans"] if s["text"]]
        if not spans:
            continue
        # PDF extractors can place separate table cells on the same source line.
        parts = []
        for span in spans:
            if parts and span["bbox"][0] - parts[-1][-1]["bbox"][2] > span["size"] * 1.2:
                parts.append([span])
            elif parts:
                parts[-1].append(span)
            else:
                parts = [[span]]
        for part in parts:
            entry = dict(line, spans=part, bbox=tuple(fitz.Rect(part[0]["bbox"])))
            for span in part[1:]:
                entry["bbox"] = tuple(fitz.Rect(entry["bbox"]) | fitz.Rect(span["bbox"]))
            previous = groups[-1][-1] if groups else None
            delta = part[0]["origin"][1] - previous["spans"][0]["origin"][1] if previous else 0
            size = max(s["size"] for s in part)
            join = (len(parts) == 1 and previous is not None and
                    line.get("dir", (1, 0)) == (1, 0) and previous.get("dir", (1, 0)) == (1, 0) and
                    abs(part[0]["bbox"][0] - previous["bbox"][0]) < .6 and
                    .9 * size <= delta <= 1.8 * size and
                    abs(size - max(s["size"] for s in previous["spans"])) < .1)
            if join:
                groups[-1].append(entry)
            else:
                groups.append([entry])
    return groups


def add_editable_paragraph(slide, page, lines, factor, offset):
    """Explicit line boxes, baseline spacing and per-face advances for PPTX importers."""
    first = lines[0]["spans"][0]
    ascent = max(span_metrics(s)[2] for s in lines[0]["spans"])
    descent = max(span_metrics(s)[3] for s in lines[-1]["spans"])
    origin = fitz.Point(first["origin"]) * page.rotation_matrix
    left = origin.x * factor + offset[0]
    top = origin.y * factor + offset[1] - ascent * factor
    source_width = max(line["bbox"][2] - line["bbox"][0] for line in lines)
    measured_width = max(sum(span_metrics(s)[1] for s in line["spans"]) for line in lines)
    # Spare width protects importers that round advances; wrapping remains disabled.
    width = max(source_width, measured_width) * factor + max(2, first["size"] * .3) * factor
    width = min(width, max(1, page.rect.width * factor + offset[0] - left))
    last_baseline = lines[-1]["spans"][0]["origin"][1]
    height = (last_baseline - first["origin"][1] + ascent + descent + 1) * factor
    box = slide.shapes.add_textbox(*(pdf_point_to_emu(v) for v in (left, top, width, height)))
    tf = box.text_frame
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.word_wrap = False
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.vertical_anchor = MSO_ANCHOR.TOP
    tf._txBody.bodyPr.set("anchorCtr", "0")
    for index, line in enumerate(lines):
        p = tf.paragraphs[0] if index == 0 else tf.add_paragraph()
        p.alignment = PP_ALIGN.LEFT
        # Google Slides also measures the paragraph/end marker. Leaving these at
        # theme defaults can turn an 8pt PDF line into an 18pt line-height box.
        p.font.size = Pt(max(s["size"] for s in line["spans"]) * factor)
        p.font.name = span_metrics(line["spans"][0])[0]
        p.space_before = p.space_after = Pt(0)
        delta = (lines[index + 1]["spans"][0]["origin"][1] - line["spans"][0]["origin"][1]
                 if index + 1 < len(lines) else max(s["size"] for s in line["spans"]) * 1.2)
        p.line_spacing = Pt(delta * factor)
        p._p.get_or_add_pPr().append(OxmlElement("a:buNone"))
        for span in line["spans"]:
            run = p.add_run()
            run.text = span["text"]
            family, advance, _, _ = span_metrics(span)
            run.font.name = family
            run.font.size = Pt(span["size"] * factor)
            run.font.bold = bool(span["flags"] & 16)
            run.font.italic = bool(span["flags"] & 2)
            run.font.color.rgb = RGBColor.from_string(f'{span["color"]:06X}')
            properties = run._r.get_or_add_rPr()
            # PDF span widths include source tracking and horizontal scaling.
            # DrawingML tracking fits the measured substitute without changing font size.
            if len(span["text"]) > 1:
                tracking = ((span["bbox"][2] - span["bbox"][0] - advance) / (len(span["text"]) - 1))
                properties.set("spc", str(round(tracking * factor * 100)))
            for tag in ("a:ea", "a:cs"):
                face = OxmlElement(tag)
                face.set("typeface", family)
                properties.append(face)
        last = line["spans"][-1]
        end = OxmlElement("a:endParaRPr")
        end.set("sz", str(round(last["size"] * factor * 100)))
        end.set("b", "1" if last["flags"] & 16 else "0")
        end.set("i", "1" if last["flags"] & 2 else "0")
        face = OxmlElement("a:latin")
        face.set("typeface", span_metrics(last)[0])
        end.append(face)
        p._p.append(end)
    dx, dy = lines[0].get("dir", (1, 0))
    box.rotation = (-math.degrees(math.atan2(dy, dx)) + page.rotation) % 360
    return box


def convert_pdf_to_pptx_visual_fidelity(input_path, output_path, dpi=200):
    """
    Mode A: Visual Fidelity
    Each PDF page becomes one slide with the page rendered as a high-res background image.
    Preserves exact visual appearance but content is not editable.
    """
    if fitz is None:
        return {"success": False, "error": f"PyMuPDF import failed: {PYMUPDF_IMPORT_ERROR}", "traceback": ""}

    if Presentation is None:
        return {"success": False, "error": f"python-pptx import failed: {PPTX_IMPORT_ERROR}", "traceback": ""}

    try:
        doc = fitz.open(input_path)
        total_pages = doc.page_count

        if total_pages == 0:
            doc.close()
            return {"success": False, "error": "PDF has no pages", "traceback": ""}

        prs = Presentation()

        # Calculate slide dimensions from first page (all pages should be same aspect ratio)
        first_page = doc[0]
        page_width_pt = first_page.rect.width
        page_height_pt = first_page.rect.height

        # Set slide size to match PDF page dimensions
        prs.slide_width = pdf_point_to_emu(page_width_pt)
        prs.slide_height = pdf_point_to_emu(page_height_pt)

        zoom = dpi / 72.0
        mat = fitz.Matrix(zoom, zoom)

        for page_num in range(total_pages):
            page = doc[page_num]

            # Render page to high-res image
            pix = page.get_pixmap(matrix=mat, alpha=False)

            # Save to BytesIO buffer to avoid temp file permission issues on Windows
            img_data = pix.tobytes("png")
            img_buffer = BytesIO(img_data)

            # Add blank slide (use blank layout)
            blank_slide_layout = prs.slide_layouts[6]  # Blank layout
            slide = prs.slides.add_slide(blank_slide_layout)

            _, relationship = slide.part.get_or_add_image_part(img_buffer)
            background = slide._element.cSld.get_or_add_bg()
            for child in list(background):
                background.remove(child)
            properties = OxmlElement("p:bgPr")
            fill = OxmlElement("a:blipFill")
            blip = OxmlElement("a:blip")
            blip.set(qn("r:embed"), relationship)
            fill.append(blip)
            stretch = OxmlElement("a:stretch")
            rectangle = OxmlElement("a:fillRect")
            factor = min(page_width_pt / page.rect.width, page_height_pt / page.rect.height)
            for edge, value in (("l", (page_width_pt-page.rect.width*factor)/(2*page_width_pt)),
                                ("r", (page_width_pt-page.rect.width*factor)/(2*page_width_pt)),
                                ("t", (page_height_pt-page.rect.height*factor)/(2*page_height_pt)),
                                ("b", (page_height_pt-page.rect.height*factor)/(2*page_height_pt))):
                rectangle.set(edge, str(round(value*100000)))
            stretch.append(rectangle)
            fill.append(stretch)
            properties.append(fill)
            properties.append(OxmlElement("a:effectLst"))
            background.append(properties)

        doc.close()
        prs.save(output_path)

        return {
            "success": True,
            "output_path": output_path,
            "slide_count": total_pages,
            "mode": "visual-fidelity",
            "slide_width_pt": page_width_pt,
            "slide_height_pt": page_height_pt,
        }

    except fitz.FileDataError as e:
        return {"success": False, "error": f"Corrupted or invalid PDF: {str(e)}", "traceback": traceback.format_exc()}
    except Exception as e:
        error_msg = str(e)
        if "encrypted" in error_msg.lower() or "permission" in error_msg.lower() or "password" in error_msg.lower():
            return {"success": False, "error": f"PDF is password protected or encrypted: {error_msg}", "traceback": traceback.format_exc()}
        return {"success": False, "error": str(e), "traceback": traceback.format_exc()}


def convert_pdf_to_pptx_editable(input_path, output_path):
    """
    Mode B: Editable PowerPoint
    Extract text, images, and basic elements as editable PPTX objects.
    Best effort reconstruction - may not perfectly match visual fidelity.
    """
    if fitz is None:
        return {"success": False, "error": f"PyMuPDF import failed: {PYMUPDF_IMPORT_ERROR}", "traceback": ""}

    if Presentation is None:
        return {"success": False, "error": f"python-pptx import failed: {PPTX_IMPORT_ERROR}", "traceback": ""}

    try:
        doc = fitz.open(input_path)
        total_pages = doc.page_count

        if total_pages == 0:
            doc.close()
            return {"success": False, "error": "PDF has no pages", "traceback": ""}

        prs = Presentation()

        # Use first page dimensions for slide size
        first_page = doc[0]
        page_width_pt = first_page.rect.width
        page_height_pt = first_page.rect.height

        prs.slide_width = pdf_point_to_emu(page_width_pt)
        prs.slide_height = pdf_point_to_emu(page_height_pt)

        for page_num in range(total_pages):
            page = doc[page_num]

            # Add blank slide
            blank_slide_layout = prs.slide_layouts[6]
            slide = prs.slides.add_slide(blank_slide_layout)

            factor = min(page_width_pt / page.rect.width, page_height_pt / page.rect.height)
            offset = ((page_width_pt-page.rect.width*factor)/2,
                      (page_height_pt-page.rect.height*factor)/2)
            def mapped(rect):
                r = fitz.Rect(rect) * page.rotation_matrix
                return tuple(pdf_point_to_emu(v) for v in (
                    r.x0*factor+offset[0], r.y0*factor+offset[1],
                    max(.1,r.width*factor), max(.1,r.height*factor)))
            # Keep vector rules, panels and table boundaries as editable paths.
            for path in page.get_drawings():
                points = []
                for item in path["items"]:
                    if item[0] == "re":
                        r = item[1]
                        points.extend([r.tl,r.tr,r.br,r.bl,r.tl])
                    elif item[0] == "l":
                        points.extend(item[1:3])
                    elif item[0] == "qu":
                        q = item[1]
                        points.extend([q.ul,q.ur,q.lr,q.ll,q.ul])
                    elif item[0] == "c":
                        p0,p1,p2,p3 = item[1:]
                        for step in range(17):
                            t=step/16
                            points.append(p0*((1-t)**3)+p1*(3*(1-t)**2*t)+p2*(3*(1-t)*t*t)+p3*(t**3))
                if len(points)<2:
                    continue
                coords=[p*page.rotation_matrix for p in points]
                builder=slide.shapes.build_freeform(coords[0].x*factor+offset[0],
                    coords[0].y*factor+offset[1],scale=12700)
                builder.add_line_segments([(p.x*factor+offset[0],p.y*factor+offset[1])
                    for p in coords[1:]],close=path.get("closePath",False))
                shape=builder.convert_to_shape()
                # Theme effects otherwise add shadows to PDF table rules and fills.
                style = shape._element.find(qn('p:style'))
                if style is not None:
                    shape._element.remove(style)
                shape._element.spPr.append(OxmlElement('a:effectLst'))
                if path.get("fill"):
                    shape.fill.solid()
                    shape.fill.fore_color.rgb=RGBColor.from_string(rgb_to_hex(path["fill"]))
                else:
                    shape.fill.background()
                if path.get("color"):
                    shape.line.color.rgb=RGBColor.from_string(rgb_to_hex(path["color"]))
                    shape.line.width=Pt(max(.1,path.get("width",1))*factor)
                else:
                    shape.line.fill.background()
            for block in page.get_text("dict")["blocks"]:
                if block["type"]==1:
                    slide.shapes.add_picture(BytesIO(block["image"]),*mapped(block["bbox"]))
                elif block["type"]==0:
                    for lines in paragraph_groups(block):
                        add_editable_paragraph(slide, page, lines, factor, offset)

        doc.close()
        prs.save(output_path)

        return {
            "success": True,
            "output_path": output_path,
            "slide_count": total_pages,
            "mode": "editable",
            "slide_width_pt": page_width_pt,
            "slide_height_pt": page_height_pt,
        }

    except fitz.FileDataError as e:
        return {"success": False, "error": f"Corrupted or invalid PDF: {str(e)}", "traceback": traceback.format_exc()}
    except Exception as e:
        error_msg = str(e)
        if "encrypted" in error_msg.lower() or "permission" in error_msg.lower() or "password" in error_msg.lower():
            return {"success": False, "error": f"PDF is password protected or encrypted: {error_msg}", "traceback": traceback.format_exc()}
        return {"success": False, "error": str(e), "traceback": traceback.format_exc()}


def convert_pdf_to_pptx(input_path, output_path, mode="editable", dpi=200):
    """Main conversion function with mode selection."""
    if mode == "visual-fidelity":
        return convert_pdf_to_pptx_visual_fidelity(input_path, output_path, dpi)
    else:
        return convert_pdf_to_pptx_editable(input_path, output_path)


def main():
    if len(sys.argv) == 2 and sys.argv[1] == "--check":
        print(json.dumps(check_environment()))
        return

    # Usage: python pdf_to_pptx.py <input.pdf> <output.pptx> [mode] [dpi]
    if len(sys.argv) < 3 or len(sys.argv) > 5:
        print(json.dumps({
            "success": False,
            "error": "Usage: python pdf_to_pptx.py <input.pdf> <output.pptx> [editable|visual-fidelity] [dpi]"
        }))
        sys.exit(1)

    input_path = sys.argv[1]
    output_path = sys.argv[2]
    mode = sys.argv[3] if len(sys.argv) >= 4 else "editable"
    dpi = int(sys.argv[4]) if len(sys.argv) >= 5 else 200

    if mode not in ("editable", "visual-fidelity"):
        print(json.dumps({
            "success": False,
            "error": f"Invalid mode: {mode}. Use 'editable' or 'visual-fidelity'"
        }))
        sys.exit(1)

    if not os.path.exists(input_path):
        print(json.dumps({"success": False, "error": f"Input file not found: {input_path}"}))
        sys.exit(1)

    result = convert_pdf_to_pptx(input_path, output_path, mode, dpi)
    print(json.dumps(result))
    if not result.get("success"):
        sys.exit(1)


if __name__ == "__main__":
    main()
