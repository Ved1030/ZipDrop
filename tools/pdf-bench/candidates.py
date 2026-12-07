#!/usr/bin/env python3
"""
Candidate compression approaches for the ZipDrop PDF compression benchmark.

Candidate A: Existing ZipDrop engine (read-only via compress_pdf)
Candidate B: pikepdf lossless optimization only
Candidate C: Lightweight per-image optimizer using pikepdf + Pillow
Candidate D: Standalone Ghostscript with bounded compression profiles
Candidate E: External tools (placeholder - check availability)
"""

import os
import sys
import time
import tempfile
import subprocess
import io
import hashlib

# Add backend to path for existing engine
sys.path.insert(0, r"C:\Users\guess\ZipDrop\backend\compression")
from pdf_compressor import compress_pdf as existing_compress_pdf
from pdf_compressor import compress_with_pikepdf as existing_lossless

import fitz  # PyMuPDF
from PIL import Image as PILImage
import pikepdf


# ---------------------------------------------------------------------------
# Candidate A: Existing ZipDrop engine
# ---------------------------------------------------------------------------

def candidate_a_existing_engine(input_path, output_path, mode="quality", level="medium",
                                target_kb=None, allow_grayscale=False, allow_extreme=False):
    """
    Run the existing ZipDrop compression engine (read-only).
    Does not modify any existing code.
    """
    start = time.time()
    result = existing_compress_pdf(
        input_path, output_path,
        mode=mode, level=level,
        target_kb=target_kb,
        allow_grayscale=allow_grayscale,
        allow_extreme=allow_extreme,
    )
    elapsed = time.time() - start

    return {
        "candidate": "A_existing_engine",
        "mode": mode,
        "level": level,
        "target_kb": target_kb,
        "success": result.get("success", False),
        "status": result.get("status"),
        "output_size": result.get("compressed_size", 0),
        "original_size": result.get("original_size", 0),
        "bytes_saved": result.get("bytes_saved", 0),
        "reduction_percent": result.get("reduction_percent", 0),
        "target_achieved": result.get("target_achieved", False),
        "attempts": result.get("attempts", 0),
        "gs_executions": result.get("gs_executions", 0),
        "wall_time_s": round(elapsed, 3),
        "method": result.get("method"),
        "warning": result.get("warning"),
        "output_path": output_path if os.path.exists(output_path) else None,
    }


# ---------------------------------------------------------------------------
# Candidate B: pikepdf lossless optimization only
# ---------------------------------------------------------------------------

def candidate_b_pikepdf_lossless(input_path, output_path, variant="structural"):
    """
    pikepdf lossless optimization only. No image re-encoding, no downsampling.
    Preserves everything except structural overhead.
    """
    start = time.time()
    try:
        result = existing_lossless(input_path, output_path, variant=variant)
        elapsed = time.time() - start
        output_size = os.path.getsize(output_path) if os.path.exists(output_path) else 0
        original_size = os.path.getsize(input_path)

        return {
            "candidate": "B_pikepdf_lossless",
            "mode": "lossless",
            "level": "n/a",
            "target_kb": None,
            "success": result.get("success", False),
            "status": "LOSSLESS" if result.get("success") else "FAILED",
            "output_size": output_size,
            "original_size": original_size,
            "bytes_saved": original_size - output_size,
            "reduction_percent": round((original_size - output_size) / original_size * 100, 2) if original_size > 0 else 0,
            "target_achieved": False,  # lossless rarely meets aggressive targets
            "attempts": 1,
            "gs_executions": 0,
            "wall_time_s": round(elapsed, 3),
            "method": result.get("method", "pikepdf structural"),
            "warning": result.get("error"),
            "output_path": output_path if os.path.exists(output_path) else None,
        }
    except Exception as e:
        elapsed = time.time() - start
        return {
            "candidate": "B_pikepdf_lossless",
            "mode": "lossless",
            "level": "n/a",
            "target_kb": None,
            "success": False,
            "status": "ERROR",
            "output_size": 0,
            "original_size": os.path.getsize(input_path),
            "bytes_saved": 0,
            "reduction_percent": 0,
            "target_achieved": False,
            "attempts": 0,
            "gs_executions": 0,
            "wall_time_s": round(elapsed, 3),
            "method": "pikepdf structural",
            "warning": str(e),
            "output_path": None,
        }


