"""Biblioteca documental: originales inmutables, versiones e integridad."""

from __future__ import annotations

import hashlib
import logging
import re
import uuid
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date
from typing import BinaryIO

from sqlalchemy import ColumnElement, or_, select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.limits import format_limit
from app.core.text import clean_text
from app.models.document import Document, DocumentVersion
from app.models.enums import DOCUMENT_CATEGORY_VALUES, DocumentStatus
from app.services import assets as assets_service
from app.services import audit
from app.services import transformers as transformers_service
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
        413, "file_too_large", f"El archivo supera el límite de {format_limit(max_bytes)}."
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


@dataclass(frozen=True)
class Owner:
    """Dueño de una carpeta: un motor (`asset`) o un transformador auxiliar."""

    kind: str
    id: str

    @property
    def noun(self) -> str:
        return "motor" if self.kind == "asset" else "transformador"

    def matches(self) -> ColumnElement[bool]:
        column = Document.asset_id if self.kind == "asset" else Document.transformer_id
        return column == self.id


def owner_of(document: Document) -> Owner:
    if document.transformer_id:
        return Owner("transformer", document.transformer_id)
    return Owner("asset", document.asset_id or "")


def _resolve_owner(session: Session, asset_id: str | None, transformer_id: str | None) -> Owner:
    if transformer_id:
        transformer = transformers_service.get_transformer(session, transformer_id)
        return Owner("transformer", transformer.id)
    return Owner("asset", assets_service.get_asset_or_404(session, asset_id or "").id)


def _duplicate_warnings(
    session: Session, owner: Owner, sha256: str, *, exclude_document_id: str | None = None
) -> list[str]:
    query = (
        select(Document.title, DocumentVersion.version_number)
        .join(DocumentVersion, DocumentVersion.document_id == Document.id)
        .where(owner.matches(), DocumentVersion.sha256 == sha256)
    )
    if exclude_document_id:
        query = query.where(Document.id != exclude_document_id)
    return [
        f"Este archivo es idéntico a «{title}» (versión {number}) de este mismo {owner.noun}."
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
    asset_id: str | None,
    *,
    transformer_id: str | None = None,
    stream: BinaryIO,
    filename: str | None,
    category: str,
    title: str | None,
    document_date: date | None,
    notes: str | None,
    actor: str,
    max_bytes: int,
) -> tuple[Document, list[str]]:
    owner = _resolve_owner(session, asset_id, transformer_id)
    if category not in DOCUMENT_CATEGORY_VALUES:
        raise ApiError(422, "invalid_category", "La categoría del documento no es válida.")
    ingested = inspect_upload(stream, filename, max_bytes=max_bytes)
    cleaned_title = clean_text(title) or ingested.detected.filename
    if len(cleaned_title) > TITLE_MAX_LENGTH:
        raise ApiError(422, "invalid_title", f"El título admite {TITLE_MAX_LENGTH} caracteres.")
    cleaned_notes = _clean_notes(notes)
    warnings = _duplicate_warnings(session, owner, ingested.sha256)

    document = Document(
        asset_id=owner.id if owner.kind == "asset" else None,
        transformer_id=owner.id if owner.kind == "transformer" else None,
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
        entity_type=owner.kind,
        entity_id=owner.id,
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
    warnings = _duplicate_warnings(session, owner_of(document), ingested.sha256)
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
        entity_type=owner_of(document).kind,
        entity_id=owner_of(document).id,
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
    asset_id: str | None,
    *,
    transformer_id: str | None = None,
    category: str | None = None,
    q: str | None = None,
    include_archived: bool = False,
) -> list[Document]:
    owner = _resolve_owner(session, asset_id, transformer_id)
    query = select(Document).where(owner.matches())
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
        entity_type=owner_of(document).kind,
        entity_id=owner_of(document).id,
        action=action,
        actor=actor,
        changes={"document_id": document.id, "title": document.title},
    )
    session.commit()
    session.refresh(document)
    return document


# Caracteres que Windows no admite en un nombre de archivo.
_INVALID_NAME = re.compile(r'[\\/:*?"<>|\x00-\x1f]')


def _dotted(document: Document) -> str:
    """Extensión del archivo vigente con punto («.pdf»); se guarda sin él."""
    extension = document.current_version.extension if document.versions else ""
    return f".{extension.lstrip('.')}" if extension else ""


def display_name(document: Document) -> str:
    """Nombre visible y de descarga: el título con la extensión del archivo vigente."""
    extension = _dotted(document)
    title = document.title
    if extension and not title.lower().endswith(extension.lower()):
        return f"{title}{extension}"
    return title


def rename_document(session: Session, document_id: str, title: str, *, actor: str) -> Document:
    """Cambia el nombre visible. El original y sus versiones no se modifican."""
    document = get_document(session, document_id)
    cleaned = clean_text(title) or ""
    extension = _dotted(document)
    if extension and not cleaned.lower().endswith(extension.lower()):
        cleaned = f"{cleaned}{extension}"
    stem = cleaned[: -len(extension)] if extension else cleaned
    if not stem.strip(" ."):
        raise ApiError(422, "invalid_title", "Escriba un nombre para el archivo.")
    if _INVALID_NAME.search(cleaned):
        raise ApiError(422, "invalid_title", 'El nombre no puede contener \\ / : * ? " < > |.')
    if len(cleaned) > TITLE_MAX_LENGTH:
        raise ApiError(422, "invalid_title", f"El nombre admite {TITLE_MAX_LENGTH} caracteres.")
    if cleaned == document.title:
        return document
    taken = session.scalar(
        select(Document.id).where(
            owner_of(document).matches(),
            Document.id != document.id,
            Document.status == DocumentStatus.ACTIVE.value,
            Document.title.ilike(cleaned),
        )
    )
    if taken:
        raise ApiError(409, "name_taken", f"Ya hay un archivo llamado «{cleaned}» en esta carpeta.")
    previous = document.title
    document.title = cleaned
    audit.record(
        session,
        entity_type=owner_of(document).kind,
        entity_id=owner_of(document).id,
        action="document_renamed",
        actor=actor,
        changes={"document_id": document.id, "before": previous, "after": cleaned},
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
        raise ApiError(500, "document_missing", "El archivo original no está disponible.") from exc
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
