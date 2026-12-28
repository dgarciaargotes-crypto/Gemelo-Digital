"""Sección «Normativas»: PDF adjuntos a cada referencia normativa.

Cada norma puede tener su vista previa oficial (el extracto gratuito que publica
el organismo o un distribuidor autorizado) y la copia completa que la
organización haya adquirido. El PDF se guarda tal cual con su SHA-256; quitarlo
lo oculta de la sección y deja el original en el almacenamiento.
"""

from __future__ import annotations

import hashlib
import io
import re
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.enums import NormativeFileKind
from app.models.evaluation import NormativeFile
from app.models.test import utc_now
from app.services import audit
from app.services.test_evaluations import get_reference_or_404
from app.storage.base import StorageProvider, storage_key_for

PDF_MAGIC = b"%PDF-"
TITLE_MAX_LENGTH = 200
_SPACES = re.compile(r"\s+")

KIND_TITLES = {
    NormativeFileKind.PREVIEW.value: "Vista previa oficial",
    NormativeFileKind.FULL.value: "Norma completa",
    NormativeFileKind.OTHER.value: "Documento",
}


def _page_count(content: bytes) -> int | None:
    try:
        import pymupdf

        with pymupdf.open(stream=content, filetype="pdf") as document:
            return int(document.page_count)
    except Exception:  # noqa: BLE001 - el conteo es informativo; el PDF ya se validó
        return None


def _clean_title(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = _SPACES.sub(" ", value).strip()
    return cleaned[:TITLE_MAX_LENGTH] or None


def add_file(
    session: Session,
    storage: StorageProvider,
    reference_id: str,
    *,
    content: bytes,
    filename: str,
    kind: str,
    title: str | None,
    source_url: str | None,
    actor: str,
) -> NormativeFile:
    reference = get_reference_or_404(session, reference_id)
    if kind not in KIND_TITLES:
        raise ApiError(422, "invalid_kind", "Tipo de archivo de norma no válido.")
    if not content:
        raise ApiError(422, "empty_file", "El archivo está vacío.")
    if not content.startswith(PDF_MAGIC):
        raise ApiError(415, "not_a_pdf", "La norma debe ser un archivo PDF.")

    sha256 = hashlib.sha256(content).hexdigest()
    duplicate = session.scalar(
        select(NormativeFile).where(
            NormativeFile.reference_id == reference.id,
            NormativeFile.sha256 == sha256,
            NormativeFile.status == "active",
        )
    )
    if duplicate is not None:
        raise ApiError(
            409,
            "normative_file_duplicate",
            f"Este PDF ya está adjunto a {reference.code} como «{duplicate.title}».",
        )

    file_id = str(uuid.uuid4())
    key = storage_key_for(file_id)
    stored = storage.put(io.BytesIO(content), key)
    if stored.sha256 != sha256:
        raise ApiError(
            500, "storage_integrity_error", "El archivo cambió durante el almacenamiento."
        )

    item = NormativeFile(
        id=file_id,
        reference_id=reference.id,
        kind=kind,
        title=_clean_title(title) or f"{KIND_TITLES[kind]} · {reference.code}",
        original_filename=(filename or "norma.pdf")[:255],
        size_bytes=len(content),
        sha256=sha256,
        page_count=_page_count(content),
        storage_provider=storage.name,
        storage_key=key,
        source_url=(source_url or "").strip() or None,
        uploaded_by=actor,
    )
    session.add(item)
    audit.record(
        session,
        entity_type="normative_file",
        entity_id=file_id,
        action="normative_file_added",
        actor=actor,
        changes={
            "reference": reference.code,
            "kind": kind,
            "filename": item.original_filename,
            "sha256": sha256,
            "source_url": item.source_url,
        },
    )
    session.commit()
    session.refresh(item)
    return item


def get_file(session: Session, file_id: str, *, include_removed: bool = False) -> NormativeFile:
    item = session.get(NormativeFile, file_id)
    if item is None or (item.status != "active" and not include_removed):
        raise ApiError(404, "normative_file_not_found", "El PDF de la norma no existe.")
    return item


def remove_file(session: Session, file_id: str, *, actor: str) -> None:
    item = get_file(session, file_id)
    item.status = "removed"
    item.removed_by = actor
    item.removed_at = utc_now()
    audit.record(
        session,
        entity_type="normative_file",
        entity_id=item.id,
        action="normative_file_removed",
        actor=actor,
        changes={"reference": item.reference.code, "title": item.title, "sha256": item.sha256},
    )
    session.commit()
