#!/usr/bin/env python3
"""
PDF corpus management for the ZipDrop compression benchmark.
All real PDFs collected from the repository. No synthetic PDFs.
"""
import os
import hashlib
import fitz  # PyMuPDF

REPO_ROOT = r"C:\Users\guess\ZipDrop"

# Known missing PDFs (requested from user)
MISSING_PDFS = [
    "Model_Questions_ANNOTATED.pdf (44 pages, 1,387,971 bytes)",
    "Reports_snapshot (6).pdf",
    "SQL_Injection (1).pdf",
]

# Available real PDF corpus
CORPUS = {
    "syllabus": {
        "path": os.path.join(REPO_ROOT, "frontend", "2 Syllabus Honors_DS_DJS23_24-25.pdf"),
        "description": "16-page image-heavy academic syllabus with 32 images",
    },
    "image_heavy": {
        "path": os.path.join(REPO_ROOT, "tmp-test", "representative", "t_image_heavy.pdf"),
        "description": "4-page image-heavy document",
    },
    "text_academic": {
        "path": os.path.join(REPO_ROOT, "tmp-test", "representative", "t_text_academic.pdf"),
        "description": "25-page text-heavy academic document",
    },
    "scanned": {
        "path": os.path.join(REPO_ROOT, "tmp-test", "representative", "t_scanned.pdf"),
        "description": "6-page scanned document",
    },
    "mixed": {
        "path": os.path.join(REPO_ROOT, "tmp-test", "representative", "t_mixed.pdf"),
        "description": "8-page mixed text and image document",
    },
    "large_multipage": {
        "path": os.path.join(REPO_ROOT, "tmp-test", "representative", "t_large_multipage.pdf"),
        "description": "8-page large multipage document",
    },
    "optimized": {
        "path": os.path.join(REPO_ROOT, "tmp-test", "representative", "t_optimized.pdf"),
        "description": "8-page already-optimized small document",
    },
    "p3_image": {
        "path": os.path.join(REPO_ROOT, "tmp-test", "p3_image.pdf"),
        "description": "2-page image document",
    },
    "p3_mixed": {
        "path": os.path.join(REPO_ROOT, "tmp-test", "p3_mixed.pdf"),
        "description": "2-page mixed document",
    },
    "obig500": {
        "path": os.path.join(REPO_ROOT, "tmp-test", "obig500.pdf"),
        "description": "2-page document ~423KB",
    },
}


def get_corpus():
    """Return the corpus dict, filtering to only files that exist on disk."""
    available = {}
    for key, info in CORPUS.items():
        if os.path.exists(info["path"]):
            available[key] = info
        else:
            print(f"WARNING: Corpus file not found: {info['path']}")
    return available


def get_pdf_info(path):
    """Extract basic PDF metadata: pages, size, SHA-256, image count."""
    info = {
        "path": path,
        "size_bytes": os.path.getsize(path),
        "sha256": "",
        "pages": 0,
        "image_count": 0,
        "content_type": "unknown",
        "error": None,
    }
    try:
        # SHA-256
        h = hashlib.sha256()
        with open(path, "rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        info["sha256"] = h.hexdigest()

        # Page count and images via PyMuPDF
        doc = fitz.open(path)
        info["pages"] = doc.page_count
        total_images = 0
        for page_num in range(doc.page_count):
            page = doc[page_num]
            imgs = page.get_images(full=True)
            total_images += len(imgs)
        info["image_count"] = total_images
        doc.close()

        # Simple content type classification
        if info["image_count"] > info["pages"] * 2:
            info["content_type"] = "image-heavy"
        elif info["image_count"] == 0:
            info["content_type"] = "text-only"
        elif info["image_count"] > 0:
            info["content_type"] = "mixed"

    except Exception as e:
        info["error"] = str(e)

    return info


def print_corpus_summary():
    """Print a summary of the available corpus."""
    corpus = get_corpus()
    print("=" * 70)
    print("BENCHMARK CORPUS")
    print("=" * 70)
    for key, info in corpus.items():
        pdf_info = get_pdf_info(info["path"])
        print(f"\n[{key}] {info['description']}")
        print(f"  Path: {info['path']}")
        print(f"  Size: {pdf_info['size_bytes']:,} bytes ({pdf_info['size_bytes']/1024:.1f} KB)")
        print(f"  Pages: {pdf_info['pages']}")
        print(f"  Images: {pdf_info['image_count']}")
        print(f"  Content type: {pdf_info['content_type']}")
        print(f"  SHA-256: {pdf_info['sha256'][:16]}...")

    print(f"\n{'=' * 70}")
    print("MISSING PDFs (requested from user):")
    for m in MISSING_PDFS:
        print(f"  - {m}")
    print("=" * 70)


if __name__ == "__main__":
    print_corpus_summary()
