#!/usr/bin/env python3

"""
ZipDrop PDF Compression Engine v2 — Per-Image Optimizer

Separate module from the legacy pdf_compressor.py. Keeps the legacy engine
intact and is selectable via ZIPDROP_PDF_ENGINE=new.

Same CLI interface as pdf_compressor.py for drop-in replacement:

    pdf_compressor_v2.py <input.pdf> <output.pdf> <mode> <level>
        [target_kb] [allow_grayscale] [allow_extreme]

Environment variables:

    ZIPDROP_PDF_ENGINE=legacy|new   (read by the dispatcher, not this module)
    PDF_COMPRESSION_MAX_WALL_CLOCK_S  (default 25)
    PDF_MAX_GS_EXECUTIONS_V2            (default 2, v2 uses max 2 for fallback)

Target sizes use DECIMAL units: 1 KB = 1,000 bytes.
"""

import io
import json
import os
import sys
import time
import tempfile
import shutil
import subprocess as _sp

import fitz  # PyMuPDF
from PIL import Image as PILImage
import pikepdf


# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

KB = 1000

MAX_WALL_CLOCK_S = float(os.environ.get("PDF_COMPRESSION_MAX_WALL_CLOCK_S", "25"))

MAX_GS_EXECUTIONS_V2 = int(os.environ.get("PDF_MAX_GS_EXECUTIONS_V2", "2"))

GS_TIMEOUT_S = float(os.environ.get("PDF_GS_TIMEOUT_S", "100"))

MAX_IMAGE_WORKERS = int(os.environ.get("PDF_MAX_IMAGE_WORKERS", "2"))

MAX_DECODED_CACHE_BYTES = int(os.environ.get("PDF_MAX_DECODED_CACHE_BYTES", "52428800"))

MAX_ENCODED_CACHE_BYTES = int(os.environ.get("PDF_MAX_ENCODED_CACHE_BYTES", "52428800"))

MAX_TARGET_ASSEMBLIES = 3

STATUS_TARGET_MET = "TARGET_MET"

STATUS_BEST_EFFORT = "BEST_EFFORT"

STATUS_NO_REDUCTION = "NO_REDUCTION"

STATUS_ALREADY_WITHIN_TARGET = "ALREADY_WITHIN_TARGET"

DPI_LADDER = [300, 250, 220, 200, 180, 150, 132, 110, 96, 80, 72, 60, 50, 40, 30, 25]

QUALITY_LADDER = [92, 86, 80, 74, 68, 62, 56, 50, 44, 38, 32]

CONTENT_TYPE_START_DPI = {

    "text-only": 300,

    "text-heavy": 250,

    "mixed": 200,

    "image-heavy": 150,

    "scanned": 150,

    "encrypted": 200,

    "unknown": 200,

}

NATIVE_MIN_IMAGE_DIMENSION = 60


# ---------------------------------------------------------------------------
# Image analysis
# ---------------------------------------------------------------------------

def analyze_images(doc):

    """Analyze all images in the document once."""

    images = []

    for page_num in range(doc.page_count):

        page = doc[page_num]

        for img in page.get_images(full=True):

            xref = img[0]

            try:

                pix = fitz.Pixmap(doc, xref)

                if pix.width <= 0 or pix.height <= 0:

                    continue

                rects = page.get_image_rects(xref)

                eff_dpi = 0.0

                if rects:

                    r = rects[0]

                    if r.width > 0 and r.height > 0:

                        eff_dpi = ((pix.width / r.width) * 72.0 + (pix.height / r.height) * 72.0) / 2.0

                img_info = doc.extract_image(xref)

                raw = img_info.get("image", b"")

                ext = img_info.get("ext", "unknown").lower()

                ct = "photographic"

                if ext in ("jb2", "ccitt"):

                    ct = "scanned"

                elif ext == "png" or (ext == "unknown" and len(raw) < 50000):

                    ct = "flat"

                elif pix.n == 1:

                    ct = "scanned"

                images.append({

                    "xref": xref,

                    "page": page_num,

                    "width": pix.width,

                    "height": pix.height,

                    "eff_dpi": eff_dpi,

                    "ext": ext,

                    "colorspace": img_info.get("colorspace", "unknown"),

                    "bpc": pix.n,

                    "compressed_size": len(raw),

                    "raw_bytes": raw,

                    "content_type": ct,

                })

            except Exception:

                continue

    return images


# ---------------------------------------------------------------------------
# Lazy encoded-image cache
# ---------------------------------------------------------------------------

