import os, sys, json, subprocess, time
import fitz

SCRIPT = r"D:\Projects\ZipDrop\backend\compression\pdf_compressor.py"
WORK = r"D:\Projects\ZipDrop\tmp-test"
os.chdir(WORK)

def run(args, timeout=240):
    t0 = time.time()
    r = subprocess.run([sys.executable, SCRIPT] + args, capture_output=True, text=True, timeout=timeout)
    d = json.loads(r.stdout.strip().split("\n")[-1])
    d["_wall_ms"] = int((time.time()-t0)*1000)
    return d

# Build a small image PDF where extreme CAN hit a tiny target
doc = fitz.open()
page = doc.new_page(width=612, height=792)
# big image fill
page.insert_image(fitz.Rect(0,0,612,792), filename=None)  # won't work without file
# instead draw a huge rect + noise text to make it non-trivial but smallish
doc.save("t_small.pdf"); doc.close()

# 10KB target on small PDF - extreme may or may not be needed
d = run(["t_small.pdf", "o_extreme_tiny.pdf", "target", "medium", "5", "0", "1"])
print("SMALL 5KB extreme:", d["success"], "achieved:", d["target_achieved"], "size:", d["compressed_size"], "method:", d.get("method"), "extreme:", d.get("best",{}).get("extreme") if isinstance(d.get("best"),dict) else "n/a", "warn:", d.get("quality_warning"))
