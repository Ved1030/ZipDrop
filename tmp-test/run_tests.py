import os, sys, json, subprocess, time, shutil
from PIL import Image
import io, fitz

SCRIPT = r"D:\Projects\ZipDrop\backend\compression\pdf_compressor.py"
WORK = r"D:\Projects\ZipDrop\tmp-test"
os.makedirs(WORK, exist_ok=True)
os.chdir(WORK)

def run(args, timeout=200):
    t0 = time.time()
    r = subprocess.run([sys.executable, SCRIPT] + args, capture_output=True, text=True, timeout=timeout)
    dt = int((time.time()-t0)*1000)
    out = r.stdout.strip().split("\n")[-1]
    try:
        d = json.loads(out)
    except Exception:
        d = {"success": False, "error": out, "stderr": r.stderr[:500]}
    d["_wall_ms"] = dt
    return d

def size(p): return os.path.getsize(p) if os.path.exists(p) else 0

def make_text_pdf(name, pages=5):
    doc = fitz.open()
    for i in range(pages):
        p = doc.new_page()
        p.insert_text((72, 72), f"Page {i+1} - " + ("lorem ipsum dolor sit amet. " * 30), fontsize=11)
    doc.save(name); doc.close()
    return name

def make_image_pdf(name, pages=3, w=2400, h=3200, quality=92):
    import os as _os
    noise = _os.urandom(w * h * 3)
    img = Image.frombytes("RGB", (w, h), noise)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality)
    jpeg = buf.getvalue()
    doc = fitz.open()
    for i in range(pages):
        p = doc.new_page(width=612, height=792)
        p.insert_image(p.rect, stream=jpeg)
    doc.save(name); doc.close()
    return name

def make_mixed_pdf(name):
    doc = fitz.open()
    # page 1 text, page 2 image, page 3 text+image
    p1 = doc.new_page(); p1.insert_text((72,72), "Text only page " + ("x "*200), fontsize=12)
    import os as _os
    img = Image.new("RGB", (1200, 1600))
    buf = io.BytesIO(); img.save(buf, format="JPEG", quality=85)
    jpeg = buf.getvalue()
    p2 = doc.new_page(width=612, height=792); p2.insert_image(p2.rect, stream=jpeg)
    p3 = doc.new_page(); p3.insert_text((72,72), "Mixed page " + ("y "*100), fontsize=12)
    p3.insert_image(fitz.Rect(300, 300, 500, 500), stream=jpeg)
    doc.save(name); doc.close()
    return name

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS" if cond else "FAIL"), name, "-", detail)

# ---- Build test PDFs ----
text_pdf = make_text_pdf("t_text.pdf")
image_pdf = make_image_pdf("t_image.pdf")
mixed_pdf = make_mixed_pdf("t_mixed.pdf")
print("sizes:", size(text_pdf), size(image_pdf), size(mixed_pdf))

# ---- A. text pdf target 100KB (already below target) ----
d = run([text_pdf, "o1.pdf", "target", "medium", "100", "0", "0"])
check("text already below 100KB returned unchanged",
      d["success"] and d["target_achieved"] and d["compressed_size"] == d["original_size"] and d["method"]=="none",
      f"orig={d['original_size']} comp={d['compressed_size']} achieved={d['target_achieved']} method={d['method']}")

# ---- B. image pdf -> 100KB ----
d = run([image_pdf, "o2.pdf", "target", "medium", "100", "0", "0"])
ok = d["success"] and d["target_achieved"] and d["compressed_size"] <= 100000
check("image 5.4MB -> 100KB achieved", ok,
      f"orig={d['original_size']} comp={d['compressed_size']} target=100000 achieved={d['target_achieved']} attempts={d['attempts']} ms={d['_wall_ms']}")

# ---- C. image pdf -> 200KB ----
d = run([image_pdf, "o3.pdf", "target", "medium", "200", "0", "0"])
ok = d["success"] and d["target_achieved"] and d["compressed_size"] <= 200000
check("image 5.4MB -> 200KB achieved", ok,
      f"orig={d['original_size']} comp={d['compressed_size']} target=200000 achieved={d['target_achieved']} attempts={d['attempts']}")

# ---- D. image pdf -> 500KB ----
d = run([image_pdf, "o4.pdf", "target", "medium", "500", "0", "0"])
ok = d["success"] and d["target_achieved"] and d["compressed_size"] <= 500000
check("image 5.4MB -> 500KB achieved", ok,
      f"orig={d['original_size']} comp={d['compressed_size']} target=500000 achieved={d['target_achieved']} attempts={d['attempts']}")

# ---- E. mixed pdf -> 100KB ----
d = run([mixed_pdf, "o5.pdf", "target", "medium", "100", "0", "0"])
ok = d["success"] and d["target_achieved"] and d["compressed_size"] <= 100000
check("mixed -> 100KB achieved", ok,
      f"orig={d['original_size']} comp={d['compressed_size']} target=100000 achieved={d['target_achieved']}")

# ---- F. impossible target (1KB) on image pdf ----
d = run([image_pdf, "o6.pdf", "target", "medium", "1", "0", "0"])
# Should NOT falsely report success
check("1KB impossible target not falsely achieved",
      d["success"] and d["target_achieved"] is False and d["compressed_size"] > 0 and d["compressed_size"] <= d["original_size"],
      f"comp={d['compressed_size']} achieved={d['target_achieved']} warning={d.get('warning')}")

# ---- G. quality mode preserves behavior (medium) ----
d = run([image_pdf, "o7.pdf", "quality", "medium", "", "0", "0"])
check("quality mode runs without target", d["success"] and d["compressed_size"] > 0,
      f"comp={d['compressed_size']} orig={d['original_size']} method={d['method']}")

# ---- H. page count/dimensions preserved for a target result ----
d = run([image_pdf, "o8.pdf", "target", "medium", "200", "0", "0"])
pc = d.get("page_count")
dims = d.get("analysis", {}).get("page_dimensions", [])
check("page count preserved (3)", pc == 3, f"page_count={pc}")
check("dimensions preserved", len(dims) == 3 and all(abs(a[0]-612)<1 and abs(a[1]-792)<1 for a in dims),
      f"dims={dims}")

# ---- I. custom target 150KB ----
d = run([image_pdf, "o9.pdf", "target", "medium", "150", "0", "0"])
ok = d["success"] and d["target_achieved"] and d["compressed_size"] <= 150000
check("custom 150KB achieved", ok,
      f"comp={d['compressed_size']} target=150000 achieved={d['target_achieved']}")

# ---- J. grayscale allowed ----
d = run([image_pdf, "o10.pdf", "target", "medium", "100", "1", "0"])
ok = d["success"] and d["target_achieved"] and d["compressed_size"] <= 100000
check("grayscale 100KB achieved", ok,
      f"comp={d['compressed_size']} achieved={d['target_achieved']} warning={d.get('warning')}")

# ---- K. corrupted pdf ----
open("t_corrupt.pdf", "wb").write(b"%PDF-1.4\n%%garbage not a real pdf structure")
d = run(["t_corrupt.pdf", "o11.pdf", "target", "medium", "100", "0", "0"])
check("corrupted pdf error", not d["success"] and d.get("code") in ("CORRUPTED_FILE","COMPRESSION_FAILED"),
      f"success={d['success']} code={d.get('code')} error={d.get('error')}")

print("\n===== SUMMARY =====")
passed = sum(1 for _,c,_ in results if c)
print(f"{passed}/{len(results)} checks passed")
for n,c,detail in results:
    if not c:
        print("  FAILED:", n, "-", detail)
sys.exit(0 if passed == len(results) else 1)