class EncodedCache:

    """Cache for encoded JPEG streams. Keys: (xref, dpi, quality)."""

    def __init__(self, max_bytes=MAX_ENCODED_CACHE_BYTES):

        self.max_bytes = max_bytes

        self.cache = {}

        self.sizes = {}

        self.order = []

        self.total_bytes = 0

    def get(self, xref, dpi, quality):

        key = (xref, int(dpi), int(quality))

        return self.cache.get(key)

    def put(self, xref, dpi, quality, data):

        key = (xref, int(dpi), int(quality))

        size = len(data)

        while self.total_bytes + size > self.max_bytes and self.order:

            old_key = self.order.pop(0)

            self.total_bytes -= self.sizes.pop(old_key, 0)

            self.cache.pop(old_key, None)

        if key in self.cache:

            self.total_bytes -= self.sizes[key]

        self.cache[key] = data

        self.sizes[key] = size

        self.total_bytes += size

        if key not in self.order:

            self.order.append(key)

    def size(self, xref, dpi, quality):

        key = (xref, int(dpi), int(quality))

        return self.sizes.get(key, 0)

    def contains(self, xref, dpi, quality):

        key = (xref, int(dpi), int(quality))

        return key in self.cache


# ---------------------------------------------------------------------------
# JPEG encoding
# ---------------------------------------------------------------------------

def encode_jpeg(pil_img, quality):

    """Encode a PIL image to JPEG bytes."""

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

    return buf.getvalue()


def get_encoded(images, idx, dpi, quality, decoded_cache, encoded_cache, counters):

    """Get or encode a JPEG for image idx at given DPI and quality."""

    cache_key = (idx, int(dpi), int(quality))

    cached = encoded_cache.get(idx, dpi, quality)

    if cached is not None:

        counters["cache_hits"] += 1

        return cached

    img_info = images[idx]

    if idx not in decoded_cache:

        try:

            pil_img = PILImage.open(io.BytesIO(img_info["raw_bytes"]))

            pil_img.load()

            decoded_cache[idx] = pil_img

            counters["decode_count"] += 1

        except Exception:

            return None

    pil_img = decoded_cache[idx]

    eff_dpi = img_info["eff_dpi"]

    scale = dpi / eff_dpi if eff_dpi > dpi else 1.0

    if scale < 1.0:

        new_w = max(NATIVE_MIN_IMAGE_DIMENSION, int(pil_img.width * scale))

        new_h = max(NATIVE_MIN_IMAGE_DIMENSION, int(pil_img.height * scale))

        pil_img = pil_img.resize((new_w, new_h), PILImage.LANCZOS)

    jpeg_data = encode_jpeg(pil_img, quality)

    encoded_cache.put(idx, dpi, quality, jpeg_data)

    counters["encode_count"] += 1

    return jpeg_data


# ---------------------------------------------------------------------------
# GhostScript candidate
# ---------------------------------------------------------------------------

def run_ghostscript(input_path, output_path, dpi=150, quality=72, timeout_s=GS_TIMEOUT_S):

    """Run GhostScript with correctly configured setdistellerparams."""

    tmp_fd, tmp_path = tempfile.mkstemp(suffix=".pdf")

    os.close(tmp_fd)

    cmd = [

        "gswin64c",

        "-sDEVICE=pdfwrite",

        "-dCompatibilityLevel=1.4",

        "-dNOPAUSE", "-dQUIET", "-dBATCH",

        "-dPrinted=false", "-dSAFER",

        "-dDownsampleColorImages=true",

        "-dColorImageDownsampleType=/Bicubic",

        f"-dColorImageResolution={dpi}",

        "-dColorImageFilter=/DCTEncode",

        f"-dJPEGQ={quality}",

        "-dDownsampleGrayImages=true",

        "-dGrayImageDownsampleType=/Bicubic",

        f"-dGrayImageResolution={dpi}",

        "-dGrayImageFilter=/DCTEncode",

        f"-dJPEGQ={quality}",

        "-dPassThroughJPEGImages=false",

        "-dAutoFilterColorImages=false",

        "-dAutoFilterGrayImages=false",

        "-dColorImageDownsampleThreshold=1.0",

        "-dGrayImageDownsampleThreshold=1.0",

        "-dEmbedAllFonts=true",

        "-dSubsetFonts=true",

        "-dDetectDuplicateImages=true",

        f"-sOutputFile={tmp_path}",

        input_path,

    ]

    try:

        result = _sp.run(cmd, capture_output=True, text=True, timeout=timeout_s)

        if result.returncode == 0 and os.path.exists(tmp_path):

            size = os.path.getsize(tmp_path)

            if size > 0:

                shutil.move(tmp_path, output_path)

                return True, size, None

        try:

            os.unlink(tmp_path)

        except Exception:

            pass

        return False, 0, f"GS returncode={result.returncode} stderr={result.stderr[:200]}"

    except _sp.TimeoutExpired:

        try:

            os.unlink(tmp_path)

        except Exception:

            pass

        return False, 0, "GS timeout"

    except Exception as e:

        try:

            os.unlink(tmp_path)

        except Exception:

            pass

        return False, 0, str(e)


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------

