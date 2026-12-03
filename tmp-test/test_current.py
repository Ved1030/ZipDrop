import sys, json, subprocess, time, os
sys.path.insert(0, 'D:\\Projects\\ZipDrop\\backend\\compression')
from pdf_compressor import compress_pdf, analyze_pdf

TEST_DIR = r"D:\Projects\ZipDrop\tmp-test\representative"
OUT_DIR = r"D:\Projects\ZipDrop\tmp-test\results"
os.makedirs(OUT_DIR, exist_ok=True)

TARGETS_KB = [100, 150, 200, 250, 350, 500, 750, 1000]

pdfs = sorted([f for f in os.listdir(TEST_DIR) if f.startswith("t_") and f.endswith(".pdf")])

all_results = []

for pdf_name in pdfs:
    input_path = os.path.join(TEST_DIR, pdf_name)
    orig_size = os.path.getsize(input_path)
    
    print(f"\n{'='*80}")
    print(f"PDF: {pdf_name}  ({orig_size:,} bytes = {orig_size/1024:.1f} KB)")
    print(f"{'='*80}")
    
    for target_kb in TARGETS_KB:
        target_bytes = target_kb * 1000
        output_path = os.path.join(OUT_DIR, f"cur_{pdf_name}_{target_kb}.pdf")
        
        if orig_size <= target_bytes:
            print(f"  Target {target_kb}KB: SKIP (orig {orig_size/1024:.1f}KB <= target)")
            continue
        
        t0 = time.time()
        result = compress_pdf(input_path, output_path, mode='target', level='medium',
                              target_kb=target_kb, allow_grayscale=True, allow_extreme=True)
        wall_ms = int((time.time()-t0)*1000)
        
        comp_size = result.get("compressed_size", 0)
        achieved = result.get("target_achieved", False)
        method = result.get("method", "?")
        attempts = result.get("attempts", 0)
        proc_ms = result.get("processing_time_ms", wall_ms)
        warning = result.get("warning", result.get("quality_warning", ""))
        success = result.get("success", False)
        
        diff = comp_size - target_bytes
        within_tol = (target_bytes - 20000 <= comp_size <= target_bytes)
        
        status = "PASS" if (achieved and comp_size <= target_bytes) else "FAIL"
        tol_status = "TOL-OK" if within_tol else "TOL-MISS"
        
        print(f"  Target {target_kb:4d}KB: out={comp_size:>9,}B ({comp_size/1024:>7.1f}KB) "
              f"diff={diff:>+9,}B achieved={achieved} {tol_status} {status} "
              f"method={method} attempts={attempts} ms={proc_ms}")
        if warning and not achieved:
            print(f"    warn: {warning[:100]}")
        
        all_results.append({
            "pdf": pdf_name, "orig_size": orig_size, "target_kb": target_kb,
            "target_bytes": target_bytes, "comp_size": comp_size, "achieved": achieved,
            "diff": diff, "within_tolerance": within_tol, "method": method,
            "attempts": attempts, "proc_ms": proc_ms, "warning": warning, "success": success,
        })

print(f"\n{'='*80}")
print("SUMMARY")
print(f"{'='*80}")
total = len(all_results)
achieved = sum(1 for r in all_results if r["achieved"])
tol = sum(1 for r in all_results if r["within_tolerance"])
print(f"Total: {total}, Achieved: {achieved}/{total}, Within 20KB tol: {tol}/{total}")

failures = [r for r in all_results if not r["achieved"]]
if failures:
    print(f"\n--- FAILURES ---")
    for r in failures:
        print(f"  {r['pdf']} target={r['target_kb']}KB out={r['comp_size']/1024:.1f}KB "
              f"diff={r['diff']/1024:+.1f}KB method={r['method']}")