# ---------------------------------------------------------------------------
# Candidate C: Lightweight per-image optimizer (pikepdf + Pillow)
# ---------------------------------------------------------------------------

def _get_image_info(doc):
    """Analyze image resources and page placements once."""
    images = []
    for page_num in range(doc.page_count):
        page = doc[page_num]
        for img in page.get_images(full=True):
            xref = img[0]
            try:
                pix = fitz.Pixmap(doc, xref)
                if pix.width <= 0 or pix.height <= 0:
                    continue
                # Effective DPI from placement
                rects = page.get_image_rects(xref)
                eff_dpi = 0.0
                if rects:
                    r = rects[0]
                    if r.width > 0 and r.height > 0:
                        eff_dpi = ((pix.width / r.width) * 72.0 + (pix.height / r.height) * 72.0) / 2.0
                # Extract raw image
                img_info = doc.extract_image(xref)
                images.append({
                    "xref": xref,
                    "page": page_num,
                    "width": pix.width,
                    "height": pix.height,
                    "eff_dpi": eff_dpi,
                    "ext": img_info.get("ext", "unknown"),
                    "colorspace": img_info.get("colorspace", "unknown"),
                    "bpc": pix.n,
                    "compressed_size": len(img_info.get("image", b"")),
                    "raw_bytes": img_info.get("image", b""),
                })
            except Exception:
                continue
    return images


def _encode_jpeg(pil_img, quality):
    """Encode a PIL image to JPEG bytes."""
    buf = io.BytesIO()
    # Convert to RGB if needed
    if pil_img.mode in ("RGBA", "LA", "P"):
        bg = PILImage.new("RGB", pil_img.size, (255, 255, 255))
        if pil_img.mode == "P":
            pil_img = pil_img.convert("RGBA")
        if pil_img.mode in ("RGBA", "LA"):
            bg.paste(pil_img, mask=pil_img.split()[-1])
        pil_img = bg
    elif pil_img.mode != "RGB":
        pil_img = pil_img.convert("RGB")
    pil_img.save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue()


