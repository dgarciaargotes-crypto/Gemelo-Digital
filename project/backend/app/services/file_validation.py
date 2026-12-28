"""Validación de archivos por extensión y por firma real del contenido."""

from __future__ import annotations

import re
import zipfile
from dataclasses import dataclass
from pathlib import PureWindowsPath
from typing import BinaryIO

from app.core.errors import ApiError

PREVIEWABLE_MIME_TYPES = {"application/pdf", "image/jpeg", "image/png"}

MIME_BY_EXTENSION = {
    "pdf": "application/pdf",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "png": "image/png",
    "csv": "text/csv",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}
OOXML_MAIN_PART = {"docx": "word/document.xml", "xlsx": "xl/workbook.xml"}
_CONTROL_CHARACTERS = re.compile(r"[\x00-\x1f\x7f]")


@dataclass(frozen=True)
class DetectedFile:
    filename: str
    extension: str
    mime_type: str


def safe_filename(filename: str | None) -> str:
    """Nombre solo para mostrar: sin ruta ni caracteres de control."""
    name = PureWindowsPath((filename or "").replace("/", "\\")).name
    name = _CONTROL_CHARACTERS.sub("", name).strip().strip(".")
    return name[-255:]


def _reject(message: str) -> ApiError:
    return ApiError(415, "unsupported_file", message)


def _matches_ooxml(stream: BinaryIO, extension: str) -> bool:
    try:
        with zipfile.ZipFile(stream) as archive:
            names = set(archive.namelist())
    except zipfile.BadZipFile:
        return False
    if any(name.lower().endswith("vbaproject.bin") for name in names):
        raise _reject("El archivo contiene macros y no se admite.")
    return "[Content_Types].xml" in names and OOXML_MAIN_PART[extension] in names


def detect_file(stream: BinaryIO, filename: str | None) -> DetectedFile:
    """Comprueba que el contenido corresponde a la extensión. Deja el flujo al inicio."""
    name = safe_filename(filename)
    extension = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if extension not in MIME_BY_EXTENSION:
        raise _reject("Formato no admitido. Use PDF, DOCX, XLSX, CSV, JPG, JPEG o PNG.")

    stream.seek(0)
    head = stream.read(8192)
    stream.seek(0)
    if extension == "pdf":
        valid = b"%PDF-" in head[:1024]
    elif extension in {"jpg", "jpeg"}:
        valid = head.startswith(b"\xff\xd8\xff")
    elif extension == "png":
        valid = head.startswith(b"\x89PNG\r\n\x1a\n")
    elif extension in OOXML_MAIN_PART:
        valid = head.startswith(b"PK\x03\x04") and _matches_ooxml(stream, extension)
        stream.seek(0)
    else:
        valid = bool(head) and b"\x00" not in head
    if not valid:
        raise _reject(f"El contenido del archivo no corresponde a la extensión .{extension}.")
    return DetectedFile(filename=name, extension=extension, mime_type=MIME_BY_EXTENSION[extension])
