"""Biblioteca documental: originales inmutables, versiones e integridad."""

from __future__ import annotations

import hashlib
import logging
import uuid
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date
from typing import BinaryIO

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.text import clean_text
from app.models.document import Document, DocumentVersion
from app.models.enums import DOCUMENT_CATEGORY_VALUES, DocumentStatus
from app.services import assets as assets_service
from app.services import audit
from app.services.file_validation import DetectedFile, detect_file
from app.storage.base import CHUNK_SIZE, StorageError, StorageProvider, storage_key_for

logger = logging.getLogger(__name__)

TITLE_MAX_LENGTH = 255
NOTES_MAX_LENGTH = 2000


@dataclass(frozen=True)
class IngestedFile:
    detected: DetectedFile
    size_bytes: int
    sha256: str


def _too_large(max_bytes: int) -> ApiError:
    return ApiError(
        413, "file_too_large", f"El archivo supera el límite de {max_bytes // (1024 * 1024)} MB."
    )


def inspect_upload(stream: BinaryIO, filename: str | None, *, max_bytes: int) -> IngestedFile:
    """Mide, calcula el hash y valida el archivo antes de escribir el original."""
    digest = hashlib.sha256()
    size = 0
    stream.seek(0)
    while chunk := stream.read(CHUNK_SIZE):
        size += len(chunk)
        if size > max_bytes:
            raise _too_large(max_bytes)
        digest.update(chunk)
    if size == 0:
        raise ApiError(422, "empty_file", "El archivo está vacío.")
    detected = detect_file(stream, filename)
    stream.seek(0)
    return IngestedFile(detected=detected, size_bytes=size, sha256=digest.hexdigest())


def _store(
    session: Session,
    storage: StorageProvider,
    stream: BinaryIO,
    document: Document,
    ingested: IngestedFile,
    *,
    version_number: int,
    notes: str | None,
    actor: str,
) -> DocumentVersion:
    version_id = str(uuid.uuid4())
    key = storage_key_for(version_id)
    version = DocumentVersion(
        id=version_id,
        document_id=document.id,
        version_number=version_number,
        original_filename=ingested.detected.filename,
        mime_type=ingested.detected.mime_type,
        extension=ingested.detected.extension,
        size_bytes=ingested.size_bytes,
        sha256=ingested.sha256,
        storage_provider=storage.name,
        storage_key=key,
        uploaded_by=actor,
        notes=notes,
    )
    session.add(version)
    session.flush()
    stored = storage.put(stream, key)
    if stored.sha256 != ingested.sha256:
        raise ApiError(
            500, "document_integrity_error", "El archivo cambió durante el almacenamiento."
        )
    return version


def _duplicate_warnings(
    session: Session, asset_id: str, sha256: str, *, exclude_document_id: str | None = None
) -> list[str]:
    query = (
        select(Document.title, DocumentVersion.version_number)
        .join(DocumentVersion, DocumentVersion.document_id == Document.id)
        .where(Document.asset_id == asset_id, DocumentVersion.sha256 == sha256)
    )
    if exclude_document_id:
        query = query.where(Document.id != exclude_document_id)
    return [
        f"Este archivo es idéntico a «{title}» (versión {number}) de este mismo motor."
        for title, number in session.execute(query).all()
    ]


def _clean_notes(notes: str | None) -> str | None:
    cleaned = clean_text(notes)
    if cleaned and len(cleaned) > NOTES_MAX_LENGTH:
        raise ApiError(422, "invalid_notes", f"Las notas admiten {NOTES_MAX_LENGTH} caracteres.")
    return cleaned


def create_document(
    session: Session,
    storage: StorageProvider,
    asset_id: str,
    *,
    stream: BinaryIO,
    filename: str | None,
    category: str,
    title: str | None,
    document_date: date | None,
    notes: str | None,
    actor: str,
    max_bytes: int,
) -> tuple[Document, list[str]]:
    asset = assets_service.get_asset_or_404(session, asset_id)
    if category not in DOCUMENT_CATEGORY_VALUES:
        raise ApiError(422, "invalid_category", "La categoría del documento no es válida.")
    ingested = inspect_upload(stream, filename, max_bytes=max_bytes)
    cleaned_title = clean_text(title) or ingested.detected.filename
    if len(cleaned_title) > TITLE_MAX_LENGTH:
        raise ApiError(422, "invalid_title", f"El título admite {TITLE_MAX_LENGTH} caracteres.")
    cleaned_notes = _clean_notes(notes)
    warnings = _duplicate_warnings(session, asset.id, ingested.sha256)

    document = Document(
        asset_id=asset.id,
        category=category,
        title=cleaned_title,
        document_date=document_date,
        created_by=actor,
    )
    session.add(document)
    session.flush()
    version = _store(
        session,
        storage,
        stream,
        document,
        ingested,
        version_number=1,
        notes=cleaned_notes,
        actor=actor,
    )
    audit.record(
        session,
        entity_type="asset",
        entity_id=asset.id,
        action="document_uploaded",
        actor=actor,
        changes={
            "document_id": document.id,
            "title": document.title,
            "filename": version.original_filename,
            "sha256": version.sha256,
        },
    )
    session.commit()
    session.refresh(document)
    return document, warnings


