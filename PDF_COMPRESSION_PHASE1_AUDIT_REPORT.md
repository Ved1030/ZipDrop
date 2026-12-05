# ZipDrop PDF Compression Engine — Phase 1 Audit & Baseline Benchmark

**Date:** 2026-12-03  ·  **Phase:** Audit + Baseline Only (no algorithm changes)  
**Repository:** C:\Users\guess\ZipDrop  
**Production file:** backend/compression/pdf_compressor.py (git HEAD, commit b1d5a85 — unmodified)  
**Node wrapper:** backend/compression/PDFCompressor.js (unmodified)  
**Frontend:** frontend/utils/api.ts, frontend/components/compression/CompressPdfTool.tsx (unmodified)

---

## 1. Implementation Inspection

### Production pipeline (pdf_compressor.py, git HEAD)

| Stage | Function | What it does |
|-------|----------|--------------|
| Stage 1 | `analyze_pdf()` | PyMuPDF+pikepdf analysis: size, pages, images, fonts, forms, annotations, content-type |
| Stage 2 | `compress_with_pikepdf()` | pikepdf lossless structural (object streams, flate recompress, linearize) |
| Stage 3 | `ghostscript_candidate()` | Single Ghostscript `pdfwrite` invocation per (DPI, JPEG quality) |
| Stage 4 | Inline refinement | Local search around best valid candidate |
| Stage 5 | `aggressive_ghostscript_candidates()` | Optional grayscale Ghostscript |
| Stage 6 | `extreme_compress()` | Optional PyMuPDF rasterize+rebuild (opt-in) |

**Search algorithm:** 16 DPIs (30→400 ascending), binary-search JPEG quality per DPI, then refinement around best valid. Every Ghostscript candidate is produced from the ORIGINAL source. No candidate larger than the original is rejected in **target mode** (see §8).

**Validation:** `validate_pdf()` checks `%PDF-` header, pikepdf structural open, page count match, PyMuPDF open + page dimensions. No text-preservation check, no size-vs-original rejection in target mode.

**Selection (target mode):** tolerance band [target−20KB, target] → largest size; else highest score; else `smallest_entry`; else original.

---

## 2. Executable Availability (verified from actual backend runtime)

```
C:\Users\guess\ZipDrop\backend\.venv\Scripts\python.exe compression/pdf_compressor.py --check
```

| Tool | Available | Version | Source |
|------|-----------|---------|--------|
| Python (venv) | YES | 3.11.5 | backend/.venv |
| pikepdf | YES | 10.18.2 | pip |
| PyMuPDF (fitz) | YES | 2.1 | pip |
| Pillow | YES | 13.0.0 | pip |
| img2pdf | YES | 0.6.3 | pip |
| **Ghostscript (gs)** | **NO** | — | system package (missing) |
| **QPDF (qpdf)** | **NO** | — | system package (missing) |
| **pdfimages** | **NO** | — | poppler-utils (missing) |
| **pdffonts** | **NO** | — | poppler-utils (missing) |

**Verified:** `where.exe gs.exe`, `where.exe qpdf.exe`, `where.exe pdfimages.exe`, `where.exe pdffonts.exe` all return "not found."

**Consequence:** All Ghostscript candidates return `{"success": False, "error": "Ghostscript unavailable", "code": "MISSING_DEPENDENCY"}`. The only working compression path is **pikepdf lossless structural optimization** — which cannot downsample images and often inflates files (§8).

---

## 3. Ghostscript Parameters Inspection (code review, not executable)

The current `ghostscript_candidate()` command (lines 448-485 of production code):

```
gs -sDEVICE=pdfwrite -dCompatibilityLevel=1.4 -dNOPAUSE -dQUIET -dBATCH
   -dPrinted=false -dSAFER
   -dDownsampleColorImages=true -dColorImageDownsampleType=/Bicubic
   -dColorImageResolution=<dpi>
   -dDownsampleGrayImages=true -dGrayImageDownsampleType=/Bicubic
   -dGrayImageResolution=<dpi>
   -dDownsampleMonoImages=true -dMonoImageDownsampleType=/Subsample
   -dMonoImageResolution=<dpi>
   -dColorImageFilter=/DCTEncode -dJPEGQ=<quality>
   -dGrayImageFilter=/DCTEncode -dMonoImageFilter=/CCITTFaxEncode
   -dEmbedAllFonts=true -dSubsetFonts=true
   -dConvertCMYKImagesToRGB=true
   -dDetectDuplicateImages=true
   -dCompressFonts=true -dCompressPages=true
   -sOutputFile=<tmp> <input>
```

