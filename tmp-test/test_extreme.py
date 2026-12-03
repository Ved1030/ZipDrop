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

# 7.94MB image PDF -> 10KB target
# Without extreme: should NOT achieve, return smallest (~57KB), no rasterization
d1 = run(["t_big.pdf", "o_noextreme.pdf", "target", "medium", "10", "0", "0"])
print("NO EXTREME 10KB:", d1["success"], "achieved:", d1["target_achieved"], "size:", d1["compressed_size"], "method:", d1.get("method"), "warn:", d1.get("quality_warning"))

# With extreme: should rasterize to reach 10KB
d2 = run(["t_big.pdf", "o_extreme.pdf", "target", "medium", "10", "0", "1"])
print("EXTREME 10KB:", d2["success"], "achieved:", d2["target_achieved"], "size:", d2["compressed_size"], "<=10000:", d2["compressed_size"]<=10000, "method:", d2.get("method"), "warn:", d2.get("quality_warning"), "attempts:", d2["attempts"], "ms:", d2["_wall_ms"])

if d2.get("success") and os.path.exists("o_extreme.pdf"):
    doc = fitz.open("o_extreme.pdf")
    print("extreme pages:", len(doc), "dims:", [(round(p.rect.width), round(p.rect.height)) for p in doc])
    # text should be gone (rasterized)
    alltext = "".join(p.get_text() for p in doc)
    print("extreme text length:", len(alltext.strip()))
    doc.close()
