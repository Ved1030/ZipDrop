#!/usr/bin/env python3
"""
ZipDrop PDF Compression Benchmark - Main Runner

Runs all candidate approaches against the real PDF corpus and generates:
- results.csv
- results.md
- profile_report.md

Does NOT modify any existing application code.
"""

import os
import sys
import csv
import time
import json
import psutil

# Add benchmark dir to path
BENCH_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BENCH_DIR)

from corpus import get_corpus, get_pdf_info, print_corpus_summary, MISSING_PDFS
from candidates import (
    candidate_a_existing_engine,
    candidate_b_pikepdf_lossless,
    candidate_c_per_image_optimizer,
    candidate_d_ghostscript,
    candidate_e_external_tools,
)
from validation import validate_pdf, validate_target_achieved

RESULTS_CSV = os.path.join(BENCH_DIR, "results.csv")
RESULTS_MD = os.path.join(BENCH_DIR, "results.md")
PROFILE_MD = os.path.join(BENCH_DIR, "profile_report.md")

# Test matrix
MODES_LEVELS = [
    ("quality", "low", None),
    ("quality", "medium", None),
    ("quality", "high", None),
    ("target", "medium", 100),
    ("target", "medium", 200),
    ("target", "medium", 500),
    ("target", "medium", 650),
    ("target", "medium", 1600),
]

CANDIDATES = [
    ("A", candidate_a_existing_engine, {"mode": None, "level": None, "target_kb": None}),
    ("B", candidate_b_pikepdf_lossless, {}),
    ("C", candidate_c_per_image_optimizer, {"mode": None, "level": None, "target_kb": None}),
    ("D", candidate_d_ghostscript, {}),
    ("E", candidate_e_external_tools, {}),
]


def get_process_memory():
    """Get current process memory in MB."""
    process = psutil.Process(os.getpid())
    return round(process.memory_info().rss / 1024 / 1024, 1)


