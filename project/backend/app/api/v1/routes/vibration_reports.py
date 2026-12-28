"""Endpoints de los informes de vibraciones («Informe básico»)."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.models.asset import Asset
from app.models.vibration_report import VibrationReport, VibrationReportMachine
from app.schemas.vibration_report import (
    VibrationContext,
    VibrationMachineSummary,
    VibrationReportList,
    VibrationReportRead,
    VibrationResultList,
    VibrationResultRead,
)
from app.services import vibration_reports as service

router = APIRouter(tags=["Informes de vibraciones"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]


@router.get(
    "/assets/{asset_id}/vibration-results",
    response_model=VibrationResultList,
    summary="Lecturas de vibraciones de un motor, de la más antigua a la más reciente",
)
def list_asset_results(asset_id: str, db: DbSession) -> VibrationResultList:
    items = [_result_read(row, spectra=False) for row in service.list_for_asset(db, asset_id)]
    return VibrationResultList(items=items, total=len(items))


def _result_read(row: VibrationReportMachine, *, spectra: bool) -> VibrationResultRead:
    data = dict(row.data)
    available = sorted((data.get("espectros") or {}).keys())
    if not spectra:
        data.pop("espectros", None)
    return VibrationResultRead(
        id=row.id,
        report_id=row.report_id,
        report_base=row.report.base,
        report_date=row.report.report_date,
        source=row.report.source,
        machine_name=row.machine_name,
        page=row.page,
        measured_at=row.measured_at,
        data=data,
        spectra=available,
    )


@router.get(
    "/vibration-results/{result_id}",
    response_model=VibrationResultRead,
    summary="Lecturas de una máquina en un informe, con sus espectros",
)
def get_result(result_id: str, db: DbSession) -> VibrationResultRead:
    return _result_read(service.get_result(db, result_id), spectra=True)


@router.get(
    "/assets/{asset_id}/vibration-context",
    response_model=VibrationContext,
    summary="Placa y hallazgos eléctricos del motor que sirven para leer sus vibraciones",
)
def asset_context(asset_id: str, db: DbSession) -> VibrationContext:
    return VibrationContext(**service.vibration_context(db, asset_id))


def _report_read(db: Session, report: VibrationReport, unit_code: str) -> VibrationReportRead:
    machines = []
    for machine in report.machines:
        asset = db.get(Asset, machine.asset_id) if machine.asset_id else None
        machines.append(
            VibrationMachineSummary(
                id=machine.id,
                machine_name=machine.machine_name,
                asset_id=machine.asset_id,
                asset_name=asset.name if asset else None,
            )
        )
    return VibrationReportRead(
        id=report.id,
        unit_code=unit_code,
        base=report.base,
        report_date=report.report_date,
        source=report.source,
        original_filename=report.original_filename,
        extractor=report.extractor,
        uploaded_by=report.uploaded_by,
        uploaded_at=report.uploaded_at,
        machines=machines,
    )


@router.get(
    "/units/{unit_code}/vibration-reports",
    response_model=VibrationReportList,
    summary="Informes de vibraciones de una unidad",
)
def list_reports(unit_code: str, db: DbSession) -> VibrationReportList:
    code = unit_code.upper()
    items = [_report_read(db, report, code) for report in service.list_reports(db, code)]
    return VibrationReportList(items=items, total=len(items))


@router.delete(
    "/vibration-reports/{report_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Eliminar un informe de vibraciones (también los datos DEMO)",
)
def delete_report(report_id: str, db: DbSession, actor: ActorInfo) -> Response:
    service.delete_report(db, report_id, actor=actor.identifier)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
