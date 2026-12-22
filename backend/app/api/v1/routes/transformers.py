"""Endpoints de la hoja de vida de los transformadores auxiliares (ADR-027)."""

from __future__ import annotations

from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Request, Response, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.models.transformer import Transformer, TransformerImport, TransformerSample
from app.schemas.transformer import (
    CommentCreate,
    CommentList,
    CommentRead,
    SampleCreate,
    SampleList,
    SampleRead,
    SampleValueRead,
    TransformerDetail,
    TransformerImportRead,
    TransformerList,
    TransformerParameterRead,
    TransformerSummary,
)
from app.services import transformer_report as report_service
from app.services import transformers as service
from app.services.documents import iter_content
from app.services.transformer_catalog import INPUT_KEYS, PARAMETERS

router = APIRouter(tags=["Transformadores"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]
MAX_WORKBOOK_BYTES = 60 * 1024 * 1024


def _summary(db: Session, transformer: Transformer) -> dict:
    dates = [s.sample_date for s in transformer.samples]
    return {
        "id": transformer.id,
        "code": transformer.code,
        "name": transformer.name,
        "unit_code": service.unit_code(db, transformer),
        "nameplate": transformer.nameplate or [],
        "sample_count": len(dates),
        "first_date": min(dates) if dates else None,
        "last_date": max(dates) if dates else None,
    }


def _import_read(record: TransformerImport) -> TransformerImportRead:
    return TransformerImportRead(
        id=record.id,
        original_filename=record.original_filename,
        workbook_title=record.workbook_title,
        sample_count=record.sample_count,
        warnings=record.warnings or [],
        sheet_comments=record.sheet_comments or {},
        notes=record.notes or [],
        imported_by=record.imported_by,
        imported_at=record.imported_at,
    )


def _sample_read(sample: TransformerSample) -> SampleRead:
    return SampleRead(
        id=sample.id,
        sample_date=sample.sample_date,
        sequence=sample.sequence,
        source=sample.source,
        laboratory=sample.laboratory,
        report_ref=sample.report_ref,
        comment=sample.comment,
        created_by=sample.created_by,
        created_at=sample.created_at,
        values=[
            SampleValueRead(
                parameter=v.parameter,
                value=v.value,
                text=v.text,
                note=v.note,
                source_ref=v.source_ref,
            )
            for v in sample.values
        ],
    )


@router.get("/transformers", response_model=TransformerList, summary="Transformadores auxiliares")
def list_transformers(db: DbSession) -> TransformerList:
    items = [TransformerSummary(**_summary(db, t)) for t in service.list_transformers(db)]
    return TransformerList(items=items, total=len(items))


@router.get(
    "/transformers/{transformer_id}",
    response_model=TransformerDetail,
    summary="Transformador con placa, criterios de la hoja de vida y catálogo de parámetros",
)
def get_transformer(transformer_id: str, db: DbSession) -> TransformerDetail:
    transformer = service.get_transformer(db, transformer_id)
    record = service.active_import(db, transformer.id)
    return TransformerDetail(
        **_summary(db, transformer),
        criteria=transformer.criteria or [],
        parameters=[
            TransformerParameterRead(
                key=p.key,
                label=p.label,
                unit=p.unit,
                group=p.group,
                tab=p.tab,
                kind=p.kind,
                input=p.key in INPUT_KEYS,
                ratio=list(p.ratio) if p.ratio else None,
            )
            for p in PARAMETERS
        ],
        active_import=_import_read(record) if record else None,
    )


@router.get(
    "/transformers/{transformer_id}/samples",
    response_model=SampleList,
    summary="Muestras de aceite del transformador, de la más antigua a la más reciente",
)
def list_samples(transformer_id: str, db: DbSession) -> SampleList:
    items = [_sample_read(s) for s in service.list_samples(db, transformer_id)]
    return SampleList(items=items, total=len(items))


@router.post(
    "/transformers/{transformer_id}/samples",
    response_model=SampleRead,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar a mano una prueba nueva (las relaciones de gases se calculan)",
)
def create_sample(
    transformer_id: str, payload: SampleCreate, db: DbSession, actor: ActorInfo
) -> SampleRead:
    sample = service.create_manual_sample(
        db, transformer_id, payload.model_dump(), actor=actor.identifier
    )
    return _sample_read(sample)


@router.delete(
    "/transformer-samples/{sample_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Eliminar una prueba digitada (queda en la auditoría)",
)
def delete_sample(sample_id: str, db: DbSession, actor: ActorInfo) -> Response:
    service.delete_sample(db, sample_id, actor=actor.identifier)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/transformers/{transformer_id}/comments",
    response_model=CommentList,
    summary="Comentarios: los escritos en la aplicación y los que trae la hoja de vida",
)
def list_comments(transformer_id: str, db: DbSession) -> CommentList:
    items = [CommentRead(**c) for c in service.list_comments(db, transformer_id)]
    return CommentList(items=items, total=len(items))