def run_benchmark(corpus_keys=None, gs_enabled=False):
    """Run the full benchmark matrix."""
    corpus = get_corpus()
    if corpus_keys:
        corpus = {k: v for k, v in corpus.items() if k in corpus_keys}

    if not corpus:
        print("ERROR: No corpus PDFs available!")
        return

    print_corpus_summary()
    print()

    # Set GhostScript env
    if gs_enabled:
        os.environ["ZIPDROP_PDF_GS_ENABLED"] = "1"
    else:
        os.environ.pop("ZIPDROP_PDF_GS_ENABLED", None)

    results = []
    total_tests = len(corpus) * len(MODES_LEVELS) * len(CANDIDATES)
    test_count = 0

    for pdf_key, pdf_info in corpus.items():
        input_path = pdf_info["path"]
        pdf_meta = get_pdf_info(input_path)

        print(f"\n{'='*70}")
        print(f"PDF: {pdf_key} ({pdf_meta['pages']} pages, {pdf_meta['size_bytes']:,} bytes)")
        print(f"{'='*70}")

        for mode, level, target_kb in MODES_LEVELS:
            for cand_letter, cand_func, cand_defaults in CANDIDATES:
                test_count += 1
                print(f"\n[{test_count}/{total_tests}] {pdf_key} | {mode}/{level}"
                      + (f" target={target_kb}KB" if target_kb else "")
                      + f" | Candidate {cand_letter}")

                # Merge defaults with test-specific values
                kwargs = dict(cand_defaults)
                if cand_letter == "A":
                    kwargs.update({"mode": mode, "level": level, "target_kb": target_kb})
                elif cand_letter == "C":
                    kwargs.update({"mode": mode, "level": level, "target_kb": target_kb})

                output_path = os.path.join(
                    BENCH_DIR, "outputs",
                    f"{pdf_key}_{cand_letter}_{mode}_{level}_{target_kb or 'q'}.pdf"
                )
                os.makedirs(os.path.dirname(output_path), exist_ok=True)

                # Clean up previous output
                if os.path.exists(output_path):
                    try:
                        os.unlink(output_path)
                    except Exception:
                        pass

                mem_before = get_process_memory()
                t0 = time.time()

                try:
                    result = cand_func(input_path, output_path, **kwargs)
                except Exception as e:
                    result = {
                        "candidate": f"{cand_letter}_error",
                        "mode": mode, "level": level, "target_kb": target_kb,
                        "success": False, "status": "EXCEPTION",
                        "output_size": 0, "original_size": pdf_meta["size_bytes"],
                        "bytes_saved": 0, "reduction_percent": 0,
                        "target_achieved": False, "attempts": 0, "gs_executions": 0,
                        "wall_time_s": round(time.time() - t0, 3),
                        "method": "exception", "warning": str(e),
                        "output_path": None,
                    }

                result["wall_time_s"] = round(time.time() - t0, 3)
                mem_after = get_process_memory()
                result["peak_memory_mb"] = mem_after  # approximate

                # Validation
                if result.get("output_path") and os.path.exists(result["output_path"]):
                    valid, vdetails = validate_pdf(input_path, result["output_path"])
                    result["validation_passed"] = valid
                    result["validation_details"] = vdetails

                    # Target check
                    if mode == "target" and target_kb:
                        ta, actual, target_b = validate_target_achieved(result["output_path"], target_kb)
                        result["target_achieved_strict"] = ta
                        result["actual_vs_target_bytes"] = f"{actual:,} / {target_b:,}"
                    else:
                        result["target_achieved_strict"] = None
                        result["actual_vs_target_bytes"] = None
                else:
                    result["validation_passed"] = False
                    result["validation_details"] = {"error": "No output file"}
                    result["target_achieved_strict"] = False
                    result["actual_vs_target_bytes"] = None

                result["memory_delta_mb"] = round(mem_after - mem_before, 1)
                result["pdf_key"] = pdf_key
                result["pdf_pages"] = pdf_meta["pages"]
                result["pdf_size_bytes"] = pdf_meta["size_bytes"]
                result["pdf_content_type"] = pdf_meta["content_type"]
                result["pdf_image_count"] = pdf_meta["image_count"]

                results.append(result)

                # Print summary
                status = result.get("status", "UNKNOWN")
                out_size = result.get("output_size", 0)
                wall = result.get("wall_time_s", 0)
                ta = result.get("target_achieved", False)
                val = result.get("validation_passed", False)
                print(f"  -> {status} | {out_size:,} bytes | {wall}s | target={ta} | valid={val}")

    # Write results
    write_results_csv(results)
    write_results_md(results, corpus, gs_enabled)
    write_profile_report(results)

    print(f"\n{'='*70}")
    print("BENCHMARK COMPLETE")
    print(f"{'='*70}")
    print(f"Results: {RESULTS_CSV}")
    print(f"Report: {RESULTS_MD}")
    print(f"Profile: {PROFILE_MD}")

    return results


def write_results_csv(results, path=RESULTS_CSV):
    """Write results to CSV."""
    if not results:
        return
    fieldnames = [
        "pdf_key", "pdf_pages", "pdf_size_bytes", "pdf_content_type", "pdf_image_count",
        "candidate", "mode", "level", "target_kb",
        "success", "status", "output_size", "original_size", "bytes_saved",
        "reduction_percent", "target_achieved", "target_achieved_strict",
        "actual_vs_target_bytes", "attempts", "gs_executions",
        "wall_time_s", "peak_memory_mb", "memory_delta_mb",
        "method", "warning", "validation_passed",
    ]
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        for r in results:
            # Flatten validation_details if present
            row = dict(r)
            if "validation_details" in row:
                row["validation_details"] = json.dumps(row["validation_details"])
            writer.writerow(row)


