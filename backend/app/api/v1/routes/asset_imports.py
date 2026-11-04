"""Endpoints de importación controlada y plantillas descargables."""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.schemas.asset import (
    AssetRead,
    ImportBatchRead,
    ImportConfirmResponse,
    ImportRowUpdate,
)
from app.services import asset_imports

router = APIRouter(prefix="/assets/imports", tags=["Importación de inventario"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]


def _batch(session: Session, batch_id: str) -> ImportBatchRead:
    batch = asset_imports.get_batch_or_404(session, batch_id)
    return asset_imports.batch_read(session, batch)


@router.get(
    "/template",
    summary="Descargar la plantilla oficial de importación",
    response_class=Response,
)
def download_template(
    format: Annotated[Literal["csv", "xlsx"], Query()] = "csv",
) -> Response:
    if format == "xlsx":
        content = asset_imports.template_xlsx()
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        filename = "plantilla_importacion_motores.xlsx"
    else:
        content = asset_imports.template_csv()
        media_type = "text/csv; charset=utf-8"
        filename = "plantilla_importacion_motores.csv"
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post(
    "",
    response_model=ImportBatchRead,
    status_code=status.HTTP_201_CREATED,
    summary="Cargar y previsualizar un archivo CSV o XLSX",
)
async def create_import(
    request: Request,
    db: DbSession,
    actor: ActorInfo,
    file: Annotated[UploadFile, File(description="Archivo CSV o XLSX")],
) -> ImportBatchRead:
    settings = request.app.state.settings
    content = await file.read(settings.import_max_bytes + 1)
    batch = asset_imports.create_batch(
        db,
        content=content,
        filename=file.filename or "importacion.csv",
        content_type=file.content_type,
        actor=actor.identifier,
        max_bytes=settings.import_max_bytes,
        max_rows=settings.import_max_rows,
    )
    return asset_imports.batch_read(db, batch)


@router.get(
    "/{batch_id}",
    response_model=ImportBatchRead,
    summary="Consultar el estado de un lote de importación",
)
def get_import(batch_id: str, db: DbSession) -> ImportBatchRead:
    return _batch(db, batch_id)


@router.patch(
    "/{batch_id}/rows/{row_id}",
    response_model=ImportBatchRead,
    summary="Corregir o incluir/excluir una fila de la previsualización",
)
def update_import_row(
    batch_id: str,
    row_id: str,
    payload: ImportRowUpdate,
    db: DbSession,
    actor: ActorInfo,
) -> ImportBatchRead:
    batch = asset_imports.update_row(
        db,
        batch_id,
        row_id,
        include=payload.include,
        values=payload.values,
        actor=actor.identifier,
    )
    return asset_imports.batch_read(db, batch)


@router.post(
    "/{batch_id}/confirm",
    response_model=ImportConfirmResponse,
    summary="Confirmar la importación de forma transaccional",
)
def confirm_import(
    batch_id: str, db: DbSession, actor: ActorInfo
) -> ImportConfirmResponse:
    batch, created = asset_imports.confirm_batch(
        db, batch_id, actor=actor.identifier
    )
    return ImportConfirmResponse(
        batch=asset_imports.batch_read(db, batch),
        created_assets=[AssetRead.model_validate(asset) for asset in created],
    )


@router.post(
    "/{batch_id}/cancel",
    response_model=ImportBatchRead,
    summary="Cancelar un lote en previsualización",
)
def cancel_import(batch_id: str, db: DbSession, actor: ActorInfo) -> ImportBatchRead:
    batch = asset_imports.cancel_batch(db, batch_id, actor=actor.identifier)
    return asset_imports.batch_read(db, batch)