def candidate_c_per_image_optimizer(input_path, output_path, mode="quality", level="medium",
                                    target_kb=None, max_assemblies=3):
    """
    Lightweight per-image optimizer using pikepdf + Pillow.

    Strategy:
    1. Analyze all images once (format, DPI, dimensions, compressed size).
    2. Decode each eligible image once.
    3. Build lazy size table for selected DPI x quality combinations.
    4. Cache encoded streams.
    5. Replace image streams only when beneficial.
    6. Assemble from original PDF (max 3 assemblies for target refinement).
    7. Validate actual final file size.
    """
    start = time.time()
    original_size = os.path.getsize(input_path)
    target_bytes = int(target_kb * 1000) if target_kb else 0

    # DPI and quality ladders based on mode
    if mode == "quality":
        profiles = {
            "low": {"dpis": [300], "qualities": [92]},
            "medium": {"dpis": [220, 150], "qualities": [85, 72]},
            "high": {"dpis": [150, 120, 96], "qualities": [72, 64, 56]},
        }
        profile = profiles.get(level, profiles["medium"])
        dpis = profile["dpis"]
        qualities = profile["qualities"]
    else:  # target mode
        # Start from High profile, go lower if needed
        dpis = [150, 120, 96, 72, 60, 50, 40, 30]
        qualities = [92, 85, 80, 72, 64, 56, 48, 40, 32]
        # For target, try lowest quality first to meet target quickly
        qualities = list(reversed(qualities))

    # Decode images once
    doc = fitz.open(input_path)
    images = _get_image_info(doc)
    doc.close()

    eligible_images = [img for img in images if img["ext"] in ("jpeg", "jpg", "jpx", "jb2", "ccitt") or img["ext"] == "unknown"]
    # Filter: only images above target DPI can benefit from downsampling
    if mode == "target":
        eligible_images = [img for img in eligible_images if img["eff_dpi"] > 0 and img["eff_dpi"] > min(dpis)]

    # Build lazy encoded cache: (xref, dpi, quality) -> JPEG bytes
    encoded_cache = {}
    decode_count = 0
    encode_count = 0

    def get_encoded(xref_idx, dpi, quality):
        nonlocal decode_count, encode_count
        cache_key = (xref_idx, dpi, quality)
        if cache_key in encoded_cache:
            return encoded_cache[cache_key]
        img = eligible_images[xref_idx]
        try:
            pil_img = PILImage.open(io.BytesIO(img["raw_bytes"]))
            pil_img.load()
            decode_count += 1
            # Resize if needed
            scale = dpi / img["eff_dpi"] if img["eff_dpi"] > dpi else 1.0
            if scale < 1.0:
                new_w = max(60, int(pil_img.width * scale))
                new_h = max(60, int(pil_img.height * scale))
                pil_img = pil_img.resize((new_w, new_h), PILImage.LANCZOS)
            jpeg_data = _encode_jpeg(pil_img, quality)
            encode_count += 1
            encoded_cache[cache_key] = jpeg_data
            return jpeg_data
        except Exception:
            return None

    # Select candidate: iterate DPI x quality, build assemblies, track best
    best_output = None
    best_size = original_size
    best_settings = None
    assembly_count = 0
    best_method = "none"

    for dpi in dpis:
        if assembly_count >= max_assemblies and mode == "target":
            break
        for quality in qualities:
            if assembly_count >= max_assemblies and mode == "target":
                break

            # Build PDF with this DPI/quality
            assembly_count += 1
            tmp_fd, tmp_path = tempfile.mkstemp(suffix=".pdf")
            os.close(tmp_fd)

            try:
                with pikepdf.open(input_path) as pdf:
                    images_modified = 0
                    for page in pdf.pages:
                        resources = page.get("/Resources", {})
                        xobjects = resources.get("/XObject", {})
                        if not xobjects:
                            continue
                        seen = set()
                        for xobj_name, xobj_ref in xobjects.items():
                            try:
                                xobj = xobj_ref
                                if not hasattr(xobj, "get"):
                                    continue
                                if str(xobj.get("/Subtype", "")) != "/Image":
                                    continue
                                obj_key = str(getattr(xobj, "objgen", xobj_name))
                                if obj_key in seen:
                                    continue
                                seen.add(obj_key)

                                img_width = int(xobj.get("/Width", 0) or 0)
                                img_height = int(xobj.get("/Height", 0) or 0)
                                if img_width <= 0 or img_height <= 0:
                                    continue

                                # Find matching image in our analysis
                                matched = None
                                for idx, img in enumerate(eligible_images):
                                    if img["width"] == img_width and img["height"] == img_height:
                                        matched = idx
                                        break

                                if matched is None:
                                    continue

                                jpeg_data = get_encoded(matched, dpi, quality)
                                if jpeg_data is None:
                                    continue

                                xobj.write(jpeg_data, filter=pikepdf.Name("/DCTEncode"))
                                xobj.Type = pikepdf.Name("/XObject")
                                xobj.Subtype = pikepdf.Name("/Image")
                                images_modified += 1

                            except Exception:
                                continue

                    save_kwargs = {
                        "object_stream_mode": pikepdf.ObjectStreamMode.generate,
                        "compress_streams": True,
                        "linearize": False,
                        "recompress_flate": False,
                    }
                    pdf.save(tmp_path, **save_kwargs)

                if os.path.exists(tmp_path) and os.path.getsize(tmp_path) > 0:
                    size = os.path.getsize(tmp_path)
                    if size < best_size:
                        best_size = size
                        best_output = tmp_path
                        best_settings = (dpi, quality)
                        best_method = f"per-image DPI={dpi} Q={quality} ({images_modified} images)"
                        if mode == "target" and size <= target_bytes:
                            # Target met - keep searching for higher quality within budget
                            pass

            except Exception:
                pass
            finally:
                if best_output != tmp_path and os.path.exists(tmp_path):
                    try:
                        os.unlink(tmp_path)
                    except Exception:
                        pass

    # Copy best to output_path
    success = best_output is not None and os.path.exists(best_output)
    if success:
        import shutil
        shutil.copy2(best_output, output_path)
        try:
            os.unlink(best_output)
        except Exception:
            pass

    elapsed = time.time() - start
    output_size = os.path.getsize(output_path) if os.path.exists(output_path) else 0

    target_achieved = False
    if mode == "target" and target_kb:
        target_achieved = output_size <= target_bytes

    return {
        "candidate": "C_per_image_optimizer",
        "mode": mode,
        "level": level,
        "target_kb": target_kb,
        "success": success,
        "status": "TARGET_MET" if target_achieved else ("BEST_EFFORT" if success else "FAILED"),
        "output_size": output_size,
        "original_size": original_size,
        "bytes_saved": original_size - output_size,
        "reduction_percent": round((original_size - output_size) / original_size * 100, 2) if original_size > 0 else 0,
        "target_achieved": target_achieved,
        "attempts": assembly_count,
        "gs_executions": 0,
        "wall_time_s": round(elapsed, 3),
        "method": best_method,
        "warning": None if success else "No valid output produced",
        "decode_count": decode_count,
        "encode_count": encode_count,
        "cache_hits": len(encoded_cache),
        "output_path": output_path if success else None,
    }


