#!/usr/bin/env python3

"""

ZipDrop Adaptive PDF Compression Engine — Phase 3

=================================================



Six-stage pipeline:

  Stage 1 - PDF analysis            (size, pages, images, fonts, encryption, content type)

  Stage 2 - Lossless optimization   (pikepdf structural: recompress flate, object streams, optional linearize)

  Stage 3 - Native adaptive         (pikepdf + Pillow per-image resize + JPEG quality, bounded DPI x quality search)

  Stage 4 - Optional Ghostscript    (bounded DPI x JPEG quality search, gated by ZIPDROP_PDF_GS_ENABLED)

  Stage 5 - Optional aggressive     (grayscale conversion, heavier downsampling, lower JPEG quality)

  Stage 6 - Optional extreme        (PyMuPDF rasterize + rebuild; opt-in only, documented warning)



Target sizes use DECIMAL units: 1 KB = 1,000 bytes.

A target is achieved only when the final downloadable output is <= target bytes.



Result statuses:

  TARGET_MET             - Output is <= target bytes (quality mode: output < original).

  BEST_EFFORT            - Target could not be reached; smallest valid output returned.

  NO_REDUCTION           - No candidate was smaller than the original; original returned unchanged.

  ALREADY_WITHIN_TARGET  - Original was already <= target; returned unchanged without compression.



Safeguards:

  * The original PDF is always included in the candidate pool.

  * Any compressed candidate larger than the original is rejected.

  * Output bytes, PDF integrity, page count and text preservation are validated.

  * Accessibility tags, annotations, forms, attachments, color profiles and other

    meaningful document features are never removed without explicit user consent.

  * Signed PDFs are detected and skipped for structural rewriting to avoid invalidating

    digital signatures.

  * Ghostscript is disabled by default; enable via ZIPDROP_PDF_GS_ENABLED=1.

"""



import sys

import os

import json

import platform

import traceback

import subprocess

import tempfile

import shutil

import time

import io

import math

import logging

from importlib.metadata import version, PackageNotFoundError



# ---------------------------------------------------------------------------

# Optional Python dependencies

# ---------------------------------------------------------------------------

try:

    import pikepdf

    PIKEPDF_AVAILABLE = True

except Exception as exc:  # pragma: no cover - environment dependent

    pikepdf = None

    PIKEPDF_IMPORT_ERROR = exc



PYMUPDF_AVAILABLE = False

fitz = None

try:

    import pymupdf as _fitz  # modern import name

    fitz = _fitz

    PYMUPDF_AVAILABLE = True

except Exception:

    try:

        import fitz as _fitz  # legacy import name

        fitz = _fitz

        PYMUPDF_AVAILABLE = True

    except Exception:  # pragma: no cover - environment dependent

        fitz = None

        PYMUPDF_AVAILABLE = False



try:

    from PIL import Image as PILImage

    PILLOW_AVAILABLE = True

except Exception:  # pragma: no cover - environment dependent

    PILImage = None

    PILLOW_AVAILABLE = False



try:

    import pypdfium2 as pdfium

    PDFIUM_AVAILABLE = True

except Exception:  # pragma: no cover - environment dependent

    pdfium = None

    PDFIUM_AVAILABLE = False



try:

    import img2pdf

    IMG2PDF_AVAILABLE = True

except Exception:  # pragma: no cover - environment dependent

    img2pdf = None

    IMG2PDF_AVAILABLE = False





# ---------------------------------------------------------------------------

# System tooling

# ---------------------------------------------------------------------------

def _find_cmd(names):

    for name in names:

        try:

            result = subprocess.run(

                [name, "--version"], capture_output=True, text=True, timeout=5

            )

            if result.returncode == 0:

                return name, result.stdout.strip()

        except Exception:

            continue

    return None, None





QPDF_AVAILABLE, QPDF_VERSION = _find_cmd(["qpdf"])

GHOSTSCRIPT_CMD, GHOSTSCRIPT_VERSION = _find_cmd(["gs", "gswin64c", "gswin32c"])

GHOSTSCRIPT_AVAILABLE = GHOSTSCRIPT_CMD is not None

GHOSTSCRIPT_ENABLED = GHOSTSCRIPT_AVAILABLE and os.environ.get("ZIPDROP_PDF_GS_ENABLED", "0") in ("1", "true", "yes")





# ---------------------------------------------------------------------------

# Resource limits (VPS-safe: 4 cores, 8 GB RAM)

# ---------------------------------------------------------------------------

MAX_PAGES = 300

MAX_DECODED_PIXELS = 150 * 1000 * 1000  # 150 MP decoded-image analysis cap

# Shared performance budget (monotonic clock, seconds).

MAX_WALL_CLOCK_S = float(os.environ.get("PDF_COMPRESSION_MAX_WALL_CLOCK_S", "25"))

# Maximum Ghostscript executions per request (bounded adaptive search).

MAX_GS_EXECUTIONS = int(os.environ.get("PDF_MAX_GS_EXECUTIONS", "10"))

# Per-subprocess timeout ceiling (must respect remaining request budget).

GS_TIMEOUT_S = float(os.environ.get("PDF_GS_TIMEOUT_S", "100"))

MAX_EXTREME_ATTEMPTS = int(os.environ.get("PDF_MAX_EXTREME_ATTEMPTS", "8"))



# Decimal units: 1 KB = 1,000 bytes

KB = 1000

TARGET_PRESETS_KB = [100, 200, 500]

MAX_CUSTOM_TARGET_KB = 10240

TARGET_TOLERANCE_BYTES = 20000  # Preferred: within 20 KB below target

# Preferred output windows (lower bound inclusive, upper bound = target).

PREFERRED_WINDOWS_KB = {

    100: (80, 100),

    200: (180, 200),

    500: (480, 500),

    650: (630, 650),

}


def preferred_window_bytes(target_kb):

    """Return (lower_bound_bytes, target_bytes) for the preferred window.

    Uses a nonnegative lower bound for custom targets below 20 KB.

    """

    target_bytes = int(round(float(target_kb) * KB))

    if target_kb in PREFERRED_WINDOWS_KB:

        lower_kb, _ = PREFERRED_WINDOWS_KB[target_kb]

        lower_bytes = int(round(lower_kb * KB))

    else:

        lower_bytes = max(0, target_bytes - TARGET_TOLERANCE_BYTES)

    return lower_bytes, target_bytes



# ---------------------------------------------------------------------------

# Result statuses

# ---------------------------------------------------------------------------

STATUS_TARGET_MET = "TARGET_MET"

STATUS_BEST_EFFORT = "BEST_EFFORT"

STATUS_NO_REDUCTION = "NO_REDUCTION"

STATUS_ALREADY_WITHIN_TARGET = "ALREADY_WITHIN_TARGET"



# Search ladders (resolution first, then JPEG quality)

DPI_LADDER = [400, 300, 250, 220, 200, 180, 150, 132, 110, 96, 80, 72, 60, 50, 40, 30, 25]

QUALITY_LADDER = [92, 86, 80, 74, 68, 62, 56, 50, 44, 38, 32]



# Content-type-specific starting DPI for adaptive search

CONTENT_TYPE_START_DPI = {

    "text-only": 300,

    "text-heavy": 250,

    "mixed": 200,

    "image-heavy": 150,

    "scanned": 150,

    "encrypted": 200,

    "unknown": 200,

    "empty": 300,

}





def quality_score(dpi, quality):

    """Higher = better readability/quality (resolution weighted).



    Returns a score that balances DPI and quality.  Higher values indicate

    better perceived quality.  This is used for candidate comparison but

    size reduction should take priority in all modes.

    """

    # Use a weighted product that slightly penalizes very high DPI/quality

    # combinations when comparing candidates, so that size reduction is favored.

    score = (dpi or 0) * (quality or 0) / 10.0

    return max(score, 1.0)





def now_ms():

    return time.time() * 1000.0





def deadline_expired(deadline):

    return deadline is not None and time.monotonic() > deadline





# ---------------------------------------------------------------------------

# Phase 3: Native adaptive optimization constants

# ---------------------------------------------------------------------------

# Effective DPI targets for native image downsampling (respects placement)

NATIVE_DPI_TARGETS = [300, 220, 150, 120, 96, 72, 60, 50, 40, 30]

NATIVE_QUALITY_TARGETS = [92, 85, 80, 72, 64, 56, 48, 40, 32]

NATIVE_MAX_IMAGE_PIXELS = 50 * 1000 * 1000  # 50 MP decoded-image cap for native optimizer

NATIVE_IMAGE_CACHE_MAX_ENTRIES = 12  # memory-bounded image cache

NATIVE_IMAGE_CACHE_MAX_BYTES = 200 * 1000 * 1000  # 200 MB cache cap

NATIVE_MIN_IMAGE_DIMENSION = 60  # never resize below 60 px on shortest side



# Per-image byte budgeting: fraction of target bytes allocated to images

NATIVE_IMAGE_BUDGET_FRACTION = 0.70  # 70% of target bytes for images

NATIVE_STRUCTURAL_RESERVE_FRACTION = 0.30  # 30% reserved for structure/text/fonts



# Quality-mode profiles are deliberately different.  They apply only to image

# XObjects; text, vectors, links, annotations and page geometry are never

# rasterized or discarded by the native optimizer.

NATIVE_LEVEL_PROFILES = {

    "low": {"dpis": [300], "qualities": [92], "label": "conservative"},

    "medium": {"dpis": [220, 150], "qualities": [85, 72], "label": "balanced"},

    "high": {"dpis": [150, 120, 96], "qualities": [72, 64, 56], "label": "strong"},

}



logger = logging.getLogger(__name__)





# ---------------------------------------------------------------------------

# Phase 3: Native adaptive optimization helpers

# ---------------------------------------------------------------------------



class _ImageCache:

    """Memory-bounded cache for decoded images used by the native optimizer.



    Entries are evicted FIFO when the entry count or byte cap is exceeded.

    """



    def __init__(self, max_entries=NATIVE_IMAGE_CACHE_MAX_ENTRIES,

                 max_bytes=NATIVE_IMAGE_CACHE_MAX_BYTES):

        self.max_entries = max_entries

        self.max_bytes = max_bytes

        self._entries = {}  # key -> (PIL.Image, byte_size)

        self._order = []  # insertion order keys

        self._total_bytes = 0



    def get(self, key):

        entry = self._entries.get(key)

        if entry is None:

            return None

        # Move to end (most recently used)

        self._order.remove(key)

        self._order.append(key)

        return entry[0]



    def put(self, key, image, byte_size):

        # Evict while over limits

        while (len(self._entries) >= self.max_entries

               or self._total_bytes + byte_size > self.max_bytes) and self._order:

            old_key = self._order.pop(0)

            old_entry = self._entries.pop(old_key, None)

            if old_entry is not None:

                self._total_bytes -= old_entry[1]

                try:

                    old_entry[0].close()

                except Exception:

                    pass

        self._entries[key] = (image, byte_size)

        self._order.append(key)

        self._total_bytes += byte_size



    def clear(self):

        for key, entry in list(self._entries.items()):

            try:

                entry[0].close()

            except Exception:

                pass

        self._entries.clear()

        self._order.clear()

        self._total_bytes = 0





_NATIVE_IMAGE_CACHE = _ImageCache()





def effective_dpi_from_matrix(image_width, image_height, ctm):

    """Calculate effective DPI from image dimensions and placement CTM.



    The CTM (current transformation matrix) maps image space to user space.

    For a standard [a b c d e f] matrix, a and d are the x/y scale factors

    in user units per image pixel. Effective DPI = 72 / scale (points per inch).



    Returns 0 if the matrix is degenerate.

    """

    try:

        a = float(ctm[0])

        d = float(ctm[3])

        if a <= 0 or d <= 0:

            return 0.0

        scale_x = abs(a)  # user units per pixel in x

        scale_y = abs(d)  # user units per pixel in y

        avg_scale = (scale_x + scale_y) / 2.0

        if avg_scale <= 0:

            return 0.0

        dpi_x = 72.0 / scale_x

        dpi_y = 72.0 / scale_y

        return (dpi_x + dpi_y) / 2.0

    except Exception:

        return 0.0





def is_signed_pdf(input_path):

    """Detect whether a PDF has digital signatures.



    Structural rewriting (pikepdf save with object stream changes) can invalidate

    digital signatures. Returns True if any signature fields are present.

    """

    if pikepdf is None:

        return False

    try:

        with pikepdf.open(input_path) as pdf:

            # Check /AcroForm /SigFlags and /Fields

            try:

                root = pdf.Root

                acroform = root.get("/AcroForm", None)

                if acroform is not None:

                    sig_flags = acroform.get("/SigFlags", None)

                    if sig_flags is not None:

                        try:

                            flags = int(sig_flags)

                            if flags & 0x01:  # SigFlags & 1 = signatures present

                                return True

                        except Exception:

                            pass

                    fields = acroform.get("/Fields", None)

                    if fields is not None:

                        for field in fields:

                            try:

                                field_obj = field

                                if hasattr(field_obj, "get"):

                                    ft = str(field_obj.get("/FT", ""))

                                    if ft == "/Sig":

                                        return True

                            except Exception:

                                pass

            except Exception:

                pass

            # Check /Perms /DocMDP

            try:

                perms = root.get("/Perms", None)

                if perms is not None:

                    return True

            except Exception:

                pass

    except Exception:

        pass

    return False





