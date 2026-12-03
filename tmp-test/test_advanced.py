import os, sys, json, subprocess, time
from PIL import Image
import io, fitz, pikepdf

SCRIPT = r"D:\Projects\ZipDrop\backend\compression\pdf_compressor.py"
WORK = r"D:\Projects\ZipDrop\tmp-test"
os.chdir(WORK)

def run(args, timeout=240):
    t0 = time.time()
    r = subprocess.run([sys.executable, SCRIPT] + args, capture_output=True, text=True, timeout=timeout)
    d = json.loads(r.stdout.strip().split("\n")[-1])
    d["_wall_ms"] = int((time.time()-t0)*1000)
    return d

def size(p): return os.path.getsize(p) if os.path.exists(p) else 0

# ---- password-protected PDF ----
doc = fitz.open()
doc.new_page().insert_text((72,72), "Secret " + ("x "*100), fontsize=12)
doc.save("t_plain.pdf"); doc.close()
pdf = pikepdf.open("t_plain.pdf")
pdf.save("t_secret.pdf", encryption=pikepdf.Encryption(user="secret", owner="owner"))
pdf.close()
d = run(["t_secret.pdf", "opw.pdf", "target", "medium", "100", "0", "0"])
print("PASSWORD:", d.get("success"), d.get("code"), d.get("error"))

# ---- make ~10MB noise image PDF (2 pages, bigger) ----
noise = os.urandom(2600 * 3400 * 3)
img = Image.frombytes("RGB", (2600, 3400), noise)
buf = io.BytesIO(); img.save(buf, format="JPEG", quality=90)
jpeg = buf.getvalue()
doc = fitz.open()
for i in range(2):
    p = doc.new_page(width=612, height=792); p.insert_image(p.rect, stream=jpeg)
doc.save("t_big.pdf"); doc.close()
print("big size:", size("t_big.pdf"))

d = run(["t_big.pdf", "obig100.pdf", "target", "medium", "100", "0", "0"])
print("10MB->100KB:", d["success"], d["target_achieved"], d["compressed_size"], "<=100000:", d["compressed_size"]<=100000, "attempts:", d["attempts"], "ms:", d["_wall_ms"], "warn:", d.get("quality_warning"))

d = run(["t_big.pdf", "obig500.pdf", "target", "medium", "500", "0", "0"])
print("10MB->500KB:", d["success"], d["target_achieved"], d["compressed_size"], "<=500000:", d["compressed_size"]<=500000, "attempts:", d["attempts"], "ms:", d["_wall_ms"])

# ---- extreme compression opt-in on impossible target ----
d = run(["t_big.pdf", "oextreme.pdf", "target", "medium", "100", "0", "1"])
print("EXTREME 10MB->100KB:", d["success"], d["target_achieved"], d["compressed_size"], "<=100000:", d["compressed_size"]<=100000, "method:", d.get("method"), "warn:", d.get("quality_warning"), "attempts:", d["attempts"], "ms:", d["_wall_ms"])

# validate the extreme output opens with same page count
if d.get("success") and os.path.exists("oextreme.pdf"):
    doc = fitz.open("oextreme.pdf")
    print("extreme pages:", len(doc), "dims:", [ (round(p.rect.width),round(p.rect.height)) for p in doc ])
    doc.close()