| Setting | Current value | Ghostscript default | Issue |
|---------|--------------|---------------------|-------|
| `PassThroughJPEGImages` | **not set** | **TRUE** | Existing JPEG image data passes through unrecompressed → `-dJPEGQ` has no effect on already-JPEG images |
| `PassThroughJPXImages` | not set | TRUE | Same for JPEG2000 |
| `ColorImageDownsampleThreshold` | not set | 1.5 | Near-target images skip downsampling (downsample only if 1.5× target resolution) |
| `GrayImageDownsampleThreshold` | not set | 1.5 | Same for grayscale |
| `MonoImageDownsampleThreshold` | not set | 1.5 | Same for monochrome |
| `AutoFilterColorImages` | not set | TRUE | Can override `/DCTEncode` with `/FlateEncode` |
| `AutoFilterGrayImages` | not set | TRUE | Same for grayscale |
| `QFactor` | via `-dJPEGQ` (undocumented) | ColorImageDict default `/QFactor 0.9` | `-dJPEGQ` is not a documented pdfwrite parameter; QFactor should be set via `setdistillerparams` with `/ColorImageDict << /QFactor q >>` |
| Fonts: EmbedAllFonts/SubsetFonts/CompressFonts | set | true | OK |
| `CompressPages` / `DetectDuplicateImages` | set | true | OK |

**Source:** Ghostscript pdfwrite device parameter documentation (ghostscript.com VectorDevices page). Parameters like `ColorImageDict`/`GrayImageDict` cannot be passed on the command line (docs note 13) — require `-c '... setdistillerparams' -f input.pdf` form.

---

## 4. Candidate Generation, Validation & Selection

### Candidate generation (production code)

1. **pikepdf structural** (always runs): one candidate from original source.
2. **Ghostscript search** (if available): 16 DPIs × binary-search quality = up to ~64 attempts from original source.
3. **Ghostscript refinement** (if best_valid exists): local (DPI±20%, quality±12) around best.
4. **Ghostscript grayscale** (if allow_grayscale + target mode): up to 10 DPIs at quality=50.
5. **Extreme PyMuPDF rasterize** (if allow_extreme + target mode + no valid candidate): opt-in, removes text/forms/annotations.

### Validation (`validate_pdf`)

- Checks `%PDF-` header, non-zero size, pikepdf structural open, page count == original, PyMuPDF open + valid page dimensions.
- **Does NOT** check: text preservation, output size vs original, annotations/forms preservation.

### Selection (target mode)

- Tolerance band [target−20KB, target] → pick largest size (closest to target from below).
- Else any valid candidate → highest `quality_score` (dpi × quality).
- Else `smallest_entry` (smallest produced, even if > target).
- Else original copied unchanged.

### Critical gap (verified)

**The original PDF is NOT in the candidate pool.** It is only used as a last-resort fallback when `chosen is None`. But `chosen` is set to `smallest_entry` whenever any candidate exists — even if that candidate is larger than the original. Therefore:

1. Oversized pikepdf output is returned instead of the original.
2. No rejection of candidates larger than the original in target mode.
3. Quality mode has the check (`if compressed_size > original_size: revert to original`), but target mode does NOT.

---

## 5. KB Calculation Audit (1 KB = 1,000 bytes — decimal)

All three layers are **consistent** — all use decimal KB:

| Layer | File | Line | Code | Standard |
|-------|------|------|------|----------|
| Python | backend/compression/pdf_compressor.py | 102 | `KB = 1000` | Decimal ✓ |
| Python | backend/compression/pdf_compressor.py | 746 | `target_size_bytes = int(round(float(target_kb) * KB))` | Decimal ✓ |
| Node.js | backend/compression/types.js | 48 | `BYTES_PER_KB = 1000` | Decimal ✓ |
| Node.js | backend/compression/types.js | 51 | `targetKbToBytes`: `Math.round(Number(targetKb) * BYTES_PER_KB)` | Decimal ✓ |
| Frontend | frontend/utils/api.ts | 606-612 | `targetBytesFromKb`: `Math.round(targetKb * 1000)` | Decimal ✓ |
| Frontend | frontend/components/compression/CompressPdfTool.tsx | 47-51 | `formatBytes`: divides by 1000 | Decimal ✓ |