@router.post(
    "/transformers/{transformer_id}/comments",
    response_model=CommentRead,
    status_code=status.HTTP_201_CREATED,
    summary="Escribir un comentario con fecha sobre un tema de la hoja de vida",
)
def create_comment(
    transformer_id: str, payload: CommentCreate, db: DbSession, actor: ActorInfo
) -> CommentRead:
    comment = service.create_comment(
        db, transformer_id, payload.model_dump(), actor=actor.identifier
    )
    return CommentRead(
        id=comment.id,
        topic=comment.topic,
        comment_date=comment.comment_date,
        body=comment.body,
        author=comment.author,
        source="app",
        source_ref=None,
        parameter=None,
        deletable=True,
        created_at=comment.created_at,
    )


@router.delete(
    "/transformer-comments/{comment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Eliminar un comentario escrito en la aplicación (queda en la auditoría)",
)
def delete_comment(comment_id: str, db: DbSession, actor: ActorInfo) -> Response:
    service.delete_comment(db, comment_id, actor=actor.identifier)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/transformers/{transformer_id}/imports",
    response_model=TransformerImportRead,
    status_code=status.HTTP_201_CREATED,
    summary="Importar la hoja de vida en Excel (.xlsx); reemplaza la importación anterior",
)
async def import_workbook(
    transformer_id: str,
    request: Request,
    db: DbSession,
    actor: ActorInfo,
    file: Annotated[UploadFile, File(description="Hoja de vida del transformador (.xlsx)")],
) -> TransformerImportRead:
    content = await file.read()
    if not content:
        raise ApiError(422, "empty_file", "El archivo está vacío.")
    if len(content) > MAX_WORKBOOK_BYTES:
        raise ApiError(413, "file_too_large", "El libro supera el tamaño máximo (60 MB).")
    record = service.import_workbook(
        db,
        request.app.state.storage,
        transformer_id,
        content=content,
        filename=file.filename or "hoja-de-vida.xlsx",
        actor=actor.identifier,
    )
    return _import_read(record)


@router.get(
    "/transformer-imports/{import_id}/file",
    summary="Descargar el libro de Excel original importado",
)
def download_import(import_id: str, request: Request, db: DbSession) -> StreamingResponse:
    record = db.get(TransformerImport, import_id)
    if record is None:
        raise ApiError(404, "import_not_found", "Importación no encontrada.")
    filename = record.original_filename.replace('"', "")
    return StreamingResponse(
        iter_content(request.app.state.storage, record.storage_key),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}"},
    )


class ReportRequest(BaseModel):
    """Variables del informe (vacío = informe completo) y periodo en años (vacío = todo)."""

    parameters: list[Annotated[str, Field(max_length=40)]] | None = Field(
        default=None, max_length=40
    )
    year_from: int | None = Field(default=None, ge=1900, le=2200)
    year_to: int | None = Field(default=None, ge=1900, le=2200)


@router.post(
    "/transformers/{transformer_id}/report",
    summary="Generar el informe del aceite en PowerPoint (16:9, horizontal)",
    response_class=Response,
    responses={200: {"content": {report_service.PPTX_MIME: {}}}},
)
def generate_report(
    transformer_id: str, payload: ReportRequest, db: DbSession, actor: ActorInfo
) -> Response:
    content, filename = report_service.build_report(
        db,
        transformer_id,
        parameters=payload.parameters,
        year_from=payload.year_from,
        year_to=payload.year_to,
        actor=actor.identifier,
    )
    fallback = filename.encode("ascii", "replace").decode().replace("?", "_")
    return Response(
        content=content,
        media_type=report_service.PPTX_MIME,
        headers={
            "Content-Disposition": f'attachment; filename="{fallback}"; '
            f"filename*=UTF-8''{quote(filename)}",
        },
    )