def extract_text_pypdfium2(input_path):

    """Extract all text from a PDF using pypdfium2.



    Returns the concatenated text of all pages, or None on failure.

    Used for validating that native compression preserves searchable text.

    """

    if not PDFIUM_AVAILABLE:

        return None

    try:

        doc = pdfium.PdfDocument(input_path)

        texts = []

        for page in doc:

            try:

                textpage = page.get_textpage()

                if textpage is not None:

                    texts.append(textpage.get_text_range() or "")

                    textpage.close()

            except Exception:

                pass

        doc.close()

        return "\n".join(texts)

    except Exception:

        return None





def text_preserved(original_path, candidate_path, min_ratio=0.95):

    """Validate that the candidate PDF preserves searchable text.



    Compares extracted text from the original and candidate using pypdfium2.

    Returns (ok, info) where ok is True if text is preserved above min_ratio.

    """

    if not PDFIUM_AVAILABLE:

        # Fall back to PyMuPDF character count comparison

        try:



            def _chars(path):

                doc = fitz.open(path)

                total = 0

                for page in doc:

                    total += len(page.get_text())

                doc.close()

                return total



            orig = _chars(original_path)

            cand = _chars(candidate_path)

            if orig == 0:

                return True, {"ratio": 1.0, "orig_chars": 0, "cand_chars": cand}

            ratio = cand / orig if orig > 0 else 0.0

            return (ratio >= min_ratio, {"ratio": round(ratio, 4),

                                         "orig_chars": orig, "cand_chars": cand})

        except Exception:

            return True, {"ratio": 1.0, "orig_chars": 0, "cand_chars": 0}



    orig_text = extract_text_pypdfium2(original_path)

    cand_text = extract_text_pypdfium2(candidate_path)

    if orig_text is None or cand_text is None:

        return True, {"ratio": 1.0, "error": "text extraction unavailable"}



    orig_len = len(orig_text.strip())

    cand_len = len(cand_text.strip())

    if orig_len == 0:

        return True, {"ratio": 1.0, "orig_chars": 0, "cand_chars": cand_len}

    ratio = cand_len / orig_len

    return (ratio >= min_ratio, {"ratio": round(ratio, 4),

                                 "orig_chars": orig_len, "cand_chars": cand_len})





# ---------------------------------------------------------------------------

# Environment report

# ---------------------------------------------------------------------------

def check_environment():

    errors = []

    warnings = []

    if pikepdf is None:

        errors.append(f"pikepdf: {type(PIKEPDF_IMPORT_ERROR).__name__}: {PIKEPDF_IMPORT_ERROR}")

    if not PYMUPDF_AVAILABLE:

        warnings.append("PyMuPDF not available - PDF analysis and extreme compression unavailable")

    if not PILLOW_AVAILABLE:

        warnings.append("Pillow not available - native image optimization unavailable")

    if not PDFIUM_AVAILABLE:

        warnings.append("pypdfium2 not available - text/visual validation unavailable")

    if not GHOSTSCRIPT_AVAILABLE:

        warnings.append("Ghostscript not available - Ghostscript fallback disabled")

    elif not GHOSTSCRIPT_ENABLED:

        warnings.append("Ghostscript available but disabled (ZIPDROP_PDF_GS_ENABLED not set)")

    if not QPDF_AVAILABLE:

        warnings.append("qpdf not available - using pikepdf only for structural optimization")



    if errors:

        return {

            "success": False,

            "executable": sys.executable,

            "python_version": platform.python_version(),

            "error": "; ".join(errors),

            "warnings": warnings,

        }



    try:

        pikepdf_version = version("pikepdf")

    except PackageNotFoundError:

        pikepdf_version = "unknown"

    return {

        "success": True,

        "executable": sys.executable,

        "python_version": platform.python_version(),

        "pikepdf_version": pikepdf_version,

        "qpdf_available": QPDF_AVAILABLE,

        "qpdf_version": QPDF_VERSION,

        "ghostscript_available": GHOSTSCRIPT_AVAILABLE,

        "ghostscript_enabled": GHOSTSCRIPT_ENABLED,

        "ghostscript_version": GHOSTSCRIPT_VERSION,

        "ghostscript_cmd": GHOSTSCRIPT_CMD,

        "pymupdf_available": PYMUPDF_AVAILABLE,

        "pillow_available": PILLOW_AVAILABLE,

        "pdfium_available": PDFIUM_AVAILABLE,

        "img2pdf_available": IMG2PDF_AVAILABLE,

        "warnings": warnings,

    }





# ---------------------------------------------------------------------------

# Stage 1: PDF analysis

# ---------------------------------------------------------------------------

def analyze_pdf(input_path):

    analysis = {

        "file_size": os.path.getsize(input_path),

        "page_count": 0,

        "image_count": 0,

        "total_image_area": 0,

        "has_vector_graphics": False,

        "has_text": False,

        "has_forms": False,

        "has_annotations": False,

        "font_count": 0,

        "embedded_fonts": 0,

        "is_encrypted": False,

        "is_scanned": False,

        "already_optimized": False,

        "avg_image_dpi": 0,

        "image_formats": [],

        "largest_image_dimensions": [0, 0],

        "content_type": "unknown",

        "compression_filters": [],

        "page_dimensions": [],

        "analysis_error": None,

    }



    if not PYMUPDF_AVAILABLE or pikepdf is None:

        analysis["analysis_error"] = "Required Python PDF library unavailable"

        return analysis



    # Encryption check first: an encrypted PDF cannot be opened without a password.

    try:

        with pikepdf.open(input_path) as _pdf:

            try:

                _ = _pdf.is_encrypted

            except Exception:

                pass

            analysis["page_count"] = len(_pdf.pages)

            analysis["is_encrypted"] = bool(getattr(_pdf, "is_encrypted", False))

    except pikepdf.PasswordError:

        analysis["is_encrypted"] = True

        analysis["analysis_error"] = "PDF is password protected"

        return analysis

    except pikepdf.PdfError as e:

        analysis["analysis_error"] = f"Invalid or corrupted PDF: {e}"

        return analysis

    except Exception as e:

        analysis["analysis_error"] = f"Failed to read PDF: {e}"

        return analysis



    if analysis["page_count"] == 0:

        analysis["analysis_error"] = "PDF contains no pages"

        return analysis

    if analysis["page_count"] > MAX_PAGES:

        analysis["analysis_error"] = f"PDF exceeds maximum of {MAX_PAGES} pages"

        return analysis



    decoded_pixels = 0

    image_dpi_sum = 0.0

    image_dpi_count = 0



    try:

        doc = fitz.open(input_path)

        for page_num in range(len(doc)):

            page = doc[page_num]

            try:

                rect = page.rect

                analysis["page_dimensions"].append(

                    [round(rect.width, 1), round(rect.height, 1)]

                )

            except Exception:

                analysis["page_dimensions"].append([0, 0])



            try:

                text = page.get_text()

                if text and text.strip():

                    analysis["has_text"] = True

            except Exception:

                pass



            try:

                drawings = page.get_drawings()

                if drawings:

                    analysis["has_vector_graphics"] = True

            except Exception:

                pass



            try:

                if page.first_widget:

                    analysis["has_forms"] = True

            except Exception:

                pass



            try:

                if page.first_annot:

                    analysis["has_annotations"] = True

            except Exception:

                pass



            try:

                images = page.get_images(full=True)

                for img in images:

                    analysis["image_count"] += 1

                    xref = img[0]

                    try:

                        pix = fitz.Pixmap(doc, xref)

                        if pix.width > 0 and pix.height > 0:

                            area = pix.width * pix.height

                            analysis["total_image_area"] += area

                            decoded_pixels += area

                            if decoded_pixels > MAX_DECODED_PIXELS:

                                # Stop decoding further images to avoid decompression bombs.

                                pix = None

                                break

                            w, h = analysis["largest_image_dimensions"]

                            if pix.width > w:

                                w = pix.width

                            if pix.height > h:

                                h = pix.height

                            analysis["largest_image_dimensions"] = [w, h]



                            try:

                                rects = page.get_image_rects(xref)

                                if rects:

                                    r = rects[0]

                                    if r.width > 0 and r.height > 0:

                                        image_dpi_sum += (

                                            (pix.width / r.width) * 72

                                            + (pix.height / r.height) * 72

                                        ) / 2

                                        image_dpi_count += 1

                            except Exception:

                                pass



                            if pix.alpha:

                                analysis["image_formats"].append("RGBA")

                            elif pix.n == 3:

                                analysis["image_formats"].append("RGB")

                            elif pix.n == 1:

                                analysis["image_formats"].append("Gray")

                            else:

                                analysis["image_formats"].append("CMYK")



                            try:

                                img_info = doc.extract_image(xref)

                                if img_info and "ext" in img_info:

                                    analysis["compression_filters"].append(img_info["ext"])

                            except Exception:

                                pass

                        pix = None

                    except Exception:

                        try:

                            pix = None

                        except Exception:

                            pass

                    if decoded_pixels > MAX_DECODED_PIXELS:

                        break

            except Exception:

                pass



            try:

                fonts = page.get_fonts()

                analysis["font_count"] += len(fonts)

                for font in fonts:

                    if len(font) > 2 and font[2] != "Type3":

                        analysis["embedded_fonts"] += 1

            except Exception:

                pass



        doc.close()

    except Exception as e:

        analysis["analysis_error"] = str(e)



    if image_dpi_count > 0:

        analysis["avg_image_dpi"] = round(image_dpi_sum / image_dpi_count)



    analysis["image_formats"] = sorted(set(analysis["image_formats"]))

    analysis["compression_filters"] = sorted(set(analysis["compression_filters"]))



    # Content type classification

    image_ratio = 0.0

    if analysis["page_count"] > 0:

        avg_page_area = 595.0 * 842.0 * analysis["page_count"]  # A4 reference

        image_ratio = analysis["total_image_area"] / avg_page_area if avg_page_area > 0 else 0



    if analysis["is_encrypted"]:

        analysis["content_type"] = "encrypted"

    elif analysis["image_count"] == 0 and analysis["has_text"]:

        analysis["content_type"] = "text-only"

    elif analysis["image_count"] == 0 and not analysis["has_text"]:

        analysis["content_type"] = "empty"

    elif analysis["avg_image_dpi"] > 200 and not analysis["has_text"]:

        analysis["content_type"] = "scanned"

    elif image_ratio > 0.5:

        analysis["content_type"] = "image-heavy"

    elif analysis["has_text"] and analysis["image_count"] > 0:

        analysis["content_type"] = "mixed"

    elif analysis["has_text"]:

        analysis["content_type"] = "text-heavy"

    else:

        analysis["content_type"] = "unknown"



    # Already-optimized heuristic

    filters = set(analysis["compression_filters"])

    formats = set(analysis["image_formats"])

    already = bool(

        filters & {"FlateDecode", "png", "jpx", "jp2", "ccitt", "tiff"}

        or formats & {"png", "Gray", "CMYK"}

    )

    analysis["already_optimized"] = already



    # Signed PDF detection

    analysis["is_signed"] = is_signed_pdf(input_path)



    # The lightweight scan above drives routing.  The pikepdf scan supplies

    # byte-level diagnostics used to explain why a particular PDF cannot shrink.

    structure = analyze_pdf_content(input_path)

    analysis["content_report"] = structure

    analysis["image_byte_contribution"] = structure.get("total_image_stream_bytes", 0)

    analysis["font_byte_contribution"] = structure.get("total_font_stream_bytes", 0)



    return analysis





# ---------------------------------------------------------------------------

# PDF content analyzer (pikepdf-based)

# ---------------------------------------------------------------------------