# ---------------------------------------------------------------------------
# Candidate D: Standalone Ghostscript with bounded compression profiles
# ---------------------------------------------------------------------------

def candidate_d_ghostscript(input_path, output_path, dpi=150, quality=72,
                            grayscale=False, max_attempts=3):
    """
    Standalone Ghostscript compression with bounded attempts.
    Tests whether JPEG pass-through and image filtering are correctly configured.
    """
    start = time.time()
    original_size = os.path.getsize(input_path)

    # Try multiple GS configurations, bounded by max_attempts
    configs = [
        # Config 1: Downsample + JPEG encoding (no passthrough, no QFactor dict which causes typecheck)
        {
            "name": "gs_downsample_jpeg",
            "args": [
                "-dDownsampleColorImages=true",
                "-dColorImageDownsampleType=/Bicubic",
                f"-dColorImageResolution={dpi}",
                "-dColorImageFilter=/DCTEncode",
                f"-dJPEGQ={quality}",
                "-dGrayImageFilter=/DCTEncode",
                f"-dJPEGQ={quality}",
                "-dPassThroughJPEGImages=false",
                "-dAutoFilterColorImages=false",
                "-dAutoFilterGrayImages=false",
                "-dEmbedAllFonts=true",
                "-dSubsetFonts=true",
            ],
        },
        # Config 2: Lower DPI
        {
            "name": "gs_lower_dpi",
            "args": [
                "-dDownsampleColorImages=true",
                "-dColorImageDownsampleType=/Bicubic",
                f"-dColorImageResolution={max(30, dpi - 60)}",
                "-dColorImageFilter=/DCTEncode",
                f"-dJPEGQ={quality}",
                "-dGrayImageFilter=/DCTEncode",
                f"-dJPEGQ={quality}",
                "-dPassThroughJPEGImages=false",
                "-dAutoFilterColorImages=false",
                "-dAutoFilterGrayImages=false",
                "-dEmbedAllFonts=true",
                "-dSubsetFonts=true",
            ],
        },
        # Config 3: Aggressive quality
        {
            "name": "gs_aggressive",
            "args": [
                "-dDownsampleColorImages=true",
                "-dColorImageDownsampleType=/Bicubic",
                f"-dColorImageResolution={dpi}",
                "-dColorImageFilter=/DCTEncode",
                f"-dJPEGQ={max(32, quality - 20)}",
                "-dGrayImageFilter=/DCTEncode",
                f"-dJPEGQ={max(32, quality - 20)}",
                "-dPassThroughJPEGImages=false",
                "-dAutoFilterColorImages=false",
                "-dAutoFilterGrayImages=false",
                "-dEmbedAllFonts=true",
                "-dSubsetFonts=true",
            ],
        },
    ]

    best_size = original_size
    best_path = None
    best_config = None
    attempts = 0

    for config in configs:
        if attempts >= max_attempts:
            break
        attempts += 1

        tmp_fd, tmp_path = tempfile.mkstemp(suffix=".pdf")
        os.close(tmp_fd)

        cmd = [
            "gswin64c",
            "-sDEVICE=pdfwrite",
            "-dCompatibilityLevel=1.4",
            "-dNOPAUSE", "-dQUIET", "-dBATCH",
            "-dPrinted=false", "-dSAFER",
        ] + config["args"] + [
            f"-sOutputFile={tmp_path}",
            input_path,
        ]

        try:
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
            if result.returncode == 0 and os.path.exists(tmp_path):
                size = os.path.getsize(tmp_path)
                if size < best_size:
                    best_size = size
                    best_path = tmp_path
                    best_config = config["name"]
        except Exception:
            pass
        finally:
            if best_path != tmp_path and os.path.exists(tmp_path):
                try:
                    os.unlink(tmp_path)
                except Exception:
                    pass

    success = best_path is not None and os.path.exists(best_path)
    if success:
        import shutil
        shutil.copy2(best_path, output_path)
        try:
            os.unlink(best_path)
        except Exception:
            pass

    elapsed = time.time() - start
    output_size = os.path.getsize(output_path) if os.path.exists(output_path) else 0

    return {
        "candidate": "D_ghostscript",
        "mode": "gs",
        "level": f"dpi={dpi} q={quality}",
        "target_kb": None,
        "success": success,
        "status": "COMPLETED" if success else "FAILED",
        "output_size": output_size,
        "original_size": original_size,
        "bytes_saved": original_size - output_size,
        "reduction_percent": round((original_size - output_size) / original_size * 100, 2) if original_size > 0 else 0,
        "target_achieved": False,
        "attempts": attempts,
        "gs_executions": attempts,
        "wall_time_s": round(elapsed, 3),
        "method": best_config or "none",
        "warning": None if success else "Ghostscript produced no valid output",
        "output_path": output_path if success else None,
    }