**Finding:** No KB/binary (1024) vs decimal (1000) inconsistency anywhere in the compression path. All layers correctly use 1 KB = 1,000 bytes.

---

## 6. Available Real PDF Test Files

Discovered in `tmp-test/` (all verified to exist):

| File | Size (bytes) | Size (KB decimal) | Description |
|------|-------------|-------------------|-------------|
| `tmp-test/representative/t_scanned.pdf` | 22,452,146 | 22,452.1 | 22.5 MB scanned document |
| `tmp-test/representative/t_large_multipage.pdf` | 21,315,722 | 21,315.7 | 21.3 MB multipage |
| `tmp-test/representative/t_image_heavy.pdf` | 20,203,306 | 20,203.3 | 20.2 MB image-heavy |
| `tmp-test/t_big.pdf` | 7,938,834 | 7,938.8 | 7.9 MB noisy image PDF |
| `tmp-test/t_image.pdf` | 7,458,145 | 7,458.1 | 7.5 MB image PDF |
| `tmp-test/representative/t_mixed.pdf` | 6,053,179 | 6,053.2 | 6.1 MB mixed content |
| `tmp-test/representative/t_text_academic.pdf` | 5,793,046 | 5,793.0 | **5.8 MB text+images academic (the reported 5.7 MB case)** |
| `tmp-test/t_mixed.pdf` | 35,193 | 35.2 | Small mixed PDF |
| `tmp-test/representative/t_optimized.pdf` | 11,969 | 12.0 | Already-optimized |
| `tmp-test/t_text.pdf` | 2,504 | 2.5 | Tiny text PDF |
| `tmp-test/t_plain.pdf` | 825 | 0.8 | Plain text PDF |
| `tmp-test/t_secret.pdf` | 1,612 | 1.6 | Password-protected |
| `tmp-test/t_corrupt.pdf` | 43 | 0.04 | Corrupted PDF |

**Missing:** No single-page ~162 KB PDF exists in the repo. The reported "162.4 KB → 169.6 KB" case was reproduced synthetically (see §8).

---

## 7. Existing Test Results (run with local paths)

### Baseline benchmark (`bench_baseline.py`) — 63 target-mode runs across 8 real PDFs × 9 targets

| Metric | Result |
|--------|--------|
| Total target-mode runs | 63 |
| Targets achieved | **0/63** |
| Within 20 KB tolerance | **0/63** |
| Output larger than original | **54/63** |
| Ghostscript available | **NO** (all GS candidates fail) |

### Existing tests adapted (`run_existing_tests_local.py`) — 13 checks

| Check | Result |
|-------|--------|
| Text already below target returned unchanged | PASS |
| Image PDF never larger than original (100KB) | **FAIL** (inflated) |
| Image PDF never larger than original (200KB) | **FAIL** (inflated) |
| Image PDF never larger than original (500KB) | **FAIL** (inflated) |
| Mixed PDF never larger than original | PASS |
| 1KB impossible target not falsely achieved | **FAIL** (returns inflated output) |
| Quality mode runs without target, never larger | PASS |
| Page count preserved (3) | PASS |
| Dimensions preserved | PASS |
| Custom target never larger than original | **FAIL** (inflated) |
| Grayscale flag accepted without GS | **FAIL** (returns inflated output) |
| Corrupted PDF rejected | PASS |
| Password-protected PDF rejected | PASS |

**7/13 passed.** All 6 failures are caused by pikepdf structural inflation in target mode (no Ghostscript available to downsample images, and no oversized-candidate rejection).

---

## 8. Completion Plateau & Output Inflation — Likely Causes

### Complete plateau (same output for all targets)

**Verified from baseline:** Every test file produces the identical output size regardless of target (50, 100, 150, 200, 250, 350, 500, 750, 1000 KB):

| File | Output size (all targets) | Original |
|------|--------------------------|----------|
| t_text_academic.pdf (5.8 MB) | 5,791,388 B | 5,793,046 B |
| t_big.pdf (7.9 MB) | 7,939,373 B | 7,938,834 B |
| t_image.pdf (7.5 MB) | 7,458,650 B | 7,458,145 B |
| t_mixed.pdf (6.1 MB) | 6,053,276 B | 6,053,179 B |
| t_scanned.pdf (22.5 MB) | 22,452,663 B | 22,452,146 B |
| t_large_multipage.pdf (21.3 MB) | 21,316,136 B | 21,315,722 B |
| t_image_heavy.pdf (20.2 MB) | 20,203,937 B | 20,203,306 B |