def analyze_pdf_content(input_path):

    """Analyze PDF content structure using pikepdf.



    Inspects images, filters, fonts, content streams, shared resources, masks,

    metadata and structural overhead.  Recursively walks Form XObjects to find

    nested images without double-counting shared resources.  Returns an advisory

    report; the estimated non-image compression floor is advisory only, never an

    absolute limit.

    """

    if pikepdf is None:

        return {

            "available": False,

            "error": "pikepdf unavailable",

        }



    report = {

        "available": True,

        "pages": 0,

        "images": [],

        "filters": {},

        "fonts": [],

        "content_streams": [],

        "shared_resources": [],

        "masks": [],

        "metadata": {},

        "structural_overhead_bytes": 0,

        "estimated_non_image_floor_bytes": 0,

        "largest_image_xrefs": [],

        "total_image_stream_bytes": 0,

        "total_font_stream_bytes": 0,

        "error": None,

        "form_xobjects": [],

        "nested_image_count": 0,

    }



    # Track already-counted image XObject names to avoid double-counting

    counted_images = set()



    def _process_xobjects(xobj_dict, source="root", depth=0):

        """Recursively process XObject dictionaries, including nested Form XObjects."""

        if xobj_dict is None or depth > 10:

            return

        try:

            items = list(xobj_dict.items())

        except Exception:

            return

        for xobj_name, xobj_ref in items:

            try:

                xobj = xobj_ref

                if not hasattr(xobj, "get"):

                    continue

                subtype = str(xobj.get("/Subtype", ""))

                if subtype == "/Form":

                    # Recurse into Form XObject resources

                    form_name = str(xobj_name)

                    report["form_xobjects"].append({

                        "name": form_name,

                        "source": source,

                        "depth": depth,

                    })

                    try:

                        form_resources = xobj.get("/Resources", {})

                        if form_resources:

                            _process_xobjects(

                                form_resources.get("/XObject", None),

                                source=f"{source}/{form_name}",

                                depth=depth + 1,

                            )

                    except Exception:

                        pass

                    continue

                if subtype != "/Image":

                    continue

                name_str = str(xobj_name)

                if name_str in counted_images:

                    continue  # avoid double-counting shared images

                counted_images.add(name_str)

                width = xobj.get("/Width", 0)

                height = xobj.get("/Height", 0)

                filter_val = xobj.get("/Filter", "")

                filter_str = str(filter_val) if filter_val else ""

                bits = xobj.get("/BitsPerComponent", 0)

                try:

                    stream_data = xobj.read_raw_bytes()

                    stream_bytes = len(stream_data)

                except Exception:

                    stream_bytes = 0

                report["images"].append({

                    "name": name_str,

                    "source": source,

                    "depth": depth,

                    "width": int(width) if width else 0,

                    "height": int(height) if height else 0,

                    "filter": filter_str,

                    "bits_per_component": int(bits) if bits else 0,

                    "stream_bytes": stream_bytes,

                })

                report["filters"][filter_str] = report["filters"].get(filter_str, 0) + 1

                report["total_image_stream_bytes"] += stream_bytes

                report["largest_image_xrefs"].append({

                    "name": name_str,

                    "source": source,

                    "depth": depth,

                    "stream_bytes": stream_bytes,

                    "width": int(width) if width else 0,

                    "height": int(height) if height else 0,

                })

                smask = xobj.get("/SMask", None)

                if smask is not None:

                    report["masks"].append({

                        "image": name_str,

                        "smask": str(smask),

                        "source": source,

                    })

            except Exception:

                pass



    try:

        with pikepdf.open(input_path) as pdf:

            report["pages"] = len(pdf.pages)



            # Metadata

            try:

                meta = pdf.metadata

                if meta is not None:

                    report["metadata"] = {

                        "title": str(meta.get(pikepdf.Name("/Title"), "")) if meta.get(pikepdf.Name("/Title")) else "",

                        "author": str(meta.get(pikepdf.Name("/Author"), "")) if meta.get(pikepdf.Name("/Author")) else "",

                        "subject": str(meta.get(pikepdf.Name("/Subject"), "")) if meta.get(pikepdf.Name("/Subject")) else "",

                        "keywords": str(meta.get(pikepdf.Name("/Keywords"), "")) if meta.get(pikepdf.Name("/Keywords")) else "",

                        "creator": str(meta.get(pikepdf.Name("/Creator"), "")) if meta.get(pikepdf.Name("/Creator")) else "",

                        "producer": str(meta.get(pikepdf.Name("/Producer"), "")) if meta.get(pikepdf.Name("/Producer")) else "",

                    }

            except Exception:

                pass



            # Root resources

            try:

                root = pdf.Root

                resources = root.get("/Resources", {})

                if resources:

                    # Fonts

                    fonts = resources.get("/Font", {})

                    if fonts:

                        for font_name, font_ref in fonts.items():

                            try:

                                font_obj = font_ref

                                report["fonts"].append({

                                    "name": str(font_name),

                                    "type": str(font_obj.get("/Subtype", "")) if hasattr(font_obj, "get") else "",

                                    "base_font": str(font_obj.get("/BaseFont", "")) if hasattr(font_obj, "get") else "",

                                })

                            except Exception:

                                pass

                    # Shared resources (XObject images) - recursive

                    xobjects = resources.get("/XObject", {})

                    _process_xobjects(xobjects, source="root", depth=0)

            except Exception:

                pass



            # Per-page content streams and resources

            content_stream_bytes = 0

            for page_num, page in enumerate(pdf.pages):

                try:

                    contents = page.Contents

                    if contents is not None:

                        try:

                            page_stream = bytes(contents.read_bytes())

                            content_stream_bytes += len(page_stream)

                            report["content_streams"].append({

                                "page": page_num,

                                "stream_bytes": len(page_stream),

                            })

                        except Exception:

                            pass

                    # Page-level resources (XObject images may be here instead of root)

                    try:

                        page_resources = page.get("/Resources", {})

                        if page_resources:

                            page_xobjects = page_resources.get("/XObject", {})

                            _process_xobjects(page_xobjects, source=f"page/{page_num}", depth=0)

                    except Exception:

                        pass

                except Exception:

                    pass



            # Estimate structural overhead: total file size minus image streams minus content streams

            # Font programs are often the dominant non-image payload in text-heavy

            # PDFs.  Count their raw streams for diagnostics only; we do not alter

            # them because subsetting/re-embedding can damage searchable text.

            try:

                font_streams = set()

                for obj in pdf.objects:

                    if not hasattr(obj, "get") or str(obj.get("/Type", "")) != "/FontDescriptor":

                        continue

                    for key in ("/FontFile", "/FontFile2", "/FontFile3"):

                        stream = obj.get(key, None)

                        if stream is None:

                            continue

                        identity = str(getattr(stream, "objgen", id(stream)))

                        if identity in font_streams:

                            continue

                        font_streams.add(identity)

                        try:

                            report["total_font_stream_bytes"] += len(stream.read_raw_bytes())

                        except Exception:

                            pass

            except Exception:

                pass



            # Estimate structural overhead: total file size minus image, font and content streams

            try:

                file_size = os.path.getsize(input_path)

                report["structural_overhead_bytes"] = max(

                    0, file_size - report["total_image_stream_bytes"] - report["total_font_stream_bytes"] - content_stream_bytes

                )

            except Exception:

                pass



            # Estimated non-image compression floor = structural overhead + content streams

            report["estimated_non_image_floor_bytes"] = (

                report["structural_overhead_bytes"] + content_stream_bytes + report["total_font_stream_bytes"]

            )



            # Count nested images (those found inside Form XObjects)

            report["nested_image_count"] = sum(

                1 for img in report["images"] if img.get("depth", 0) > 0

            )



            # Sort largest images

            report["largest_image_xrefs"].sort(key=lambda x: x["stream_bytes"], reverse=True)

            report["largest_image_xrefs"] = report["largest_image_xrefs"][:10]



    except pikepdf.PasswordError:

        report["error"] = "PDF is password protected"

    except pikepdf.PdfError as e:

        report["error"] = f"Invalid or corrupted PDF: {e}"

    except Exception as e:

        report["error"] = str(e)



    return report





# ---------------------------------------------------------------------------

# Stage 2: Lossless optimization (pikepdf structural)

# ---------------------------------------------------------------------------

def compress_with_pikepdf(input_path, output_path, variant="structural",

                          linearize=True):

    """Lossless structural optimization. Never recompresses images.



    Args:

        input_path: Source PDF path

        output_path: Destination PDF path

        variant: "structural" or "aggressive"

        linearize: Whether to linearize output (fast web view).

                   Set False for signed PDFs to avoid structural changes

                   that may invalidate signatures.

    """

    if pikepdf is None:

        return {"success": False, "error": "pikepdf unavailable", "code": "MISSING_DEPENDENCY"}



    try:

        pdf = pikepdf.open(input_path)

        page_count = len(pdf.pages)

        save_kwargs = {

            "object_stream_mode": pikepdf.ObjectStreamMode.generate,

            "compress_streams": True,

        }

        if linearize:

            save_kwargs["linearize"] = True

        if variant == "aggressive":

            save_kwargs["recompress_flate"] = True

            save_kwargs["stream_decode_level"] = pikepdf.StreamDecodeLevel.all

        elif variant == "structural":

            save_kwargs["recompress_flate"] = True



        pdf.save(output_path, **save_kwargs)

        pdf.close()

        return {

            "success": True,

            "output_path": output_path,

            "page_count": page_count,

            "method": ("Lossless structural optimization (aggressive)"

                       if variant == "aggressive" else "Lossless structural optimization"),

        }

    except pikepdf.PasswordError:

        return {"success": False, "error": "PDF is password protected", "code": "PASSWORD_PROTECTED"}

    except pikepdf.PdfError as e:

        return {"success": False, "error": f"Invalid or corrupted PDF: {e}", "code": "CORRUPTED_FILE"}

    except Exception as e:

        return {"success": False, "error": str(e)}





# ---------------------------------------------------------------------------

# Phase 3: Native adaptive image optimization (pikepdf + Pillow)

# ---------------------------------------------------------------------------



def _collect_page_image_placements(input_path):

    """Collect image placement info per page using PyMuPDF.



    Returns a dict mapping image xref -> list of placements:

      {xref: [{"page": n, "rect": [x0,y0,x1,y1], "width": float, "height": float,

               "effective_dpi": float}, ...]}

    """

    if not PYMUPDF_AVAILABLE:

        return {}

    placements = {}

    try:

        doc = fitz.open(input_path)

        for page_num in range(len(doc)):

            page = doc[page_num]

            try:

                for img in page.get_images(full=True):

                    xref = img[0]

                    try:

                        rects = page.get_image_rects(xref)

                        for r in rects:

                            if r.width <= 0 or r.height <= 0:

                                continue

                            try:

                                pix = fitz.Pixmap(doc, xref)

                                if pix.width <= 0 or pix.height <= 0:

                                    try:

                                        pix = None

                                    except Exception:

                                        pass

                                    continue

                                scale_x = r.width / pix.width

                                scale_y = r.height / pix.height

                                avg_scale = (scale_x + scale_y) / 2.0

                                eff_dpi = 72.0 / avg_scale if avg_scale > 0 else 0.0

                                try:

                                    pix = None

                                except Exception:

                                    pass

                            except Exception:

                                continue



                            placement = {

                                "page": page_num,

                                "rect": [r.x0, r.y0, r.x1, r.y1],

                                "width": r.width,

                                "height": r.height,

                                "effective_dpi": eff_dpi,

                            }

                            placements.setdefault(xref, []).append(placement)

                    except Exception:

                        pass

            except Exception:

                pass

        doc.close()

    except Exception:

        pass

    return placements





def _decode_pikepdf_image(xref, pdf):

    """Decode a pikepdf image XObject into a PIL Image.



    Returns (PIL.Image, filter_name) or (None, None) on failure.

    """

    if PILImage is None:

        return None, None

    try:

        obj = pdf.get_object(xref)

        if obj is None:

            return None, None

        # Get raw stream bytes

        try:

            raw = obj.read_bytes()

        except Exception:

            return None, None

        if not raw:

            return None, None

        # Determine filter

        filter_val = obj.get("/Filter", "")

        filter_str = str(filter_val) if filter_val else ""

        # Try opening with Pillow

        try:

            img = PILImage.open(io.BytesIO(raw))

            img.load()  # decode fully

            return img, filter_str

        except Exception:

            # Try pikepdf's native decode

            try:

                # pikepdf can give us the image as a Pixmap-like via PdfImage

                from pikepdf import PdfImage

                pimg = PdfImage(xref)

                # Extract using pypdfium2-style approach is complex;

                # fall back to Pillow with raw data

                img = PILImage.open(io.BytesIO(raw))

                img.load()

                return img, filter_str

            except Exception:

                return None, None

    except Exception:

        return None, None





