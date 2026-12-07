#!/usr/bin/env python3
"""ZipDrop PDF compression engine backed by PyMuPDF rewrite_images().

Default for PDF presets. Also selected explicitly with ZIPDROP_PDF_ENGINE=mupdf.
This engine replaces the broken
manual image-stream V2 path with PyMuPDF's built-in image rewriting plus a
page-by-page visual validation pass.

Design rules:
  * Low / Recommended / High are distinct fixed single-pass presets.
  * Target-size mode uses a bounded adaptive search, never an exhaustive sweep.
  * A candidate is rejected for blank pages, missing images, black blocks,
    structural changes, significant visual degradation, or if it is not
    smaller than the original.
  * Signed PDFs are returned unchanged.
  * If nothing valid is found, the original is returned unchanged.  The
    engine never silently falls back to the broken V2 implementation.

Target sizes use decimal units (1 KB = 1,000 bytes), matching the rest of
ZipDrop.
"""

from __future__ import annotations

import hashlib
import io
import json
import logging
import math
import os
import re
import shutil
import sys
import tempfile
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from typing import Optional

PROCESS_STARTED = time.perf_counter()

import numpy as np
import pymupdf
try:
    import img2pdf
    from PIL import Image
except ImportError:  # Existing optional packages; content-aware mode remains off.
    img2pdf = None
    Image = None

logger = logging.getLogger(__name__)

KB = 1000


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, str(default)))
    except (TypeError, ValueError):
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, str(default)))
    except (TypeError, ValueError):
        return default