def validate_pdf(input_path, output_path, original_page_count=None):

    """Validate that output PDF preserves document structure."""

    details = {

        "opens": False,

        "page_count_preserved": False,

        "page_dimensions_preserved": False,

        "rotation_preserved": False,

        "text_preserved": False,

        "annotations_preserved": False,

        "links_preserved": False,

        "fonts_preserved": False,

        "not_inflated": False,

        "error": None,

    }

    try:

        out_doc = fitz.open(output_path)

        details["opens"] = True

        in_doc = fitz.open(input_path)

        details["page_count_preserved"] = (out_doc.page_count == in_doc.page_count)

        if original_page_count is not None:

            details["page_count_preserved"] = (out_doc.page_count == original_page_count)

        dims_match = True

        for i in range(min(in_doc.page_count, out_doc.page_count)):

            r1 = in_doc[i].rect

            r2 = out_doc[i].rect

            if r1.width != r2.width or r1.height != r2.height:

                dims_match = False

                break

        details["page_dimensions_preserved"] = dims_match

        rot_match = True

        for i in range(min(in_doc.page_count, out_doc.page_count)):

            if in_doc[i].rotation != out_doc[i].rotation:

                rot_match = False

                break

        details["rotation_preserved"] = rot_match

        in_text = ""

        out_text = ""

        for i in range(min(in_doc.page_count, out_doc.page_count)):

            in_text += in_doc[i].get_text()

            out_text += out_doc[i].get_text()

        in_norm = " ".join(in_text.split())

        out_norm = " ".join(out_text.split())

        if in_norm and out_norm:

            ratio = len(out_norm) / len(in_norm) if len(in_norm) > 0 else 0

            details["text_preserved"] = ratio >= 0.95

            details["text_ratio"] = round(ratio, 4)

        else:

            details["text_preserved"] = True

        ann_match = True

        for i in range(min(in_doc.page_count, out_doc.page_count)):

            try:

                in_anns = list(in_doc[i].annots or [])

            except Exception:

                in_anns = []

            try:

                out_anns = list(out_doc[i].annots or [])

            except Exception:

                out_anns = []

            if len(in_anns) != len(out_anns):

                ann_match = False

                break

        details["annotations_preserved"] = ann_match

        links_match = True

        for i in range(min(in_doc.page_count, out_doc.page_count)):

            in_links = list(in_doc[i].get_links() or [])

            out_links = list(out_doc[i].get_links() or [])

            if len(in_links) != len(out_links):

                links_match = False

                break

        details["links_preserved"] = links_match

        out_doc.close()

        in_doc.close()

        try:

            with pikepdf.open(input_path) as in_pdf, pikepdf.open(output_path) as out_pdf:

                in_fonts = set()

                out_fonts = set()

                for i in range(min(len(in_pdf.pages), len(out_pdf.pages))):

                    in_res = in_pdf.pages[i].get("/Resources", {})

                    out_res = out_pdf.pages[i].get("/Resources", {})

                    in_font = in_res.get("/Font", {})

                    out_font = out_res.get("/Font", {})

                    if in_font is not None:

                        for k in in_font.keys():

                            in_fonts.add(str(k))

                    if out_font is not None:

                        for k in out_font.keys():

                            out_fonts.add(str(k))

                details["fonts_preserved"] = (in_fonts == out_fonts)

        except Exception:

            details["fonts_preserved"] = False

        in_size = os.path.getsize(input_path)

        out_size = os.path.getsize(output_path)

        details["not_inflated"] = out_size <= in_size

        details["input_size"] = in_size

        details["output_size"] = out_size

    except Exception as e:

        details["error"] = str(e)

    all_pass = (

        details["opens"]

        and details["page_count_preserved"]

        and details["page_dimensions_preserved"]

        and details["rotation_preserved"]

        and details["text_preserved"]

        and details["annotations_preserved"]

        and details["links_preserved"]

        and details["fonts_preserved"]

        and details["not_inflated"]

    )

    details["all_pass"] = all_pass

    return all_pass, details


# ---------------------------------------------------------------------------
# Per-image assembly
# ---------------------------------------------------------------------------