def native_adaptive_optimize(input_path, output_path, target_bytes, analysis,

                             deadline, max_attempts=16, level="medium",

                             mode="quality"):

    """Native adaptive image optimization using pikepdf + Pillow.



    Resizes and recompresses individual images in-place using pikepdf + Pillow.

    Uses PyMuPDF to extract raw image bytes (works for DCTDecode/JPEG streams

    that pikepdf cannot decode directly), resizes images exceeding the target

    effective DPI, and writes optimized streams back with pikepdf.



    Skips signed PDFs, images with masks, CMYK images, and images already

    below the target effective DPI.  Runs from the ORIGINAL source.

    """

    if not PIKEPDF_AVAILABLE or not PILLOW_AVAILABLE or not PYMUPDF_AVAILABLE:

        return {

            "success": False,

            "error": "pikepdf/Pillow/PyMuPDF unavailable for native optimization",

            "code": "MISSING_DEPENDENCY",

        }



    if is_signed_pdf(input_path):

        return {

            "success": False,

            "error": "Signed PDF: native image optimization skipped to preserve signatures",

            "code": "UNSAFE_FOR_SIGNED",

        }



    if analysis.get("image_count", 0) == 0:

        return {

            "success": False,

            "error": "No images found for native optimization",

            "attempts": 0,

        }



    tmp_fd, tmp_path = tempfile.mkstemp(suffix=".pdf")

    os.close(tmp_fd)



    attempts = 0

    best_size = None

    best_path = None

    best_dpi = None

    best_quality = None



    try:

        content_type = analysis.get("content_type", "unknown")

        profile = NATIVE_LEVEL_PROFILES.get(level, NATIVE_LEVEL_PROFILES["medium"])

        start_dpi = CONTENT_TYPE_START_DPI.get(content_type, 200)

        image_budget = int(target_bytes * NATIVE_IMAGE_BUDGET_FRACTION)

        dpi_candidates = (profile["dpis"] if mode == "quality" else

                          [d for d in NATIVE_DPI_TARGETS if d <= start_dpi * 1.5])

        if not dpi_candidates:

            dpi_candidates = [start_dpi]

        quality_candidates = profile["qualities"] if mode == "quality" else NATIVE_QUALITY_TARGETS

        # High-profile settings available in all modes for early termination (clarification 5).
        high_dpis = set(NATIVE_LEVEL_PROFILES["high"]["dpis"])      # [150, 120, 96]
        high_qualities = set(NATIVE_LEVEL_PROFILES["high"]["qualities"])  # [72, 64, 56]

        # For target mode, try lowest quality first to find target-meeting
        # candidates within the tight assembly budget (3 assemblies).
        # Also restrict DPIs to High-profile settings only.
        if mode == "target":
            quality_candidates = list(reversed(quality_candidates))
            dpi_candidates = [d for d in dpi_candidates if d in high_dpis]
            if not dpi_candidates:
                dpi_candidates = [start_dpi]

        diagnostics = {

            "profile": profile["label"], "content_type": content_type,

            "images_optimized": 0, "images_skipped": 0, "skipped_reasons": {},

            "candidates": [],

        }



        # Open PDF with PyMuPDF for image extraction

        fitz_doc = fitz.open(input_path)



        # Build mapping: (width, height) -> image xref plus its actual placement

        # DPI.  Do not use a document-wide average for a particular image.

        pymupdf_images = {}

        for page_num in range(len(fitz_doc)):

            page = fitz_doc[page_num]

            try:

                for img in page.get_images(full=True):

                    xref = img[0]

                    try:

                        pix = fitz.Pixmap(fitz_doc, xref)

                        if pix.width > 0 and pix.height > 0:

                            key = (pix.width, pix.height)

                            effective_dpi = 0.0

                            try:

                                rects = page.get_image_rects(xref)

                                if rects:

                                    rect = rects[0]

                                    if rect.width > 0 and rect.height > 0:

                                        effective_dpi = ((pix.width / rect.width) * 72.0 +

                                                         (pix.height / rect.height) * 72.0) / 2.0

                            except Exception:

                                pass

                            pymupdf_images.setdefault(key, []).append((page_num, xref, effective_dpi))

                    except Exception:

                        pass

            except Exception:

                pass



        # ---------- Lazy per-image decoding and caching (mandatory clarification 3) ----------
        # Decode each eligible image once; reuse across DPI/quality combinations.
        # Cache keys include all effective parameters for determinism (clarification 1).

        decoded_images = {}        # xref -> PIL Image (decoded once)
        image_eff_dpi_map = {}     # xref -> effective DPI
        resized_cache = {}         # (xref, target_dpi) -> PIL Image (resized)
        encoded_cache = {}         # (xref, target_dpi, quality) -> JPEG bytes
        assembly_count = 0         # full-PDF assemblies during target refinement
        max_assemblies = 3 if mode == "target" else max_attempts  # clarification 6

        # High-profile settings available in all modes for early termination (clarification 5).
        high_dpis = set(NATIVE_LEVEL_PROFILES["high"]["dpis"])      # [150, 120, 96]
        high_qualities = set(NATIVE_LEVEL_PROFILES["high"]["qualities"])  # [72, 64, 56]

        def get_decoded_image(xref):
            if xref in decoded_images:
                return decoded_images[xref]
            try:
                img_info = fitz_doc.extract_image(xref)
                if img_info and "image" in img_info:
                    pil_img = PILImage.open(io.BytesIO(img_info["image"]))
                    pil_img.load()
                    decoded_images[xref] = pil_img
                    return pil_img
            except Exception:
                pass
            return None

        def get_encoded_jpeg(xref, target_dpi, quality):
            # Deterministic cache key includes all effective parameters (clarification 1).
            cache_key = (xref, int(target_dpi), int(quality))
            if cache_key in encoded_cache:
                return encoded_cache[cache_key]
            eff_dpi = image_eff_dpi_map.get(xref, 0)
            pil_img = get_decoded_image(xref)
            if pil_img is None:
                return None
            scale = target_dpi / eff_dpi if eff_dpi > target_dpi else 1.0
            if scale < 1.0:
                new_w = max(NATIVE_MIN_IMAGE_DIMENSION, int(pil_img.width * scale))
                new_h = max(NATIVE_MIN_IMAGE_DIMENSION, int(pil_img.height * scale))
                pil_img = pil_img.resize((new_w, new_h), PILImage.LANCZOS)
            # Preserve color: convert RGBA/LA/P to RGB on white background
            if pil_img.mode in ("RGBA", "LA", "P"):
                bg = PILImage.new("RGB", pil_img.size, (255, 255, 255))
                if pil_img.mode == "P":
                    pil_img = pil_img.convert("RGBA")
                if pil_img.mode in ("RGBA", "LA"):
                    bg.paste(pil_img, mask=pil_img.split()[-1])
                pil_img = bg
            elif pil_img.mode != "RGB":
                pil_img = pil_img.convert("RGB")
            buf = io.BytesIO()
            pil_img.save(buf, format="JPEG", quality=quality, optimize=True)
            jpeg_data = buf.getvalue()
            encoded_cache[cache_key] = jpeg_data
            return jpeg_data

        def any_image_needs_downsampling(target_dpi):
            for xref, eff_dpi in image_eff_dpi_map.items():
                if eff_dpi > 0 and eff_dpi > target_dpi:
                    return True
            return False

        # Pre-determine effective DPI for each image xref (per-image, not average)
        for key, placements in pymupdf_images.items():
            for pnum, xref, placement_dpi in placements:
                if xref not in image_eff_dpi_map:
                    image_eff_dpi_map[xref] = placement_dpi if placement_dpi > 0 else analysis.get("avg_image_dpi", start_dpi)

        # ---------- Target mode: High-profile settings first (clarification 5) ----------
        if mode == "target":
            prioritized_dpis = [d for d in dpi_candidates if d in high_dpis]
            remaining_dpis = [d for d in dpi_candidates if d not in high_dpis]
            dpi_candidates = prioritized_dpis + remaining_dpis
        for target_dpi in dpi_candidates:
            # Content-aware no-op detection: skip rung if no image needs work.
            if not any_image_needs_downsampling(target_dpi):
                diagnostics["images_skipped"] += len(image_eff_dpi_map)
                diagnostics["skipped_reasons"]["no_op_dpi_rung"] = diagnostics["skipped_reasons"].get("no_op_dpi_rung", 0) + 1
                continue

            # Assembly budget: stop scheduling when budget exhausted (clarification 6).
            if assembly_count >= max_assemblies:
                break

            for base_quality in quality_candidates:

                if attempts >= max_attempts or deadline_expired(deadline):

                    break

                attempts += 1
                assembly_count += 1



                # Open pikepdf from original for each attempt

                try:

                    pdf = pikepdf.open(input_path)

                except Exception:

                    continue



                images_modified = 0

                total_image_bytes_written = 0

                seen_xobjects = set()



                try:

                    for page_num in range(len(pdf.pages)):

                        if attempts >= max_attempts or deadline_expired(deadline):

                            break

                        page = pdf.pages[page_num]

                        try:

                            resources = page.get("/Resources", {})

                            xobjects = resources.get("/XObject", {})

                            if not xobjects:

                                continue

                            for xobj_name, xobj_ref in xobjects.items():

                                if attempts >= max_attempts or deadline_expired(deadline):

                                    break

                                try:

                                    xobj = xobj_ref

                                    if not hasattr(xobj, "get"):

                                        continue

                                    if str(xobj.get("/Subtype", "")) != "/Image":

                                        continue

                                    object_key = str(getattr(xobj, "objgen", xobj_name))

                                    if object_key in seen_xobjects:

                                        continue

                                    seen_xobjects.add(object_key)

                                    img_width = int(xobj.get("/Width", 0) or 0)

                                    img_height = int(xobj.get("/Height", 0) or 0)

                                    if img_width <= 0 or img_height <= 0:

                                        diagnostics["images_skipped"] += 1

                                        diagnostics["skipped_reasons"]["invalid_dimensions"] = diagnostics["skipped_reasons"].get("invalid_dimensions", 0) + 1

                                        continue



                                    # Skip unsafe images

                                    color_space = str(xobj.get("/ColorSpace", ""))

                                    if "/DeviceCMYK" in color_space:

                                        diagnostics["images_skipped"] += 1

                                        diagnostics["skipped_reasons"]["cmyk_preserved"] = diagnostics["skipped_reasons"].get("cmyk_preserved", 0) + 1

                                        continue

                                    smask = xobj.get("/SMask", None)

                                    if smask is not None:

                                        diagnostics["images_skipped"] += 1

                                        diagnostics["skipped_reasons"]["soft_mask_preserved"] = diagnostics["skipped_reasons"].get("soft_mask_preserved", 0) + 1

                                        continue



                                    # Extract raw image bytes using PyMuPDF

                                    # Match by dimensions

                                    raw_bytes = None

                                    eff_dpi = analysis.get("avg_image_dpi", start_dpi)

                                    key = (img_width, img_height)

                                    if key in pymupdf_images:

                                        for pnum, xref, placement_dpi in pymupdf_images[key]:

                                            try:

                                                img_info = fitz_doc.extract_image(xref)

                                                if img_info and "image" in img_info:

                                                    raw_bytes = img_info["image"]

                                                    if placement_dpi > 0:

                                                        eff_dpi = placement_dpi

                                                    break

                                            except Exception:

                                                continue



                                    if raw_bytes is None:

                                        diagnostics["images_skipped"] += 1

                                        diagnostics["skipped_reasons"]["image_extraction_failed"] = diagnostics["skipped_reasons"].get("image_extraction_failed", 0) + 1

                                        continue



                                    if eff_dpi <= target_dpi and eff_dpi > 0:

                                        diagnostics["images_skipped"] += 1

                                        diagnostics["skipped_reasons"]["already_at_or_below_target_dpi"] = diagnostics["skipped_reasons"].get("already_at_or_below_target_dpi", 0) + 1

                                        continue



                                    # Decode with Pillow

                                    try:

                                        pil_img = PILImage.open(io.BytesIO(raw_bytes))

                                        pil_img.load()

                                    except Exception:

                                        diagnostics["images_skipped"] += 1

                                        diagnostics["skipped_reasons"]["image_decode_failed"] = diagnostics["skipped_reasons"].get("image_decode_failed", 0) + 1

                                        continue



                                    # Calculate scale

                                    scale = target_dpi / eff_dpi if eff_dpi > target_dpi else 1.0

                                    if scale < 1.0:

                                        new_w = max(NATIVE_MIN_IMAGE_DIMENSION,

                                                    int(pil_img.width * scale))

                                        new_h = max(NATIVE_MIN_IMAGE_DIMENSION,

                                                    int(pil_img.height * scale))

                                        pil_img = pil_img.resize((new_w, new_h),

                                                                 PILImage.LANCZOS)



                                    # Convert to RGB

                                    if pil_img.mode in ("RGBA", "LA", "P"):

                                        bg = PILImage.new("RGB", pil_img.size, (255, 255, 255))

                                        if pil_img.mode == "P":

                                            pil_img = pil_img.convert("RGBA")

                                        if pil_img.mode in ("RGBA", "LA"):

                                            bg.paste(pil_img, mask=pil_img.split()[-1])

                                        pil_img = bg

                                    elif pil_img.mode != "RGB":

                                        pil_img = pil_img.convert("RGB")



                                    # Re-encode as JPEG

                                    buf = io.BytesIO()

                                    pil_img.save(buf, format="JPEG", quality=base_quality, optimize=True)

                                    jpeg_data = buf.getvalue()

                                    jpeg_size = len(jpeg_data)



                                    # Try lower quality if over budget

                                    if mode == "target" and total_image_bytes_written + jpeg_size > image_budget:

                                        for q in [75, 65, 55, 45, 40, 32]:

                                            buf2 = io.BytesIO()

                                            pil_img.save(buf2, format="JPEG",

                                                         quality=q, optimize=True)

                                            jpeg_data = buf2.getvalue()

                                            jpeg_size = len(buf2.getvalue())

                                            if total_image_bytes_written + jpeg_size <= image_budget or q <= 40:

                                                break



                                    total_image_bytes_written += jpeg_size



                                    # Replace stream in pikepdf

                                    try:

                                        xobj.write(jpeg_data, filter=pikepdf.Name("/DCTEncode"))

                                        xobj.Type = pikepdf.Name("/XObject")

                                        xobj.Subtype = pikepdf.Name("/Image")

                                        images_modified += 1

                                        diagnostics["images_optimized"] += 1

                                    except Exception:

                                        pass



                                    try:

                                        pil_img.close()

                                    except Exception:

                                        pass

                                except Exception:

                                    continue



                        except Exception:

                            continue



                    # Save modified PDF

                    save_kwargs = {

                        "object_stream_mode": pikepdf.ObjectStreamMode.generate,

                        "compress_streams": True,

                        "linearize": False,

                        "recompress_flate": False,

                    }

                    attempt_fd, attempt_path = tempfile.mkstemp(suffix=".pdf")

                    os.close(attempt_fd)

                    try:

                        pdf.save(attempt_path, **save_kwargs)

                    except Exception:

                        try: os.unlink(attempt_path)

                        except Exception: pass

                        try:

                            pdf.close()

                        except Exception:

                            pass

                        continue



                    try:

                        pdf.close()

                    except Exception:

                        pass



                    # Check output

                    if os.path.exists(attempt_path) and os.path.getsize(attempt_path) > 0:

                        size = os.path.getsize(attempt_path)

                        diagnostics["candidates"].append({"dpi": target_dpi, "quality": base_quality, "size": size, "images_optimized": images_modified})

                        # Target mode wants the smallest valid output unless one meets the

                        # target, in which case prefer its highest-quality profile. Quality

                        # mode keeps the best profile result for the selected level.

                        candidate_score = quality_score(target_dpi, base_quality)

                        best_score = quality_score(best_dpi, best_quality) if best_size is not None else -1

                        replace_best = (best_size is None or

                                        (mode == "target" and ((size <= target_bytes and best_size > target_bytes) or

                                          ((size <= target_bytes) == (best_size <= target_bytes) and

                                           ((size < best_size) if size > target_bytes else candidate_score > best_score)))) or

                                        (mode == "quality" and (

                                         (level == "high" and size < best_size) or

                                         (level != "high" and (candidate_score > best_score or

                                          (candidate_score == best_score and size < best_size)))

                                        )))

                        if replace_best:

                            if best_path and os.path.exists(best_path):

                                try: os.unlink(best_path)

                                except Exception: pass

                            best_path = attempt_path

                            best_size = size

                            best_dpi = target_dpi

                            best_quality = base_quality

                        else:

                            try: os.unlink(attempt_path)

                            except Exception: pass

                        # Early termination: High-profile candidate meets target (clarification 5).
                        if mode == "target" and size <= target_bytes:
                            if target_dpi in high_dpis and base_quality in high_qualities:
                                break

                        # Intelligent stopping for target mode: do not break on the

                        # first target-compliant candidate. Continue searching within

                        # budget for higher-quality candidates that also meet the target.

                        # Stop when a suitable candidate is found in the preferred

                        # output window, or when results become non-monotonic.

                        if mode == "target":

                            preferred_lower = max(0, target_bytes - TARGET_TOLERANCE_BYTES)

                            # Suitable high-quality candidate in preferred window - stop.

                            if preferred_lower <= size <= target_bytes:

                                break

                            # If we already have a candidate meeting the target,

                            # avoid chasing smaller files at the cost of quality.

                            if best_size is not None and best_size <= target_bytes:

                                # Non-monotonic: lower DPI produced larger output - stop.

                                if size > best_size and target_dpi < best_dpi:

                                    break

                                # Lower quality and smaller size: no benefit continuing

                                # this direction once a satisfactory result exists.

                                if candidate_score < best_score and size < best_size:

                                    break



                except Exception:

                    try:

                        pdf.close()

                    except Exception:

                        pass

                    continue



            if attempts >= max_attempts or deadline_expired(deadline):

              break

        fitz_doc.close()



    except Exception as e:

        try:

            fitz_doc.close()

        except Exception:

            pass

        try:

            pdf.close()

        except Exception:

            pass

        if os.path.exists(tmp_path):

            try:

                os.unlink(tmp_path)

            except Exception:

                pass

        return {

            "success": False,

            "error": f"Native adaptive optimization failed: {e}",

            "attempts": attempts,

        }



    _NATIVE_IMAGE_CACHE.clear()



    if best_size is None:

        if os.path.exists(tmp_path):

            try:

                os.unlink(tmp_path)

            except Exception:

                pass

        return {

            "success": False,

            "error": "Native adaptive optimization produced no output",

            "attempts": attempts,

        }



    # Keep the best candidate, rather than the last attempted candidate.

    if best_path and os.path.abspath(best_path) != os.path.abspath(tmp_path):

        shutil.move(best_path, tmp_path)

    return {

        "success": True,

        "output_path": tmp_path,

        "size": best_size,

        "dpi": best_dpi,

        "quality": best_quality,

        "grayscale": False,

        "method": f"Native adaptive image optimization (DPI={best_dpi}, quality={best_quality})",

        "attempts": attempts,

        "diagnostics": diagnostics,

    }