def _sha256_file(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _cache_key(source_hash: str, mode: str, level: str, target_bytes: Optional[int],
               allow_grayscale: bool, allow_extreme: bool, target_priority=False) -> str:
    # Include every option that can affect bytes or validation semantics.  A
    # target is deliberately part of the key: a result suitable for 500 KB is
    # not necessarily the best validated result for 100 KB.
    payload = {
        "source": source_hash,
        "engine": ENGINE_VERSION,
        "validation": VALIDATION_VERSION,
        "mode": mode,
        "level": level,
        "target_bytes": target_bytes,
        "grayscale": bool(allow_grayscale),
        "extreme": bool(allow_extreme),
    }
    if target_priority:
        payload["target_priority"] = "byte-budget-v2"
    if mode == "quality":
        payload["quality_profiles"] = "lossless-native-v1"
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()


def _prune_cache() -> None:
    try:
        os.makedirs(CACHE_ROOT, exist_ok=True)
        now = time.time()
        entries = []
        for name in os.listdir(CACHE_ROOT):
            if name.endswith(".tmp"):
                _expire_cache_stage(CACHE_ROOT, name, now)
                continue
            if not name.endswith(".json"):
                continue
            meta_path = os.path.join(CACHE_ROOT, name)
            try:
                age = now - os.path.getmtime(meta_path)
                pdf_path = meta_path[:-5] + ".pdf"
                if age > CACHE_TTL_S or not os.path.isfile(pdf_path):
                    for path in (meta_path, pdf_path):
                        if os.path.exists(path):
                            os.remove(path)
                else:
                    entries.append((os.path.getmtime(meta_path), meta_path, pdf_path))
            except OSError:
                continue
        for _, meta_path, pdf_path in sorted(entries)[:-CACHE_MAX_ENTRIES]:
            for path in (meta_path, pdf_path):
                try:
                    os.remove(path)
                except OSError:
                    pass
    except OSError:
        pass


def _restore_cached(cache_key: str, output_path: str) -> Optional[dict]:
    """Restore a previously fully validated compatible output after a cheap open."""
    meta_path = os.path.join(CACHE_ROOT, cache_key + ".json")
    pdf_path = os.path.join(CACHE_ROOT, cache_key + ".pdf")
    try:
        if not os.path.isfile(meta_path) or not os.path.isfile(pdf_path):
            return None
        with open(meta_path, "r", encoding="utf-8") as source:
            metadata = json.load(source)
        shutil.copyfile(pdf_path, output_path)
        if ((metadata.get("sha256") and _sha256_file(output_path) != metadata["sha256"])
                or not _verify_output(output_path)):
            return None
        os.utime(meta_path, None)
        return metadata
    except (OSError, ValueError):
        return None


def _expire_cache_stage(directory: str, name: str, now: float) -> None:
    path = os.path.join(directory, name)
    try:
        if now - os.path.getmtime(path) > CACHE_TTL_S:
            os.unlink(path)
    except OSError:
        pass


def _publish_cached(directory: str, key: str, output_path: str, metadata: dict) -> None:
    os.makedirs(directory, exist_ok=True)
    final_pdf = os.path.join(directory, key + ".pdf")
    final_meta = os.path.join(directory, key + ".json")
    stage = uuid.uuid4().hex
    tmp_pdf = final_pdf + f".{stage}.tmp"
    tmp_meta = final_meta + f".{stage}.tmp"
    try:
        shutil.copyfile(output_path, tmp_pdf)
        with open(tmp_meta, "w", encoding="utf-8") as target:
            json.dump({**metadata, "sha256": _sha256_file(tmp_pdf)}, target, separators=(",", ":"))
        os.replace(tmp_pdf, final_pdf)
        os.replace(tmp_meta, final_meta)
    finally:
        for path in (tmp_pdf, tmp_meta):
            try:
                os.unlink(path)
            except OSError:
                pass


def _store_cached(cache_key: str, output_path: str, metadata: dict) -> None:
    try:
        _prune_cache()
        _publish_cached(CACHE_ROOT, cache_key, output_path, metadata)
    except OSError as exc:
        logger.info("mupdf cache write skipped: %s", exc)


# ---------------------------------------------------------------------------
# Shared validated candidate pool
# ---------------------------------------------------------------------------
# Target mode often runs several targets against the same input.  A candidate
# is a pure function of the source bytes plus the rewrite options, so it can be
# shared safely across requests and targets.  Validation is also tied to this
# engine + validation version; incompatible entries are never reused.

def _candidate_pool_dir() -> str:
    return os.path.join(CACHE_ROOT, "candidates")


def _candidate_cache_key(source_hash: str, dpi: int, quality: int,
                         allow_grayscale: bool, allow_extreme: bool) -> str:
    payload = {
        "source": source_hash,
        "engine": ENGINE_VERSION,
        "validation": VALIDATION_VERSION,
        "pool": CANDIDATE_POOL_VERSION,
        "dpi": int(dpi),
        "quality": int(quality),
        "grayscale": bool(allow_grayscale),
        "extreme": bool(allow_extreme),
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()


def _prune_candidate_pool() -> None:
    pool = _candidate_pool_dir()
    try:
        os.makedirs(pool, exist_ok=True)
        now = time.time()
        entries = []
        for name in os.listdir(pool):
            if name.endswith(".tmp"):
                _expire_cache_stage(pool, name, now)
                continue
            if not name.endswith(".json"):
                continue
            meta_path = os.path.join(pool, name)
            pdf_path = meta_path[:-5] + ".pdf"
            try:
                if now - os.path.getmtime(meta_path) > CACHE_TTL_S or not os.path.isfile(pdf_path):
                    for path in (meta_path, pdf_path):
                        if os.path.exists(path):
                            os.remove(path)
                else:
                    entries.append((os.path.getmtime(meta_path), meta_path, pdf_path))
            except OSError:
                continue
        for _, meta_path, pdf_path in sorted(entries)[:-CANDIDATE_MAX_ENTRIES]:
            for path in (meta_path, pdf_path):
                try:
                    os.remove(path)
                except OSError:
                    pass
    except OSError:
        pass


def _restore_pool_candidate(cache_key: str, output_path: str) -> Optional[dict]:
    pool = _candidate_pool_dir()
    meta_path = os.path.join(pool, cache_key + ".json")
    pdf_path = os.path.join(pool, cache_key + ".pdf")
    try:
        if not os.path.isfile(meta_path) or not os.path.isfile(pdf_path):
            return None
        with open(meta_path, "r", encoding="utf-8") as source:
            metadata = json.load(source)
        shutil.copyfile(pdf_path, output_path)
        expected = metadata.get("sha256")
        if not expected or _sha256_file(output_path) != expected or not _verify_output(output_path):
            return None
        os.utime(meta_path, None)
        return metadata
    except (OSError, ValueError):
        return None


def _store_pool_candidate(cache_key: str, output_path: str, metadata: dict) -> None:
    pool = _candidate_pool_dir()
    try:
        _prune_candidate_pool()
        _publish_cached(pool, cache_key, output_path, metadata)
    except OSError as exc:
        logger.info("mupdf candidate pool write skipped: %s", exc)


def _validated_pool_candidates(source_hash: str, allow_grayscale: bool,
                               allow_extreme: bool, cand_dir: str) -> list:
    """Load compatible, fully validated candidates for any target of this PDF."""
    if os.environ.get("PDF_MUPDF_BYPASS_CANDIDATE_CACHE") == "1":
        return []
    pool = _candidate_pool_dir()
    restored = []
    try:
        for name in os.listdir(pool):
            if not name.endswith(".json"):
                continue
            meta_path = os.path.join(pool, name)
            with open(meta_path, "r", encoding="utf-8") as source:
                meta = json.load(source)
            if (meta.get("source_hash") != source_hash
                    or bool(meta.get("allow_grayscale")) != bool(allow_grayscale)
                    or bool(meta.get("allow_extreme")) != bool(allow_extreme)
                    or not (meta.get("validation") or {}).get("valid")):
                continue
            cache_key = name[:-5]
            if cache_key != _candidate_cache_key(
                source_hash, int(meta.get("dpi", -1)), int(meta.get("quality", -1)),
                allow_grayscale, allow_extreme,
            ):
                continue
            path = os.path.join(cand_dir, f"pool_{cache_key}.pdf")
            hit = _restore_pool_candidate(cache_key, path)
            if hit is None or not (hit.get("validation") or {}).get("valid"):
                continue
            restored.append(Candidate(
                int(hit.get("dpi", 0)), int(hit.get("quality", 0)), path,
                os.path.getsize(path), 0.0,
                validation_summary=hit.get("validation"), pool_key=cache_key,
            ))
    except (OSError, ValueError):
        pass
    return restored



def _target_window(target_bytes: int, target_kb=None) -> tuple[int, int]:
    """The fixed, decimal 20 KB target window for every target size."""
    return max(0, int(target_bytes) - 20 * KB), int(target_bytes)


# Fixed single-pass quality presets.  These are deliberately different so the
# UI's Low / Recommended / High choices produce visibly distinct results.
QUALITY_PRESETS = {
    "low": {"dpi": 0, "quality": 0, "label": "lossless"},
    "medium": {"dpi": 96, "quality": 58, "label": "balanced"},
    "high": {"dpi": 72, "quality": 45, "label": "aggressive"},
}

# Bounded target-size ladder.  The search stops at the first candidate at or
# below the target and only probes a small neighbourhood around the boundary.
TARGET_LADDER = [
    (200, 84),
    (160, 78),
    (132, 72),
    (110, 64),
    (96, 58),
    (84, 52),
    (72, 45),
    (60, 38),
    (50, 29),
    (44, 24),
]

# Scanned documents have no text layer and one (or more) images per page.
# Starting lower avoids spending most of the budget on high-DPI candidates
# that cannot reach a typical target and are very slow on JBIG2 scans.
SCANNED_TARGET_LADDER = [
    (110, 64),
    (96, 58),
    (84, 52),
    (72, 45),
    (60, 38),
    (50, 29),
    (44, 24),
]

MAX_TARGET_CANDIDATES = _env_int("PDF_MUPDF_MAX_CANDIDATES", 4)
MAX_TARGET_VALIDATIONS = _env_int("PDF_MUPDF_MAX_VALIDATIONS", 2)
MAX_FALLBACK_VALIDATIONS = _env_int("PDF_MUPDF_MAX_FALLBACK_VALIDATIONS", 2)
# Candidate search and validation share this wall clock.  Search gets its own
# (smaller) budget so a slow scan cannot consume the time needed to validate
# the result it just produced.  These budgets are safety limits, not tuning
# knobs: normal inputs finish far earlier, and the candidate list is bounded
# deterministically so results do not depend on machine speed.
MAX_WALL_CLOCK_S = _env_float("PDF_MUPDF_MAX_WALL_CLOCK_S", 45.0)
MAX_SEARCH_S = _env_float("PDF_MUPDF_MAX_SEARCH_S", 24.0)
MIN_VALIDATION_S = _env_float("PDF_MUPDF_MIN_VALIDATION_S", 8.0)

# The cache contains only outputs that completed the complete structural and
# visual validation pass.  It is process-independent because each API request
# launches Python separately, bounded to avoid turning /tmp into file storage.
ENGINE_VERSION = "mupdf-target-v8-bracketed-search"
VALIDATION_VERSION = "structural-visual-v5"
FEASIBILITY_VERSION = "feasibility-v1"
CANDIDATE_POOL_VERSION = "candidate-pool-v2"
CACHE_ROOT = os.environ.get(
    "PDF_MUPDF_CACHE_DIR", os.path.join(tempfile.gettempdir(), "zipdrop-mupdf-cache")
)
CACHE_MAX_ENTRIES = _env_int("PDF_MUPDF_CACHE_MAX_ENTRIES", 24)
CACHE_TTL_S = _env_int("PDF_MUPDF_CACHE_TTL_S", 6 * 60 * 60)
CANDIDATE_MAX_ENTRIES = _env_int("PDF_MUPDF_CANDIDATE_MAX_ENTRIES", 96)

# Documents up to this page count get full-resolution page-by-page comparison.
# Larger documents use compact per-page signatures for every page plus a
# bounded full-resolution sample, which keeps memory and CPU predictable.
FULL_RENDER_PAGE_LIMIT = _env_int("PDF_MUPDF_FULL_RENDER_PAGES", 40)
MAX_SAMPLE_PAGES = _env_int("PDF_MUPDF_SAMPLE_PAGES", 12)
# Visual validation only needs to detect blank pages, missing images, black
# blocks and gross colour/contrast loss.  Rendering every page at 110 DPI and
# comparing megapixel arrays dominated the old runtime.  A modest render DPI
# followed by an area-averaged comparison image keeps the same coverage at a
# fraction of the cost.
SMALL_DOC_RENDER_DPI = _env_int("PDF_MUPDF_RENDER_DPI", 60)
COMPARE_MAX_DIM = _env_int("PDF_MUPDF_COMPARE_MAX_DIM", 192)

THRESHOLDS = {
    "max_mae": 15.0,
    "max_diff_frac": 0.08,
    "max_chroma_mae": 10.0,
    "min_ssim": 0.90,
    "min_grad_ratio": 0.75,
    "min_sat_ratio": 0.50,
}

# Compact (downsampled) pages use slightly different limits because the
# thumbnail smooths high-frequency noise.  They remain strict enough to catch
# black blocks, blank pages and major colour loss.
COMPACT_THRESHOLDS = {
    "max_mae": 12.0,
    "max_diff_frac": 0.10,
    "max_chroma_mae": 12.0,
    "min_ssim": 0.90,
    "min_grad_ratio": 0.70,
    "min_sat_ratio": 0.45,
}

THUMB_GRAY = 32
THUMB_RGB = 16


@dataclass
class Candidate:
    dpi: int
    quality: int
    path: str
    size: int
    elapsed_s: float
    error: Optional[str] = None
    validation_summary: Optional[dict] = None
    rewrite_s: float = 0.0
    assembly_s: float = 0.0
    pool_key: Optional[str] = None
    page_qualities: Optional[list[int]] = None


@dataclass
class PageMetrics:
    page: int
    mae: float
    diff_frac: float
    chroma_mae: float
    ssim: float
    grad_ratio: float
    nonwhite_orig: float
    nonwhite_cand: float
    sat_orig: float
    sat_cand: float
    blank: bool
    missing: bool
    suspicious_fill: bool
    full: bool = True


@dataclass
class Validation:
    valid: bool
    reasons: list
    structural: dict
    summary: dict
    page_metrics: list
    elapsed_s: float = 0.0
    timings: Optional[dict] = None


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------

def _norm_text(value: str) -> str:
    return " ".join((value or "").split())


def _font_signature(page) -> list:
    """Fonts actually used by text spans, ignoring unused resource entries."""
    try:
        fonts = set()
        text_dict = page.get_text("dict")
        for block in text_dict.get("blocks", []):
            for line in block.get("lines", []):
                for span in line.get("spans", []):
                    name = span.get("font")
                    if name:
                        fonts.add(name)
        return sorted(fonts)
    except Exception:
        return []


def _link_signature(page) -> list:
    out = []
    try:
        for link in page.get_links():
            rect = link.get("from")
            out.append({
                "kind": link.get("kind"),
                "uri": link.get("uri"),
                "page": link.get("page"),
                "from": [round(float(v), 2) for v in rect] if rect is not None else None,
            })
    except Exception:
        pass
    return sorted(out, key=lambda item: json.dumps(item, sort_keys=True, default=str))


def _annot_signature(page) -> list:
    out = []
    try:
        for annot in page.annots() or []:
            info = annot.info or {}
            out.append({
                "type": str(annot.type),
                "rect": [round(float(v), 2) for v in annot.rect],
                "content": info.get("content", ""),
            })
        for widget in page.widgets() or []:
            out.append({
                "type": "widget",
                "rect": [round(float(v), 2) for v in widget.rect],
                "name": widget.field_name,
                "field_type": widget.field_type,
                "value": widget.field_value,
                "flags": widget.field_flags,
            })
    except Exception:
        pass
    return sorted(out, key=lambda item: json.dumps(item, sort_keys=True, default=str))


def _render_page(page, dpi: int) -> np.ndarray:
    if math.ceil(page.rect.width * dpi / 72) * math.ceil(page.rect.height * dpi / 72) > 16_000_000:
        raise ValueError("page exceeds the PDF validation render budget")
    pix = page.get_pixmap(dpi=dpi, colorspace=pymupdf.csRGB, alpha=False)
    return np.frombuffer(pix.samples, dtype=np.uint8).reshape(
        pix.height, pix.width, pix.n
    ).copy()


def _gray_of(rgb: np.ndarray) -> np.ndarray:
    return (
        0.299 * rgb[:, :, 0]
        + 0.587 * rgb[:, :, 1]
        + 0.114 * rgb[:, :, 2]
    ).astype(np.float32)


def _block_ssim(a: np.ndarray, b: np.ndarray, block: int = 8) -> float:
    """Dependency-free block SSIM on two grayscale float arrays."""
    h, w = a.shape
    h -= h % block
    w -= w % block
    if h == 0 or w == 0:
        return 0.0
    a = a[:h, :w].reshape(h // block, block, w // block, block).transpose(
        0, 2, 1, 3
    ).reshape(-1, block * block)
    b = b[:h, :w].reshape(h // block, block, w // block, block).transpose(
        0, 2, 1, 3
    ).reshape(-1, block * block)
    mu_a = a.mean(1)
    mu_b = b.mean(1)
    var_a = a.var(1)
    var_b = b.var(1)
    cov = ((a - mu_a[:, None]) * (b - mu_b[:, None])).mean(1)
    c1 = (0.01 * 255) ** 2
    c2 = (0.03 * 255) ** 2
    return float((((2 * mu_a * mu_b + c1) * (2 * cov + c2)) /
                  ((mu_a ** 2 + mu_b ** 2 + c1) * (var_a + var_b + c2))).mean())


def _gradient_mean(gray: np.ndarray) -> float:
    return float(
        (np.abs(np.diff(gray, axis=1)).mean()
         + np.abs(np.diff(gray, axis=0)).mean()) / 2.0
    )


def _area_resize(arr: np.ndarray, th: int, tw: int) -> np.ndarray:
    """Area-average an image to ``th x tw`` with no Python pixel loops.

    Uses a summed-area table so the whole resize is two cumulative sums plus a
    handful of vectorised slice operations.  The previous implementation nested
    Python loops over every output pixel and took seconds per page.
    """
    h, w = arr.shape[:2]
    if h == 0 or w == 0:
        return np.zeros((max(1, th), max(1, tw)) + arr.shape[2:], dtype=np.float32)
    th = max(1, min(int(th), h))
    tw = max(1, min(int(tw), w))
    if th == h and tw == w:
        return arr.astype(np.float32)

    y_edges = np.linspace(0, h, th + 1).astype(np.int64)
    x_edges = np.linspace(0, w, tw + 1).astype(np.int64)
    y0 = y_edges[:-1][:, None]
    y1 = y_edges[1:][:, None]
    x0 = x_edges[:-1][None, :]
    x1 = x_edges[1:][None, :]
    areas = (np.diff(y_edges)[:, None] * np.diff(x_edges)[None, :]).astype(np.float64)

    if arr.ndim == 2:
        sat = np.zeros((h + 1, w + 1), dtype=np.float32)
        sat[1:, 1:] = arr.cumsum(axis=0, dtype=np.float32).cumsum(axis=1)
        out = sat[y1, x1] - sat[y0, x1] - sat[y1, x0] + sat[y0, x0]
        return (out / areas.astype(np.float32)).astype(np.float32)

    sat = np.zeros((h + 1, w + 1, arr.shape[2]), dtype=np.float32)
    sat[1:, 1:] = arr.cumsum(axis=0, dtype=np.float32).cumsum(axis=1)
    out = sat[y1, x1] - sat[y0, x1] - sat[y1, x0] + sat[y0, x0]
    return (out / areas.astype(np.float32)[..., None]).astype(np.float32)


def _resize_area(arr: np.ndarray, size: int) -> np.ndarray:
    """Area-average an image to ``size x size``."""
    return _area_resize(arr, size, size)


def _resize_max_dim(arr: np.ndarray, max_dim: int) -> np.ndarray:
    """Area-average to a bounded comparison size, preserving aspect ratio."""
    h, w = arr.shape[:2]
    if h <= 0 or w <= 0:
        return np.zeros((1, 1) + arr.shape[2:], dtype=np.float32)
    scale = min(1.0, max_dim / float(max(h, w)))
    if scale >= 1.0:
        return arr.astype(np.float32)
    return _area_resize(arr, int(round(h * scale)), int(round(w * scale)))


def _signature(arr: np.ndarray) -> dict:
    """Compact per-page visual signature used for large documents."""
    gray = _gray_of(arr)
    return {
        "thumb_gray": _resize_area(gray, THUMB_GRAY),
        "thumb_rgb": _resize_area(arr, THUMB_RGB),
        "nonwhite": float((arr.min(axis=2) < 245).mean()),
        "grad": _gradient_mean(gray),
        "sat": float(
            (arr.max(axis=2).astype(np.int16)
             - arr.min(axis=2).astype(np.int16)).mean()
        ),
        "mean": float(gray.mean()),
    }


def _sample_indices(page_count: int, max_samples: int) -> set:
    if page_count <= max_samples:
        return set(range(page_count))
    indices = {0, page_count - 1}
    step = (page_count - 1) / float(max_samples - 1)
    for k in range(max_samples):
        indices.add(int(round(k * step)))
    return indices


# ---------------------------------------------------------------------------
# Signed PDF detection
# ---------------------------------------------------------------------------

def _is_signed_pdf(path: str) -> bool:
    """Return True when the PDF carries a digital signature.

    Checks both pikepdf (AcroForm / Perms) and PyMuPDF signature flags.  A
    signed document must be returned byte-for-byte unchanged.

    Check the parsed catalog before using the raw marker shortcut, since form
    and signature dictionaries may live in compressed object streams.
    """
    try:
        with pymupdf.open(path) as doc:
            if doc.get_sigflags() > 0 or doc.xref_get_key(doc.pdf_catalog(), "Perms")[0] != "null":
                return True
            if doc.is_form_pdf and any(
                widget.field_type == pymupdf.PDF_WIDGET_TYPE_SIGNATURE
                for page in doc for widget in (page.widgets() or [])
            ):
                return True
    except Exception:
        pass
    try:
        size = os.path.getsize(path)
        with open(path, "rb") as source:
            head = source.read(min(size, 1024 * 1024))
            if size > 2 * 1024 * 1024:
                source.seek(max(0, size - 1024 * 1024))
                tail = source.read(1024 * 1024)
            else:
                tail = b""
        markers = head + tail
        if (b"/ByteRange" not in markers
                and b"/Sig" not in markers
                and b"/AcroForm" not in markers
                and b"/Perms" not in markers):
            return False
    except OSError:
        pass

    try:
        import pikepdf

        with pikepdf.open(path) as pdf:
            root = pdf.Root
            try:
                acroform = root.get("/AcroForm", None)
                if acroform is not None:
                    sig_flags = acroform.get("/SigFlags", None)
                    if sig_flags is not None:
                        try:
                            if int(sig_flags) & 0x01:
                                return True
                        except Exception:
                            pass
                    fields = acroform.get("/Fields", None)
                    if fields is not None:
                        for field in fields:
                            try:
                                if hasattr(field, "get") and str(field.get("/FT", "")) == "/Sig":
                                    return True
                            except Exception:
                                pass
            except Exception:
                pass
            try:
                if root.get("/Perms", None) is not None:
                    return True
            except Exception:
                pass
    except Exception:
        pass

    try:
        doc = pymupdf.open(path)
        try:
            if hasattr(doc, "get_sigflags") and doc.get_sigflags() > 0:
                return True
        finally:
            doc.close()
    except Exception:
        pass

    return False


# ---------------------------------------------------------------------------
# Baseline
# ---------------------------------------------------------------------------

class Baseline:
    """Structural and visual reference data for the original PDF."""

    def __init__(self, path: str, deadline: Optional[float] = None):
        self.path = path
        self.orig_size = os.path.getsize(path)
        self.page_count = 0
        self.metadata = {}
        self.rects = []
        self.rotations = []
        self.texts = []
        self.fonts = []
        self.links = []
        self.annots = []
        self.image_counts = []
        self.render_shapes = []
        self.compare_shapes = []
        self.renders = {}
        self.signatures = []
        self.render_dpi = SMALL_DOC_RENDER_DPI
        self.image_stats = {
            "image_bytes": 0,
            "fixed_image_bytes": 0,
            "rewriteable_image_bytes": 0,
            "estimated_min_image_bytes": 0,
            "estimated_comfortable_image_bytes": 0,
            "effective_dpi_max": 0.0,
            "effective_dpi_median": 0.0,
            "encodings": {},
            "masked_images": 0,
            "image_objects": 0,
            "text_present": False,
            "font_count": 0,
        }

        doc = pymupdf.open(path)
        try:
            if not doc.is_pdf:
                raise RuntimeError(f"Not a PDF: {path}")
            if doc.needs_pass:
                raise RuntimeError("PDF is password protected")
            self.page_count = doc.page_count
            if self.page_count > 1000:
                raise MemoryError("PDF exceeds the 1000-page compression budget")
            self.metadata = dict(doc.metadata or {})
            self.render_dpi = self._choose_render_dpi(self.page_count)
            sample = (
                set(range(self.page_count))
                if self.page_count <= FULL_RENDER_PAGE_LIMIT
                else _sample_indices(self.page_count, MAX_SAMPLE_PAGES)
            )

            seen_xrefs = set()
            image_records = []
            for index, page in enumerate(doc):
                if deadline is not None and time.monotonic() > deadline:
                    raise TimeoutError("baseline time budget exceeded")
                self.rects.append(
                    (round(page.rect.width, 3), round(page.rect.height, 3))
                )
                self.rotations.append(int(page.rotation))
                text = _norm_text(page.get_text("text"))
                self.texts.append(text)
                # get_text("dict") is expensive and pointless on image-only
                # pages, which dominate scanned PDFs.
                self.fonts.append(_font_signature(page) if text else [])
                self.links.append(_link_signature(page))
                self.annots.append(_annot_signature(page))
                try:
                    # get_image_info(xrefs=True) is surprisingly expensive on
                    # scanned pages (it walks image internals).  get_images()
                    # is a cheap resource-list read; placements from
                    # get_image_info() are matched by pixel dimensions.
                    resources = page.get_images(full=True)
                    resource_pixels = {
                        int(row[0]): int(row[2]) * int(row[3]) for row in resources
                    }
                    if sum(resource_pixels.values()) > 64_000_000:
                        raise MemoryError("page exceeds the image decode budget")
                    placements = page.get_image_info()
                    if any(int(item["width"]) * int(item["height"]) > 64_000_000
                           for item in placements):
                        raise MemoryError("displayed image exceeds the decode budget")
                    self.image_counts.append(len(placements))
                    by_size = {}
                    for row in resources:
                        xref = int(row[0])
                        smask = int(row[1]) if len(row) > 1 and row[1] else 0
                        width = int(row[2]) if len(row) > 2 else 0
                        height = int(row[3]) if len(row) > 3 else 0
                        by_size.setdefault((width, height), []).append((xref, smask))
                    used_here = set()
                    for item in placements:
                        size = (int(item.get("width") or 0), int(item.get("height") or 0))
                        choices = by_size.get(size) or []
                        match = next(
                            (pair for pair in choices if pair[0] not in used_here),
                            choices[0] if choices else None,
                        )
                        if match is None:
                            continue
                        xref, smask = match
                        used_here.add(xref)
                        bbox = item.get("bbox") or (0, 0, 0, 0)
                        bbox_width = float(bbox[2]) - float(bbox[0])
                        bbox_height = float(bbox[3]) - float(bbox[1])
                        dpi_x = size[0] * 72.0 / bbox_width if bbox_width > 0 else 0.0
                        dpi_y = size[1] * 72.0 / bbox_height if bbox_height > 0 else 0.0
                        effective = max(dpi_x, dpi_y)
                        if xref not in seen_xrefs:
                            seen_xrefs.add(xref)
                            image_records.append({
                                "xref": xref,
                                "effective_dpi": effective,
                                "has_mask": smask > 0,
                            })
                        else:
                            for record in image_records:
                                if record["xref"] == xref:
                                    record["effective_dpi"] = max(
                                        record["effective_dpi"], effective
                                    )
                                    record["has_mask"] = bool(
                                        record["has_mask"] or smask > 0
                                    )
                                    break
                except MemoryError:
                    raise
                except Exception:
                    self.image_counts.append(None)

                render = _render_page(page, self.render_dpi)
                self.render_shapes.append(render.shape[:2])
                if index in sample:
                    small = _resize_max_dim(render, COMPARE_MAX_DIM)
                    self.renders[index] = small
                    self.compare_shapes.append(small.shape[:2])
                    self.signatures.append(None)
                else:
                    self.signatures.append(_signature(render))
                    self.compare_shapes.append(None)

            self._collect_image_stats(doc, image_records)
            self.image_stats["text_present"] = self.has_text
            self.image_stats["font_count"] = int(sum(len(f) for f in self.fonts))
        finally:
            doc.close()

    def _collect_image_stats(self, doc, records: list) -> None:
        stats = self.image_stats
        dpi_values = []
        total_image_bytes = 0
        fixed_bytes = 0
        rewriteable_bytes = 0
        min_est = 0.0
        com_est = 0.0
        encodings = {}
        masked = 0
        for record in records:
            xref = record["xref"]
            try:
                raw_len = len(doc.xref_stream_raw(xref))
            except Exception:
                raw_len = 0
            filter_kind, filter_value = doc.xref_get_key(xref, "Filter")
            encoding = (filter_value or "none").replace(" ", "")
            encodings[encoding] = encodings.get(encoding, 0) + 1

            has_mask = record["has_mask"]
            mask_bytes = 0
            for key in ("Mask", "SMask"):
                try:
                    kind, value = doc.xref_get_key(xref, key)
                except Exception:
                    kind, value = ("null", "null")
                if kind == "xref" and value:
                    try:
                        mask_xref = int(str(value).split()[0])
                        mask_bytes += len(doc.xref_stream_raw(mask_xref))
                    except Exception:
                        pass
                elif kind not in ("null", "none"):
                    has_mask = True

            total_image_bytes += raw_len + mask_bytes
            if has_mask or raw_len <= 0:
                masked += 1
                fixed_bytes += raw_len + mask_bytes
            else:
                rewriteable_bytes += raw_len
                eff_dpi = record["effective_dpi"]
                if eff_dpi > 0:
                    dpi_values.append(eff_dpi)
                else:
                    eff_dpi = 96.0
                # Empirical model calibrated against PyMuPDF rewrite_images
                # output: pixel-count scaling plus a JPEG-quality factor and a
                # small container overhead.  It is only used to decide whether
                # a target is worth chasing, never to declare success.
                min_scale = min(1.0, 40.0 / max(eff_dpi, 1.0)) ** 2
                com_scale = min(1.0, 84.0 / max(eff_dpi, 1.0)) ** 2
                min_est += max(1024.0, raw_len * min_scale * (24.0 / 85.0) * 1.5)
                com_est += max(2048.0, raw_len * com_scale * (55.0 / 85.0) * 1.5)

        stats["image_bytes"] = int(total_image_bytes)
        stats["fixed_image_bytes"] = int(fixed_bytes)
        stats["rewriteable_image_bytes"] = int(rewriteable_bytes)
        stats["estimated_min_image_bytes"] = int(min_est)
        stats["estimated_comfortable_image_bytes"] = int(com_est)
        stats["encodings"] = encodings
        stats["masked_images"] = int(masked)
        stats["image_objects"] = int(len(records))
        if dpi_values:
            dpi_values.sort()
            stats["effective_dpi_max"] = float(dpi_values[-1])
            stats["effective_dpi_median"] = float(dpi_values[len(dpi_values) // 2])

    @staticmethod
    def _choose_render_dpi(page_count: int) -> int:
        if page_count <= FULL_RENDER_PAGE_LIMIT:
            return SMALL_DOC_RENDER_DPI
        if page_count <= 120:
            return 64
        return 56

    @property
    def image_count(self) -> int:
        return int(sum(c for c in self.image_counts if c))

    @property
    def has_text(self) -> bool:
        return any(bool(text) for text in self.texts)


# ---------------------------------------------------------------------------
# Page comparison
# ---------------------------------------------------------------------------

def _compare_full(page_number: int, orig: np.ndarray, cand: np.ndarray,
                  grayscale_mode: bool = False) -> PageMetrics:
    a = orig.astype(np.int16)
    b = cand.astype(np.int16)
    delta = np.abs(a - b)
    mae = float(delta.mean())
    diff_frac = float((delta.max(axis=2) > 40).mean())

    ca = np.stack([a[:, :, 0] - a[:, :, 1], a[:, :, 1] - a[:, :, 2]], axis=2)
    cb = np.stack([b[:, :, 0] - b[:, :, 1], b[:, :, 1] - b[:, :, 2]], axis=2)
    chroma_mae = 0.0 if grayscale_mode else float(np.abs(ca - cb).mean())

    ga = _gray_of(orig)
    gb = _gray_of(cand)
    ssim = _block_ssim(ga, gb)
    gm_a = _gradient_mean(ga)
    gm_b = _gradient_mean(gb)
    grad_ratio = float(gm_b / gm_a) if gm_a > 0 else 1.0

    nonwhite_a = float((orig.min(axis=2) < 245).mean())
    nonwhite_b = float((cand.min(axis=2) < 245).mean())
    sat_a = float(
        (orig.max(axis=2).astype(np.int16) - orig.min(axis=2).astype(np.int16)).mean()
    )
    sat_b = float(
        (cand.max(axis=2).astype(np.int16) - cand.min(axis=2).astype(np.int16)).mean()
    )
    if grayscale_mode:
        # Compare luminance only after explicit consent.  The same all-page
        # geometry, blank-page, SSIM and gradient safeguards still apply.
        mae = float(np.abs(ga - gb).mean())
        diff_frac = float((np.abs(ga - gb) > 40).mean())
        sat_a = sat_b = 0.0

    blank = bool(nonwhite_b < 0.002 and nonwhite_a > 0.01)
    missing = bool(nonwhite_a > 0.01 and nonwhite_b < nonwhite_a * 0.5)
    suspicious_fill = bool(nonwhite_b > nonwhite_a + 0.12)

    return PageMetrics(
        page=page_number,
        mae=mae,
        diff_frac=diff_frac,
        chroma_mae=chroma_mae,
        ssim=ssim,
        grad_ratio=grad_ratio,
        nonwhite_orig=nonwhite_a,
        nonwhite_cand=nonwhite_b,
        sat_orig=sat_a,
        sat_cand=sat_b,
        blank=blank,
        missing=missing,
        suspicious_fill=suspicious_fill,
        full=True,
    )


def _compare_compact(page_number: int, orig_sig: dict, cand: np.ndarray) -> PageMetrics:
    cand_sig = _signature(cand)

    delta = np.abs(orig_sig["thumb_gray"] - cand_sig["thumb_gray"])
    mae = float(delta.mean())
    diff_frac = float((delta > 40).mean())

    a_rgb = orig_sig["thumb_rgb"].astype(np.int16)
    b_rgb = cand_sig["thumb_rgb"].astype(np.int16)
    ca = np.stack([a_rgb[:, :, 0] - a_rgb[:, :, 1], a_rgb[:, :, 1] - a_rgb[:, :, 2]], axis=2)
    cb = np.stack([b_rgb[:, :, 0] - b_rgb[:, :, 1], b_rgb[:, :, 1] - b_rgb[:, :, 2]], axis=2)
    chroma_mae = float(np.abs(ca - cb).mean())

    ssim = _block_ssim(orig_sig["thumb_gray"], cand_sig["thumb_gray"])
    gm_a = orig_sig["grad"]
    gm_b = cand_sig["grad"]
    grad_ratio = float(gm_b / gm_a) if gm_a > 0 else 1.0

    nonwhite_a = orig_sig["nonwhite"]
    nonwhite_b = cand_sig["nonwhite"]
    sat_a = orig_sig["sat"]
    sat_b = cand_sig["sat"]

    blank = bool(nonwhite_b < 0.002 and nonwhite_a > 0.01)
    missing = bool(nonwhite_a > 0.01 and nonwhite_b < nonwhite_a * 0.5)
    suspicious_fill = bool(nonwhite_b > nonwhite_a + 0.12)

    return PageMetrics(
        page=page_number,
        mae=mae,
        diff_frac=diff_frac,
        chroma_mae=chroma_mae,
        ssim=ssim,
        grad_ratio=grad_ratio,
        nonwhite_orig=nonwhite_a,
        nonwhite_cand=nonwhite_b,
        sat_orig=sat_a,
        sat_cand=sat_b,
        blank=blank,
        missing=missing,
        suspicious_fill=suspicious_fill,
        full=False,
    )


def _summarize(pages: list) -> dict:
    if not pages:
        return {
            "pages_compared": 0,
            "full_pages_compared": 0,
            "compact_pages_compared": 0,
            "blank_pages": [],
            "missing_pages": [],
            "suspicious_pages": [],
            "max_mae": 999.0,
            "max_diff_frac": 1.0,
            "max_chroma_mae": 999.0,
            "min_ssim": 0.0,
            "mean_ssim": 0.0,
            "min_grad_ratio": 0.0,
            "min_sat_ratio": 0.0,
        }

    full = [p for p in pages if p.full]
    compact = [p for p in pages if not p.full]
    primary = full or compact

    def _max(seq, attr):
        return float(max(getattr(p, attr) for p in seq)) if seq else 0.0

    def _min(seq, attr):
        return float(min(getattr(p, attr) for p in seq)) if seq else 0.0

    sat_ratios = [
        (p.sat_cand / p.sat_orig)
        for p in pages
        if p.sat_orig > 2.0 and p.sat_orig > 0
    ]

    return {
        "pages_compared": len(pages),
        "full_pages_compared": len(full),
        "compact_pages_compared": len(compact),
        "blank_pages": [p.page for p in pages if p.blank],
        "missing_pages": [p.page for p in pages if p.missing],
        "suspicious_pages": [p.page for p in pages if p.suspicious_fill],
        "max_mae": _max(primary, "mae"),
        "max_diff_frac": _max(primary, "diff_frac"),
        "max_chroma_mae": _max(primary, "chroma_mae"),
        "min_ssim": _min(primary, "ssim"),
        "mean_ssim": float(np.mean([p.ssim for p in primary])),
        "min_grad_ratio": _min(pages, "grad_ratio"),
        "min_sat_ratio": float(min(sat_ratios)) if sat_ratios else 1.0,
        "compact_max_mae": _max(compact, "mae"),
        "compact_min_ssim": _min(compact, "ssim") if compact else 1.0,
    }


# ---------------------------------------------------------------------------
# Candidate validation
# ---------------------------------------------------------------------------

def _threshold_reasons(pages: list, thresholds: dict, label: str) -> list:
    reasons = []
    if not pages:
        return reasons

    mae_pages = [p.page for p in pages if p.mae > thresholds["max_mae"]]
    if mae_pages:
        reasons.append(f"{label} pages {mae_pages} MAE > {thresholds['max_mae']}")
    diff_pages = [p.page for p in pages if p.diff_frac > thresholds["max_diff_frac"]]
    if diff_pages:
        reasons.append(
            f"{label} pages {diff_pages} changed pixels > "
            f"{thresholds['max_diff_frac']:.0%}"
        )
    chroma_pages = [p.page for p in pages if p.chroma_mae > thresholds["max_chroma_mae"]]
    if chroma_pages:
        reasons.append(
            f"{label} pages {chroma_pages} chroma MAE > "
            f"{thresholds['max_chroma_mae']}"
        )
    ssim_pages = [p.page for p in pages if p.ssim < thresholds["min_ssim"]]
    if ssim_pages:
        reasons.append(f"{label} pages {ssim_pages} SSIM < {thresholds['min_ssim']}")
    grad_pages = [p.page for p in pages if p.grad_ratio < thresholds["min_grad_ratio"]]
    if grad_pages:
        reasons.append(
            f"{label} pages {grad_pages} gradient retention < "
            f"{thresholds['min_grad_ratio']}"
        )
    sat_pages = [
        p.page for p in pages
        if p.sat_orig > 2.0 and p.sat_orig > 0
        and (p.sat_cand / p.sat_orig) < thresholds["min_sat_ratio"]
    ]
    if sat_pages:
        reasons.append(
            f"{label} pages {sat_pages} saturation retention < "
            f"{thresholds['min_sat_ratio']}"
        )
    return reasons


def _validate_candidate(baseline: Baseline, path: str,
                        deadline: Optional[float] = None,
                        allow_grayscale: bool = False,
                        allow_extreme: bool = False,
                        target_priority: bool = False) -> Validation:
    start = time.perf_counter()
    reasons = []
    structural = {}
    pages = []
    doc = None
    timing = {"structural_ms": 0, "render_ms": 0, "compare_ms": 0}

    try:
        try:
            doc = pymupdf.open(path)
        except Exception as exc:
            return Validation(
                valid=False,
                reasons=[f"could not open output: {type(exc).__name__}: {exc}"],
                structural={},
                summary=_summarize([]),
                page_metrics=[],
                elapsed_s=time.perf_counter() - start,
            )

        if not doc.is_pdf:
            reasons.append("output is not a PDF")
        if doc.needs_pass:
            reasons.append("output is encrypted")
        if target_priority and doc.is_repaired:
            reasons.append("output required PDF repair")

        structural["page_count"] = doc.page_count == baseline.page_count
        if not structural["page_count"]:
            reasons.append(f"page count {doc.page_count} != {baseline.page_count}")

        dims_ok = True
        text_ok = True
        fonts_ok = True
        links_ok = True
        annots_ok = True
        images_ok = True

        for index, page in enumerate(doc):
            if deadline is not None and time.monotonic() > deadline:
                reasons.append("validation time budget exceeded")
                break
            if index >= baseline.page_count:
                break

            structural_started = time.perf_counter()
            rect = (round(page.rect.width, 3), round(page.rect.height, 3))
            if rect != baseline.rects[index] or int(page.rotation) != baseline.rotations[index]:
                dims_ok = False
            cand_text = _norm_text(page.get_text("text"))
            if target_priority:
                text_ok &= cand_text == baseline.texts[index]
                fonts_ok &= _font_signature(page) == baseline.fonts[index]
                links_ok &= _link_signature(page) == baseline.links[index]
                annots_ok &= _annot_signature(page) == baseline.annots[index]
            if not allow_extreme:
                if cand_text != baseline.texts[index]:
                    text_ok = False
                if baseline.fonts[index] or baseline.texts[index]:
                    if cand_text and _font_signature(page) != baseline.fonts[index]:
                        fonts_ok = False
                if _link_signature(page) != baseline.links[index]:
                    links_ok = False
                if _annot_signature(page) != baseline.annots[index]:
                    annots_ok = False
            try:
                expected_images = baseline.image_counts[index]
                if expected_images is not None and len(page.get_image_info()) != expected_images:
                    images_ok = False
            except Exception:
                images_ok = False
            timing["structural_ms"] += int((time.perf_counter() - structural_started) * 1000)

            try:
                render_started = time.perf_counter()
                cand_render = _render_page(page, baseline.render_dpi)
                timing["render_ms"] += int((time.perf_counter() - render_started) * 1000)
            except Exception as exc:
                reasons.append(
                    f"page {index + 1} render failed: {type(exc).__name__}: {exc}"
                )
                pages.append(PageMetrics(
                    index + 1, 999, 1, 999, 0, 0, 0, 0, 0, 0,
                    True, True, True, full=index in baseline.renders,
                ))
                continue

            if tuple(cand_render.shape[:2]) != tuple(baseline.render_shapes[index]):
                reasons.append(f"page {index + 1} render shape mismatch")
                pages.append(PageMetrics(
                    index + 1, 999, 1, 999, 0, 0, 0, 0, 0, 0,
                    True, True, True, full=index in baseline.renders,
                ))
                continue

            # Compare at a bounded size.  This is where the old engine spent
            # most of its time: full megapixel arrays for every page of every
            # candidate.  Gross visual failures are equally visible at a
            # downsampled comparison size.
            compare_started = time.perf_counter()
            cand_small = _resize_max_dim(cand_render, COMPARE_MAX_DIM)
            if index in baseline.renders:
                orig_small = baseline.renders[index]
                if tuple(cand_small.shape[:2]) != tuple(orig_small.shape[:2]):
                    reasons.append(f"page {index + 1} comparison shape mismatch")
                    pages.append(PageMetrics(
                        index + 1, 999, 1, 999, 0, 0, 0, 0, 0, 0,
                        True, True, True, full=True,
                    ))
                    continue
                pages.append(_compare_full(
                    index + 1, orig_small, cand_small,
                    grayscale_mode=allow_grayscale or (allow_extreme and not target_priority),
                ))
            else:
                pages.append(_compare_compact(index + 1, baseline.signatures[index], cand_small))
            timing["compare_ms"] += int((time.perf_counter() - compare_started) * 1000)

        structural["dimensions"] = dims_ok
        structural["text"] = text_ok
        structural["fonts"] = fonts_ok
        structural["links"] = links_ok
        structural["annotations"] = annots_ok
        structural["images"] = images_ok

        for key, reason in (
            ("dimensions", "page dimensions/rotation changed"),
            ("text", "text layer changed"),
            ("fonts", "fonts changed"),
            ("links", "links changed"),
            ("annotations", "annotations changed"),
            ("images", "displayed images changed"),
        ):
            if allow_extreme and key in (
                {"text", "fonts", "images"} if target_priority
                else {"text", "fonts", "links", "annotations", "images"}
            ):
                continue
            if not structural[key]:
                reasons.append(reason)

        metadata_keys = ("title", "author", "subject", "keywords", "creator", "producer")
        cand_meta = dict(doc.metadata or {})
        structural["metadata"] = all(
            cand_meta.get(k) == baseline.metadata.get(k) for k in metadata_keys
        )
    finally:
        if doc is not None:
            try:
                doc.close()
            except Exception:
                pass

    summary = _summarize(pages)
    if summary["blank_pages"]:
        reasons.append(f"blank pages: {summary['blank_pages']}")
    if summary["missing_pages"]:
        reasons.append(f"missing content pages: {summary['missing_pages']}")
    if summary["suspicious_pages"]:
        reasons.append(f"content-fill anomaly pages: {summary['suspicious_pages']}")

    full_thresholds = dict(THRESHOLDS)
    compact_thresholds = dict(COMPACT_THRESHOLDS)
    if allow_grayscale:
        # Colour is intentionally removed only after explicit consent. Keep
        # geometric, luminance, structural, blank-page and SSIM safeguards.
        full_thresholds["max_chroma_mae"] = float("inf")
        full_thresholds["min_sat_ratio"] = 0.0
        compact_thresholds["max_chroma_mae"] = float("inf")
        compact_thresholds["min_sat_ratio"] = 0.0
    if allow_extreme:
        # Flattening deliberately removes text and interaction layers.  It may
        # reduce fine detail, but must remain readable and visually complete.
        full_thresholds.update({
            "max_mae": 65.0, "max_diff_frac": 0.80,
            "max_chroma_mae": float("inf"), "min_ssim": 0.50,
            "min_grad_ratio": 0.30, "min_sat_ratio": 0.0,
        })
        compact_thresholds.update({
            "max_mae": 65.0, "max_diff_frac": 0.80,
            "max_chroma_mae": float("inf"), "min_ssim": 0.50,
            "min_grad_ratio": 0.30, "min_sat_ratio": 0.0,
        })
    if target_priority:
        for thresholds in (full_thresholds, compact_thresholds):
            # Keep the measured metrics for reporting. Consent permits loss
            # of detail and saturation, but not gross changes in page content.
            thresholds.update(min_grad_ratio=0.0, min_ssim=-1.0,
                              max_chroma_mae=float("inf"), min_sat_ratio=0.0)
    reasons.extend(_threshold_reasons(
        [p for p in pages if p.full], full_thresholds, "full"
    ))
    reasons.extend(_threshold_reasons(
        [p for p in pages if not p.full], compact_thresholds, "compact"
    ))

    if allow_extreme and not target_priority:
        structural["text"] = True
        structural["fonts"] = True
        structural["links"] = True
        structural["annotations"] = True
        structural["images"] = True

    return Validation(
        valid=len(reasons) == 0,
        reasons=reasons,
        structural=structural,
        summary=summary,
        page_metrics=pages,
        elapsed_s=time.perf_counter() - start,
        timings=timing,
    )


def _validation_snapshot(result: Validation) -> dict:
    return {
        "valid": result.valid,
        "reasons": result.reasons[:6],
        "structural": result.structural,
        "summary": result.summary,
        "timings_ms": result.timings or {},
    }


def _validation_from_snapshot(snapshot: Optional[dict]) -> Validation:
    snapshot = snapshot or {}
    return Validation(
        valid=bool(snapshot.get("valid")),
        reasons=list(snapshot.get("reasons") or []),
        structural=dict(snapshot.get("structural") or {}),
        summary=dict(snapshot.get("summary") or {}),
        page_metrics=[],
    )


# ---------------------------------------------------------------------------
# Candidate generation
# ---------------------------------------------------------------------------

def _content_aware_enabled(allow_extreme: bool) -> bool:
    """Raster fallback requires both deployment flag and explicit user consent."""
    return bool(allow_extreme and os.environ.get("PDF_MUPDF_CONTENT_AWARE") == "1")


def _ccitt_eligible(baseline: Baseline) -> bool:
    """Conservative routing: short, monochrome scans only.

    This excludes colour diagrams (Gini) and long emblem-heavy scanned books
    (the known damaged Syllabus case).  It deliberately prefers an honest
    no-result over flattening a document whose essential content is uncertain.
    """
    if img2pdf is None or Image is None or baseline.page_count > 5:
        return False
    if any(text for text in baseline.texts):
        return False
    try:
        doc = pymupdf.open(baseline.path)
        try:
            chroma = []
            for page in doc:
                pix = page.get_pixmap(dpi=36, colorspace=pymupdf.csRGB, alpha=False)
                rgb = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
                chroma.append(float(np.mean(rgb.max(axis=2) - rgb.min(axis=2))))
            return bool(chroma and max(chroma) <= 12.0)
        finally:
            doc.close()
    except Exception:
        return False


def _ccitt_threshold(gray: "Image.Image") -> "Image.Image":
    """Adaptive no-dither threshold that preserves thin black strokes."""
    data = np.asarray(gray, dtype=np.uint8)
    height, width = data.shape
    binary = np.empty_like(data, dtype=bool)
    for y in range(0, height, 64):
        for x in range(0, width, 64):
            tile = data[y:y + 64, x:x + 64]
            threshold = max(20, int(tile.mean()) - 18)
            binary[y:y + 64, x:x + 64] = tile > threshold
    return Image.fromarray((binary * 255).astype("uint8"), "L").convert("1")


def _ccitt_tiff_page(input_path: str, index: int, dpi: int, path: str) -> str:
    doc = pymupdf.open(input_path)
    try:
        page = doc[index]
        pix = page.get_pixmap(dpi=dpi, colorspace=pymupdf.csGRAY, alpha=False)
        gray = Image.frombytes("L", (pix.width, pix.height), pix.samples)
        _ccitt_threshold(gray).save(path, format="TIFF", compression="group4", dpi=(dpi, dpi))
        return path
    finally:
        doc.close()


def _ccitt_filters_valid(path: str) -> bool:
    doc = pymupdf.open(path)
    try:
        count = 0
        for page in doc:
            for row in page.get_images(full=True):
                count += 1
                xref = int(row[0])
                if doc.xref_get_key(xref, "Filter")[1] != "/CCITTFaxDecode":
                    return False
                if doc.xref_get_key(xref, "BitsPerComponent")[1] != "1":
                    return False
                if "K -1" not in doc.xref_get_key(xref, "DecodeParms")[1]:
                    return False
        return count == doc.page_count
    finally:
        doc.close()


def _ccitt_links_match(baseline: Baseline, path: str) -> bool:
    doc = pymupdf.open(path)
    try:
        return doc.page_count == baseline.page_count and all(
            _link_signature(page) == baseline.links[index]
            for index, page in enumerate(doc)
        )
    finally:
        doc.close()


def _run_ccitt_candidate(input_path: str, baseline: Baseline, dpi: int,
                         out_path: str) -> Candidate:
    """Build genuine Group 4 PDF via Pillow TIFF + img2pdf, never stream swap."""
    started = time.perf_counter()
    if not _ccitt_eligible(baseline):
        return Candidate(dpi, 0, out_path, 0, 0.0, error="CCITT not suitable for this document")
    try:
        with tempfile.TemporaryDirectory(prefix="zd_ccitt_") as temp:
            paths = [os.path.join(temp, f"{index:04d}.tif") for index in range(baseline.page_count)]
            with ThreadPoolExecutor(max_workers=2) as pool:
                list(pool.map(lambda args: _ccitt_tiff_page(input_path, args[0], dpi, args[1]), enumerate(paths)))
            with open(out_path, "wb") as target:
                target.write(img2pdf.convert(*paths))
        # Restore original page boxes and explicitly preserve links. Saving an
        # img2pdf document does not transcode its CCITT streams.
        original = pymupdf.open(input_path); output = pymupdf.open(out_path)
        try:
            for old, new in zip(original, output):
                new.set_mediabox(pymupdf.Rect(0, 0, old.rect.width, old.rect.height))
                new.set_rotation(old.rotation)
                for link in old.get_links():
                    new.insert_link(link)
            staged = out_path + ".linked.pdf"
            output.save(staged, garbage=0, deflate=True)
        finally:
            output.close(); original.close()
        os.replace(staged, out_path)
        if not _ccitt_filters_valid(out_path) or not _ccitt_links_match(baseline, out_path):
            return Candidate(dpi, 0, out_path, 0, time.perf_counter() - started,
                             error="CCITT filter or link verification failed")
        return Candidate(dpi, 0, out_path, os.path.getsize(out_path),
                         time.perf_counter() - started)
    except Exception as exc:
        return Candidate(dpi, 0, out_path, 0, time.perf_counter() - started,
                         error=f"{type(exc).__name__}: {exc}")

def _target_priority_raster(baseline, target, lower, directory, deadline,
                            search_deadline, grayscale, candidates):
    """Fit encoded page bytes before assembling and validating a PDF."""
    preferred_dpi, preferred_q, max_q = 48, 20, 90
    aggressive_steps = (42, 36, 30, 24)
    pixel_limit = 16_000_000
    if Image is None or baseline.page_count > 80:
        return None, None
    best = best_validation = None
    try:
        with pymupdf.open(baseline.path) as source:
            # Flattening cannot preserve these objects. Let native search handle
            # documents that contain them, even with raster consent.
            if (source.is_form_pdf or source.embfile_count() or source.get_toc()
                    or source.get_ocgs() or any(baseline.rotations)
                    or any(baseline.links) or any(baseline.annots)):
                return None, None
            area = sum(w * h / 5184 for w, h in baseline.rects)
            budget = max(1, target - 3000 - 600 * baseline.page_count)
            predicted = min(150, max(preferred_dpi, round(math.sqrt(budget * 8 / (0.9 * area)) * 1.2)))
            def pixels_at(dpi):
                return sum((math.ceil(w * dpi / 72) + 1) * (math.ceil(h * dpi / 72) + 1)
                           for w, h in baseline.rects)
            while predicted > aggressive_steps[-1] and pixels_at(predicted) > pixel_limit:
                predicted -= 1
            if pixels_at(predicted) > pixel_limit:
                return None, None
            if (_content_aware_enabled(True) and pixels_at(150) <= pixel_limit
                    and (grayscale or (
                        len(baseline.renders) == baseline.page_count
                        and all(np.max(np.ptp(rgb, axis=2)) <= 2
                                for rgb in baseline.renders.values())
                    )) and time.monotonic() < search_deadline
                    and _ccitt_eligible(baseline)):
                ccitt = _run_ccitt_candidate(
                    baseline.path, baseline, 150, os.path.join(directory, "priority_ccitt.pdf")
                )
                candidates.append(ccitt)
                if not ccitt.error and 0 < ccitt.size < baseline.orig_size:
                    validation = _validate_candidate(
                        baseline, ccitt.path, deadline, allow_grayscale=grayscale,
                        allow_extreme=True, target_priority=True,
                    )
                    ccitt.validation_summary = _validation_snapshot(validation)
                    if validation.valid:
                        best, best_validation = ccitt, validation
                        if lower <= ccitt.size <= target:
                            return best, best_validation
            mode = "L" if grayscale else "RGB"
            colorspace = pymupdf.csGRAY if grayscale else pymupdf.csRGB
            rendered = []
            for page in source:
                if time.monotonic() >= search_deadline:
                    return best, best_validation
                pix = page.get_pixmap(dpi=predicted, colorspace=colorspace, alpha=False)
                rendered.append(Image.frombytes(mode, (pix.width, pix.height), pix.samples))
            del pix
            levels = list(dict.fromkeys(
                [min(predicted, max(preferred_dpi, round(predicted * factor)))
                 for factor in (1, .85, .70)]
                + [preferred_dpi, *aggressive_steps]
            ))
            for dpi in levels:
                if dpi > predicted:
                    continue
                min_q = preferred_q if dpi >= preferred_dpi else 8
                images = rendered if dpi == predicted else [
                    im.resize((max(1, round(im.width * dpi / predicted)),
                               max(1, round(im.height * dpi / predicted))), Image.Resampling.LANCZOS)
                    for im in rendered
                ]

                def encode(quality):
                    encoded = []
                    for im in images:
                        if time.monotonic() >= search_deadline:
                            raise TimeoutError("target priority encoding deadline")
                        with io.BytesIO() as stream:
                            im.save(stream, "JPEG", quality=quality, optimize=True)
                            encoded.append(stream.getvalue())
                    return encoded, sum(map(len, encoded))

                floor, floor_size = encode(min_q)
                if floor_size > budget and dpi != aggressive_steps[-1]:
                    continue
                for _ in range(2):
                    quality, streams, size = min_q, floor, floor_size
                    lo, hi = min_q + 1, max_q
                    while lo <= hi and floor_size <= budget:
                        mid = (lo + hi) // 2
                        trial, trial_size = encode(mid)
                        if trial_size <= budget:
                            quality, streams, size = mid, trial, trial_size
                            lo = mid + 1
                        else:
                            hi = mid - 1
                    page_qualities = [quality] * len(streams)
                    if size <= budget and quality < max_q:
                        upgraded, _ = encode(quality + 1)
                        streams = list(streams)
                        for index in sorted(range(len(streams)),
                                            key=lambda i: len(upgraded[i]) - len(streams[i])):
                            delta = len(upgraded[index]) - len(streams[index])
                            if size + delta <= budget:
                                streams[index] = upgraded[index]
                                page_qualities[index] = quality + 1
                                size += delta
                    if len(candidates) >= 5 or time.monotonic() >= search_deadline:
                        return best, best_validation
                    started = time.perf_counter()
                    folder = os.path.join(directory, str(len(candidates)))
                    os.makedirs(folder)
                    path = os.path.join(folder, "content_aware_jpeg.pdf")
                    with pymupdf.open() as output:
                        output.set_metadata({
                            key: value for key, value in baseline.metadata.items()
                            if key not in {"format", "encryption"} and value is not None
                        })
                        for (w, h), stream in zip(baseline.rects, streams):
                            if time.monotonic() >= search_deadline:
                                raise TimeoutError("target priority assembly deadline")
                            page = output.new_page(width=w, height=h)
                            page.insert_image(page.rect, stream=stream)
                        output.save(path, garbage=4, deflate=True)
                    actual = os.path.getsize(path)
                    assembly_s = time.perf_counter() - started
                    cand = Candidate(dpi, quality, path, actual, assembly_s,
                                     assembly_s=assembly_s, page_qualities=page_qualities)
                    candidates.append(cand)
                    if 0 < actual < baseline.orig_size and (
                        actual <= target or dpi == aggressive_steps[-1]
                    ):
                        validation = _validate_candidate(
                            baseline, path, deadline, allow_grayscale=grayscale,
                            allow_extreme=True, target_priority=True,
                        )
                        cand.validation_summary = _validation_snapshot(validation)
                        if validation.valid and (
                            best is None or
                            (actual <= target < best.size) or
                            (actual > target and best.size > actual) or
                            (best.size < actual <= target and best.size < lower)
                        ):
                            best, best_validation = cand, validation
                        if validation.valid and lower <= actual <= target:
                            return best, best_validation
                    corrected = max(1, target - (actual - size))
                    if corrected == budget or (actual > target and floor_size > corrected):
                        break
                    budget = corrected
    except Exception as exc:
        logger.warning("target priority raster stopped: %s", exc)
    return best, best_validation


def _run_extreme_candidate(input_path: str, dpi: int, quality: int,
                           out_path: str) -> Candidate:
    """Flatten pages to JPEG images after explicit extreme-mode consent."""
    started = time.perf_counter()
    source = output = None
    try:
        source = pymupdf.open(input_path)
        output = pymupdf.open()
        rewrite_started = time.perf_counter()
        for page in source:
            rect = page.rect
            pix = page.get_pixmap(dpi=max(36, int(dpi)), colorspace=pymupdf.csRGB, alpha=False)
            image = pix.tobytes("jpeg", jpg_quality=max(18, min(85, int(quality))))
            flattened = output.new_page(width=rect.width, height=rect.height)
            flattened.insert_image(flattened.rect, stream=image)
        rewrite_s = time.perf_counter() - rewrite_started
        assembly_started = time.perf_counter()
        output.save(out_path, garbage=4, deflate=True)
        assembly_s = time.perf_counter() - assembly_started
        return Candidate(int(dpi), int(quality), out_path, os.path.getsize(out_path),
                         time.perf_counter() - started, rewrite_s=rewrite_s,
                         assembly_s=assembly_s)
    except Exception as exc:
        return Candidate(int(dpi), int(quality), out_path, 0,
                         time.perf_counter() - started,
                         error=f"{type(exc).__name__}: {exc}")
    finally:
        for doc in (output, source):
            if doc is not None:
                try:
                    doc.close()
                except Exception:
                    pass

def _run_candidate(input_path: str, dpi: int, quality: int, out_path: str,
                   source_hash: Optional[str] = None,
                   allow_grayscale: bool = False,
                   allow_extreme: bool = False) -> Candidate:
    if allow_extreme:
        return _run_extreme_candidate(input_path, dpi, quality, out_path)
    start = time.perf_counter()
    doc = None
    rewrite_s = 0.0
    assembly_s = 0.0
    pool_key = None
    bypass_candidate_cache = os.environ.get("PDF_MUPDF_BYPASS_CANDIDATE_CACHE") == "1"
    if source_hash and not bypass_candidate_cache:
        pool_key = _candidate_cache_key(
            source_hash, int(dpi), int(quality), allow_grayscale, allow_extreme
        )
        restored = _restore_pool_candidate(pool_key, out_path)
        if restored is not None and os.path.getsize(out_path) > 0:
            size = os.path.getsize(out_path)
            cand = Candidate(
                int(dpi), int(quality), out_path, size, 0.0,
                validation_summary=restored.get("validation"),
                pool_key=pool_key,
            )
            logger.info(
                "mupdf candidate pool hit dpi=%s quality=%s size=%s",
                cand.dpi, cand.quality, cand.size,
            )
            return cand
    try:
        doc = pymupdf.open(input_path)
        # rewrite_images requires dpi_target < dpi_threshold.
        rewrite_started = time.perf_counter()
        doc.rewrite_images(
            dpi_threshold=int(dpi) + 1,
            dpi_target=int(dpi),
            quality=int(quality),
            lossy=True,
            lossless=True,
            bitonal=True,
            color=True,
            gray=True,
            set_to_gray=bool(allow_grayscale),
        )
        rewrite_s = time.perf_counter() - rewrite_started
        assembly_started = time.perf_counter()
        doc.save(out_path, garbage=4, deflate=True)
        assembly_s = time.perf_counter() - assembly_started
        elapsed = time.perf_counter() - start
        size = os.path.getsize(out_path)
        cand = Candidate(int(dpi), int(quality), out_path, size, elapsed,
                         rewrite_s=rewrite_s, assembly_s=assembly_s,
                         pool_key=pool_key)
    except Exception as exc:
        elapsed = time.perf_counter() - start
        cand = Candidate(
            int(dpi), int(quality), out_path, 0, elapsed,
            error=f"{type(exc).__name__}: {exc}", rewrite_s=rewrite_s,
            assembly_s=assembly_s, pool_key=pool_key,
        )
    finally:
        if doc is not None:
            try:
                doc.close()
            except Exception:
                pass

    if pool_key:
        _store_pool_candidate(pool_key, out_path, {
            "dpi": int(dpi),
            "quality": int(quality),
            "size": cand.size,
            "error": cand.error,
            "source_hash": source_hash,
            "allow_grayscale": bool(allow_grayscale),
            "allow_extreme": bool(allow_extreme),
        })

    logger.info(
        "mupdf candidate dpi=%s quality=%s size=%s elapsed=%.2fs error=%s",
        cand.dpi, cand.quality, cand.size, cand.elapsed_s, cand.error,
    )
    return cand


def _predict_start(feasibility: dict, target_bytes: int) -> tuple:
    """Choose a deterministic first DPI/quality from content statistics."""
    fixed = int(feasibility.get("non_image_bytes", 0) or 0) + int(
        feasibility.get("fixed_image_bytes", 0) or 0
    )
    rewriteable = max(1, int(feasibility.get("rewriteable_image_bytes", 0) or 0))
    eff_dpi = float(
        feasibility.get("image_effective_dpi_median")
        or feasibility.get("image_effective_dpi_max")
        or 96.0
    )
    safe_min = int(feasibility.get("estimated_safe_minimum_bytes", 0) or 0)
    required_ratio = (target_bytes * 0.94 - fixed) / rewriteable
    if required_ratio <= 0.01 or (safe_min and target_bytes < safe_min):
        return 44, 24, False

    # Small reductions must start gently and stay independent of the fixed
    # Recommended preset. First hold effective DPI near the source and tune
    # JPEG quality; only larger reductions use DPI as the primary lever.
    source_ratio = target_bytes / max(fixed + rewriteable, 1)
    if source_ratio >= 0.70:
        return int(round(max(40.0, min(eff_dpi, eff_dpi * 0.98)))), 88, True
    # MuPDF's rewrite eligibility is discontinuous on this document family:
    # measured 127-DPI rewrites can retain every stream while 96 DPI rewrites
    # take effect. For material reductions, begin below that plateau and use
    # JPEG quality as the first fine-grained control. Gentle requests above
    # this range retain the high-DPI path above.
    if source_ratio <= 0.65:
        return min(96, int(round(eff_dpi))), 78, True
    dpi = eff_dpi * math.sqrt(max(0.01, min(1.0, required_ratio)))
    dpi = int(round(max(40.0, min(eff_dpi, dpi))))
    return dpi, 62, True


def _next_stronger(dpi: int, quality: int, target_bytes: int, size: int,
                   fixed_bytes: int = 0) -> tuple:
    # Only the rewriteable portion responds to DPI/quality.  Ignoring the
    # fixed (masked/untouched) bytes makes the predictor overshoot badly on
    # scans whose masks alone are hundreds of kilobytes.
    variable_size = max(size - fixed_bytes, 1)
    variable_target = max(target_bytes - fixed_bytes, 1)
    ratio = variable_target / variable_size
    if ratio < 1.0:
        # PyMuPDF quantizes image dimensions in roughly power-of-two steps, so
        # a small DPI change often produces byte-identical output.  For modest
        # reductions, lowering JPEG quality is the reliable lever.  Larger
        # reductions also need a lower DPI.
        if ratio >= 0.75:
            # Near the ceiling, preserve the observed size slope. The old
            # safety multiplier made 42 -> 36 for a 2.6% overshoot and jumped
            # hundreds of KB below a fixed 20 KB target window.
            new_quality = max(20, int(round(quality * ratio)))
            if new_quality >= quality:
                new_quality = max(20, quality - 1)
            return dpi, new_quality
        new_dpi = int(round(dpi * math.sqrt(ratio) * 0.96))
        new_dpi = max(36, new_dpi)
        if new_dpi < dpi:
            return new_dpi, max(20, min(quality, int(quality * 0.9)))
        new_quality = max(20, int(quality * ratio * 0.90))
        if new_quality >= quality:
            new_quality = max(20, quality - 8)
        return dpi, new_quality
    return max(36, dpi - 10), quality


def _next_weaker(dpi: int, quality: int, target_bytes: int, size: int,
                 fixed_bytes: int = 0) -> tuple:
    variable_size = max(size - fixed_bytes, 1)
    variable_target = max(target_bytes - fixed_bytes, 1)
    ratio = variable_target / variable_size
    new_quality = int(round(quality * min(1.6, ratio) * 0.98))
    if new_quality <= quality:
        new_quality = quality + 10
    return dpi, min(92, max(quality + 4, new_quality))


def _search_and_validate(baseline: Baseline, input_path: str, source_hash: str,
                         target_bytes: int, target_lower: int,
                         cand_dir: str, search_deadline: float,
                         validation_deadline: float,
                         allow_grayscale: bool, allow_extreme: bool,
                         feasibility: dict) -> tuple:
    """Generate and validate a bounded, deterministic candidate sequence.

    The sequence is adaptive but not time-dependent: the same input, target and
    versions always produce the same candidate settings.  Validation happens
    immediately after each rewrite so a valid result can stop the search.
    """
    os.makedirs(cand_dir, exist_ok=True)
    candidates = _validated_pool_candidates(
        source_hash, allow_grayscale, allow_extreme, cand_dir
    )
    seen = {(cand.dpi, cand.quality) for cand in candidates}
    validated = set()
    validation_count = 0
    validation_time = 0.0
    generation_time = 0.0
    fresh_generation_count = 0
    total_validation_limit = MAX_TARGET_VALIDATIONS + MAX_FALLBACK_VALIDATIONS

    best_target = None
    best_target_val = None
    best_fallback = None
    best_fallback_val = None
    refinement_seed = None

    # A target request must first consider outputs already proven valid for the
    # same source and compatible options.  This fixes the historical 1,600 KB
    # fallback: a prior 917 KB validated result is a success, not a reason to
    # rebuild or return the original.
    pooled_fitting = [c for c in candidates if 0 < c.size < baseline.orig_size and c.size <= target_bytes]
    if pooled_fitting:
        # DPI then JPEG quality are the direct quality controls; byte size is
        # only the tiebreaker. This avoids selecting a lower-resolution file
        # merely because its container happens to be larger.
        chosen = max(pooled_fitting, key=lambda c: (c.dpi, c.quality, c.size))
        snapshot = _validation_from_snapshot(chosen.validation_summary)
        if chosen.size >= target_lower:
            return (chosen, snapshot, True, candidates, 0, 0.0, 0.0)
        # It fits but sits materially below the preferred window. Keep it as a
        # validated fallback and permit one bounded higher-quality refinement.
        best_target, best_target_val = chosen, snapshot
        # Use the closest measured under-target candidate as the interpolation
        # bracket; quality ranking is retained for final in-window selection.
        bracket = max(pooled_fitting, key=lambda c: c.size)
        ratio = target_bytes / max(bracket.size, 1)
        refinement_seed = (
            max(bracket.dpi + 2, int(round(bracket.dpi * math.sqrt(min(1.5, ratio)) * 0.99))),
            min(92, max(bracket.quality + 2, int(round(bracket.quality * min(1.25, ratio))))),
        )
    pooled_smaller = [c for c in candidates if 0 < c.size < baseline.orig_size]
    if pooled_smaller:
        best_fallback = min(pooled_smaller, key=lambda c: c.size)
        best_fallback_val = _validation_from_snapshot(best_fallback.validation_summary)

    def make(dpi: int, quality: int) -> Optional[Candidate]:
        nonlocal generation_time, fresh_generation_count
        key = (int(dpi), int(quality))
        if key in seen:
            return None
        # Cached measurements inform the bracket but never consume the limited
        # number of fresh encodes needed to refine it. The old total-list cap
        # made a cache-heavy request stop before its first useful correction.
        if fresh_generation_count >= MAX_TARGET_CANDIDATES:
            return None
        if time.monotonic() > search_deadline:
            return None
        seen.add(key)
        path = os.path.join(cand_dir, f"d{int(dpi):03d}_q{int(quality):02d}.pdf")
        started = time.perf_counter()
        cand = _run_candidate(
            input_path, dpi, quality, path, source_hash=source_hash,
            allow_grayscale=allow_grayscale, allow_extreme=allow_extreme,
        )
        generation_time += time.perf_counter() - started
        candidates.append(cand)
        fresh_generation_count += 1
        return cand

    def validate(cand: Candidate) -> tuple:
        nonlocal validation_count, validation_time
        key = (cand.dpi, cand.quality)
        cached = cand.validation_summary or {}
        if key in validated:
            return bool(cached.get("valid")), _validation_from_snapshot(cached)
        if "valid" in cached:
            validated.add(key)
            return bool(cached.get("valid")), _validation_from_snapshot(cached)
        if validation_count >= total_validation_limit:
            return False, _validation_from_snapshot(None)
        if time.monotonic() > validation_deadline:
            return False, _validation_from_snapshot(None)
        started = time.perf_counter()
        result = _validate_candidate(
            baseline, cand.path, validation_deadline, allow_grayscale=allow_grayscale,
            allow_extreme=allow_extreme,
        )
        validation_time += time.perf_counter() - started
        validation_count += 1
        validated.add(key)
        cand.validation_summary = _validation_snapshot(result)
        if cand.pool_key:
            _store_pool_candidate(cand.pool_key, cand.path, {
                "dpi": cand.dpi,
                "quality": cand.quality,
                "size": cand.size,
                "validation": cand.validation_summary,
            "cache_hit": cand.elapsed_s == 0.0,
                "source_hash": source_hash,
                "allow_grayscale": bool(allow_grayscale),
                "allow_extreme": bool(allow_extreme),
            })
        logger.info(
            "mupdf validation dpi=%s quality=%s size=%s valid=%s reasons=%s",
            cand.dpi, cand.quality, cand.size, result.valid, result.reasons[:4],
        )
        return result.valid, result

    def usable(cand: Optional[Candidate]) -> bool:
        return bool(
            cand is not None
            and cand.error is None
            and 0 < cand.size < baseline.orig_size
        )

    def bracketed_quality(dpi: int, quality: int, size: int) -> Optional[int]:
        """Interpolate JPEG quality inside an observed same-DPI size bracket."""
        under = [c for c in candidates if usable(c) and c.dpi == dpi and c.size <= target_bytes]
        over = [c for c in candidates if usable(c) and c.dpi == dpi and c.size > target_bytes]
        if not under or not over:
            return None
        low = max(under, key=lambda c: c.size)
        high = min(over, key=lambda c: c.size)
        if high.quality == low.quality or high.size == low.size:
            return None
        estimate = int(round(
            low.quality + (target_bytes - low.size) * (high.quality - low.quality)
            / (high.size - low.size)
        ))
        estimate = max(min(low.quality, high.quality) + 1,
                       min(max(low.quality, high.quality) - 1, estimate))
        if (dpi, estimate) in seen:
            return None
        return estimate

    fixed_bytes = int(feasibility.get("fixed_image_bytes", 0) or 0) + int(
        feasibility.get("non_image_bytes", 0) or 0
    )
    previous_size = None
    if refinement_seed is not None:
        dpi, quality = refinement_seed
        reachable = True
        # A below-window cached candidate needs at least an over/under bracket
        # and a fixed-DPI quality correction. One pass could only make the
        # initial over-target probe and then returned the stale smaller file.
        search_steps = MAX_TARGET_CANDIDATES + 1
    else:
        dpi, quality, reachable = _predict_start(feasibility, target_bytes)
        search_steps = MAX_TARGET_CANDIDATES

    for step in range(search_steps):
        cand = make(dpi, quality)
        if cand is None:
            break
        if not usable(cand):
            dpi, quality = _next_stronger(
                dpi, quality, target_bytes, target_bytes + 1, fixed_bytes
            )
            continue

        # A rewrite that is effectively the original crossed no image
        # threshold. It is evidence for the next DPI step, not an effective
        # target refinement, so retain room for the resulting bracket.
        if cand.size >= baseline.orig_size * 0.995:
            fresh_generation_count = max(0, fresh_generation_count - 1)

        if cand.size <= target_bytes:
            valid, snapshot = validate(cand)
            if valid:
                if best_target is None or cand.size > best_target.size:
                    best_target, best_target_val = cand, snapshot
                if best_fallback is None or cand.size < best_fallback.size:
                    best_fallback, best_fallback_val = cand, snapshot
                if cand.size >= target_lower:
                    # Keep one bounded stronger probe when capacity remains:
                    # this selects the highest-quality validated member of
                    # the fixed window rather than merely the first one.
                    dpi, quality = _next_weaker(
                        dpi, quality, target_bytes, cand.size, fixed_bytes
                    )
                    continue
                # Inside the target but below the preferred window: one
                # refinement raises quality while staying under the ceiling.
                dpi, quality = _next_weaker(
                    dpi, quality, target_bytes, cand.size, fixed_bytes
                )
                continue
            # Size is acceptable but quality is not.  Look for a valid
            # fallback at a higher quality; a stronger setting would be worse.
            dpi, quality = _next_weaker(
                dpi, quality, target_bytes, cand.size, fixed_bytes
            )
            continue

        # Candidate is still too large.
        if not reachable:
            valid, snapshot = validate(cand)
            if valid:
                best_fallback, best_fallback_val = cand, snapshot
                # We started from the strongest setting and are walking up,
                # so this is the smallest valid result.
                break
            # The candidate was too aggressive to pass validation.  Step back
            # toward a larger, safer candidate rather than shrinking further.
            # The first infeasible prediction is deliberately aggressive.  A
            # small, deterministic recovery preserves more compression than a
            # broad jump while usually restoring saturation on colour scans.
            dpi = min(200, dpi + 6)
            quality = min(95, quality + 5)
            continue

        # A quality-only move that changes less than 0.5% means the effective
        # DPI threshold left the source streams untouched. Move DPI below the
        # measured source resolution instead of repeating another no-op JPEG
        # quality rewrite.
        if previous_size is not None and cand.size >= previous_size * 0.995:
            # A near-source DPI can leave every image stream untouched. Make a
            # meaningful threshold crossing, then continue quality refinement
            # at that DPI; do not spend a full rewrite on tiny DPI nudges.
            dpi = max(36, int(dpi * 0.90))
            logger.info("mupdf stalled quality rewrite; crossing dpi threshold to %s", dpi)
            previous_size = cand.size
            continue
        previous_size = cand.size
        interpolated_quality = bracketed_quality(dpi, quality, cand.size)
        if interpolated_quality is not None:
            quality = interpolated_quality
            logger.info(
                "mupdf same-dpi interpolation dpi=%s quality=%s",
                dpi, quality,
            )
            continue
        dpi, quality = _next_stronger(
            dpi, quality, target_bytes, cand.size, fixed_bytes
        )

    # If no valid candidate was found yet, validate the remaining usable
    # candidates from smallest to largest so a best-effort result can be
    # returned instead of the original.
    if best_target is None and best_fallback is None and candidates:
        for fallback in sorted(
            (c for c in candidates if usable(c)), key=lambda c: c.size
        ):
            if (fallback.dpi, fallback.quality) in validated:
                continue
            valid, snapshot = validate(fallback)
            if valid:
                best_fallback, best_fallback_val = fallback, snapshot
                break

    if best_target is not None:
        return (best_target, best_target_val, True, candidates,
                validation_count, validation_time, generation_time)
    if best_fallback is not None:
        return (best_fallback, best_fallback_val, False, candidates,
                validation_count, validation_time, generation_time)
    return (None, None, False, candidates,
            validation_count, validation_time, generation_time)


# ---------------------------------------------------------------------------
# Result helpers
# ---------------------------------------------------------------------------

def _ensure_logging():
    if not logging.getLogger().handlers:
        logging.basicConfig(
            level=logging.INFO,
            format="%(asctime)s %(levelname)s %(name)s %(message)s",
            stream=sys.stderr,
        )


def _safe_page_count(path: str) -> int:
    try:
        doc = pymupdf.open(path)
        try:
            return int(doc.page_count)
        finally:
            doc.close()
    except Exception:
        return 0


def _verify_output(path: str) -> bool:
    try:
        doc = pymupdf.open(path)
        try:
            return bool(doc.is_pdf and not doc.is_repaired and not doc.needs_pass and doc.page_count > 0)
        finally:
            doc.close()
    except Exception:
        return False


def _content_type(baseline: Optional[Baseline]) -> str:
    if baseline is None:
        return "unknown"
    if baseline.image_count == 0:
        return "text-only" if baseline.has_text else "empty"
    if baseline.image_count > baseline.page_count * 2:
        return "image-heavy"
    return "mixed"


def _feasibility(baseline: Optional[Baseline]) -> dict:
    """Estimate the safe size floor from image and non-image content.

    These are advisory estimates only.  They are used to pick a starting
    candidate and to show the UI how hard a requested reduction is; they never
    decide success.  A target is only declared reached after full validation.
    """
    if baseline is None:
        return {}
    stats = baseline.image_stats or {}
    orig = max(baseline.orig_size, 1)
    image_bytes = int(stats.get("image_bytes", 0) or 0)
    fixed = int(stats.get("fixed_image_bytes", 0) or 0)
    rewriteable = int(stats.get("rewriteable_image_bytes", 0) or 0)
    non_image = max(0, orig - image_bytes)
    min_image = int(stats.get("estimated_min_image_bytes", 0) or 0)
    com_image = int(stats.get("estimated_comfortable_image_bytes", 0) or 0)

    if rewriteable <= 0:
        # No rewriteable images: MuPDF can only drop unused objects and
        # re-deflate.  Text/vector PDFs typically see little or no reduction.
        safe_min = int(min(orig, max(orig * 0.88, orig - 20 * KB)))
        comfortable = int(min(orig, max(orig * 0.97, orig - 5 * KB)))
        confidence = "medium"
    else:
        safe_min = int(min(orig, non_image + fixed + min_image + 2048))
        comfortable = int(min(orig, non_image + fixed + com_image + 4096))
        fixed_fraction = fixed / max(image_bytes, 1)
        if fixed_fraction < 0.2:
            confidence = "high"
        elif fixed_fraction < 0.6:
            confidence = "medium"
        else:
            confidence = "low"

    safe_min = max(1024, min(safe_min, orig))
    comfortable = max(safe_min, min(comfortable, orig))
    return {
        "original_size_bytes": orig,
        "non_image_bytes": non_image,
        "image_bytes": image_bytes,
        "fixed_image_bytes": fixed,
        "rewriteable_image_bytes": rewriteable,
        "estimated_safe_minimum_bytes": safe_min,
        "comfortable_size_bytes": comfortable,
        "confidence": confidence,
        "image_effective_dpi_median": round(float(stats.get("effective_dpi_median", 0) or 0), 1),
        "image_effective_dpi_max": round(float(stats.get("effective_dpi_max", 0) or 0), 1),
        "image_encodings": stats.get("encodings", {}),
        "masked_images": int(stats.get("masked_images", 0) or 0),
        "text_present": bool(stats.get("text_present")),
        "font_count": int(stats.get("font_count", 0) or 0),
        "already_compressed": bool(
            image_bytes / orig > 0.8
            and float(stats.get("effective_dpi_max", 0) or 0) <= 150
        ),
        "feasibility_version": FEASIBILITY_VERSION,
    }


def _analysis(baseline: Optional[Baseline], signed: bool,
              page_count: int) -> dict:
    feasibility = _feasibility(baseline)
    return {
        "page_count": baseline.page_count if baseline is not None else page_count,
        "image_count": baseline.image_count if baseline is not None else None,
        "content_type": _content_type(baseline),
        "is_signed": bool(signed),
        "render_dpi": baseline.render_dpi if baseline is not None else None,
        "engine": "mupdf",
        "original_size_bytes": baseline.orig_size if baseline is not None else None,
        "feasibility": feasibility,
        "estimated_safe_minimum_bytes": feasibility.get("estimated_safe_minimum_bytes"),
        "comfortable_size_bytes": feasibility.get("comfortable_size_bytes"),
        "feasibility_confidence": feasibility.get("confidence"),
    }


def _candidates_tried(candidates: list) -> list:
    out = []
    for cand in candidates:
        out.append({
            "strategy": (
                "raster_jpeg_byte_budget" if cand.page_qualities is not None
                else "lossless" if cand.dpi == 0
                else "ccitt_group4" if cand.quality == 0
                else "rewrite_images"
            ),
            "success": cand.error is None and cand.size > 0,
            "size": cand.size,
            "dpi": cand.dpi,
            "quality": cand.quality,
            "rewrite_ms": int(cand.rewrite_s * 1000),
            "assembly_ms": int(cand.assembly_s * 1000),
            "cache_hit": cand.elapsed_s == 0.0,
            "error": cand.error,
            "validation": cand.validation_summary,
            **({"page_qualities": cand.page_qualities} if cand.page_qualities else {}),
        })
    return out


def _make_result(*, input_path, output_path, mode, level, target_kb,
                 target_size_bytes, original_size, status, method, warning,
                 attempts, page_count, candidates_tried, validation,
                 analysis, start_time, engine="mupdf", error_code=None,
                 timings=None,
                 error_message=None):
    final_size = os.path.getsize(output_path) if os.path.exists(output_path) else 0
    bytes_saved = original_size - final_size
    reduction = (
        round((bytes_saved / original_size) * 100, 2)
        if original_size > 0 else 0.0
    )
    if mode == "target":
        target_achieved = bool(
            target_size_bytes is not None
            and final_size > 0
            and final_size <= target_size_bytes
        )
    else:
        target_achieved = bool(final_size > 0 and final_size <= original_size)

    target_status = None
    if mode == "target":
        if target_achieved:
            lower, _ = _target_window(target_size_bytes or 0, target_kb)
            target_status = "reached" if final_size >= lower else "reached_below_window"
        else:
            target_status = "not_reached"

    return {
        "success": error_code is None,
        "status": status,
        "engine": engine,
        "output_path": output_path,
        "method": method,
        "mode": mode,
        "level": level,
        "target_kb": target_kb,
        "original_size": original_size,
        "compressed_size": final_size,
        "bytes_saved": bytes_saved,
        "reduction_percent": reduction,
        "smaller": final_size < original_size,
        "target_achieved": target_achieved,
        "target_status": target_status,
        "target_size_bytes": target_size_bytes,
        "warning": warning,
        "code": error_code,
        "error": error_message,
        "attempts": attempts,
        "gs_executions": 0,
        "processing_time_ms": int((time.time() - start_time) * 1000),
        "page_count": page_count,
        "quality_warning": warning if mode == "target" else None,
        "validation": validation or {"valid": False, "reasons": []},
        "candidates_tried": candidates_tried or [],
        "analysis": analysis or {},
        "tier_used": (analysis or {}).get("tier_used", "native"),
        "selectable_text_preserved": bool((analysis or {}).get("selectable_text_preserved", True)),
        "timings_ms": timings or {},
    }


def _error_result(input_path, output_path, mode, level, target_kb,
                  target_size_bytes, original_size, start_time, code,
                  message, page_count=0):
    return {
        "success": False,
        "status": "ERROR",
        "engine": "mupdf",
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
        "warning": message,
        "code": code,
        "error": message,
        "attempts": 0,
        "gs_executions": 0,
        "processing_time_ms": int((time.time() - start_time) * 1000),
        "page_count": page_count,
        "quality_warning": None,
        "validation": {"valid": False, "reasons": [message]},
        "candidates_tried": [],
        "analysis": {"engine": "mupdf"},
    }


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def compress_pdf_mupdf(input_path, output_path, mode="quality", level="medium",
                       target_kb=None, allow_grayscale=False,
                       allow_extreme=False, target_priority=False):
    """Compress a PDF with PyMuPDF rewrite_images().

    Always writes a valid PDF to output_path: either a validated compressed
    candidate or the untouched original.  Never returns an invalid or enlarged
    file.
    """
    _ensure_logging()
    start = time.time()
    started_monotonic = time.monotonic()
    timings = {"python_initialization": max(0, int((started_monotonic - PROCESS_STARTED) * 1000))}
    deadline = started_monotonic + MAX_WALL_CLOCK_S
    search_deadline = None

    if mode not in ("quality", "target"):
        mode = "quality"
    if level not in QUALITY_PRESETS:
        level = "medium"
    target_priority = bool(mode == "target" and target_priority)

    target_size_bytes = None
    if target_kb is not None:
        try:
            target_size_bytes = int(round(float(target_kb) * KB))
        except (TypeError, ValueError):
            target_size_bytes = None

    if not os.path.exists(input_path):
        return _error_result(
            input_path, output_path, mode, level, target_kb, target_size_bytes,
            0, start, "INPUT_NOT_FOUND", f"Input file not found: {input_path}",
        )

    original_size = os.path.getsize(input_path)
    if original_size <= 0:
        return _error_result(
            input_path, output_path, mode, level, target_kb, target_size_bytes,
            original_size, start, "CORRUPTED_FILE", "Input file is empty.",
        )

    extra_notes = []
    if allow_grayscale:
        extra_notes.append(
            "Grayscale conversion was requested."
        )
    if allow_extreme and not target_priority:
        extra_notes.append(
            "Extreme mode rasterized pages after explicit consent; searchable text, links, forms and annotations may be removed."
        )
    extra_note = (" " + " ".join(extra_notes)) if extra_notes else ""

    logger.info(
        "mupdf engine start input=%s mode=%s level=%s target_kb=%s original=%s",
        input_path, mode, level, target_kb, original_size,
    )

    try:
        signed = _is_signed_pdf(input_path)
    except Exception:
        signed = False

    if signed:
        shutil.copyfile(input_path, output_path)
        warning = (
            "Signed PDF detected; returned unchanged to preserve the digital signature."
            + extra_note
        )
        result = _make_result(
            input_path=input_path, output_path=output_path, mode=mode, level=level,
            target_kb=target_kb, target_size_bytes=target_size_bytes,
            original_size=original_size, status="SIGNED_PRESERVED",
            method="original (signed PDF preserved)", warning=warning,
            attempts=0, page_count=_safe_page_count(input_path),
            candidates_tried=[],
            validation={"valid": True, "note": "signed PDF preserved unchanged"},
            analysis=_analysis(None, True, _safe_page_count(input_path)),
            start_time=start,
        )
        logger.info(
            "mupdf engine result status=%s output=%s processing_ms=%s validation=%s",
            result["status"], result["compressed_size"],
            result["processing_time_ms"], result["validation"].get("valid"),
        )
        return result


    page_count = 0
    probe_started = time.perf_counter()
    try:
        probe = pymupdf.open(input_path)
        try:
            if probe.needs_pass:
                return _error_result(
                    input_path, output_path, mode, level, target_kb,
                    target_size_bytes, original_size, start,
                    "PASSWORD_PROTECTED", "PDF is password protected.",
                )
            if not probe.is_pdf or probe.is_repaired or probe.page_count <= 0:
                return _error_result(
                    input_path, output_path, mode, level, target_kb,
                    target_size_bytes, original_size, start,
                    "CORRUPTED_FILE", "Input is not a valid PDF with pages.",
                )
            page_count = int(probe.page_count)
        finally:
            probe.close()
    except Exception as exc:
        return _error_result(
            input_path, output_path, mode, level, target_kb, target_size_bytes,
            original_size, start, "CORRUPTED_FILE",
            f"Could not open PDF: {type(exc).__name__}: {exc}",
        )
    timings["input_probe"] = int((time.perf_counter() - probe_started) * 1000)

    # A compatible cache entry is already structurally and visually validated.
    # We still cheaply reopen it before returning it, so a stale or damaged
    # cache file cannot be served.
    cache_started = time.perf_counter()
    hash_started = time.perf_counter()
    source_hash = _sha256_file(input_path)
    timings["source_hash"] = int((time.perf_counter() - hash_started) * 1000)
    cache_key = _cache_key(
        source_hash, mode, level, target_size_bytes, allow_grayscale, allow_extreme,
        target_priority,
    )
    cached = _restore_cached(cache_key, output_path)
    timings["cache_lookup"] = int((time.perf_counter() - cache_started) * 1000)
    if cached is not None:
        cached_size = os.path.getsize(output_path)
        cached_lower, _ = _target_window(target_size_bytes or 0, target_kb)
        if mode == "target" and cached_size < cached_lower:
            # A correct but substantially undersized exact-target cache entry
            # is a safe fallback, not the final quality choice. Continue into
            # the shared candidate pool for one bounded refinement.
            cached = None
        else:
            # Report this request's work, not the cold request that populated the
            # cache.  The cached metadata is retained only as validation evidence.
            cached_timings = {**timings, "cache_hit": True}
            result = _make_result(
                input_path=input_path, output_path=output_path, mode=mode, level=level,
                target_kb=target_kb, target_size_bytes=target_size_bytes,
                original_size=original_size, status=cached.get("status", "TARGET_MET"),
                method=cached.get("method", "pymupdf validated cache"), warning=cached.get("warning"),
                attempts=0, page_count=page_count, candidates_tried=[],
                validation=cached.get("validation", {"valid": True, "note": "validated cache"}),
                analysis=cached.get("analysis", {}), start_time=start, timings=cached_timings,
            )
            return result

    # Target mode: already small enough -> return unchanged, highest quality.
    if mode == "target" and target_size_bytes is not None and original_size <= target_size_bytes:
        shutil.copyfile(input_path, output_path)
        warning = (
            "Your PDF already meets the selected target size; returned unchanged."
            + extra_note
        )
        result = _make_result(
            input_path=input_path, output_path=output_path, mode=mode, level=level,
            target_kb=target_kb, target_size_bytes=target_size_bytes,
            original_size=original_size, status="ALREADY_WITHIN_TARGET",
            method="none", warning=warning, attempts=0, page_count=page_count,
            candidates_tried=[],
            validation={"valid": True, "note": "original already within target"},
            analysis=_analysis(None, False, page_count), start_time=start,
        )
        logger.info(
            "mupdf engine result status=%s output=%s processing_ms=%s validation=%s",
            result["status"], result["compressed_size"],
            result["processing_time_ms"], result["validation"].get("valid"),
        )
        return result

    baseline = None
    analysis_started = time.perf_counter()
    try:
        baseline = Baseline(input_path, deadline)
    except TimeoutError:
        baseline = None
    except Exception as exc:
        logger.warning("mupdf baseline failed: %s", exc)
        baseline = None
    timings["analysis"] = int((time.perf_counter() - analysis_started) * 1000)

    if baseline is None:
        shutil.copyfile(input_path, output_path)
        warning = (
            "Could not build a validation baseline; original returned unchanged."
            + extra_note
        )
        result = _make_result(
            input_path=input_path, output_path=output_path, mode=mode, level=level,
            target_kb=target_kb, target_size_bytes=target_size_bytes,
            original_size=original_size, status="NO_REDUCTION",
            method="original (validation unavailable)", warning=warning,
            attempts=0, page_count=page_count, candidates_tried=[],
            validation={"valid": True, "note": "original returned unchanged"},
            analysis=_analysis(None, False, page_count), start_time=start,
        )
        logger.info(
            "mupdf engine result status=%s output=%s processing_ms=%s validation=%s",
            result["status"], result["compressed_size"],
            result["processing_time_ms"], result["validation"].get("valid"),
        )
        return result

    # Candidate search gets its own budget after the baseline exists, and always
    # leaves room to validate the result it produces.
    now = time.monotonic()
    search_deadline = min(now + MAX_SEARCH_S, deadline - MIN_VALIDATION_S)

    work_dir = tempfile.mkdtemp(prefix="zd_mupdf_")
    chosen = None
    validation = None
    candidates = []
    target_met = False
    fallback_warning = None

    try:
        candidate_dir = os.path.join(work_dir, "candidates")
        os.makedirs(candidate_dir, exist_ok=True)

        if mode == "quality":
            preset = QUALITY_PRESETS[level]
            path = os.path.join(
                candidate_dir,
                f"d{preset['dpi']:03d}_q{preset['quality']:02d}.pdf",
            )
            if level == "low":
                started = time.perf_counter()
                try:
                    with pymupdf.open(input_path) as doc:
                        doc.save(path, garbage=4, deflate=True, use_objstms=1)
                    cand = Candidate(0, 0, path, os.path.getsize(path), time.perf_counter() - started)
                except Exception as exc:
                    cand = Candidate(0, 0, path, 0, time.perf_counter() - started, error=str(exc))
            else:
                cand = _run_candidate(
                    input_path, preset["dpi"], preset["quality"], path,
                    source_hash=source_hash,
                )
            candidates = [cand]
            timings["candidate_generation"] = int(cand.elapsed_s * 1000)
            timings["image_rewrite"] = int(cand.rewrite_s * 1000)
            timings["pdf_assembly"] = int(cand.assembly_s * 1000)

            if cand.error:
                fallback_warning = f"Compression preset failed: {cand.error}"
            elif cand.size <= 0 or cand.size >= original_size:
                fallback_warning = "Compression preset did not reduce the file size."
            elif time.monotonic() > deadline:
                fallback_warning = "Time budget exceeded during validation."
            else:
                cached = cand.validation_summary or {}
                if "valid" in cached:
                    validation = _validation_from_snapshot(cached)
                else:
                    validation_started = time.perf_counter()
                    validation = _validate_candidate(baseline, cand.path, deadline)
                    timings["validation"] = int((time.perf_counter() - validation_started) * 1000)
                cand.validation_summary = _validation_snapshot(validation)
                if cand.pool_key:
                    _store_pool_candidate(cand.pool_key, cand.path, {
                        "dpi": cand.dpi, "quality": cand.quality,
                        "size": cand.size, "validation": cand.validation_summary,
                        "source_hash": source_hash,
                        "allow_grayscale": bool(allow_grayscale),
                        "allow_extreme": bool(allow_extreme),
                    })
                if validation.valid:
                    chosen = cand
                    target_met = True
                else:
                    fallback_warning = (
                        "Compression preset failed validation: "
                        + "; ".join(validation.reasons[:4])
                    )
        else:
            feasibility = _analysis(baseline, False, baseline.page_count).get(
                "feasibility", {}
            )
            target_lower, _ = _target_window(
                target_size_bytes or 0, target_kb
            )
            search_started = time.perf_counter()
            generation_time = validation_time = 0.0
            if target_priority and allow_extreme and target_size_bytes:
                chosen, validation = _target_priority_raster(
                    baseline, target_size_bytes, target_lower, candidate_dir,
                    deadline, search_deadline, allow_grayscale, candidates,
                )
                target_met = chosen is not None and chosen.size <= target_size_bytes
                validation_time = sum(
                    sum((c.validation_summary or {}).get("timings_ms", {}).values())
                    for c in candidates
                ) / 1000
                generation_time = max(0.0, time.perf_counter() - search_started - validation_time)
            if chosen is None:
                (chosen, validation, target_met, native_candidates, validation_count,
                 validation_time, generation_time) = _search_and_validate(
                    baseline, input_path, source_hash, target_size_bytes or 0,
                    target_lower, candidate_dir, search_deadline, deadline,
                    allow_grayscale, False, feasibility,
                )
                candidates.extend(native_candidates)
            # Content-aware raster branches are deliberately *after* the
            # native search. They require the existing explicit extreme-mode
            # consent plus a deployment feature flag, and never affect normal
            # Low/Recommended/High or unconsented target requests.
            if (not target_priority and (chosen is None or not target_met)
                    and _content_aware_enabled(allow_extreme)):
                for ccitt_dpi in (120, 150, 200):
                    if time.monotonic() > search_deadline:
                        break
                    ccitt_path = os.path.join(candidate_dir, f"ccitt_d{ccitt_dpi:03d}.pdf")
                    ccitt = _run_ccitt_candidate(input_path, baseline, ccitt_dpi, ccitt_path)
                    candidates.append(ccitt)
                    if ccitt.error or not (0 < ccitt.size < original_size and ccitt.size <= (target_size_bytes or 0)):
                        continue
                    ccitt_validation = _validate_candidate(
                        baseline, ccitt.path, deadline, allow_grayscale=True,
                        allow_extreme=True,
                    )
                    if not ccitt_validation.valid:
                        ccitt.validation_summary = _validation_snapshot(ccitt_validation)
                        continue
                    ccitt.validation_summary = _validation_snapshot(ccitt_validation)
                    if chosen is None or not target_met or ccitt.size > chosen.size:
                        chosen, validation, target_met = ccitt, ccitt_validation, True
                # JPEG rasterization remains the final, explicitly consented
                # fallback and reuses the existing MuPDF safety path.
                if chosen is None or not target_met:
                    dpi, quality, _ = _predict_start(feasibility, target_size_bytes or 0)
                    jpeg_path = os.path.join(candidate_dir, "content_aware_jpeg.pdf")
                    jpeg = _run_extreme_candidate(input_path, max(72, dpi), max(28, quality), jpeg_path)
                    candidates.append(jpeg)
                    if jpeg.error is None and 0 < jpeg.size < original_size and jpeg.size <= (target_size_bytes or 0):
                        jpeg_validation = _validate_candidate(baseline, jpeg.path, deadline, allow_extreme=True)
                        jpeg.validation_summary = _validation_snapshot(jpeg_validation)
                        if jpeg_validation.valid and (chosen is None or not target_met or jpeg.size > chosen.size):
                            chosen, validation, target_met = jpeg, jpeg_validation, True
            search_wall = time.perf_counter() - search_started
            timings["candidate_generation"] = int(generation_time * 1000)
            timings["validation"] = int(validation_time * 1000)
            timings["search_wall"] = int(search_wall * 1000)
            timings["image_rewrite"] = int(sum(c.rewrite_s for c in candidates) * 1000)
            timings["pdf_assembly"] = int(sum(c.assembly_s for c in candidates) * 1000)
            if chosen is None and validation is not None and not validation.valid:
                fallback_warning = (
                    "No candidate passed visual validation: "
                    + "; ".join(validation.reasons[:4])
                )

        if chosen is not None:
            shutil.copyfile(chosen.path, output_path)
        else:
            shutil.copyfile(input_path, output_path)
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)

    # Final safety net: never ship an invalid or enlarged PDF.
    if chosen is not None:
        final_size = os.path.getsize(output_path) if os.path.exists(output_path) else 0
        if not _verify_output(output_path) or final_size <= 0 or final_size >= original_size:
            shutil.copyfile(input_path, output_path)
            fallback_warning = (
                "Validated candidate failed final verification; original returned unchanged."
            )
            chosen = None
            target_met = False

    if chosen is not None:
        if mode == "quality" or target_met:
            status = "TARGET_MET"
        else:
            status = "BEST_EFFORT"
        if chosen.dpi == 0:
            method = "MuPDF lossless structural optimization"
        elif chosen.quality == 0:
            method = f"content-aware CCITT Group 4 (DPI={chosen.dpi})"
        elif os.path.basename(chosen.path) == "content_aware_jpeg.pdf":
            method = f"content-aware raster JPEG (DPI={chosen.dpi}, Q={chosen.quality})"
        else:
            method = f"pymupdf rewrite_images (DPI={chosen.dpi}, Q={chosen.quality})"
        final_candidate_size = os.path.getsize(output_path)
        target_lower, _ = _target_window(target_size_bytes or 0, target_kb)
        if target_met and (mode != "target" or final_candidate_size >= target_lower):
            warning = None
        elif target_met:
            warning = (
                f"Target ceiling met, but the fixed 20 KB tolerance window was not reached "
                f"({final_candidate_size:,} B; window {target_lower:,}–{target_size_bytes:,} B)."
            )
        else:
            warning = (
                f"Target {target_kb} KB not reached; smallest valid result returned "
                f"({os.path.getsize(output_path):,} B)."
            )
        if extra_note:
            warning = (warning or "") + extra_note
        validation_payload = {
            "valid": True,
            "reasons": validation.reasons if validation is not None else [],
            "structural": validation.structural if validation is not None else {},
            "summary": validation.summary if validation is not None else {},
        }
    else:
        status = "NO_REDUCTION"
        method = "original (no valid reduction)"
        warning = (
            fallback_warning
            or "No valid compression candidate was found; original returned unchanged."
        ) + extra_note
        rejected = None
        if validation is not None:
            rejected = _validation_snapshot(validation)
        validation_payload = {
            "valid": True,
            "note": "original returned unchanged",
            "rejected_candidate": rejected,
        }

    analysis_payload = _analysis(baseline, False, page_count)
    held_validation = [
        c for c in candidates
        if c.error is None and c.size > 0
        and (c.validation_summary or {}).get("valid") is True
    ]
    measured = [c.size for c in held_validation]
    if not measured and chosen is not None:
        measured = [chosen.size]
    feasibility = analysis_payload.get("feasibility") or {}
    if measured:
        feasibility["measured_min_bytes"] = min(measured)
        feasibility["measured_max_bytes"] = max(measured)
        feasibility["measured_count"] = len(measured)
        analysis_payload["estimated_safe_minimum_bytes"] = min(measured)
        analysis_payload["comfortable_size_bytes"] = max(measured)
        analysis_payload["feasibility_confidence"] = (
            "measured" if chosen is not None else "limited"
        )
        feasibility["confidence"] = analysis_payload["feasibility_confidence"]
    analysis_payload["feasibility"] = feasibility
    analysis_payload["timings_ms"] = timings
    raster_jpeg_selected = bool(chosen is not None and os.path.basename(chosen.path) == "content_aware_jpeg.pdf")
    analysis_payload["tier_used"] = (
        "lossless" if chosen is not None and chosen.dpi == 0 else
        "ccitt" if chosen is not None and chosen.quality == 0 else
        "raster-jpeg" if raster_jpeg_selected else
        "native" if chosen is not None else "original"
    )
    analysis_payload["selectable_text_preserved"] = not (
        chosen is not None and ((chosen.quality == 0 and chosen.dpi != 0) or raster_jpeg_selected)
    )
    if target_priority:
        analysis_payload["target_priority"] = True
        analysis_payload["rasterization_authorized"] = bool(allow_extreme)
        if raster_jpeg_selected or (chosen is not None and chosen.quality == 0):
            raster_note = "Rasterized with consent. Fine detail and selectable text may be lost."
            warning = f"{warning} {raster_note}" if warning else raster_note
    timings["total"] = int((time.time() - start) * 1000)

    result = _make_result(
        input_path=input_path, output_path=output_path, mode=mode, level=level,
        target_kb=target_kb, target_size_bytes=target_size_bytes,
        original_size=original_size, status=status, method=method,
        warning=warning, attempts=len(candidates), page_count=baseline.page_count,
        candidates_tried=_candidates_tried(candidates),
        validation=validation_payload,
        analysis=analysis_payload,
        start_time=start, timings=timings,
    )
    if chosen is not None and result["validation"].get("valid"):
        _store_cached(cache_key, output_path, {
            "status": result["status"], "method": result["method"],
            "warning": result["warning"], "validation": result["validation"],
            "analysis": result["analysis"], "timings_ms": result["timings_ms"],
        })
    logger.info(
        "mupdf engine result status=%s method=%s output=%s original=%s "
        "processing_ms=%s validation=%s",
        result["status"], result["method"], result["compressed_size"],
        result["original_size"], result["processing_time_ms"],
        result["validation"].get("valid"),
    )
    return result


# ---------------------------------------------------------------------------
# CLI (useful for direct engine testing; the dispatcher calls the function)
# ---------------------------------------------------------------------------

def main(argv=None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if len(argv) == 1 and argv[0] == "--check":
        print(json.dumps({
            "success": True,
            "engine": "mupdf",
            "pymupdf_version": getattr(pymupdf, "__version__", "unknown"),
            "numpy_version": getattr(np, "__version__", "unknown"),
        }))
        return 0

    if len(argv) < 4 or len(argv) > 8:
        print(json.dumps({
            "success": False,
            "error": (
                "Usage: pdf_compressor_mupdf.py <input.pdf> <output.pdf> "
                "<mode> <level> [target_kb] [allow_grayscale] [allow_extreme] [target_priority]"
            ),
        }))
        return 1

    input_path, output_path, mode, level = argv[:4]
    target_kb = argv[4] if len(argv) >= 5 and argv[4] else None
    allow_grayscale = (
        argv[5].lower() in ("1", "true", "yes") if len(argv) >= 6 else False
    )
    allow_extreme = (
        argv[6].lower() in ("1", "true", "yes") if len(argv) >= 7 else False
    )

    result = compress_pdf_mupdf(
        input_path, output_path, mode=mode, level=level,
        target_kb=target_kb, allow_grayscale=allow_grayscale,
        allow_extreme=allow_extreme,
        target_priority=len(argv) >= 8 and argv[7].lower() in ("1", "true", "yes"),
    )
    print(json.dumps(result, default=str))
    return 0 if result.get("success") else 1


if __name__ == "__main__":
    raise SystemExit(main())