def assemble_with_images(input_path, output_path, image_assignments, images):

    """Build a PDF where each image xref is replaced with its assigned JPEG.

    Handles ColorSpace updates, skips SMasked images, and searches nested

    Form XObjects for images.

    """

    # Build lookup: (width, height) -> [(xref_str, jpeg_data, colorspace, bpc)]

    dim_lookup = {}

    for xref_str, jpeg_data in image_assignments.items():

        for img in images:

            if str(img["xref"]) == xref_str:

                key = (img["width"], img["height"])

                dim_lookup.setdefault(key, []).append({

                    "xref": xref_str,

                    "data": jpeg_data,

                    "colorspace": img.get("colorspace", "DeviceRGB"),

                    "bpc": img.get("bpc", 8),

                })

                break

    used_slots = {}

    skipped_smasks = set()

    try:

        with pikepdf.open(input_path) as pdf:

            # Collect all image xrefs that have SMasks (soft masks)

            # so we can avoid replacing them (mask/image mismatch risk).

            for page in pdf.pages:

                try:

                    xobjects = page.get("/Resources", {}).get("/XObject", {})

                    if not xobjects:

                        continue

                    for xobj_name, xobj_ref in xobjects.items():

                        try:

                            xobj = xobj_ref

                            if not hasattr(xobj, "get"):

                                continue

                            if str(xobj.get("/Subtype", "")) != "/Image":

                                continue

                            smask = xobj.get("/SMask")

                            if smask is not None:

                                obj_key = str(getattr(xobj, "objgen", xobj_name))

                                skipped_smasks.add(obj_key)

                        except Exception:

                            continue

                except Exception:

                    continue

            def process_xobjects(xobjects, seen, used_slots, skipped_smasks):

                """Recursively process XObjects, including nested Form XObjects."""

                for xobj_name, xobj_ref in xobjects.items():

                    try:

                        xobj = xobj_ref

                        if not hasattr(xobj, "get"):

                            continue

                        subtype = str(xobj.get("/Subtype", ""))

                        # Recurse into Form XObjects to find nested images.

                        if subtype == "/Form":

                            try:

                                form_resources = xobj.get("/Resources", {})

                                form_xobjects = form_resources.get("/XObject", {})

                                if form_xobjects:

                                    process_xobjects(form_xobjects, seen, used_slots, skipped_smasks)

                            except Exception:

                                continue

                            continue

                        if subtype != "/Image":

                            continue

                        obj_key = str(getattr(xobj, "objgen", xobj_name))

                        if obj_key in seen:

                            continue

                        seen.add(obj_key)

                        # Skip images with SMask - replacing image without

                        # updating mask causes dimension mismatch.

                        if obj_key in skipped_smasks:

                            continue

                        img_width = int(xobj.get("/Width", 0) or 0)

                        img_height = int(xobj.get("/Height", 0) or 0)

                        if img_width <= 0 or img_height <= 0:

                            continue

                        dim_key = (img_width, img_height)

                        candidates = dim_lookup.get(dim_key, [])

                        if not candidates:

                            continue

                        used = used_slots.setdefault(dim_key, set())

                        jpeg_entry = None

                        chosen_xref = None

                        for cand in candidates:

                            if cand["xref"] not in used:

                                jpeg_entry = cand

                                chosen_xref = cand["xref"]

                                break

                        if jpeg_entry is None:

                            continue

                        used.add(chosen_xref)

                        # Replace stream data with JPEG.

                        xobj.write(jpeg_entry["data"], filter=pikepdf.Name("/DCTEncode"))

                        xobj.Type = pikepdf.Name("/XObject")

                        xobj.Subtype = pikepdf.Name("/Image")

                        # Update ColorSpace: JPEG is always DeviceRGB.

                        # If original was DeviceGray, update to DeviceRGB

                        # so the viewer interprets the RGB data correctly.

                        orig_cs = jpeg_entry["colorspace"]

                        if str(orig_cs).lower() in ("devicegray", "/devicegray", "grayscale", "gray"):

                            xobj.ColorSpace = pikepdf.Name("/DeviceRGB")

                        else:

                            xobj.ColorSpace = pikepdf.Name("/DeviceRGB")

                        # Remove conflicting DecodeParms.

                        if "/DecodeParms" in xobj:

                            del xobj["/DecodeParms"]

                        # Remove SMask reference if present (we skip masked images,

                        # but clean up just in case).

                        if "/SMask" in xobj:

                            del xobj["/SMask"]

                    except Exception:

                        continue

            for page in pdf.pages:

                try:

                    resources = page.get("/Resources", {})

                    if not resources:

                        continue

                    xobjects = resources.get("/XObject", {})

                    if not xobjects:

                        continue

                    seen = set()

                    process_xobjects(xobjects, seen, used_slots, skipped_smasks)

                except Exception:

                    continue

            save_kwargs = {

                "object_stream_mode": pikepdf.ObjectStreamMode.generate,

                "compress_streams": True,

                "linearize": False,

                "recompress_flate": False,

            }

            pdf.save(output_path, **save_kwargs)

        return True

    except Exception:

        return False


# ---------------------------------------------------------------------------
# Per-page render validation (detects blank pages after compression)
# ---------------------------------------------------------------------------

def validate_page_render(input_path, output_path, dpi=72):

    """Render each page at the given DPI and check for blank pages.

    Returns (is_valid, details) where details contains per-page info.

    A page is considered blank if the rendered pixmap is nearly all white

    (mean pixel value > 250 out of 255).

    """

    details = {

        "all_pages_rendered": True,

        "blank_pages": [],

        "page_count": 0,

        "error": None,

    }

    try:

        out_doc = fitz.open(output_path)

        details["page_count"] = out_doc.page_count

        for page_num in range(out_doc.page_count):

            page = out_doc[page_num]

            try:

                pix = page.get_pixmap(dpi=dpi)

                # Convert to grayscale and check mean

                if pix.n > 1:

                    # Convert to grayscale

                    gray = fitz.Pixmap(fitz.csGRAY, pix)

                    samples = gray.samples

                    mean = sum(samples) / len(samples) if samples else 255

                else:

                    samples = pix.samples

                    mean = sum(samples) / len(samples) if samples else 255

                if mean > 250:

                    details["blank_pages"].append(page_num)

            except Exception as e:

                details["all_pages_rendered"] = False

                details["error"] = str(e)

        out_doc.close()

    except Exception as e:

        details["all_pages_rendered"] = False

        details["error"] = str(e)

    return details["all_pages_rendered"] and len(details["blank_pages"]) == 0, details