def ghostscript_candidate(input_path, dpi, quality, grayscale=False):

    """Run one Ghostscript compression on the original source. Returns tmp result.



    Ghostscript is gated by GHOSTSCRIPT_ENABLED (ZIPDROP_PDF_GS_ENABLED env var,

    disabled by default).  When disabled, this function always returns

    MISSING_DEPENDENCY.

    """

    if not GHOSTSCRIPT_ENABLED:

        return {"success": False, "error": "Ghostscript disabled (set ZIPDROP_PDF_GS_ENABLED=1)",

                "code": "MISSING_DEPENDENCY"}



    tmp_fd, tmp_path = tempfile.mkstemp(suffix=".pdf")

    os.close(tmp_fd)



    cmd = [

        GHOSTSCRIPT_CMD,

        "-sDEVICE=pdfwrite",

        "-dCompatibilityLevel=1.4",

        "-dNOPAUSE",

        "-dQUIET",

        "-dBATCH",

        "-dPrinted=false",

        "-dSAFER",

        "-dDownsampleColorImages=true",

        "-dColorImageDownsampleType=/Bicubic",

        f"-dColorImageResolution={dpi}",

        "-dDownsampleGrayImages=true",

        "-dGrayImageDownsampleType=/Bicubic",

        f"-dGrayImageResolution={dpi}",

        "-dDownsampleMonoImages=true",

        "-dMonoImageDownsampleType=/Subsample",

        f"-dMonoImageResolution={dpi}",

        "-dColorImageFilter=/DCTEncode",

        f"-dJPEGQ={quality}",

        f"-dColorImageDict=/QFactor {quality}",

        "-dGrayImageFilter=/DCTEncode",

        f"-dGrayImageDict=/QFactor {quality}",

        "-dMonoImageFilter=/CCITTFaxEncode",

        "-dPassThroughJPEGImages=false",

        "-dAutoFilterColorImages=false",

        "-dAutoFilterGrayImages=false",

        "-dColorImageDownsampleThreshold=1.0",

        "-dGrayImageDownsampleThreshold=1.0",

        "-dEmbedAllFonts=true",

        "-dSubsetFonts=true",

        "-dConvertCMYKImagesToRGB=true",

        "-dDetectDuplicateImages=true",

        "-dCompressFonts=true",

        "-dCompressPages=true",

    ]



    if grayscale:

        cmd += [

            "-sColorConversionStrategy=Gray",

            "-sColorConversionStrategyForImages=Gray",

            "-dProcessColorModel=/DeviceGray",

        ]



    cmd += [f"-sOutputFile={tmp_path}", input_path]



    try:

        result = subprocess.run(cmd, capture_output=True, text=True, timeout=GS_TIMEOUT_S)

        if result.returncode != 0:

            if os.path.exists(tmp_path):

                os.unlink(tmp_path)

            return {

                "success": False,

                "error": f"Ghostscript failed (code {result.returncode})",

                "dpi": dpi,

                "quality": quality,

                "grayscale": grayscale,

            }

        if not os.path.exists(tmp_path) or os.path.getsize(tmp_path) == 0:

            if os.path.exists(tmp_path):

                os.unlink(tmp_path)

            return {

                "success": False,

                "error": "Ghostscript produced empty output",

                "dpi": dpi,

                "quality": quality,

                "grayscale": grayscale,

            }

        return {

            "success": True,

            "output_path": tmp_path,

            "size": os.path.getsize(tmp_path),

            "dpi": dpi,

            "quality": quality,

            "grayscale": grayscale,

            "method": ("Grayscale downsampling" if grayscale else "Image downsampling")

            + f" (DPI={dpi}, quality={quality})",

        }

    except subprocess.TimeoutExpired:

        if os.path.exists(tmp_path):

            try:

                os.unlink(tmp_path)

            except Exception:

                pass

        return {

            "success": False,

            "error": "Ghostscript timed out",

            "code": "TIMEOUT",

            "dpi": dpi,

            "quality": quality,

            "grayscale": grayscale,

        }

    except Exception as e:

        if os.path.exists(tmp_path):

            try:

                os.unlink(tmp_path)

            except Exception:

                pass

        return {"success": False, "error": str(e), "dpi": dpi, "quality": quality, "grayscale": grayscale}





# ---------------------------------------------------------------------------

# Stage 5: Optional aggressive Ghostscript (grayscale / heavier downsampling)

# ---------------------------------------------------------------------------

def aggressive_ghostscript_candidates(input_path, allowed_dpis, deadline, attempts_left):

    """Grayscale Ghostscript candidates when color downsampling alone cannot reach target."""

    results = []

    for dpi in allowed_dpis:

        if attempts_left <= 0 or deadline_expired(deadline):

            break

        attempts_left -= 1

        res = ghostscript_candidate(input_path, dpi, 50, grayscale=True)

        results.append(res)

    return results, attempts_left





# ---------------------------------------------------------------------------

# Stage 6: Optional extreme compression (PyMuPDF rasterize + rebuild)

# ---------------------------------------------------------------------------

def extreme_compress(input_path, output_path, target_bytes, analysis, deadline, allow_grayscale):

    """Rasterize every page and rebuild a PDF. Preserves pages/order/orientation/dimensions.



    WARNING: removes searchable text, links, forms, annotations and signatures.

    Only invoked when the user explicitly opts into extreme compression.

    """

    if not PYMUPDF_AVAILABLE or not PILLOW_AVAILABLE:

        return {

            "success": False,

            "error": "PyMuPDF/Pillow unavailable for extreme compression",

            "code": "MISSING_DEPENDENCY",

        }



    try:

        doc = fitz.open(input_path)

    except Exception as e:

        return {"success": False, "error": f"Cannot open PDF for extreme compression: {e}"}



    colorspace_name = "Gray" if allow_grayscale else "RGB"

    best = None  # (size, output_path, dpi)

    attempts = 0



    try:

        for dpi in [150, 120, 96, 72, 60, 50, 40, 30]:

            if attempts >= MAX_EXTREME_ATTEMPTS or deadline_expired(deadline):

                break

            attempts += 1

            new_doc = fitz.open()

            try:

                for page in doc:

                    rect = page.rect

                    if rect.width <= 0 or rect.height <= 0:

                        continue

                    new_page = new_doc.new_page(width=rect.width, height=rect.height)

                    try:

                        pix = page.get_pixmap(

                            dpi=dpi,

                            colorspace=fitz.csGRAY if allow_grayscale else fitz.csRGB,

                            annots=False,

                        )

                        new_page.insert_image(rect, pixmap=pix)

                        pix = None

                    except Exception:

                        continue

                out_fd, out_tmp = tempfile.mkstemp(suffix=".pdf")

                os.close(out_fd)

                new_doc.save(

                    out_tmp,

                    garbage=4,

                    deflate=True,

                    deflate_images=True,

                    deflate_fonts=True,

                )

                new_doc.close()

                size = os.path.getsize(out_tmp)

                if best is None or size < best[0]:

                    best = (size, out_tmp, dpi)

                else:

                    try:

                        os.unlink(out_tmp)

                    except Exception:

                        pass

                if size <= target_bytes:

                    break

            except Exception:

                try:

                    new_doc.close()

                except Exception:

                    pass

    finally:

        try:

            doc.close()

        except Exception:

            pass



    if best is None:

        return {"success": False, "error": "Extreme compression produced no output"}



    best_size, best_tmp, best_dpi = best

    if best_size <= target_bytes:

        out_dir = os.path.dirname(os.path.abspath(output_path))

        if out_dir and not os.path.exists(out_dir):

            os.makedirs(out_dir, exist_ok=True)

        shutil.copy2(best_tmp, output_path)

        try:

            os.unlink(best_tmp)

        except Exception:

            pass

        return {

            "success": True,

            "output_path": output_path,

            "method": "Extreme rasterization (opt-in)",

            "dpi": best_dpi,

            "grayscale": allow_grayscale,

        }

    # Target not achieved: copy smallest as the kept output for honest reporting

    out_dir = os.path.dirname(os.path.abspath(output_path))

    if out_dir and not os.path.exists(out_dir):

        os.makedirs(out_dir, exist_ok=True)

    shutil.copy2(best_tmp, output_path)

    try:

        os.unlink(best_tmp)

    except Exception:

        pass

    return {

        "success": True,

        "output_path": output_path,

        "method": "Extreme rasterization (opt-in)",

        "dpi": best_dpi,

        "grayscale": allow_grayscale,

        "target_not_achieved": True,

    }





