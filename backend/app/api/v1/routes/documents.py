"""Endpoints de la biblioteca documental."""

from __future__ import annotations

from datetime import date
from typing import Annotated, Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.models.document import DocumentVersion
from app.schemas.document import (
    DocumentList,
    DocumentRead,
    DocumentRename,
    DocumentUploadResult,
)
from app.services import documents as documents_service
from app.services.file_validation import PREVIEWABLE_MIME_TYPES

router = APIRouter(tags=["Documentos"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]


def _content_disposition(version: DocumentVersion, disposition: str) -> str:
    # La versión vigente se descarga con el nombre que el usuario le dio en la carpeta.
    document = version.document
    current = document is not None and document.current_version.id == version.id
    name = documents_service.display_name(document) if current else version.original_filename
    fallback = name.encode("ascii", "ignore").decode().replace('"', "").replace("\\", "")
    return (
        f'{disposition}; filename="{fallback or "documento"}"; '
        f"filename*=UTF-8''{quote(name, safe='')}"
    )


@router.get(
    "/assets/{asset_id}/documents",
    response_model=DocumentList,
    summary="Listar los documentos de un motor",
)
def list_documents(
    asset_id: str,
    db: DbSession,
    category: Annotated[str | None, Query(max_length=30)] = None,
    q: Annotated[str | None, Query(max_length=200)] = None,
    include_archived: Annotated[bool, Query()] = False,
) -> DocumentList:
    items = documents_service.list_documents(
        db, asset_id, category=category, q=q, include_archived=include_archived
    )
    return DocumentList(
        items=[DocumentRead.model_validate(item) for item in items], total=len(items)
    )


@router.post(
    "/assets/{asset_id}/documents",
    response_model=DocumentUploadResult,
    status_code=status.HTTP_201_CREATED,
    summary="Cargar un documento original",
)
def upload_document(
    asset_id: str,
    request: Request,
    db: DbSession,
    actor: ActorInfo,
    file: Annotated[UploadFile, File(description="Archivo original")],
    category: Annotated[str, Form(max_length=30)],
    title: Annotated[str | None, Form(max_length=255)] = None,
    document_date: Annotated[date | None, Form()] = None,
    notes: Annotated[str | None, Form(max_length=2000)] = None,
) -> DocumentUploadResult:
    document, warnings = documents_service.create_document(
        db,
        request.app.state.storage,
        asset_id,
        stream=file.file,
        filename=file.filename,
        category=category,
        title=title,
        document_date=document_date,
        notes=notes,
        actor=actor.identifier,
        max_bytes=request.app.state.settings.document_max_bytes,
    )
    return DocumentUploadResult(document=DocumentRead.model_validate(document), warnings=warnings)


@router.get(
    "/transformers/{transformer_id}/documents",
    response_model=DocumentList,
    summary="Listar los documentos de un transformador auxiliar",
)
def list_transformer_documents(
    transformer_id: str,
    db: DbSession,
    category: Annotated[str | None, Query(max_length=30)] = None,
    q: Annotated[str | None, Query(max_length=200)] = None,
    include_archived: Annotated[bool, Query()] = False,
) -> DocumentList:
    items = documents_service.list_documents(
        db,
        None,
        transformer_id=transformer_id,
        category=category,
        q=q,
        include_archived=include_archived,
    )
    return DocumentList(
        items=[DocumentRead.model_validate(item) for item in items], total=len(items)
    )


@router.post(
    "/transformers/{transformer_id}/documents",
    response_model=DocumentUploadResult,
    status_code=status.HTTP_201_CREATED,
    summary="Cargar un documento original de un transformador auxiliar",
)
def upload_transformer_document(
    transformer_id: str,
    request: Request,
    db: DbSession,
    actor: ActorInfo,
    file: Annotated[UploadFile, File(description="Archivo original")],
    category: Annotated[str, Form(max_length=30)],
    title: Annotated[str | None, Form(max_length=255)] = None,
    document_date: Annotated[date | None, Form()] = None,
    notes: Annotated[str | None, Form(max_length=2000)] = None,
) -> DocumentUploadResult:
    document, warnings = documents_service.create_document(
        db,
        request.app.state.storage,
        None,
        transformer_id=transformer_id,
        stream=file.file,
        filename=file.filename,
        category=category,
        title=title,
        document_date=document_date,
        notes=notes,
        actor=actor.identifier,
        max_bytes=request.app.state.settings.document_max_bytes,
    )
    return DocumentUploadResult(document=DocumentRead.model_validate(document), warnings=warnings)


@router.get(
    "/documents/{document_id}", response_model=DocumentRead, summary="Consultar un documento"
)
def get_document(document_id: str, db: DbSession) -> DocumentRead:
    return DocumentRead.model_validate(documents_service.get_document(db, document_id))


@router.post(
    "/documents/{document_id}/versions",
    response_model=DocumentUploadResult,
    status_code=status.HTTP_201_CREATED,
    summary="Agregar una versión sin alterar las anteriores",
)
def add_version(
    document_id: str,
    request: Request,
    db: DbSession,
    actor: ActorInfo,
    file: Annotated[UploadFile, File(description="Archivo original")],
    notes: Annotated[str | None, Form(max_length=2000)] = None,
) -> DocumentUploadResult:
    document, warnings = documents_service.add_version(
        db,
        request.app.state.storage,
        document_id,
        stream=file.file,
        filename=file.filename,
        notes=notes,
        actor=actor.identifier,
        max_bytes=request.app.state.settings.document_max_bytes,
    )
    return DocumentUploadResult(document=DocumentRead.model_validate(document), warnings=warnings)


@router.get(
    "/documents/{document_id}/versions/{version_number}/content",
    summary="Entregar el original exacto tras comprobar su hash",
    response_class=StreamingResponse,
)
def document_content(
    document_id: str,
    version_number: int,
    request: Request,
    db: DbSession,
    disposition: Annotated[Literal["attachment", "inline"], Query()] = "attachment",
) -> StreamingResponse:
    storage = request.app.state.storage
    version = documents_service.get_verified_version(db, storage, document_id, version_number)
    if version.mime_type not in PREVIEWABLE_MIME_TYPES:
        disposition = "attachment"
    return StreamingResponse(
        documents_service.iter_content(storage, version.storage_key),
        media_type=version.mime_type,
        headers={
            "Content-Disposition": _content_disposition(version, disposition),
            "Content-Length": str(version.size_bytes),
            "Content-Security-Policy": "default-src 'none'; sandbox",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.patch(
    "/documents/{document_id}",
    response_model=DocumentRead,
    summary="Cambiar el nombre de un documento (el original no se modifica)",
)
def rename_document(
    document_id: str, payload: DocumentRename, db: DbSession, actor: ActorInfo
) -> DocumentRead:
    document = documents_service.rename_document(
        db, document_id, payload.title, actor=actor.identifier
    )
    return DocumentRead.model_validate(document)


@router.post(
    "/documents/{document_id}/archive",
    response_model=DocumentRead,
    summary="Archivar un documento sin borrarlo",
)
def archive_document(document_id: str, db: DbSession, actor: ActorInfo) -> DocumentRead:
    document = documents_service.archive_document(db, document_id, actor=actor.identifier)
    return DocumentRead.model_validate(document)


@router.post(
    "/documents/{document_id}/restore",
    response_model=DocumentRead,
    summary="Restaurar un documento archivado",
)
def restore_document(document_id: str, db: DbSession, actor: ActorInfo) -> DocumentRead:
    document = documents_service.restore_document(db, document_id, actor=actor.identifier)
    return DocumentRead.model_validate(document)
