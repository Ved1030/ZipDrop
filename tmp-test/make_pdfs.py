import fitz, os
from PIL import Image
import io

# 1. Text-heavy PDF
doc = fitz.open()
for i in range(5):
    p = doc.new_page()
    p.insert_text((72, 72), f"Page {i+1} - " + ("lorem ipsum dolor sit amet, consectetur adipiscing elit. " * 40), fontsize=11)
doc.save("tmp_text.pdf"); doc.close()

# 2. Image-heavy (scanned-like) PDF - large noisy color images
img = Image.new("RGB", (2000, 2800))
import os
noise = os.urandom(2000 * 2800 * 3)
img = Image.frombytes("RGB", (2000, 2800), noise)
buf = io.BytesIO()
img.save(buf, format="JPEG", quality=92)
jpeg_bytes = buf.getvalue()

doc = fitz.open()
for i in range(3):
    p = doc.new_page(width=612, height=792)
    p.insert_image(p.rect, stream=jpeg_bytes)
doc.save("tmp_image.pdf"); doc.close()

print("text size:", os.path.getsize("tmp_text.pdf"))
print("image size:", os.path.getsize("tmp_image.pdf"))