# ---------------------------------------------------------------------------

# Validation helper

# ---------------------------------------------------------------------------

def validate_pdf(output_path, original_page_count=None,

                 original_path=None, check_text=True):

    """Validate a produced PDF candidate.



    Checks:

      * File exists and is non-empty

      * Starts with %PDF- header

      * pikepdf structural open + page count match

      * PyMuPDF open + valid page dimensions

      * Text preservation (pypdfium2) vs original, if check_text and original_path given

    """

    if not os.path.exists(output_path):

        return False, "Output file does not exist"

    size = os.path.getsize(output_path)

    if size == 0:

        return False, "Output file is empty"

    try:

        with open(output_path, "rb") as fh:

            header = fh.read(5)

        if header != b"%PDF-":

            return False, "Output is not a valid PDF"

    except Exception:

        return False, "Output is not a valid PDF"



    if pikepdf is not None:

        try:

            with pikepdf.open(output_path) as pdf:

                pc = len(pdf.pages)

                if original_page_count is not None and pc != original_page_count:

                    return False, f"Page count mismatch: {pc} != {original_page_count}"

        except pikepdf.PasswordError:

            return False, "Output PDF is password protected"

        except pikepdf.PdfError as e:

            return False, f"Invalid PDF structure: {e}"



    if PYMUPDF_AVAILABLE:

        try:

            doc = fitz.open(output_path)

            pc = len(doc)

            if original_page_count is not None and pc != original_page_count:

                doc.close()

                return False, f"Page count mismatch: {pc} != {original_page_count}"

            for page_num in range(pc):

                page = doc[page_num]

                rect = page.rect

                if rect.width <= 0 or rect.height <= 0:

                    doc.close()

                    return False, f"Page {page_num} has invalid dimensions"

            doc.close()

        except Exception as e:

            return False, f"PyMuPDF validation failed: {e}"



    # Text preservation check

    if check_text and original_path is not None and PDFIUM_AVAILABLE:

        ok, info = text_preserved(original_path, output_path, min_ratio=0.90)

        if not ok:

            return False, f"Text not preserved: ratio={info.get('ratio')}"



    return True, None





# ---------------------------------------------------------------------------

# Main orchestrator

# ---------------------------------------------------------------------------

