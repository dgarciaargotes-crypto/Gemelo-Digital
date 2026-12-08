"""FR-14: endpoints del informe consolidado de pruebas eléctricas."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Request, Response, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.models.asset import Asset
from app.models.electrical_report import ElectricalReport, ElectricalReportMotor
from app.models.unit import Unit
from app.schemas.electrical_report import (
    ReportEditList,
    ReportEditRead,
    ReportImage,
    ReportList,
    ReportMotorSummary,
    ReportRead,
    ReportRename,
    ReportResultList,
    ReportResultListItem,
    ReportResultRead,
    ReportResultUpdate,
)
from app.services import electrical_reports as service
from app.services.documents import iter_content

router = APIRouter(tags=["Informes de pruebas eléctricas"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]


def _report_read(db: Session, report: ElectricalReport) -> ReportRead:
    unit = db.get(Unit, report.unit_id)
    motors = []
    for motor in report.motors:
        asset = db.get(Asset, motor.asset_id) if motor.asset_id else None
        motors.append(
            ReportMotorSummary(
                id=motor.id,
                motor_key=motor.motor_key,
                report_name=motor.report_name,
                asset_id=motor.asset_id,
                asset_name=asset.name if asset else None,
                pages=motor.pages or [],
                condicion_global=motor.data.get("condicion_global"),
                ejecutados=motor.data.get("ejecutados") or {},
                edited=motor.edited,
                fecha_prueba=service.motor_test_date(motor.data),
                discrepancias=len(motor.data.get("discrepancias") or []),
            )
        )
    return ReportRead(
        id=report.id,
        unit_code=unit.code if unit else "",
        title=report.title,
        report_date=report.report_date,
        name=report.name,
        test_date=report.test_date,
        original_filename=report.original_filename,
        size_bytes=report.size_bytes,
        page_count=report.page_count,
        extractor=report.extractor,
        warnings=report.warnings,
        uploaded_by=report.uploaded_by,
        uploaded_at=report.uploaded_at,
        motors=motors,
    )


def _result_read(result: ElectricalReportMotor) -> ReportResultRead:
    report = result.report
    return ReportResultRead(
        id=result.id,
        report_id=result.report_id,
        asset_id=result.asset_id,
        motor_key=result.motor_key,
        report_name=result.report_name,
        pages=result.pages or [],
        images=[
            ReportImage(**{k: v for k, v in i.items() if k != "storage_key"})
            for i in result.images or []
        ],
        data=result.data,
        edited=result.edited,
        row_version=result.row_version,
        updated_at=result.updated_at,
        report_title=report.title,
        report_date=report.report_date,
        report_filename=report.original_filename,
        report_label=report.name,
        report_test_date=report.test_date,
    )


@router.post(
    "/units/{unit_code}/electrical-reports",
    response_model=ReportRead,
    status_code=status.HTTP_201_CREATED,
    summary="Cargar el informe consolidado de pruebas eléctricas de una unidad",
)
async def upload_report(
    unit_code: str,
    request: Request,
    db: DbSession,
    actor: ActorInfo,
    file: Annotated[UploadFile, File(description="PDF del informe de la unidad")],
    name: Annotated[str | None, Form(max_length=200)] = None,
) -> ReportRead:
    content = await file.read()
    if not content:
        raise ApiError(422, "empty_file", "El archivo está vacío.")
    report = service.upload_report(
        db,
        request.app.state.storage,
        unit_code,
        content=content,
        filename=file.filename or "informe.pdf",
        actor=actor.identifier,
        name=name,
    )
    return _report_read(db, report)


@router.get(
    "/units/{unit_code}/electrical-reports",
    response_model=ReportList,
    summary="Listar los informes cargados de una unidad",
)
def list_reports(unit_code: str, db: DbSession) -> ReportList:
    items = [_report_read(db, r) for r in service.list_reports(db, unit_code)]
    return ReportList(items=items, total=len(items))


@router.get("/electrical-reports/{report_id}", response_model=ReportRead, summary="Ver un informe")
def get_report(report_id: str, db: DbSession) -> ReportRead:
    return _report_read(db, service.get_report(db, report_id))


@router.delete(
    "/electrical-reports/{report_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Eliminar una carga de informe (y sus resultados por motor)",
)
def delete_report(report_id: str, db: DbSession, actor: ActorInfo) -> Response:
    service.delete_report(db, report_id, actor=actor.identifier)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch(
    "/electrical-reports/{report_id}",
    response_model=ReportRead,
    summary="Cambiar el nombre visible del informe",
)
def rename_report(
    report_id: str, payload: ReportRename, db: DbSession, actor: ActorInfo
) -> ReportRead:
    report = service.rename_report(db, report_id, payload.name, actor=actor.identifier)
    return _report_read(db, report)


@router.post(
    "/electrical-reports/{report_id}/reprocess",
    response_model=ReportRead,
    summary="Volver a leer el PDF guardado con el extractor actual",
)
def reprocess_report(
    report_id: str, request: Request, db: DbSession, actor: ActorInfo
) -> ReportRead:
    report = service.reprocess_report(
        db, request.app.state.storage, report_id, actor=actor.identifier
    )
    return _report_read(db, report)


@router.get("/electrical-reports/{report_id}/file", summary="PDF original del informe")
def report_file(report_id: str, request: Request, db: DbSession) -> StreamingResponse:
    report = service.get_report(db, report_id)
    storage = request.app.state.storage
    return StreamingResponse(
        iter_content(storage, report.storage_key),
        media_type="application/pdf",
        headers={"Content-Disposition": 'inline; filename="informe.pdf"'},
    )


@router.get(
    "/assets/{asset_id}/electrical-report-results",
    response_model=ReportResultList,
    summary="Resultados de informes eléctricos de un motor",
)
def list_asset_results(asset_id: str, db: DbSession) -> ReportResultList:
    items = []
    for row in service.list_for_asset(db, asset_id):
        items.append(
            ReportResultListItem(
                id=row.id,
                report_id=row.report_id,
                report_title=row.report.title,
                report_date=row.report.report_date,
                report_label=row.report.name,
                test_date=service.motor_test_date(row.data) or row.report.test_date,
                uploaded_at=row.report.uploaded_at,
                condicion_global=row.data.get("condicion_global"),
                fecha_offline=row.data.get("fecha_offline"),
                fecha_online=row.data.get("fecha_online"),
                edited=row.edited,
            )
        )
    return ReportResultList(items=items, total=len(items))


@router.get(
    "/electrical-report-results/{result_id}",
    response_model=ReportResultRead,
    summary="Datos de un motor dentro de un informe",
)
def get_result(result_id: str, db: DbSession) -> ReportResultRead:
    return _result_read(service.get_result(db, result_id))


@router.patch(
    "/electrical-report-results/{result_id}",
    response_model=ReportResultRead,
    summary="Corregir los datos extraídos (modo edición con candado)",
)
def update_result(
    result_id: str, payload: ReportResultUpdate, db: DbSession, actor: ActorInfo
) -> ReportResultRead:
    result = service.update_result(
        db,
        result_id,
        data=payload.data,
        row_version=payload.row_version,
        reason=payload.reason,
        actor=actor.identifier,
    )
    return _result_read(result)


@router.post(
    "/electrical-report-results/{result_id}/restore",
    response_model=ReportResultRead,
    summary="Volver a los datos tal como venían en el informe",
)
def restore_result(result_id: str, db: DbSession, actor: ActorInfo) -> ReportResultRead:
    return _result_read(service.restore_result(db, result_id, actor=actor.identifier))


@router.get(
    "/electrical-report-results/{result_id}/edits",
    response_model=ReportEditList,
    summary="Correcciones registradas",
)
def list_edits(result_id: str, db: DbSession) -> ReportEditList:
    items = [ReportEditRead.model_validate(e) for e in service.list_edits(db, result_id)]
    return ReportEditList(items=items, total=len(items))


@router.get(
    "/electrical-report-results/{result_id}/images/{clave}",
    summary="Imagen del analizador (espectro, fasores, tabla de potencia)",
)
def result_image(result_id: str, clave: str, request: Request, db: DbSession) -> StreamingResponse:
    result = service.get_result(db, result_id)
    key = service.image_key(result, clave)
    return StreamingResponse(
        iter_content(request.app.state.storage, key),
        media_type="image/png",
        headers={"Cache-Control": "private, max-age=86400"},
    )