# ---------------------------------------------------------------------------
# Result builder
# ---------------------------------------------------------------------------

def _final_result(

    input_path, output_path, final_path, mode, level, target_kb,

    target_size_bytes, original_size, compressed_size, reduction_percent,

    target_achieved, method, warning, attempts, gs_executions,

    processing_ms, page_count, candidates_tried, start_time, status,

    early_stopping_reason=None, remaining_budget_ms=None,

    ghostscript_available=None, ghostscript_enabled=None,

    decode_count=0, encode_count=0, cache_hits=0, assembly_count=0,

    phase_timings=None,

):

    return {

        "success": True,

        "status": status,

        "output_path": output_path,

        "method": method,

        "mode": mode,

        "level": level,

        "target_kb": target_kb,

        "original_size": original_size,

        "compressed_size": compressed_size,

        "bytes_saved": original_size - compressed_size,

        "reduction_percent": reduction_percent,

        "smaller": compressed_size < original_size,

        "target_achieved": target_achieved,

        "target_size_bytes": target_size_bytes,

        "warning": warning,

        "code": None,

        "attempts": attempts,

        "gs_executions": gs_executions,

        "processing_time_ms": processing_ms,

        "page_count": page_count,

        "quality_warning": warning if (warning and mode == "target") else None,

        "early_stopping_reason": early_stopping_reason,

        "remaining_budget_ms": remaining_budget_ms,

        "ghostscript_available": ghostscript_available,

        "ghostscript_enabled": ghostscript_enabled,

        "decode_count": decode_count,

        "encode_count": encode_count,

        "cache_hits": cache_hits,

        "assembly_count": assembly_count,

        "phase_timings": phase_timings or {},

        "candidates_tried": candidates_tried,

    }


def _final_error(

    error_code, error_message,

    input_path, output_path, mode, level, target_kb, target_size_bytes,

    original_size, start_time, gs_available, gs_enabled,

    phase_timings=None,

):

    return {

        "success": False,

        "status": "ERROR",

        "output_path": output_path,

        "method": "none",

        "mode": mode,

        "level": level,

        "target_kb": target_kb,

        "original_size": original_size,

        "compressed_size": 0,

        "bytes_saved": 0,

        "reduction_percent": 0.0,

        "smaller": False,

        "target_achieved": False,

        "target_size_bytes": target_size_bytes,

        "warning": None,

        "code": error_code,

        "error": error_message,

        "attempts": 0,

        "gs_executions": 0,

        "processing_time_ms": int((time.time() - start_time) * 1000),

        "page_count": 0,

        "quality_warning": None,

        "early_stopping_reason": None,

        "remaining_budget_ms": None,

        "ghostscript_available": gs_available,

        "ghostscript_enabled": gs_enabled,

        "candidates_tried": [],

        "phase_timings": phase_timings or {},

    }


# ---------------------------------------------------------------------------
# Main compression function
# ---------------------------------------------------------------------------