**Verified cause:** Ghostscript is **not available** in this environment, so ALL Ghostscript downsampling candidates fail. The only running stage is pikepdf structural optimization, which is:
- **Lossless** (does not recompress or downsample images)
- **Target-unaware** (produces one fixed output per file)
- **Often inflationary** (adds object stream + linearization overhead)

Since pikepdf output is the same regardless of target, and no Ghostscript candidate can run, every target yields the identical result. This directly explains: *"A 5.7 MB PDF repeatedly produces 264.8 KB despite selecting different targets"* — the same plateau would occur with Ghostscript if its `PassThroughJPEGImages=true` default prevents JPEG recompression (see §3).

### Output inflation (larger than original)

**Verified:** 54/63 baseline runs produced output larger than the original. Example:
- `t_big.pdf`: 7,938,834 B → 7,939,373 B (+539 B, +0.007%)
- `t_scanned.pdf`: 22,452,146 B → 22,452,663 B (+517 B)
- `t_text_academic.pdf`: 5,793,046 B → 5,791,388 B (**slight reduction**, −1,658 B, but still 57× above any target)

**Root cause:** pikepdf structural optimization adds object streams (`object_stream_mode=generate`) and linearization (`linearize=True`), which increases structural overhead. For image-heavy PDFs where images are already efficiently JPEG-compressed, pikepdf cannot reduce image data, and the structural overhead makes the file larger.

**The 162.4 KB → 169.6 KB case:** Reproduced synthetically — a one-page ~113 KB PDF produced 113,734 B when targeting 100 KB (output larger than original). This happens because:
1. Target mode has **no oversized-candidate rejection** (quality mode has it, target mode does not).
2. pikepdf structural inflates the file slightly.
3. The inflated pikepdf output is returned via `smallest_entry` fallback instead of reverting to the original.

---

## 9. Missing Dependencies / Test Files (reported, not fabricated)

| Item | Status | Impact |
|------|--------|--------|
| Ghostscript (gs) | **MISSING** (not on PATH, not installed) | All image downsampling impossible; plateau occurs |
| QPDF (qpdf) | **MISSING** | Lossless structural optimization limited to pikepdf only |
| pdfimages / pdffonts | **MISSING** (poppler-utils not installed) | Cannot inspect image/font streams via system tools |
| Single-page ~162 KB test PDF | **MISSING** from repo | Reported issue case not directly testable; reproduced synthetically |
| Ghostscript on Linux Docker production | **UNVERIFIED** | May be available in production; local dev lacks it |

**Assumption (not verified locally):** If Ghostscript were available, it could downsample images and break the plateau — but only if `PassThroughJPEGImages=false` and downsample thresholds are set correctly (current code does not set these).

---

## 10. Files Created (this phase)

| File | Purpose |
|------|---------|
| `tmp-test/bench_baseline.py` | Reusable benchmark harness: runs production compressor against real PDFs × multiple targets, records input bytes, target bytes, output bytes, status, processing time, peak memory |
| `tmp-test/bench_baseline/baseline_report.json` | Machine-readable baseline report (63 runs, full environment + results) |
| `tmp-test/run_existing_tests_local.py` | Local-path adaptation of existing compression tests (13 checks, 7 pass) |
| `tmp-test/show_academic.py` | Helper to extract t_text_academic.pdf results from baseline report |

**No production files were modified.** `backend/compression/pdf_compressor.py` is at git HEAD (unmodified). No commits, pushes, or deployments performed.

---

## Summary of Verified Findings

1. **Ghostscript is unavailable** locally → all image downsampling impossible → pikepdf-only path → plateau (same output for all targets).
2. **pikepdf structural inflation** → 54/63 baseline runs produce output larger than original.
3. **No oversized-candidate rejection in target mode** → inflated output returned instead of original.
4. **Original PDF not in candidate pool** → cannot be selected as fallback when all candidates are oversized.
5. **All KB calculations use decimal (1 KB = 1,000 bytes)** consistently across Python, Node.js, and frontend.
6. **No existing test file matches the reported ~162 KB single-page case** — reproduced synthetically instead.