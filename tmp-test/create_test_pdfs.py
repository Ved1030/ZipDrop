import fitz, os, io, random
from PIL import Image

OUT = "D:\\Projects\\ZipDrop\\tmp-test\\representative"
os.makedirs(OUT, exist_ok=True)

def save_pdf(doc, name):
    path = os.path.join(OUT, name)
    doc.save(path, deflate=True, garbage=4)
    doc.close()
    size = os.path.getsize(path)
    print(f"{name}: {size:,} bytes ({size/1024:.1f} KB)")
    return path, size

def random_rgb_image(w, h):
    data = os.urandom(w * h * 3)
    return Image.frombytes("RGB", (w, h), data)

def random_gray_image(w, h):
    data = os.urandom(w * h)
    return Image.frombytes("L", (w, h), data)

# 1. Text-based academic document (~1-2MB) - text + images per page
doc = fitz.open()
for i in range(25):
    p = doc.new_page(width=612, height=792)
    text = (
        f"Academic Paper - Page {i+1}\n\n"
        "Abstract: This paper presents a comprehensive study of compression algorithms "
        "for portable document format files. We analyze the trade-offs between file size "
        "and visual quality across multiple compression strategies including lossless "
        "structural optimization, lossy image downsampling, and adaptive quantization. "
        "The results demonstrate that careful parameter selection can achieve significant "
        "size reductions while preserving readability. " * 40
    )
    p.insert_text((72, 72), text, fontsize=10)
    p.insert_text((72, 700), f"Section {i+1}: Methodology and Results " + ("x " * 150), fontsize=11)
    img = Image.new("RGB", (500, 600), (200, 220, 240))
    data = os.urandom(500 * 600 * 3)
    img = Image.frombytes("RGB", (500, 600), data)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    p.insert_image(fitz.Rect(100, 200, 400, 500), stream=buf.getvalue())
save_pdf(doc, "t_text_academic.pdf")

# 2. Scanned document (~5-8MB)
doc = fitz.open()
for i in range(6):
    p = doc.new_page(width=612, height=792)
    img = random_gray_image(1700, 2200)
    buf = io.BytesIO()
    img.save(buf, format="PNG", compress_level=6)
    p.insert_image(p.rect, stream=buf.getvalue())
save_pdf(doc, "t_scanned.pdf")

# 3. Image-heavy document (~10-15MB)
doc = fitz.open()
for i in range(4):
    p = doc.new_page(width=612, height=792)
    img = random_rgb_image(2000, 2600)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=92)
    p.insert_image(p.rect, stream=buf.getvalue())
save_pdf(doc, "t_image_heavy.pdf")

# 4. Mixed-content PDF (~3-5MB)
doc = fitz.open()
for i in range(8):
    p = doc.new_page(width=612, height=792)
    p.insert_text((72, 72), f"Mixed Content Page {i+1} - Report Analysis " + ("lorem ipsum " * 40), fontsize=11)
    data = os.urandom(900 * 1100 * 3)
    img = Image.frombytes("RGB", (900, 1100), data)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    p.insert_image(fitz.Rect(100, 200, 500, 500), stream=buf.getvalue())
    p.draw_rect(fitz.Rect(550, 200, 700, 400), color=(1, 0, 0), width=2)
save_pdf(doc, "t_mixed.pdf")

# 5. Already optimized PDF (~200KB) - small well-compressed images
doc = fitz.open()
for i in range(8):
    p = doc.new_page(width=612, height=792)
    p.insert_text((72, 72), f"Optimized Page {i+1} " + ("content " * 80), fontsize=10)
    img = Image.new("L", (600, 800), 240)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=82)
    p.insert_image(fitz.Rect(100, 100, 400, 400), stream=buf.getvalue())
save_pdf(doc, "t_optimized.pdf")

# 6. Large multi-page (~15-25MB)
doc = fitz.open()
for i in range(8):
    p = doc.new_page(width=612, height=792)
    img = random_rgb_image(1600, 2000)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=88)
    p.insert_image(p.rect, stream=buf.getvalue())
save_pdf(doc, "t_large_multipage.pdf")

print("\nDone creating test PDFs")