def compress_pdf_v2(

    input_path,

    output_path,

    mode="quality",

    level="medium",

    target_kb=None,

    allow_grayscale=False,

    allow_extreme=False,

):

    """v2 per-image optimizer with adaptive settings and GhostScript fallback."""

    start_time = time.time()

    original_size = os.path.getsize(input_path)

    target_size_bytes = int(target_kb * KB) if target_kb else None

    deadline = time.monotonic() + MAX_WALL_CLOCK_S

    gs_executions = 0

    attempts = 0

    assembly_count = 0

    early_stopping_reason = None

    result_warning = None

    gs_available = False

    gs_enabled = False

    # Phase timing tracking

    phase_timings = {}

    def _phase_mark(name):

        phase_timings[name] = int((time.time() - start_time) * 1000)

    _phase_mark("start")

    try:

        _sp.run(["gswin64c", "--version"], capture_output=True, timeout=5)

        gs_available = True

    except Exception:

        pass

    gs_enabled = gs_available and os.environ.get("ZIPDROP_PDF_GS_ENABLED") == "1"

    if not os.path.exists(input_path):

        return _final_error(

            "INPUT_NOT_FOUND", f"Input file not found: {input_path}",

            input_path, output_path, mode, level, target_kb, target_size_bytes,

            original_size, start_time, gs_available, gs_enabled,

            phase_timings=phase_timings,

        )

    try:

        doc = fitz.open(input_path)

        original_page_count = doc.page_count

        images = analyze_images(doc)

        doc.close()

        _phase_mark("analysis")

    except Exception as e:

        return _final_error(

            "ANALYSIS_FAILED", str(e),

            input_path, output_path, mode, level, target_kb, target_size_bytes,

            original_size, start_time, gs_available, gs_enabled,

            phase_timings=phase_timings,

        )

    image_count = len(images)

    if image_count == 0:

        content_type = "text-only"

    elif image_count > original_page_count * 2:

        content_type = "image-heavy"

    else:

        content_type = "mixed"

    if target_size_bytes is not None and original_size <= target_size_bytes:

        shutil.copy2(input_path, output_path)

        return _final_result(

            input_path, output_path, output_path, mode, level, target_kb,

            target_size_bytes, original_size, original_size, 0.0, True,

            "none", None, 0, gs_executions,

            int((time.time() - start_time) * 1000),

            original_page_count, [], start_time,

            STATUS_ALREADY_WITHIN_TARGET,

            gs_available, gs_enabled,

        )

    baseline_fd, baseline_path = tempfile.mkstemp(suffix=".pdf")

    os.close(baseline_fd)

    baseline_size = original_size

    baseline_valid = False

    try:

        with pikepdf.open(input_path) as pdf:

            pdf.save(

                baseline_path,

                object_stream_mode=pikepdf.ObjectStreamMode.generate,

                compress_streams=True,

                linearize=False,

                recompress_flate=False,

            )

        if os.path.exists(baseline_path) and os.path.getsize(baseline_path) > 0:

            baseline_size = os.path.getsize(baseline_path)

            baseline_valid, _ = validate_pdf(input_path, baseline_path, original_page_count)

    except Exception:

        pass

    _phase_mark("baseline")

    if mode == "quality":

        profiles = {

            "low": {"dpis": [300], "qualities": [92]},

            "medium": {"dpis": [220, 150], "qualities": [85, 72]},

            "high": {"dpis": [150, 120, 96], "qualities": [72, 64, 56]},

        }

        profile = profiles.get(level, profiles["medium"])

        dpis = list(profile["dpis"])

        qualities = list(profile["qualities"])

        dpis = list(reversed(dpis))

        qualities = list(reversed(qualities))

    else:

        start_dpi = CONTENT_TYPE_START_DPI.get(content_type, 200)

        dpis = [d for d in DPI_LADDER if d <= start_dpi * 1.5]

        if not dpis:

            dpis = [start_dpi]

        dpis = list(reversed(dpis))

        qualities = list(reversed(QUALITY_LADDER))

    pool = []

    candidates_tried = []

    if baseline_valid and baseline_size <= original_size:

        pool.append({

            "strategy": "lossless_baseline",

            "success": True,

            "method": "pikepdf structural",

            "size": baseline_size,

            "path": baseline_path,

            "original": True,

        })

        candidates_tried.append({

            "strategy": "lossless_baseline", "success": True,

            "method": "pikepdf structural optimization",

            "size": baseline_size,

        })

    else:

        pool.append({

            "strategy": "original",

            "success": True,

            "method": "original",

            "size": original_size,

            "path": input_path,

            "original": True,

        })

        candidates_tried.append({

            "strategy": "original", "success": True,

            "method": "original (no compression)",

            "size": original_size,

        })

    decoded_cache = {}

    encoded_cache = EncodedCache()

    counters = {"decode_count": 0, "encode_count": 0, "cache_hits": 0}

    tried_combos = set()

    best_candidate = None

    best_size = original_size

    target_compliant = []

    if mode == "target":

        if len(dpis) <= 3:

            target_dpis = dpis

        else:

            target_dpis = [

                dpis[0],

                dpis[len(dpis) // 2],

                dpis[-1],

            ]

        mid_quality = qualities[len(qualities) // 2] if qualities else 72

        search_combos = [(d, mid_quality) for d in target_dpis]

    else:

        search_combos = [(d, q) for d in dpis for q in qualities]

    for dpi, quality in search_combos:

        if mode == "target" and attempts >= MAX_TARGET_ASSEMBLIES:

            break

        if time.monotonic() > deadline:

            early_stopping_reason = "deadline_expired"

            break

        # Skip duplicate (dpi, quality) combinations - no-op if already tried.

        combo_key = (dpi, quality)

        if combo_key in tried_combos:

            continue

        tried_combos.add(combo_key)

        image_assignments = {}

        any_modified = False

        for idx, img in enumerate(images):

            if img["eff_dpi"] > 0 and img["eff_dpi"] <= dpi:

                if mode == "quality":

                    if img["content_type"] in ("scanned", "flat"):

                        continue

                    continue

            jpeg = get_encoded(images, idx, dpi, quality, decoded_cache, encoded_cache, counters)

            if jpeg is None:

                continue

            image_assignments[str(img["xref"])] = jpeg

            any_modified = True

        if not any_modified:

            continue

        attempts += 1

        assembly_count += 1

        tmp_fd, tmp_path = tempfile.mkstemp(suffix=".pdf")

        os.close(tmp_fd)

        ok = assemble_with_images(input_path, tmp_path, image_assignments, images)

        if ok and os.path.exists(tmp_path) and os.path.getsize(tmp_path) > 0:

            size = os.path.getsize(tmp_path)

            if size <= original_size:

                valid, vdetails = validate_pdf(

                    input_path, tmp_path, original_page_count

                )

                if valid:

                    # Mandatory per-page render validation to detect blank pages.

                    render_valid, render_details = validate_page_render(

                        input_path, tmp_path, dpi=72

                    )

                    if not render_valid:

                        try:

                            os.unlink(tmp_path)

                        except Exception:

                            pass

                        candidates_tried.append({

                            "strategy": "per_image_adaptive", "success": False,

                            "method": f"per-image DPI={dpi} Q={quality} [blank page]",

                            "dpi": dpi, "quality": quality,

                            "error": "blank page detected",

                        })

                        continue

                    method = f"per-image DPI={dpi} Q={quality}"

                    pool.append({

                        "strategy": "per_image_adaptive",

                        "success": True,

                        "method": method,

                        "size": size,

                        "path": tmp_path,

                        "dpi": dpi,

                        "quality": quality,

                    })

                    candidates_tried.append({

                        "strategy": "per_image_adaptive", "success": True,

                        "method": method, "dpi": dpi, "quality": quality,

                        "size": size,

                    })

                    if size < best_size:

                        best_size = size

                        best_candidate = (tmp_path, size, method, "per_image_adaptive")

                    if target_size_bytes is not None and size <= target_size_bytes:

                        target_compliant.append({

                            "path": tmp_path, "size": size,

                            "method": method, "dpi": dpi, "quality": quality,

                        })

                else:

                    try:

                        os.unlink(tmp_path)

                    except Exception:

                        pass

            else:

                try:

                    os.unlink(tmp_path)

                except Exception:

                    pass

        else:

            try:

                os.unlink(tmp_path)

            except Exception:

                pass

    # Consider lossless baseline as a candidate for best_candidate.

    # The baseline is added to pool but not automatically considered for

    # best_candidate - we need to check it here.

    if baseline_valid and baseline_size < best_size:

        best_size = baseline_size

        best_candidate = (baseline_path, baseline_size, "pikepdf structural", "lossless_baseline")

    _phase_mark("native_optimize")

    # GhostScript fallback (max 2 candidates, target mode only)

    gs_attempts = 0

    gs_max_attempts = MAX_GS_EXECUTIONS_V2

    if (

        mode == "target"

        and target_size_bytes is not None

        and gs_enabled

        and gs_available

        and not any(c.get("strategy") == "target_met" for c in candidates_tried)

        and best_size > target_size_bytes

        and time.monotonic() < deadline

    ):

        gs_configs = [

            {"dpi": 150, "quality": 72},

            {"dpi": 100, "quality": 64},

        ]

        for gs_cfg in gs_configs:

            if gs_attempts >= gs_max_attempts:

                break

            if time.monotonic() > deadline:

                early_stopping_reason = "deadline_expired_before_gs"

                break

            remaining = deadline - time.monotonic()

            gs_timeout = min(GS_TIMEOUT_S, max(5, remaining))

            gs_attempts += 1

            gs_executions += 1

            tmp_fd, gs_tmp_path = tempfile.mkstemp(suffix=".pdf")

            os.close(tmp_fd)

            gs_ok, gs_size, gs_error = run_ghostscript(

                input_path, gs_tmp_path,

                dpi=gs_cfg["dpi"], quality=gs_cfg["quality"],

                timeout_s=int(gs_timeout),

            )

            if gs_ok and gs_size > 0 and gs_size <= original_size:

                gs_valid, gs_vdetails = validate_pdf(

                    input_path, gs_tmp_path, original_page_count

                )

                if gs_valid:

                    if gs_size < best_size:

                        best_size = gs_size

                        best_candidate = (

                            gs_tmp_path, gs_size,

                            f"Ghostscript DPI={gs_cfg['dpi']} Q={gs_cfg['quality']}",

                            "ghostscript_fallback",

                        )

                        candidates_tried.append({

                            "strategy": "ghostscript_fallback", "success": True,

                            "method": f"Ghostscript DPI={gs_cfg['dpi']} Q={gs_cfg['quality']}",

                            "dpi": gs_cfg["dpi"], "quality": gs_cfg["quality"],

                            "size": gs_size,

                        })

                        if gs_size <= target_size_bytes:

                            target_compliant.append({

                                "path": gs_tmp_path, "size": gs_size,

                                "method": f"Ghostscript DPI={gs_cfg['dpi']} Q={gs_cfg['quality']}",

                                "dpi": gs_cfg["dpi"], "quality": gs_cfg["quality"],

                            })

                            break

                    else:

                        try:

                            os.unlink(gs_tmp_path)

                        except Exception:

                            pass

                else:

                    try:

                        os.unlink(gs_tmp_path)

                    except Exception:

                        pass

                    candidates_tried.append({

                        "strategy": "ghostscript_fallback", "success": False,

                        "method": f"Ghostscript DPI={gs_cfg['dpi']} Q={gs_cfg['quality']} [validation failed]",

                        "dpi": gs_cfg["dpi"], "quality": gs_cfg["quality"],

                        "error": gs_vdetails.get("error", "validation failed"),

                    })

            else:

                try:

                    os.unlink(gs_tmp_path)

                except Exception:

                    pass

                candidates_tried.append({

                    "strategy": "ghostscript_fallback", "success": False,

                    "method": f"Ghostscript DPI={gs_cfg['dpi']} Q={gs_cfg['quality']} [failed]",

                    "dpi": gs_cfg["dpi"], "quality": gs_cfg["quality"],

                    "error": gs_error or "unknown error",

                })

    _phase_mark("gs_fallback")

    # Selection logic

    final_path = None

    final_size = original_size

    final_method = "none"

    final_status = STATUS_NO_REDUCTION

    final_warning = None

    if target_compliant:

        target_compliant.sort(key=lambda c: (-c["quality"], -c["dpi"], c["size"]))

        chosen = target_compliant[0]

        final_path = chosen["path"]

        final_size = chosen["size"]

        final_method = chosen["method"]

        final_status = STATUS_TARGET_MET

        final_warning = f"Target reached with per-image optimization (DPI={chosen['dpi']}, Q={chosen['quality']})."

    elif best_candidate is not None:

        final_path = best_candidate[0]

        final_size = best_candidate[1]

        final_method = best_candidate[2]

        final_status = STATUS_BEST_EFFORT

        if target_size_bytes is not None:

            final_warning = (

                f"Requested {target_kb} KB could not be achieved. "

                f"Smallest valid result is {final_size / 1024:.1f} KB. "

                f"Further reduction was not achieved within the selected preservation settings and search budget."

            )

    else:

        final_path = input_path

        final_size = original_size

        final_method = "original"

        final_status = STATUS_NO_REDUCTION

        final_warning = "No compression candidate was smaller than the original."

    if final_path != output_path and final_path is not None:

        shutil.copy2(final_path, output_path)

    for c in pool:

        p = c.get("path")

        if p and p != input_path and p != output_path and p != baseline_path:

            try:

                if os.path.exists(p):

                    os.unlink(p)

            except Exception:

                pass

    try:

        if os.path.exists(baseline_path):

            os.unlink(baseline_path)

    except Exception:

        pass

    processing_ms = int((time.time() - start_time) * 1000)

    remaining_budget_ms = max(0, int((deadline - time.monotonic()) * 1000))

    _phase_mark("complete")

    return _final_result(

        input_path, output_path, output_path, mode, level, target_kb,

        target_size_bytes, original_size, final_size,

        round((original_size - final_size) / original_size * 100, 2) if original_size > 0 else 0,

        final_status == STATUS_TARGET_MET,

        final_method, final_warning, attempts, gs_executions,

        processing_ms, original_page_count, candidates_tried, start_time,

        final_status,

        early_stopping_reason=early_stopping_reason,

        remaining_budget_ms=remaining_budget_ms,

        ghostscript_available=gs_available,

        ghostscript_enabled=gs_enabled,

        decode_count=counters["decode_count"],

        encode_count=counters["encode_count"],

        cache_hits=counters["cache_hits"],

        assembly_count=assembly_count,

        phase_timings=phase_timings,

    )


# ---------------------------------------------------------------------------
# CLI entry point
# ---------------------------------------------------------------------------

def main():

    if len(sys.argv) == 2 and sys.argv[1] == "--check":

        print(json.dumps({

            "engine": "v2_per_image",

            "python_version": sys.version,

            "pikepdf_available": True,

            "pymupdf_available": True,

            "pillow_available": True,

            "ghostscript_available": False,

        }))

        return

    if len(sys.argv) < 3 or len(sys.argv) > 8:

        print(json.dumps({

            "success": False,

            "error": "Usage: pdf_compressor_v2.py <input.pdf> <output.pdf> <mode> <level> [target_kb] [allow_grayscale] [allow_extreme]"

        }))

        sys.exit(1)

    input_path = sys.argv[1]

    output_path = sys.argv[2]

    mode = sys.argv[3]

    level = sys.argv[4] if len(sys.argv) >= 5 else "medium"

    target_kb_raw = sys.argv[5] if len(sys.argv) >= 6 else None

    target_kb = int(target_kb_raw) if target_kb_raw and target_kb_raw.strip() else None

    allow_grayscale = sys.argv[6].lower() in ("1", "true", "yes") if len(sys.argv) >= 7 else False

    allow_extreme = sys.argv[7].lower() in ("1", "true", "yes") if len(sys.argv) >= 8 else False

    if mode not in ("quality", "target"):

        print(json.dumps({"success": False, "error": f"Invalid mode: {mode}"}))

        sys.exit(1)

    if level not in ("low", "medium", "high"):

        print(json.dumps({"success": False, "error": f"Invalid level: {level}"}))

        sys.exit(1)

    if not os.path.exists(input_path):

        print(json.dumps({"success": False, "error": f"Input file not found: {input_path}"}))

        sys.exit(1)

    result = compress_pdf_v2(

        input_path, output_path,

        mode=mode, level=level,

        target_kb=target_kb,

        allow_grayscale=allow_grayscale,

        allow_extreme=allow_extreme,

    )

    print(json.dumps(result))


if __name__ == "__main__":

    main()