def get_document(session: Session, document_id: str) -> Document:
    document = session.get(Document, document_id)
    if document is None:
        raise ApiError(404, "document_not_found", "El documento solicitado no existe.")
    return document


def add_version(
    session: Session,
    storage: StorageProvider,
    document_id: str,
    *,
    stream: BinaryIO,
    filename: str | None,
    notes: str | None,
    actor: str,
    max_bytes: int,
) -> tuple[Document, list[str]]:
    document = get_document(session, document_id)
    if document.status != DocumentStatus.ACTIVE.value:
        raise ApiError(
            409, "document_archived", "Restaure el documento antes de agregar una versión."
        )
    ingested = inspect_upload(stream, filename, max_bytes=max_bytes)
    cleaned_notes = _clean_notes(notes)
    if ingested.sha256 == document.current_version.sha256:
        raise ApiError(
            409, "document_version_unchanged", "El archivo es idéntico a la versión vigente."
        )
    warnings = _duplicate_warnings(session, document.asset_id, ingested.sha256)
    number = document.current_version.version_number + 1
    version = _store(
        session,
        storage,
        stream,
        document,
        ingested,
        version_number=number,
        notes=cleaned_notes,
        actor=actor,
    )
    audit.record(
        session,
        entity_type="asset",
        entity_id=document.asset_id,
        action="document_version_added",
        actor=actor,
        changes={
            "document_id": document.id,
            "title": document.title,
            "version": number,
            "filename": version.original_filename,
            "sha256": version.sha256,
        },
    )
    session.commit()
    session.refresh(document)
    return document, warnings


def list_documents(
    session: Session,
    asset_id: str,
    *,
    category: str | None = None,
    q: str | None = None,
    include_archived: bool = False,
) -> list[Document]:
    assets_service.get_asset_or_404(session, asset_id)
    query = select(Document).where(Document.asset_id == asset_id)
    if not include_archived:
        query = query.where(Document.status == DocumentStatus.ACTIVE.value)
    if category:
        if category not in DOCUMENT_CATEGORY_VALUES:
            raise ApiError(422, "invalid_category", "La categoría del documento no es válida.")
        query = query.where(Document.category == category)
    if q and q.strip():
        term = q.strip()
        names = select(DocumentVersion.document_id).where(
            DocumentVersion.original_filename.icontains(term, autoescape=True)
        )
        query = query.where(
            or_(Document.title.icontains(term, autoescape=True), Document.id.in_(names))
        )
    return list(
        session.scalars(query.order_by(Document.created_at.desc(), Document.id)).unique().all()
    )


def _set_status(
    session: Session, document_id: str, *, status: str, action: str, actor: str
) -> Document:
    document = get_document(session, document_id)
    if document.status == status:
        return document
    document.status = status
    audit.record(
        session,
        entity_type="asset",
        entity_id=document.asset_id,
        action=action,
        actor=actor,
        changes={"document_id": document.id, "title": document.title},
    )
    session.commit()
    session.refresh(document)
    return document


def archive_document(session: Session, document_id: str, *, actor: str) -> Document:
    return _set_status(
        session,
        document_id,
        status=DocumentStatus.ARCHIVED.value,
        action="document_archived",
        actor=actor,
    )


def restore_document(session: Session, document_id: str, *, actor: str) -> Document:
    return _set_status(
        session,
        document_id,
        status=DocumentStatus.ACTIVE.value,
        action="document_restored",
        actor=actor,
    )


def get_verified_version(
    session: Session, storage: StorageProvider, document_id: str, version_number: int
) -> DocumentVersion:
    """Devuelve la versión solo si el original conserva el hash registrado."""
    version = session.scalar(
        select(DocumentVersion).where(
            DocumentVersion.document_id == document_id,
            DocumentVersion.version_number == version_number,
        )
    )
    if version is None:
        raise ApiError(404, "document_version_not_found", "La versión solicitada no existe.")
    digest = hashlib.sha256()
    try:
        with storage.get(version.storage_key) as stream:
            while chunk := stream.read(CHUNK_SIZE):
                digest.update(chunk)
    except StorageError as exc:
        logger.error("Original ausente para la versión %s", version.id)
        raise ApiError(
            500, "document_missing", "El archivo original no está disponible."
        ) from exc
    if digest.hexdigest() != version.sha256:
        logger.error("Hash distinto en la versión %s", version.id)
        raise ApiError(
            500,
            "document_integrity_error",
            "El archivo almacenado no coincide con su hash registrado. No se entrega.",
        )
    return version


def iter_content(storage: StorageProvider, key: str) -> Iterator[bytes]:
    with storage.get(key) as stream:
        while chunk := stream.read(CHUNK_SIZE):
            yield chunk