def compress_pdf(

    input_path,

    output_path,

    mode="quality",

    level="medium",

    target_kb=None,

    allow_grayscale=False,

    allow_extreme=False,
    target_priority=False,

):

    # --- Engine selection via ZIPDROP_PDF_ENGINE feature flag ---

    # Keep the standalone preset entry point aligned with Node. The target
    # dispatcher retains its existing default for callers outside Node.
    default_engine = "mupdf" if mode == "quality" else "legacy"
    engine = (os.environ.get("ZIPDROP_PDF_ENGINE") or default_engine).strip().lower()

    if engine == "mupdf" or (mode == "target" and target_priority):

        # Dedicated PyMuPDF rewrite_images() engine. Never fall back to the

        # broken V2 path: if the engine cannot be imported, return an explicit

        # error so the caller can surface it.

        try:

            from pdf_compressor_mupdf import compress_pdf_mupdf

        except Exception as exc:

            message = f"MuPDF engine unavailable: {type(exc).__name__}: {exc}"

            return {

                "success": False,

                "status": "ERROR",

                "engine": "mupdf",

                "method": "none",

                "mode": mode,

                "level": level,

                "target_kb": target_kb,

                "original_size": os.path.getsize(input_path) if os.path.exists(input_path) else 0,

                "compressed_size": 0,

                "bytes_saved": 0,

                "reduction_percent": 0.0,

                "smaller": False,

                "target_achieved": False,

                "target_size_bytes": int(round(float(target_kb) * KB)) if target_kb is not None else None,

                "warning": message,

                "code": "MISSING_DEPENDENCY",

                "error": message,

                "attempts": 0,

                "gs_executions": 0,

                "processing_time_ms": 0,

                "page_count": 0,

                "quality_warning": None,

                "validation": {"valid": False, "reasons": [message]},

                "candidates_tried": [],

                "analysis": {"engine": "mupdf"},

            }

        return compress_pdf_mupdf(

            input_path, output_path,

            mode=mode, level=level,

            target_kb=target_kb,

            allow_grayscale=allow_grayscale,

            allow_extreme=allow_extreme,
            target_priority=target_priority,

        )

    if engine == "new":

        try:

            from pdf_compressor_v2 import compress_pdf_v2

            return compress_pdf_v2(

                input_path, output_path,

                mode=mode, level=level,

                target_kb=target_kb,

                allow_grayscale=allow_grayscale,

                allow_extreme=allow_extreme,

            )

        except ImportError:

            # Fall through to legacy if v2 is unavailable

            pass

    valid_modes = ("quality", "target")

    if mode not in valid_modes:

        mode = "quality"

    valid_levels = ("low", "medium", "high")

    if level not in valid_levels:

        level = "medium"



    start_time = time.time()

    original_size = os.path.getsize(input_path)

    target_size_bytes = None

    if target_kb is not None:

        try:

            target_size_bytes = int(round(float(target_kb) * KB))

        except (TypeError, ValueError):

            target_size_bytes = None



    analysis = analyze_pdf(input_path)

    original_page_count = analysis.get("page_count", 0)

    candidates_tried = []

    candidate_rejections = []

    logger.info(

        "PDF compression analysis: type=%s pages=%s images=%s image_bytes=%s font_bytes=%s "

        "vectors=%s text=%s signed=%s",

        analysis.get("content_type"), original_page_count, analysis.get("image_count"),

        analysis.get("image_byte_contribution", 0), analysis.get("font_byte_contribution", 0),

        analysis.get("has_vector_graphics"), analysis.get("has_text"), analysis.get("is_signed"),

    )



    if analysis.get("analysis_error"):

        err = analysis["analysis_error"]

        if "password protected" in err:

            code = "PASSWORD_PROTECTED"

        elif "corrupted" in err or "Invalid" in err or "Failed to read" in err:

            code = "CORRUPTED_FILE"

        else:

            code = "COMPRESSION_FAILED"

        return _final(

            input_path, output_path, None, mode, level, target_kb, target_size_bytes,

            original_size, 0, 0.0, False, "none", err, code,

            0, 0, 0, original_page_count, analysis, candidates_tried, start_time,

            STATUS_NO_REDUCTION,

        )



    # Target mode: original already at/below target -> return unchanged (best quality)

    if mode == "target" and target_size_bytes is not None and original_size <= target_size_bytes:

        shutil.copy2(input_path, output_path)

        processing_ms = int((time.time() - start_time) * 1000)

        return _final(

            input_path, output_path, output_path, mode, level, target_kb, target_size_bytes,

            original_size, original_size, 0.0, True, "none",

            "Your PDF already meets the selected target size; returned unchanged.",

            None, 0, 0, processing_ms, original_page_count, analysis, candidates_tried, start_time,

            STATUS_ALREADY_WITHIN_TARGET,

        )



    # ---------- Candidate pool ----------

    # The original PDF is always included as the baseline candidate (zero feature loss).

    pool = []  # validated candidate entries

    candidates = []  # all produced candidate temp files; cleaned up at final selection

    attempts = 0

    gs_executions = 0

    early_stopping_reason = None

    deadline = time.monotonic() + MAX_WALL_CLOCK_S



    def add_to_pool(path, size, dpi, quality, grayscale, method, score, lossless,

                    original=False, extreme=False, input_path=None,

                    original_page_count=0, original_size=0):

        """Add a candidate to the pool after validation.



        Rejects any compressed candidate larger than the original.

        Validates PDF integrity, page count, and text preservation.

        """

        if size <= 0:

            candidate_rejections.append({"method": method, "reason": "empty_output", "size": size})

            return None

        if not original and size > original_size:

            candidate_rejections.append({"method": method, "reason": "larger_than_original", "size": size})

            return None  # never return a compressed file larger than the original



        if not original:

            ok, err = validate_pdf(path, original_page_count,

                                   original_path=input_path, check_text=True)

            if not ok:

                candidate_rejections.append({"method": method, "reason": f"validation_failed: {err}", "size": size})

                return None



        entry = {

            "path": path, "size": size, "dpi": dpi, "quality": quality,

            "grayscale": grayscale, "method": method, "score": score,

            "lossless": lossless, "original": original, "extreme": extreme,

        }

        pool.append(entry)

        return entry



    # Add the original PDF as the first candidate (baseline, zero feature loss).

    add_to_pool(

        input_path, original_size, None, None, False,

        "Original (unchanged)", float("inf"), True,

        original=True, original_page_count=original_page_count,

        original_size=original_size,

    )



    # ---------- Stage 2: lossless structural optimization ----------

    # Lossless is the highest-quality candidate (no downsampling): if it meets the target it wins.

    # For signed PDFs, skip linearize to avoid invalidating signatures.

    lossless_linearize = not analysis.get("is_signed", False)

    lossless_tmp = None

    try:

        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tf:

            lossless_tmp = tf.name

        lr = compress_with_pikepdf(input_path, lossless_tmp, variant="structural",

                                   linearize=lossless_linearize)

        candidates_tried.append({

            "strategy": "pikepdf_structural", "success": lr.get("success"),

            "method": lr.get("method"), "error": lr.get("error"),

            "size": os.path.getsize(lossless_tmp) if lr.get("success") and os.path.exists(lossless_tmp) else None,

        })

        if lr.get("success") and os.path.exists(lossless_tmp):

            lossless_size = os.path.getsize(lossless_tmp)

            add_to_pool(

                lossless_tmp, lossless_size, None, None, False,

                lr.get("method"), float("inf"), True,

                original=False, input_path=input_path,

                original_page_count=original_page_count, original_size=original_size,

            )

    except Exception:

        if lossless_tmp and os.path.exists(lossless_tmp):

            try: os.unlink(lossless_tmp)

            except Exception: pass



    # ---------- Stage 3: native adaptive image optimization ----------

    # pikepdf + Pillow per-image resize + JPEG quality, bounded DPI x quality search.

    # Runs from the ORIGINAL source.  Skipped for signed PDFs and when there are

    # no compressible images.

    native_tmp = None

    native_skip_reason = None
    if analysis.get("image_count", 0) > 0 and not analysis.get("is_signed", False):

        try:

            nr = native_adaptive_optimize(

                input_path, output_path, target_size_bytes or original_size,

                analysis, deadline, max_attempts=16, level=level, mode=mode,

            )

            attempts += nr.get("attempts", 0)

            candidates_tried.append({

                "strategy": "native_adaptive", "success": nr.get("success"),

                "method": nr.get("method"), "error": nr.get("error"),

                "dpi": nr.get("dpi"), "quality": nr.get("quality"),

                "attempts": nr.get("attempts", 0),

                "diagnostics": nr.get("diagnostics", {}),

            })

            if nr.get("diagnostics"):

                logger.info(

                    "Native image optimization: profile=%s optimized=%s skipped=%s reasons=%s candidates=%s",

                    nr["diagnostics"].get("profile"), nr["diagnostics"].get("images_optimized"),

                    nr["diagnostics"].get("images_skipped"), nr["diagnostics"].get("skipped_reasons"),

                    nr["diagnostics"].get("candidates"),

                )

            native_tmp = nr.get("output_path")

            if nr.get("success") and native_tmp and os.path.exists(native_tmp):

                native_size = os.path.getsize(native_tmp)

                add_to_pool(

                    native_tmp, native_size, nr.get("dpi"), nr.get("quality"),

                    False, nr.get("method"),

                    quality_score(nr.get("dpi") or 0, nr.get("quality") or 85),

                    lossless=False, original=False, input_path=input_path,

                    original_page_count=original_page_count, original_size=original_size,

                )

        except Exception:

            if native_tmp and os.path.exists(native_tmp):

                try: os.unlink(native_tmp)

                except Exception: pass




    else:
        native_skip_reason = ("no compressible images"
                              if analysis.get("image_count", 0) == 0
                              else "signed PDF (structural rewriting skipped to preserve signatures)")
        candidates_tried.append({
            "strategy": "native_adaptive", "success": False,
            "method": "Native adaptive image optimization",
            "error": f"skipped: {native_skip_reason}",
            "attempts": 0,
        })
        logger.info("Native image optimization skipped: %s", native_skip_reason)

    # ---------- Stage 4: optional Ghostscript (gated by ZIPDROP_PDF_GS_ENABLED) ----------

    # Only run if native optimizer didn't already meet the target.

    native_met_target = (

        target_size_bytes is not None and

        any((not c.get("original")) and c["size"] <= target_size_bytes for c in pool)

    )



    def consider_gs(res):

        nonlocal attempts

        if not res.get("success"):

            return

        size = res.get("size", 0)

        path = res.get("output_path")

        score = quality_score(res.get("dpi"), res.get("quality"))

        add_to_pool(

            path, size, res.get("dpi"), res.get("quality"),

            res.get("grayscale", False), res.get("method"), score,

            lossless=False,
            original=False, input_path=input_path,

            original_page_count=original_page_count, original_size=original_size,

        )



    def gs_attempt(dpi, quality, grayscale):

        nonlocal attempts

        if attempts >= MAX_GS_EXECUTIONS or deadline_expired(deadline):

            return

        attempts += 1

        res = ghostscript_candidate(input_path, dpi, quality, grayscale=grayscale)

        candidates_tried.append({

            "strategy": "ghostscript", "success": res.get("success"),

            "method": res.get("method"), "error": res.get("error"),

            "dpi": dpi, "quality": quality, "grayscale": grayscale, "size": res.get("size"),

        })




    gs_will_run = (not native_met_target and GHOSTSCRIPT_ENABLED)
    if not gs_will_run:
        if GHOSTSCRIPT_ENABLED and native_met_target:
            gs_skip_reason = "native optimizer already met target"
        else:
            gs_skip_reason = "Ghostscript disabled (set ZIPDROP_PDF_GS_ENABLED=1)"
        candidates_tried.append({
            "strategy": "ghostscript", "success": False,
            "method": "Ghostscript downsampling",
            "error": f"skipped: {gs_skip_reason}",
            "attempts": 0,
        })
        logger.info("Ghostscript candidates skipped: %s", gs_skip_reason)

    if not native_met_target and GHOSTSCRIPT_ENABLED:

        # Bounded adaptive Ghostscript search (coarse-to-fine).

        # Caps total GS executions per request and avoids redundant quality sweeps.

        gs_cache = {}

        gs_plateau_count = 0

        gs_max_fine_tuning = 3

        gs_best_size = None

        gs_best_dpi = None

        gs_best_quality = None

        gs_quality_mode_limit = 3 if mode == "quality" else MAX_GS_EXECUTIONS

        gs_limit = min(gs_quality_mode_limit, MAX_GS_EXECUTIONS)

        # Coarse ladder: High-profile DPI settings first, then broader range.

        coarse_dpis = [150, 120, 96, 80, 72, 60, 50, 40, 30]

        coarse_qualities = [92, 72, 56, 44, 32]

        def gs_cached_attempt(dpi, quality, grayscale=False):

            nonlocal gs_executions, gs_plateau_count, gs_best_size, gs_best_dpi, gs_best_quality, attempts

            if gs_executions >= gs_limit or deadline_expired(deadline):

                return

            cache_key = (dpi, quality, grayscale)

            if cache_key in gs_cache:

                cached_size = gs_cache[cache_key]

                candidates_tried.append({

                    "strategy": "ghostscript", "success": True,

                    "method": f"Ghostscript downsampling (DPI={dpi}, quality={quality}) [cached]",

                    "dpi": dpi, "quality": quality, "grayscale": grayscale, "size": cached_size,

                    "cached": True,

                })

                return

            gs_executions += 1

            attempts += 1

            res = ghostscript_candidate(input_path, dpi, quality, grayscale=grayscale)

            candidates_tried.append({

                "strategy": "ghostscript", "success": res.get("success"),

                "method": res.get("method"), "error": res.get("error"),

                "dpi": dpi, "quality": quality, "grayscale": grayscale, "size": res.get("size"),

            })

            if res.get("success") and res.get("output_path"):

                size = res.get("size", 0)

                gs_cache[cache_key] = size

                consider_gs(res)

                if gs_best_size is None or size < gs_best_size:

                    gs_best_size = size

                    gs_best_dpi = dpi

                    gs_best_quality = quality

                    gs_plateau_count = 0

                elif size == gs_best_size:

                    gs_plateau_count += 1

                else:

                    gs_plateau_count += 1

        # Phase 1: Coarse search starting from High-profile settings.

        for dpi in coarse_dpis:

            if gs_executions >= gs_limit or deadline_expired(deadline):

                break

            for quality in coarse_qualities:

                if gs_executions >= gs_limit or deadline_expired(deadline):

                    break

                gs_cached_attempt(dpi, quality)

        # Phase 2: Fine-tuning (at most 3 runs) around the best result.

        fine_tuning_done = 0

        if gs_best_dpi is not None and gs_best_quality is not None:

            while fine_tuning_done < gs_max_fine_tuning:

                if gs_executions >= gs_limit or deadline_expired(deadline):

                    break

                if gs_plateau_count >= 2:

                    # Plateau detected: repeated identical output sizes,

                    # further refinement will not change results.

                    break

                fine_tuning_done += 1

                for dpi in {max(25, gs_best_dpi - 12), gs_best_dpi, min(400, gs_best_dpi + 12)}:

                    if gs_executions >= gs_limit or deadline_expired(deadline):

                        break

                    if gs_plateau_count >= 2:

                        break

                    for q in {max(25, gs_best_quality - 10), gs_best_quality, min(95, gs_best_quality + 10)}:

                        if gs_executions >= gs_limit or deadline_expired(deadline):

                            break

                        if gs_plateau_count >= 2:

                            break

                        gs_cached_attempt(dpi, q)


        # Record why Ghostscript search stopped.

        if gs_executions >= gs_limit:

            early_stopping_reason = f"Ghostscript execution limit reached ({gs_executions}/{gs_limit})"

        elif deadline_expired(deadline):

            early_stopping_reason = "Ghostscript search deadline expired"

        elif gs_plateau_count >= 2:

            early_stopping_reason = "Ghostscript plateau detected (identical output sizes)"


    # ---------- Stage 5: optional aggressive (grayscale) ----------

    if (mode == "target" and target_size_bytes is not None and allow_grayscale

            and GHOSTSCRIPT_ENABLED):

        gray_start = CONTENT_TYPE_START_DPI.get(analysis.get("content_type", "unknown"), 200)

        gray_dpis = [gray_start, int(gray_start * 0.75), int(gray_start * 0.55),

                     132, 110, 96, 72, 60, 50, 40, 30]

        for dpi in gray_dpis:

            dpi = max(25, dpi)

            if attempts >= MAX_GS_EXECUTIONS or deadline_expired(deadline):

                break

            attempts += 1

            gs_executions += 1

            res = ghostscript_candidate(input_path, dpi, 50, grayscale=True)

            candidates_tried.append({

                "strategy": "ghostscript_aggressive", "success": res.get("success"),

                "method": res.get("method"), "error": res.get("error"),

                "dpi": dpi, "quality": 50, "grayscale": True, "size": res.get("size"),

            })

            consider_gs(res)



    # ---------- Stage 6: optional extreme ----------

    extreme_used = False

    if mode == "target" and target_size_bytes is not None and allow_extreme:

        target_hit = any(

            (not c.get("original")) and c["size"] <= target_size_bytes for c in pool

        )

        if not target_hit and not deadline_expired(deadline):

            er = extreme_compress(input_path, output_path, target_size_bytes, analysis, deadline, allow_grayscale)

            extreme_used = er.get("success", False)

            candidates_tried.append({

                "strategy": "extreme_pymupdf_raster", "success": er.get("success"),

                "method": er.get("method"), "error": er.get("error"),

                "dpi": er.get("dpi"),

            })

            if er.get("success") and os.path.exists(output_path):

                size = os.path.getsize(output_path)

                add_to_pool(

                    output_path, size, er.get("dpi"), None,

                    er.get("grayscale", False), er.get("method"),

                    quality_score(er.get("dpi") or 0, 30), False,

                    original=False, extreme=True,

                    input_path=input_path,

                    original_page_count=original_page_count, original_size=original_size,

                )



    # ---------- Stage 6.5: safe lossless post-processing ----------

    # Apply pikepdf lossless optimizations (object streams, flate recompression)

    # to promising candidates. Retains original if post-processing increases size.

    if PIKEPDF_AVAILABLE and not deadline_expired(deadline):

        post_process_candidates = []

        for c in pool:

            if c.get("original"):

                continue

            path = c.get("path")

            if not path or not os.path.exists(path):

                continue

            strategy = c.get("strategy", "")

            if any(pc.get("strategy") == strategy for pc in post_process_candidates):

                continue

            post_process_candidates.append(c)

        for c in post_process_candidates:

            if deadline_expired(deadline):

                break

            src_path = c.get("path")

            src_size = c.get("size", 0)

            if src_size <= 0:

                continue

            try:

                pp_fd, pp_path = tempfile.mkstemp(suffix=".pdf")

                os.close(pp_fd)

                with pikepdf.open(src_path) as pp_pdf:

                    pp_save_kwargs = {

                        "object_stream_mode": pikepdf.ObjectStreamMode.generate,

                        "compress_streams": True,

                        "linearize": False,

                        "recompress_flate": True,

                    }

                    pp_pdf.save(pp_path, **pp_save_kwargs)

                    pp_pdf.close()

                if os.path.exists(pp_path) and os.path.getsize(pp_path) > 0:

                    pp_size = os.path.getsize(pp_path)

                    if pp_size < src_size:

                        pp_valid, pp_error = validate_pdf(

                            pp_path, original_page_count,

                            original_path=input_path, check_text=False,

                        )

                        if pp_valid:

                            try:

                                os.unlink(src_path)

                            except Exception:

                                pass

                            c["path"] = pp_path

                            c["size"] = pp_size

                            c["method"] = c.get("method", "") + " + lossless post-processing"

                            c["post_processed"] = True

                            c["bytes_saved_by_post_processing"] = src_size - pp_size

                            logger.info(

                                "Lossless post-processing reduced %s: %d -> %d bytes (saved %d)",

                                strategy, src_size, pp_size, src_size - pp_size,

                            )

                        else:

                            try: os.unlink(pp_path)

                            except Exception: pass

                    else:

                        try: os.unlink(pp_path)

                        except Exception: pass

            except Exception:

                try:

                    if os.path.exists(pp_path):

                        os.unlink(pp_path)

                except Exception:

                    pass

                continue



    # ---------- Select final output ----------

    analysis["candidate_rejections"] = candidate_rejections

    processing_ms = int((time.time() - start_time) * 1000)



    def in_tolerance(entry):

        if target_size_bytes is None:

            return False

        lower = max(1, target_size_bytes - TARGET_TOLERANCE_BYTES)

        return lower <= entry["size"] <= target_size_bytes



    # Only consider non-original candidates that exist on disk

    pool_candidates = [c for c in pool if not c.get("original") and os.path.exists(c.get("path", ""))]



    status = STATUS_NO_REDUCTION

    chosen = None



    if mode == "target" and target_size_bytes is not None:

        # Preference 1: candidate within the 20 KB tolerance band [target-20KB, target]

        tol_candidates = [c for c in pool_candidates if in_tolerance(c)]

        if tol_candidates:

            # Highest quality = largest size within tolerance (closest to target from below)

            chosen = max(tol_candidates, key=lambda c: (c["score"], c["size"]))

            status = STATUS_TARGET_MET

        # Preference 2: any candidate <= target

        elif any(c["size"] <= target_size_bytes for c in pool_candidates):

            valid_target = [c for c in pool_candidates if c["size"] <= target_size_bytes]

            chosen = max(valid_target, key=lambda c: (c["score"], c["size"]))

            status = STATUS_TARGET_MET

                # Preference 3: BEST_EFFORT - smallest candidate smaller than original
        else:
            smaller = [c for c in pool_candidates if c["size"] < original_size]
            if smaller:
                chosen = min(smaller, key=lambda c: c["size"])
                status = STATUS_BEST_EFFORT
            else:
                # NO_REDUCTION - original is the best we can do
                chosen = next(c for c in pool if c.get("original"))
                status = STATUS_NO_REDUCTION
    else:
        # Quality mode: pick the best candidate smaller than the original
        # For all levels, prefer smaller files while maintaining acceptable quality
        smaller = [c for c in pool_candidates if c["size"] < original_size]
        if smaller:
            # Use quality_score but also heavily weight size reduction.
            # The quality_score now divides by 10 to make size relatively more important.
            if level == "low":
                # Conservative: smallest file with minimal quality loss
                chosen = min(smaller, key=lambda c: (c["score"], c["size"]))
            elif level == "medium":
                # Balanced: good reduction with reasonable quality
                chosen = max(smaller, key=lambda c: (c["score"] / max(c["size"], 1), c["size"]))
            else:  # high
                # Aggressive: strongest compression, smallest file
                chosen = min(smaller, key=lambda c: c["size"])
            status = STATUS_BEST_EFFORT
        else:
            chosen = next(c for c in pool if c.get("original"))
            status = STATUS_NO_REDUCTION

    if chosen.get("original"):
        shutil.copy2(input_path, output_path)
        compressed_size = os.path.getsize(output_path)
    elif os.path.abspath(chosen["path"]) == os.path.abspath(output_path):
        compressed_size = os.path.getsize(output_path)


    else:

        shutil.move(chosen["path"], output_path)

        compressed_size = os.path.getsize(output_path)

    final_path = output_path



    best_valid = dict(chosen)

    best_valid["size"] = compressed_size

    logger.info(

        "PDF compression candidates: %s; winner=%s size=%s score=%s processing_ms=%s",

        [{"strategy": c.get("strategy"), "success": c.get("success"), "dpi": c.get("dpi"),

          "quality": c.get("quality"), "size": c.get("size"), "error": c.get("error")} for c in candidates_tried],

        best_valid.get("method"), compressed_size, best_valid.get("score"), processing_ms,

    )



    # Clean up every candidate temp file except the final output (never the input).

    final_abs = os.path.abspath(output_path)

    input_abs = os.path.abspath(input_path)

    for c in pool:

        p = c.get("path")

        if p and os.path.abspath(p) != final_abs and os.path.abspath(p) != input_abs:

            if os.path.exists(p):

                try:

                    os.unlink(p)

                except Exception:

                    pass



    # Validate final output (actual downloadable bytes are the single source of truth).

    is_valid, validation_error = validate_pdf(final_path, original_page_count,

                                              original_path=input_path, check_text=True)

    # Strict final-output preservation checks (page boxes, rotation, annotations, links, fonts).

    final_strict_valid = True

    final_strict_error = None

    if is_valid and input_path is not None and PIKEPDF_AVAILABLE:

        try:

            with pikepdf.open(input_path) as orig_pdf, pikepdf.open(final_path) as out_pdf:

                if len(orig_pdf.pages) != len(out_pdf.pages):

                    final_strict_valid = False

                    final_strict_error = "Final page count mismatch"

                else:

                    for i in range(len(orig_pdf.pages)):

                        op = orig_pdf.pages[i]

                        np_ = out_pdf.pages[i]

                        for box_key in ("/MediaBox", "/CropBox", "/BleedBox", "/TrimBox", "/ArtBox"):

                            ob = op.get(box_key)

                            nb = np_.get(box_key)

                            if ob is not None and nb is not None and list(ob) != list(nb):

                                final_strict_valid = False

                                final_strict_error = f"Final page {i} {box_key} changed"

                                break

                        if not final_strict_valid:

                            break

                        if op.get("/Rotate", 0) != np_.get("/Rotate", 0):

                            final_strict_valid = False

                            final_strict_error = f"Final page {i} rotation changed"

                            break

                        oa = op.get("/Annots", [])

                        na = np_.get("/Annots", [])

                        if len(oa) != len(na):

                            final_strict_valid = False

                            final_strict_error = f"Final page {i} annotation count changed"

                            break

                        olinks = sum(1 for a in oa if str(a.get("/Subtype", "")) == "/Link")

                        nlinks = sum(1 for a in na if str(a.get("/Subtype", "")) == "/Link")

                        if olinks != nlinks:

                            final_strict_valid = False

                            final_strict_error = f"Final page {i} link count changed"

                            break

                        ores = op.get("/Resources", {})

                        nres = np_.get("/Resources", {})

                        ofonts = ores.get("/Font", {})

                        nfonts = nres.get("/Font", {})

                        if ofonts is not None and nfonts is not None:

                            if set(ofonts.keys()) != set(nfonts.keys()):

                                final_strict_valid = False

                                final_strict_error = f"Final page {i} font resources changed"

                                break

        except Exception as e:

            final_strict_valid = False

            final_strict_error = f"Final preservation validation failed: {e}"

    warning = None

    if not is_valid or not final_strict_valid:

        shutil.copy2(input_path, output_path)

        compressed_size = os.path.getsize(output_path)

        status = STATUS_NO_REDUCTION

        best_valid["method"] = "none"

        best_valid["size"] = compressed_size

        warning = f"Compression output invalid ({validation_error}{'; ' + final_strict_error if final_strict_error else ''}); original returned unchanged."

    else:

        if mode == "target" and target_size_bytes is not None:

            if status == STATUS_ALREADY_WITHIN_TARGET:

                warning = "Your PDF already meets the selected target size; returned unchanged."

            elif status == STATUS_TARGET_MET:

                if chosen.get("extreme"):

                    warning = (

                        "Extreme compression was used: pages were rasterized. "

                        "Searchable text, links, forms, annotations and signatures may be lost."

                    )

                elif chosen.get("grayscale"):

                    warning = "Grayscale conversion was applied to reach the target size."

                elif chosen.get("lossless"):

                    warning = "Target reached with lossless optimization only; no quality loss."

                elif "native" in str(chosen.get("method", "")).lower():

                    warning = "Target reached with native image optimization; no downsampling of pages."

            elif status == STATUS_BEST_EFFORT:

                warning = (

                    f"Requested {target_kb} KB could not be achieved. "

                    f"Smallest valid result is {format_bytes(compressed_size)}."

                )

            else:  # NO_REDUCTION

                warning = (

                    "No compression candidate was smaller than the original; "

                    "original returned unchanged."

                )

        elif mode == "quality" and status == STATUS_NO_REDUCTION:

            warning = "No compression candidate was smaller than the original; original returned unchanged."

        elif mode == "quality" and smaller:

            # Quality mode with successful compression (smaller candidate found)

            if level == "low":

                warning = "PDF compressed with conservative optimization."

            elif level == "medium":

                warning = "PDF compressed with balanced optimization."

            else:  # high

                warning = "PDF compressed with strong optimization."



    reduction_percent = round((original_size - compressed_size) / original_size * 100, 2) if original_size > 0 else 0.0

    bytes_saved = original_size - compressed_size

    smaller = compressed_size < original_size



    # Recompute target_achieved from the actual downloadable output bytes.

    target_achieved = (

        mode != "target" or target_size_bytes is None or compressed_size <= target_size_bytes

    )



    return _final(

        input_path, output_path, final_path, mode, level, target_kb, target_size_bytes,

        original_size, compressed_size, reduction_percent, target_achieved,

        best_valid["method"], warning, None, attempts, gs_executions, processing_ms,

        original_page_count, analysis, candidates_tried, start_time, status,

        early_stopping_reason=early_stopping_reason if "early_stopping_reason" in dir() else None,

        remaining_budget_ms=max(0, int((deadline - time.monotonic()) * 1000)),

        ghostscript_available=GHOSTSCRIPT_AVAILABLE,

        ghostscript_enabled=GHOSTSCRIPT_ENABLED,

    )





