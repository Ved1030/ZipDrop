#!/usr/bin/env python3
"""PDF-to-XLSX entry point. Uses existing pdfplumber/openpyxl dependencies."""
import json
import os
import platform
import sys
from importlib.metadata import PackageNotFoundError, version

try:
    import pdfplumber
    import openpyxl
    from pdfminer.pdfparser import PDFSyntaxError
    from pdfminer.pdfdocument import PDFPasswordIncorrect
    from pdf_excel_layout import TableStructureError, extract_page_tables, merge_continuations, write_workbook
    IMPORT_ERROR = None
except Exception as exc:
    IMPORT_ERROR = exc


def check_environment():
    if IMPORT_ERROR:
        return {"success": False, "executable": sys.executable,
                "python_version": platform.python_version(), "error": str(IMPORT_ERROR), "warnings": []}
    versions = {}
    for package in ("pdfplumber", "openpyxl"):
        try:
            versions[package + "_version"] = version(package)
        except PackageNotFoundError:
            versions[package + "_version"] = "unknown"
    return {"success": True, "executable": sys.executable,
            "python_version": platform.python_version(), **versions, "warnings": []}


def convert_pdf_to_excel(input_path, output_path):
    if IMPORT_ERROR:
        return {"success": False, "code": "MISSING_DEPENDENCY", "error": str(IMPORT_ERROR)}
    try:
        tables, details, image_only_pages = [], [], []
        with pdfplumber.open(input_path) as document:
            total_pages = len(document.pages)
            if not total_pages:
                return {"success": False, "code": "INVALID_INPUT", "error": "PDF has no pages."}
            for page in document.pages:
                found, has_text = extract_page_tables(page, details)
                if not has_text and page.images:
                    image_only_pages.append(page.page_number)
                tables.extend(found)
                # pdfplumber otherwise retains every parsed page's objects.
                page.flush_cache()
        if image_only_pages:
            return {"success": False, "code": "OCR_REQUIRED",
                    "error": "This PDF contains image-only pages without selectable text. OCR is required before their tables can be extracted."}
        if not tables:
            return {"success": False, "code": "NO_TABLES_FOUND",
                    "error": "No reliable table structure was detected. Ordinary paragraphs are not converted into guessed spreadsheet columns."}
        pages_with_tables = len({table.start_page for table in tables})
        merged = merge_continuations(tables)
        write_workbook(merged, output_path, details)
        return {"success": True, "output_path": output_path, "table_count": len(merged),
                "total_pages": total_pages, "pages_with_tables": pages_with_tables,
                "tables": [{"rows": len(t.data), "columns": len(t.columns) - 1,
                            "start_page": t.start_page, "end_page": t.end_page, "method": t.method} for t in merged]}
    except TableStructureError as exc:
        return {"success": False, "code": "TABLE_STRUCTURE_UNCLEAR", "error": str(exc)}
    except PDFPasswordIncorrect:
        return {"success": False, "code": "PASSWORD_PROTECTED", "error": "Open an authorized, password-unlocked PDF before converting it."}
    except PDFSyntaxError:
        return {"success": False, "code": "INVALID_INPUT", "error": "The PDF is damaged or invalid and could not be read."}
    except Exception as exc:
        return {"success": False, "code": "CONVERSION_FAILED", "error": "PDF table extraction failed: " + str(exc)}


def main():
    if len(sys.argv) == 2 and sys.argv[1] == "--check":
        print(json.dumps(check_environment()))
        return
    if len(sys.argv) != 3 or not os.path.isfile(sys.argv[1]):
        result = {"success": False, "code": "INVALID_INPUT", "error": "Provide an existing PDF input and an XLSX output path."}
    else:
        result = convert_pdf_to_excel(sys.argv[1], sys.argv[2])
    print(json.dumps(result, ensure_ascii=True))
    if not result["success"]:
        # BaseConverter preserves stderr on a nonzero subprocess exit. Keep a
        # machine-readable error there so the wrapper can return the real cause.
        print(json.dumps({key: result[key] for key in ("success", "code", "error")}), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
