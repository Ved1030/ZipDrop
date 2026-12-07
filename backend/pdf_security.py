import json
import secrets
import sys

import pikepdf


class Rejected(Exception):
    pass


def geometry(pdf):
    return [(tuple(page.mediabox), tuple(page.cropbox), page.obj.get("/Rotate", 0))
            for page in pdf.pages]


def process(source, destination, options):
    mode = options["mode"]
    password = options["password"]
    unlock = mode in ("unlock", "restrictions")
    if not unlock:
        revision = options["revision"]
        if not password or password != options["confirmation"]:
            raise Rejected("PASSWORD_CONFIRMATION")
        if revision == 4 and (not all(" " <= char <= "~" for char in password) or len(password) > 32):
            raise Rejected("PASSWORD_LIMIT")
        if "\x00" in password or len(password.encode("utf-8")) > 127:
            raise Rejected("PASSWORD_LIMIT")
    with pikepdf.open(source, password=password if unlock else "", attempt_recovery=False) as pdf:
        if any(isinstance(obj, pikepdf.Dictionary) and
               ("/ByteRange" in obj or obj.get("/Type") in ("/Sig", "/DocTimeStamp"))
               for obj in pdf.objects):
            raise Rejected("SIGNED")
        if not pdf.pages:
            raise Rejected("INVALID_PDF")
        before = geometry(pdf)
        allowed = pdf.allow
        if unlock:
            if not pdf.is_encrypted:
                raise Rejected("NOT_ENCRYPTED")
            if not pdf.owner_password_matched and (mode == "restrictions" or not all(allowed)):
                raise Rejected("OWNER_REQUIRED")
            pdf.save(destination, encryption=False, compress_streams=False)
        else:
            if pdf.is_encrypted:
                raise Rejected("ALREADY_ENCRYPTED")
            blocks = options["blocks"] if mode == "restrict" else []
            edit = "editing" not in blocks
            print_allowed = "printing" not in blocks
            allowed = pikepdf.Permissions(
                extract="copying" not in blocks, print_lowres=print_allowed, print_highres=print_allowed,
                modify_annotation=edit, modify_assembly=edit, modify_form=edit, modify_other=edit,
            )
            owner = password if mode == "restrict" else secrets.token_hex(16)
            user = "" if mode == "restrict" else password
            pdf.save(destination, compress_streams=False, encryption=pikepdf.Encryption(
                owner=owner, user=user, R=revision, aes=True, allow=allowed,
            ))
    with pikepdf.open(destination, password=password if not unlock else "", attempt_recovery=False) as output:
        if geometry(output) != before or output.is_encrypted == unlock:
            raise Rejected("VERIFY_FAILED")
        if not unlock:
            if output.encryption.R != revision or output.encryption.bits != (256 if revision == 6 else 128):
                raise Rejected("VERIFY_FAILED")
            if output.allow != allowed or not (
                output.owner_password_matched if mode == "restrict" else output.user_password_matched
            ):
                raise Rejected("VERIFY_FAILED")
    if not unlock:
        try:
            with pikepdf.open(destination, attempt_recovery=False) as output:
                if mode != "restrict" or not output.user_password_matched:
                    raise Rejected("VERIFY_FAILED")
        except pikepdf.PasswordError:
            if mode == "restrict":
                raise Rejected("VERIFY_FAILED") from None


if __name__ == "__main__":
    try:
        process(sys.argv[1], sys.argv[2], json.load(sys.stdin))
        status = "OK"
    except Rejected as error:
        status = error.args[0]
    except pikepdf.PasswordError:
        status = "WRONG_PASSWORD"
    except pikepdf.PdfError as error:
        status = "UNSUPPORTED" if any(term in str(error).lower() for term in (
            "unsupported encryption", "unknown encryption", "unsupported security", "encryption filter"
        )) else "INVALID_PDF"
    except Exception:
        status = "VERIFY_FAILED"
    print(json.dumps({"status": status}))
