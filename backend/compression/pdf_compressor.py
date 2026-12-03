#!/usr/bin/env python3
"""
ZipDrop Adaptive PDF Compression Engine
=======================================

Six-stage pipeline:
  Stage 1 - PDF analysis            (size, pages, images, fonts, encryption, content type)
  Stage 2 - Lossless optimization   (pikepdf structural: recompress flate, object streams, linearize)
  Stage 3 - Adaptive Ghostscript    (bounded coarse-to-fine DPI x JPEG quality search, always from the original source)
  Stage 4 - Quality refinement      (nearby higher-quality settings within the remaining budget)
  Stage 5 - Optional aggressive     (grayscale conversion, heavier downsampling, lower JPEG quality)
  Stage 6 - Optional extreme        (PyMuPDF rasterize + rebuild; opt-in only, documented warning)

Target sizes use DECIMAL units: 1 KB = 1,000 bytes.
A target is achieved only when the final downloadable output is <= target bytes.
Never truncates bytes, never returns a corrupt/empty PDF, never silently rasterizes.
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


# ---------------------------------------------------------------------------
# Resource limits (VPS-safe: 4 cores, 8 GB RAM)
# ---------------------------------------------------------------------------
MAX_PAGES = 300
MAX_DECODED_PIXELS = 150 * 1000 * 1000  # 150 MP decoded-image analysis cap
DEFAULT_DEADLINE_S = float(os.environ.get("PDF_COMPRESSION_DEADLINE_S", "150"))
GS_TIMEOUT_S = float(os.environ.get("PDF_GS_TIMEOUT_S", "100"))
MAX_GS_ATTEMPTS = int(os.environ.get("PDF_MAX_GS_ATTEMPTS", "64"))
MAX_EXTREME_ATTEMPTS = int(os.environ.get("PDF_MAX_EXTREME_ATTEMPTS", "8"))

# Decimal units: 1 KB = 1,000 bytes
KB = 1000
TARGET_PRESETS_KB = [100, 200, 500]
MAX_CUSTOM_TARGET_KB = 10240
TARGET_TOLERANCE_BYTES = 20000  # Preferred: within 20 KB below target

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
    """Higher = better readability/quality (resolution weighted)."""
    return (dpi or 0) * (quality or 0)


def now_ms():
    return time.time() * 1000.0


def deadline_expired(deadline):
    return deadline is not None and time.time() > deadline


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
        warnings.append("Pillow not available - extreme image optimization unavailable")
    if not GHOSTSCRIPT_AVAILABLE:
        warnings.append("Ghostscript not available - image downsampling unavailable")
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
        "ghostscript_version": GHOSTSCRIPT_VERSION,
        "ghostscript_cmd": GHOSTSCRIPT_CMD,
        "pymupdf_available": PYMUPDF_AVAILABLE,
        "pillow_available": PILLOW_AVAILABLE,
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

    return analysis


# ---------------------------------------------------------------------------
# Stage 2: Lossless optimization (pikepdf structural)
# ---------------------------------------------------------------------------
def compress_with_pikepdf(input_path, output_path, variant="structural"):
    """Lossless structural optimization. Never recompresses images."""
    if pikepdf is None:
        return {"success": False, "error": "pikepdf unavailable", "code": "MISSING_DEPENDENCY"}

    try:
        pdf = pikepdf.open(input_path)
        page_count = len(pdf.pages)
        save_kwargs = {
            "object_stream_mode": pikepdf.ObjectStreamMode.generate,
            "compress_streams": True,
            "linearize": True,
        }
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
            "method": "Lossless structural optimization",
        }
    except pikepdf.PasswordError:
        return {"success": False, "error": "PDF is password protected", "code": "PASSWORD_PROTECTED"}
    except pikepdf.PdfError as e:
        return {"success": False, "error": f"Invalid or corrupted PDF: {e}", "code": "CORRUPTED_FILE"}
    except Exception as e:
        return {"success": False, "error": str(e)}


# ---------------------------------------------------------------------------
# Stage 3: Single Ghostscript candidate (always from the ORIGINAL source)
# ---------------------------------------------------------------------------
def ghostscript_candidate(input_path, dpi, quality, grayscale=False):
    """Run one Ghostscript compression on the original source. Returns tmp result."""
    if not GHOSTSCRIPT_AVAILABLE:
        return {"success": False, "error": "Ghostscript unavailable", "code": "MISSING_DEPENDENCY"}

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
        "-dGrayImageFilter=/DCTEncode",
        "-dMonoImageFilter=/CCITTFaxEncode",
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
def validate_pdf(output_path, original_page_count=None):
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
):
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
            0, 0, original_page_count, analysis, candidates_tried, start_time,
        )

    # Target mode: original already at/below target -> return unchanged (best quality)
    if mode == "target" and target_size_bytes is not None and original_size <= target_size_bytes:
        shutil.copy2(input_path, output_path)
        processing_ms = int((time.time() - start_time) * 1000)
        return _final(
            input_path, output_path, output_path, mode, level, target_kb, target_size_bytes,
            original_size, original_size, 0.0, True, "none",
            "Your PDF already meets the selected target size; returned unchanged.",
            None, 0, processing_ms, original_page_count, analysis, candidates_tried, start_time,
        )

    best_valid = None   # dict: path, size, dpi, quality, grayscale, method, score, valid, lossless
    smallest_entry = None  # candidate entry with the smallest produced size (honest target-miss reporting)
    candidates = []  # all produced candidate temp files; cleaned up at final selection
    attempts = 0
    deadline = time.time() + DEFAULT_DEADLINE_S

    # ---------- Stage 2: lossless structural optimization ----------
    # Lossless is the highest-quality candidate (no downsampling): if it meets the target it wins.
    lossless_tmp = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tf:
            lossless_tmp = tf.name
        lr = compress_with_pikepdf(input_path, lossless_tmp, variant="structural")
        candidates_tried.append({
            "strategy": "pikepdf_structural", "success": lr.get("success"),
            "method": lr.get("method"), "error": lr.get("error"),
        })
        if lr.get("success") and os.path.exists(lossless_tmp):
            lossless_size = os.path.getsize(lossless_tmp)
            entry = {
                "path": lossless_tmp, "size": lossless_size, "dpi": None, "quality": None,
                "grayscale": False, "method": lr.get("method"),
                "score": float("inf"), "valid": (
                    mode == "target" and target_size_bytes is not None
                    and lossless_size <= target_size_bytes),
                "lossless": True,
            }
            candidates.append(entry)
            if smallest_entry is None or lossless_size < smallest_entry["size"]:
                smallest_entry = entry
            if entry["valid"] and (best_valid is None or entry["score"] > best_valid["score"]):
                best_valid = entry
    except Exception:
        if lossless_tmp and os.path.exists(lossless_tmp):
            try: os.unlink(lossless_tmp)
            except Exception: pass

    # ---------- Stages 3 & 4: adaptive Ghostscript search + refinement ----------
    # All produced candidate temp files are kept until the final selection so we never
    # delete a file we still need to reference (no cumulative degradation: every candidate
    # is compressed from the ORIGINAL source).

    def consider_gs(res):
        nonlocal best_valid, smallest_entry
        if not res.get("success"):
            return
        size = res.get("size", 0)
        path = res.get("output_path")
        score = quality_score(res.get("dpi"), res.get("quality"))
        valid = (mode == "target" and target_size_bytes is not None and size <= target_size_bytes)
        entry = {
            "path": path, "size": size, "dpi": res.get("dpi"), "quality": res.get("quality"),
            "grayscale": res.get("grayscale", False), "method": res.get("method"),
            "score": score, "valid": valid, "lossless": False,
        }
        candidates.append(entry)
        if smallest_entry is None or size < smallest_entry["size"]:
            smallest_entry = entry
        if valid:
            if (best_valid is None
                or score > best_valid["score"]
                or (score == best_valid["score"] and size > best_valid["size"])):
                best_valid = entry

    def gs_attempt(dpi, quality, grayscale):
        nonlocal attempts
        if attempts >= MAX_GS_ATTEMPTS or deadline_expired(deadline):
            return
        attempts += 1
        res = ghostscript_candidate(input_path, dpi, quality, grayscale=grayscale)
        candidates_tried.append({
            "strategy": "ghostscript", "success": res.get("success"),
            "method": res.get("method"), "error": res.get("error"),
            "dpi": dpi, "quality": quality, "grayscale": grayscale,
        })
        consider_gs(res)

    # ---------- Stages 3 & 4: adaptive Ghostscript search ----------
    # Low-DPI-first adaptive search: start at low resolution (more likely to
    # achieve small targets), then increase DPI/quality to maximize quality
    # within the target. Every candidate is generated from the ORIGINAL source.
    # Search DPIs in ascending order; for each DPI, binary-search on quality.
    search_dpis = [30, 40, 50, 60, 72, 80, 96, 110, 132, 150, 180, 200, 220, 250, 300, 400]

    def gs_quality_search(dpi):
        """Binary-search JPEG quality at a fixed DPI, tracking best valid candidate."""
        lo, hi = 0, len(QUALITY_LADDER) - 1
        while lo <= hi:
            if attempts >= MAX_GS_ATTEMPTS or deadline_expired(deadline):
                return
            mid = (lo + hi) // 2
            quality = QUALITY_LADDER[mid]
            gs_attempt(dpi, quality, grayscale=False)
            # Inspect the last candidate to decide direction
            last = candidates[-1] if candidates else None
            if last and last.get("valid"):
                lo = mid + 1   # try higher quality (larger file, still fits)
            else:
                hi = mid - 1   # file too large, try lower quality

    # Stage 3: walk DPIs low to high, quality-searching each
    for dpi in search_dpis:
        if attempts >= MAX_GS_ATTEMPTS or deadline_expired(deadline):
            break
        gs_quality_search(dpi)

    # Stage 4 refinement: local search around the best valid candidate
    if best_valid is not None:
        base_dpi = best_valid.get("dpi") or 150
        base_quality = best_valid.get("quality") or 75
        for dpi in sorted({max(25, int(base_dpi * 0.8)), base_dpi, min(400, int(base_dpi * 1.2))}):
            for q_off in [12, 6, 0, -6, -12]:
                q = max(25, min(95, base_quality + q_off))
                if attempts >= MAX_GS_ATTEMPTS or deadline_expired(deadline):
                    break
                gs_attempt(dpi, q, grayscale=False)

    # ---------- Stage 5: optional aggressive (grayscale) ----------
    # Try grayscale even when a color candidate exists: it may reach the target
    # with higher effective quality (grayscale images compress better).
    if mode == "target" and target_size_bytes is not None and allow_grayscale:
        gray_start = CONTENT_TYPE_START_DPI.get(analysis.get("content_type", "unknown"), 200)
        gray_dpis = [gray_start, int(gray_start * 0.75), int(gray_start * 0.55),
                     132, 110, 96, 72, 60, 50, 40, 30]
        for dpi in gray_dpis:
            dpi = max(25, dpi)
            if attempts >= MAX_GS_ATTEMPTS or deadline_expired(deadline):
                break
            attempts += 1
            res = ghostscript_candidate(input_path, dpi, 50, grayscale=True)
            candidates_tried.append({
                "strategy": "ghostscript_aggressive", "success": res.get("success"),
                "method": res.get("method"), "error": res.get("error"),
                "dpi": dpi, "quality": 50, "grayscale": True,
            })
            consider_gs(res)

    # ---------- Stage 6: optional extreme ----------
    extreme_used = False
    if mode == "target" and target_size_bytes is not None and best_valid is None and allow_extreme:
        if deadline_expired(deadline):
            extreme_used = False
        else:
            er = extreme_compress(input_path, output_path, target_size_bytes, analysis, deadline, allow_grayscale)
            extreme_used = er.get("success", False)
            candidates_tried.append({
                "strategy": "extreme_pymupdf_raster", "success": er.get("success"),
                "method": er.get("method"), "error": er.get("error"),
            })
            if er.get("success") and os.path.exists(output_path):
                size = os.path.getsize(output_path)
                if not er.get("target_not_achieved", False):
                    best_valid = {
                        "path": output_path, "size": size,
                        "dpi": er.get("dpi"), "quality": None, "grayscale": er.get("grayscale", False),
                        "method": er.get("method"), "score": quality_score(er.get("dpi") or 0, 30),
                        "lossless": False, "extreme": True,
                        "target_not_achieved": False,
                    }
                if smallest_entry is None or size < smallest_entry["size"]:
                    smallest_entry = {
                        "path": output_path, "size": size,
                        "dpi": er.get("dpi"), "quality": None, "grayscale": er.get("grayscale", False),
                        "method": er.get("method"), "score": quality_score(er.get("dpi") or 0, 30),
                        "lossless": False, "extreme": True,
                        "target_not_achieved": er.get("target_not_achieved", False),
                        "valid": False,
                    }

    # ---------- Select final output ----------
    processing_ms = int((time.time() - start_time) * 1000)

    def in_tolerance(entry):
        if target_size_bytes is None:
            return False
        lower = max(1, target_size_bytes - TARGET_TOLERANCE_BYTES)
        return lower <= entry["size"] <= target_size_bytes

    # Collect all valid candidates (target mode only)
    valid_candidates = [c for c in candidates if c.get("valid") and os.path.exists(c.get("path", ""))]

    chosen = None
    if mode == "target" and target_size_bytes is not None:
        # Preference 1: valid candidate within the 20 KB tolerance band [target-20KB, target]
        tol_candidates = [c for c in valid_candidates if in_tolerance(c)]
        if tol_candidates:
            # Highest quality = largest size within tolerance (closest to target from below)
            chosen = max(tol_candidates, key=lambda c: c["size"])
        # Preference 2: any valid candidate (highest quality, closest to target)
        elif valid_candidates:
            chosen = max(valid_candidates, key=lambda c: c["score"])
    # Preference 3: best_valid (highest-quality valid, set by consider_gs)
    if chosen is None and best_valid is not None and os.path.exists(best_valid.get("path", "")):
        chosen = best_valid
    # Preference 4: smallest_entry (honest miss reporting)
    if chosen is None and smallest_entry is not None and os.path.exists(smallest_entry.get("path", "")):
        chosen = smallest_entry

    if chosen is None:
        shutil.copy2(input_path, output_path)
        final_path = output_path
        compressed_size = original_size
        best_valid = {
            "path": final_path, "size": compressed_size, "dpi": None, "quality": None,
            "grayscale": False, "method": "No compression performed", "score": 0, "lossless": True, "valid": False,
        }
    else:
        src_path = chosen["path"]
        final_path = output_path
        if os.path.abspath(src_path) != os.path.abspath(output_path):
            shutil.move(src_path, output_path)
        compressed_size = os.path.getsize(output_path)
        best_valid = chosen

    # Quality mode: never return a file larger than the original.
    target_achieved = (
        mode != "target" or target_size_bytes is None or compressed_size <= target_size_bytes
    )
    if mode == "quality" and compressed_size > original_size:
        shutil.copy2(input_path, output_path)
        final_path = output_path
        compressed_size = original_size
        target_achieved = True
        best_valid = {
            "path": final_path, "size": compressed_size, "dpi": None, "quality": None,
            "grayscale": False, "method": "No compression (quality mode)", "score": 0, "lossless": True, "valid": False,
        }

    # Clean up every candidate temp file except the final output.
    final_abs = os.path.abspath(output_path)
    for c in candidates:
        p = c.get("path")
        if p and os.path.abspath(p) != final_abs and os.path.exists(p):
            try:
                os.unlink(p)
            except Exception:
                pass

    # Validate final output
    is_valid, validation_error = validate_pdf(final_path, original_page_count)
    if not is_valid:
        # Last resort: return the original unchanged
        shutil.copy2(input_path, output_path)
        compressed_size = os.path.getsize(output_path)
        target_achieved = (
            mode != "target" or target_size_bytes is None or compressed_size <= target_size_bytes
        )
        best_valid["method"] = "none"
        best_valid["size"] = compressed_size
        warning = f"Compression output invalid ({validation_error}); original returned unchanged."
    else:
        warning = best_valid.get("warning")
        if mode == "target" and target_size_bytes is not None and not target_achieved:
            warning = (
                f"Requested {target_kb} KB could not be achieved. "
                f"Smallest valid result is {format_bytes(compressed_size)}."
            )
        elif mode == "target" and target_size_bytes is not None and best_valid.get("extreme"):
            warning = (
                "Extreme compression was used: pages were rasterized. "
                "Searchable text, links, forms, annotations and signatures may be lost."
            )
        elif best_valid.get("grayscale"):
            warning = "Grayscale conversion was applied to reach the target size."
        elif mode == "target" and target_size_bytes is not None and lossless_used(best_valid):
            warning = "Target reached with lossless optimization only; no quality loss."

    reduction_percent = round((original_size - compressed_size) / original_size * 100, 2) if original_size > 0 else 0.0
    bytes_saved = original_size - compressed_size
    smaller = compressed_size < original_size

    return _final(
        input_path, output_path, final_path, mode, level, target_kb, target_size_bytes,
        original_size, compressed_size, reduction_percent, target_achieved,
        best_valid["method"], warning, None, attempts, processing_ms, original_page_count,
        analysis, candidates_tried, start_time,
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
           error_code, attempts, processing_ms, page_count, analysis, candidates_tried, start_time):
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
        "processing_time_ms": int((time.time() - start_time) * 1000),
        "page_count": page_count,
        "quality_warning": warning if (warning and mode == "target") else None,
        "analysis": analysis,
        "candidates_tried": candidates_tried,
    }


def main():
    if len(sys.argv) == 2 and sys.argv[1] == "--check":
        print(json.dumps(check_environment()))
        return

    if len(sys.argv) < 3 or len(sys.argv) > 8:
        print(json.dumps({
            "success": False,
            "error": "Usage: pdf_compressor.py <input.pdf> <output.pdf> <mode> <level> [target_kb] [allow_grayscale] [allow_extreme]"
        }))
        sys.exit(1)

    input_path = sys.argv[1]
    output_path = sys.argv[2]
    mode = sys.argv[3]
    level = sys.argv[4] if len(sys.argv) >= 5 else "medium"
    target_kb = sys.argv[5] if len(sys.argv) >= 6 else None
    allow_grayscale = sys.argv[6].lower() in ("1", "true", "yes") if len(sys.argv) >= 7 else False
    allow_extreme = sys.argv[7].lower() in ("1", "true", "yes") if len(sys.argv) >= 8 else False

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
    )
    print(json.dumps(result))


if __name__ == "__main__":
    main()
