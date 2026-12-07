#!/usr/bin/env python3
"""
Validation checks that every compression candidate must pass.
"""
import os
import fitz  # PyMuPDF
import pikepdf
import pypdfium2 as pdfium


def validate_pdf(input_path, output_path):
    """
    Run all validation checks on a compressed PDF output.
    Returns (is_valid, details_dict) where details_dict contains per-check results.
    """
    details = {
        "opens": False,
        "page_count_preserved": False,
        "page_dimensions_preserved": False,
        "rotation_preserved": False,
        "text_preserved": False,
        "annotations_preserved": False,
        "links_preserved": False,
        "fonts_preserved": False,
        "not_inflated": False,
        "error": None,
    }

    try:
        # 1. Opens successfully
        out_doc = fitz.open(output_path)
        details["opens"] = True

        in_doc = fitz.open(input_path)

        # 2. Page count preserved
        details["page_count_preserved"] = (out_doc.page_count == in_doc.page_count)

        # 3. Page dimensions preserved
        dims_match = True
        for i in range(min(in_doc.page_count, out_doc.page_count)):
            r1 = in_doc[i].rect
            r2 = out_doc[i].rect
            if r1.width != r2.width or r1.height != r2.height:
                dims_match = False
                break
        details["page_dimensions_preserved"] = dims_match

        # 4. Rotation preserved
        rot_match = True
        for i in range(min(in_doc.page_count, out_doc.page_count)):
            if in_doc[i].rotation != out_doc[i].rotation:
                rot_match = False
                break
        details["rotation_preserved"] = rot_match

        # 5. Text preserved (searchable text)
        text_match = True
        in_text = ""
        out_text = ""
        for i in range(min(in_doc.page_count, out_doc.page_count)):
            in_text += in_doc[i].get_text()
            out_text += out_doc[i].get_text()
        # Normalize whitespace for comparison
        in_norm = " ".join(in_text.split())
        out_norm = " ".join(out_text.split())
        if in_norm and out_norm:
            # Check if output text is at least 95% of input
            ratio = len(out_norm) / len(in_norm) if len(in_norm) > 0 else 0
            text_match = ratio >= 0.95
        details["text_preserved"] = text_match
        details["text_ratio"] = round(ratio, 4) if in_norm else None

        # 6. Annotations preserved
        ann_match = True
        for i in range(min(in_doc.page_count, out_doc.page_count)):
            try:
                in_anns = list(in_doc[i].annots or [])
            except Exception:
                in_anns = []
            try:
                out_anns = list(out_doc[i].annots or [])
            except Exception:
                out_anns = []
            if len(in_anns) != len(out_anns):
                ann_match = False
                break
        details["annotations_preserved"] = ann_match

        # 7. Links preserved
        links_match = True
        for i in range(min(in_doc.page_count, out_doc.page_count)):
            in_links = list(in_doc[i].get_links() or [])
            out_links = list(out_doc[i].get_links() or [])
            if len(in_links) != len(out_links):
                links_match = False
                break
        details["links_preserved"] = links_match

        out_doc.close()
        in_doc.close()

        # 8. Fonts preserved (via pikepdf)
        try:
            with pikepdf.open(input_path) as in_pdf, pikepdf.open(output_path) as out_pdf:
                in_fonts = set()
                out_fonts = set()
                for i in range(min(len(in_pdf.pages), len(out_pdf.pages))):
                    in_res = in_pdf.pages[i].get("/Resources", {})
                    out_res = out_pdf.pages[i].get("/Resources", {})
                    in_font = in_res.get("/Font", {})
                    out_font = out_res.get("/Font", {})
                    if in_font is not None:
                        for k in in_font.keys():
                            in_fonts.add(str(k))
                    if out_font is not None:
                        for k in out_font.keys():
                            out_fonts.add(str(k))
                details["fonts_preserved"] = (in_fonts == out_fonts)
                details["input_fonts"] = sorted(in_fonts)
                details["output_fonts"] = sorted(out_fonts)
        except Exception as e:
            details["fonts_preserved"] = False
            details["fonts_error"] = str(e)

        # 9. Not inflated
        in_size = os.path.getsize(input_path)
        out_size = os.path.getsize(output_path)
        details["not_inflated"] = out_size <= in_size
        details["input_size"] = in_size
        details["output_size"] = out_size

    except Exception as e:
        details["error"] = str(e)

    all_pass = (
        details["opens"]
        and details["page_count_preserved"]
        and details["page_dimensions_preserved"]
        and details["rotation_preserved"]
        and details["text_preserved"]
        and details["annotations_preserved"]
        and details["links_preserved"]
        and details["fonts_preserved"]
        and details["not_inflated"]
    )
    details["all_pass"] = all_pass
    return all_pass, details


def validate_target_achieved(output_path, target_kb):
    """
    Check if the output PDF meets the strict target size.
    target_kb is in decimal KB (1 KB = 1000 bytes).
    """
    target_bytes = target_kb * 1000
    actual_size = os.path.getsize(output_path)
    return actual_size <= target_bytes, actual_size, target_bytes


if __name__ == "__main__":
    import sys
    if len(sys.argv) >= 3:
        valid, details = validate_pdf(sys.argv[1], sys.argv[2])
        print(f"Valid: {valid}")
        for k, v in details.items():
            print(f"  {k}: {v}")
    else:
        print("Usage: python validation.py <input.pdf> <output.pdf>")