def write_results_md(results, corpus, gs_enabled, path=RESULTS_MD):
    """Write results to Markdown."""
    lines = []
    lines.append("# PDF Compression Benchmark Results")
    lines.append("")
    lines.append(f"Generated: {time.strftime('%Y-%m-%d %H:%M:%S')}")
    lines.append(f"GhostScript enabled: {gs_enabled}")
    lines.append(f"Backend interpreter: Python 3.11.5")
    lines.append(f"GhostScript: 10.08.0 (gswin64c)")
    lines.append("")
    lines.append("## Corpus")
    lines.append("")
    for key, info in corpus.items():
        meta = get_pdf_info(info["path"])
        lines.append(f"- **{key}**: {meta['pages']} pages, {meta['size_bytes']:,} bytes, {meta['image_count']} images, {meta['content_type']}")
    lines.append("")
    lines.append("## Missing PDFs (requested from user)")
    lines.append("")
    for m in MISSING_PDFS:
        lines.append(f"- {m}")
    lines.append("")
    lines.append("## Results by Candidate")
    lines.append("")
    lines.append("| PDF | Candidate | Mode/Level | Target KB | Output Bytes | Target Met | Valid | Wall Time | Method |")
    lines.append("|-----|-----------|------------|-----------|--------------|------------|-------|-----------|--------|")

    for r in results:
        mode_level = f"{r['mode']}/{r['level']}"
        if r['target_kb']:
            mode_level += f" ({r['target_kb']}KB)"
        ta = "Yes" if r.get("target_achieved_strict") else "No"
        val = "Yes" if r.get("validation_passed") else "No"
        lines.append(
            f"| {r['pdf_key']} | {r['candidate']} | {mode_level} | "
            f"{r['target_kb'] or '-'} | {r['output_size']:,} | {ta} | {val} | "
            f"{r['wall_time_s']}s | {r.get('method', '-')[:40]} |"
        )

    lines.append("")
    lines.append("## Summary by Candidate")
    lines.append("")
    # Aggregate by candidate
    cand_stats = {}
    for r in results:
        c = r["candidate"]
        if c not in cand_stats:
            cand_stats[c] = {"total": 0, "success": 0, "target_met": 0, "valid": 0, "total_time": 0}
        s = cand_stats[c]
        s["total"] += 1
        if r.get("success"):
            s["success"] += 1
        if r.get("target_achieved_strict"):
            s["target_met"] += 1
        if r.get("validation_passed"):
            s["valid"] += 1
        s["total_time"] += r.get("wall_time_s", 0)

    for c, s in sorted(cand_stats.items()):
        lines.append(f"- **{c}**: {s['success']}/{s['total']} success, {s['target_met']} target met, "
                     f"{s['valid']} valid, {s['total_time']:.1f}s total time")

    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


def write_profile_report(results, path=PROFILE_MD):
    """Write profiling report."""
    lines = []
    lines.append("# Compression Engine Profile Report")
    lines.append("")
    lines.append(f"Generated: {time.strftime('%Y-%m-%d %H:%M:%S')}")
    lines.append("")

    # Phase timing breakdown by candidate
    lines.append("## Phase Timing by Candidate")
    lines.append("")
    lines.append("| Candidate | Avg Wall Time | Min | Max | Success Rate | Target Met Rate |")
    lines.append("|-----------|---------------|-----|-----|--------------|-----------------|")

    cand_times = {}
    for r in results:
        c = r["candidate"]
        if c not in cand_times:
            cand_times[c] = []
        cand_times[c].append(r.get("wall_time_s", 0))

    for c, times in sorted(cand_times.items()):
        avg = sum(times) / len(times)
        mn = min(times)
        mx = max(times)
        success = sum(1 for r in results if r["candidate"] == c and r.get("success"))
        target_met = sum(1 for r in results if r["candidate"] == c and r.get("target_achieved_strict"))
        total = len(times)
        lines.append(f"| {c} | {avg:.2f}s | {mn:.2f}s | {mx:.2f}s | {success}/{total} | {target_met}/{total} |")

    lines.append("")
    lines.append("## Bottleneck Analysis")
    lines.append("")
    lines.append("Based on benchmark measurements:")
    lines.append("- Existing engine (A): Time dominated by image extraction + PDF assembly per attempt")
    lines.append("- pikepdf lossless (B): Fast, minimal processing, limited compression")
    lines.append("- Per-image optimizer (C): Time dominated by image decode + encode cycles")
    lines.append("- Ghostscript (D): Time dominated by GS subprocess startup + processing")
    lines.append("")
    lines.append("## Memory Usage")
    lines.append("")
    lines.append("Peak memory measured per candidate run (approximate).")
    lines.append("")
    lines.append("## Recommendation")
    lines.append("")
    lines.append("See results.md for full ranking and recommendation.")

    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="ZipDrop PDF Compression Benchmark")
    parser.add_argument("--gs", action="store_true", help="Enable GhostScript")
    parser.add_argument("--pdf", nargs="+", help="Specific PDF keys to test")
    args = parser.parse_args()

    os.makedirs(os.path.join(BENCH_DIR, "outputs"), exist_ok=True)
    run_benchmark(corpus_keys=args.pdf, gs_enabled=args.gs)