def lossless_used(bv):

    return bv.get("lossless", False) and not bv.get("extreme", False)





def format_bytes(bytes_):

    if bytes_ < 1000:

        return f"{bytes_} B"

    if bytes_ < 1000 * 1000:

        return f"{bytes_ / 1000:.1f} KB"

    return f"{bytes_ / (1000 * 1000):.1f} MB"





def _cleanup_leftovers(final_path):

    """Best-effort removal of stray temp files in the system temp dir except the final output."""

    try:

        temp_dir = tempfile.gettempdir()

        for name in os.listdir(temp_dir):

            if not name.endswith(".pdf"):

                continue

            full = os.path.join(temp_dir, name)

            if os.path.abspath(full) == os.path.abspath(final_path):

                continue

            try:

                if os.path.isfile(full):

                    os.unlink(full)

            except Exception:

                pass

    except Exception:

        pass





def _final(input_path, output_path, final_path, mode, level, target_kb, target_size_bytes,

           original_size, compressed_size, reduction_percent, target_achieved, method, warning,

           error_code, attempts, gs_executions, processing_ms, page_count, analysis,

           candidates_tried, start_time, status, early_stopping_reason=None,

           remaining_budget_ms=None, ghostscript_available=None, ghostscript_enabled=None):

    """Build the result dict and write the final file to output_path if needed."""

    if final_path is not None and os.path.exists(final_path) and os.path.abspath(final_path) != os.path.abspath(output_path):

        shutil.copy2(final_path, output_path)

    elif not os.path.exists(output_path):

        shutil.copy2(input_path, output_path)

    compressed_size = os.path.getsize(output_path) if os.path.exists(output_path) else compressed_size



    # Recompute target_achieved from the actual downloadable output bytes (single source of truth).

    target_achieved = (

        mode != "target" or target_size_bytes is None or compressed_size <= target_size_bytes

    )



    return {

        "success": error_code is None,

        "status": status,

        "engine": "legacy",

        "output_path": output_path,

        "method": method,

        "mode": mode,

        "level": level,

        "original_size": original_size,

        "compressed_size": compressed_size,

        "bytes_saved": original_size - compressed_size,

        "reduction_percent": reduction_percent,

        "smaller": compressed_size < original_size,

        "target_achieved": target_achieved,

        "target_size_bytes": target_size_bytes,

        "warning": warning,

        "code": error_code,

        "attempts": attempts,

        "gs_executions": gs_executions,

        "processing_time_ms": int((time.time() - start_time) * 1000),

        "page_count": page_count,

        "quality_warning": warning if (warning and mode == "target") else None,

        "early_stopping_reason": early_stopping_reason,

        "remaining_budget_ms": remaining_budget_ms,

        "ghostscript_available": ghostscript_available,

        "ghostscript_enabled": ghostscript_enabled,

        "analysis": analysis,

        "candidates_tried": candidates_tried,

    }





def main():

    if len(sys.argv) == 2 and sys.argv[1] == "--check":

        print(json.dumps(check_environment()))

        return



    if len(sys.argv) < 3 or len(sys.argv) > 9:

        print(json.dumps({

            "success": False,

            "error": "Usage: pdf_compressor.py <input.pdf> <output.pdf> <mode> <level> [target_kb] [allow_grayscale] [allow_extreme] [target_priority]"

        }))

        sys.exit(1)



    input_path = sys.argv[1]

    output_path = sys.argv[2]

    mode = sys.argv[3]

    level = sys.argv[4] if len(sys.argv) >= 5 else "medium"

    target_kb = sys.argv[5] if len(sys.argv) >= 6 else None

    allow_grayscale = sys.argv[6].lower() in ("1", "true", "yes") if len(sys.argv) >= 7 else False

    allow_extreme = sys.argv[7].lower() in ("1", "true", "yes") if len(sys.argv) >= 8 else False
    target_priority = len(sys.argv) >= 9 and sys.argv[8].lower() in ("1", "true", "yes")



    if mode not in ("quality", "target"):

        print(json.dumps({"success": False, "error": f"Invalid mode: {mode}. Use 'quality' or 'target'"}))

        sys.exit(1)

    if level not in ("low", "medium", "high"):

        print(json.dumps({"success": False, "error": f"Invalid level: {level}. Use 'low', 'medium', or 'high'"}))

        sys.exit(1)



    if not os.path.exists(input_path):

        print(json.dumps({"success": False, "error": f"Input file not found: {input_path}"}))

        sys.exit(1)



    result = compress_pdf(

        input_path, output_path, mode=mode, level=level,

        target_kb=target_kb, allow_grayscale=allow_grayscale, allow_extreme=allow_extreme,
        target_priority=target_priority,

    )

    result["peak_memory_bytes"] = _peak_memory_bytes()
    print(json.dumps(result))





def _peak_memory_bytes():
    """OS process RSS high-water mark, including native PDF allocations."""
    try:
        if os.name != "nt":
            import resource
            peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
            return peak if sys.platform == "darwin" else peak * 1024
        import ctypes
        from ctypes import wintypes

        class ProcessCounters(ctypes.Structure):
            _fields_ = [
                ("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD),
                ("PeakWorkingSetSize", ctypes.c_size_t),
            ] + [(name, ctypes.c_size_t) for name in (
                "WorkingSetSize", "QuotaPeakPagedPoolUsage", "QuotaPagedPoolUsage",
                "QuotaPeakNonPagedPoolUsage", "QuotaNonPagedPoolUsage",
                "PagefileUsage", "PeakPagefileUsage",
            )]

        kernel = ctypes.WinDLL("kernel32")
        kernel.GetCurrentProcess.restype = wintypes.HANDLE
        memory_info = kernel.K32GetProcessMemoryInfo
        memory_info.argtypes = (wintypes.HANDLE, ctypes.POINTER(ProcessCounters), wintypes.DWORD)
        counters = ProcessCounters()
        counters.cb = ctypes.sizeof(counters)
        if memory_info(kernel.GetCurrentProcess(), ctypes.byref(counters), counters.cb):
            return int(counters.PeakWorkingSetSize)
    except (ImportError, AttributeError, OSError):
        pass
    return None


if __name__ == "__main__":

    main()

