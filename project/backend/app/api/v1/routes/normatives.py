"""Sección «Normativas»: PDF de cada referencia normativa."""

from __future__ import annotations

from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, Request, Response, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.models.enums import NormativeFileKind
from app.schemas.evaluation import NormativeFileRead
from app.services import normative_files as service
from app.services.documents import iter_content

router = APIRouter(tags=["Normativas"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]


@router.post(
    "/normative-references/{reference_id}/files",
    response_model=NormativeFileRead,
    status_code=status.HTTP_201_CREATED,
    summary="Adjuntar el PDF de una norma",
)
async def add_file(
    reference_id: str,
    request: Request,
    db: DbSession,
    actor: ActorInfo,
    file: Annotated[UploadFile, File(description="PDF de la norma")],
    kind: Annotated[NormativeFileKind, Form()] = NormativeFileKind.FULL,
    title: Annotated[str | None, Form(max_length=200)] = None,
    source_url: Annotated[str | None, Form(max_length=2000)] = None,
) -> NormativeFileRead:
    content = await file.read()
    item = service.add_file(
        db,
        request.app.state.storage,
        reference_id,
        content=content,
        filename=file.filename or "norma.pdf",
        kind=kind.value,
        title=title,
        source_url=source_url,
        actor=actor.identifier,
    )
    return NormativeFileRead.model_validate(item)


@router.get("/normative-files/{file_id}/content", summary="Ver el PDF de una norma")
def file_content(
    file_id: str, request: Request, db: DbSession, download: bool = False
) -> StreamingResponse:
    item = service.get_file(db, file_id)
    disposition = "attachment" if download else "inline"
    return StreamingResponse(
        iter_content(request.app.state.storage, item.storage_key),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"{disposition}; filename=\"norma.pdf\"; "
            f"filename*=UTF-8''{quote(item.original_filename)}",
            "Content-Length": str(item.size_bytes),
        },
    )


@router.delete(
    "/normative-files/{file_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Quitar el PDF de una norma (el original se conserva)",
)
def remove_file(file_id: str, db: DbSession, actor: ActorInfo) -> Response:
    service.remove_file(db, file_id, actor=actor.identifier)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