# ---------------------------------------------------------------------------
# Candidate E: External tools (availability check)
# ---------------------------------------------------------------------------

def candidate_e_external_tools(input_path, output_path):
    """
    Check availability of external PDF optimization tools.
    Does not run them - just reports what's available.
    """
    tools = {}
    for tool_name, cmd in [("qpdf", ["qpdf", "--version"]),
                            ("pdfopt", ["pdfopt", "--version"]),
                            ("qpdf-compress", ["qpdf-compress", "--version"])]:
        try:
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
            tools[tool_name] = {
                "available": result.returncode == 0,
                "version": result.stdout.strip()[:100] if result.returncode == 0 else result.stderr.strip()[:100],
            }
        except FileNotFoundError:
            tools[tool_name] = {"available": False, "version": "not found"}
        except Exception as e:
            tools[tool_name] = {"available": False, "version": str(e)[:100]}

    return {
        "candidate": "E_external_tools",
        "mode": "check_only",
        "level": "n/a",
        "target_kb": None,
        "success": False,
        "status": "NOT_IMPLEMENTED",
        "output_size": 0,
        "original_size": os.path.getsize(input_path),
        "bytes_saved": 0,
        "reduction_percent": 0,
        "target_achieved": False,
        "attempts": 0,
        "gs_executions": 0,
        "wall_time_s": 0.0,
        "method": "external_tools_check",
        "warning": f"External tools availability: {tools}",
        "output_path": None,
        "external_tools": tools,
    }


if __name__ == "__main__":
    print("Candidate module loaded successfully.")
    print("Available candidates: A, B, C, D, E")
