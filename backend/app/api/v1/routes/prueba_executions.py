"""Endpoints de ejecuciones de prueba, mediciones y revisión."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.models.enums import ExecutionStatus, MeasurementStatus, TestCategory, TestModality
from app.models.test import TestExecution, TestMeasurement
from app.schemas.test import (
    ApproveRequest,
    AssetBrief,
    AuditEventRead,
    ExecutionCreate,
    ExecutionDetail,
    ExecutionHistory,
    ExecutionListResponse,
    ExecutionSummary,
    ExecutionUpdate,
    MeasurementBatch,
    MeasurementCorrection,
    MeasurementHistoryRead,
    MeasurementInputRead,
    MeasurementRead,
    MeasurementVoid,
    ReasonRequest,
    RejectRequest,
    RevisionCreate,
    RevisionLink,
    TestTypeBrief,
    VersionOnly,
)
from app.services import test_executions as service

router = APIRouter(tags=["PRUEBA_MOTOR · Ejecuciones"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]


def _number(value: Decimal | None) -> Decimal | None:
    if value is None:
        return None
    normalized = value.normalize()
    # Evita notación científica en enteros como 1E+3.
    return normalized.quantize(Decimal(1)) if normalized == normalized.to_integral() else normalized


def _value(measurement: TestMeasurement) -> Any:
    if measurement.value_numeric is not None:
        return _number(measurement.value_numeric)
    if measurement.value_boolean is not None:
        return measurement.value_boolean
    if measurement.value_date is not None:
        return measurement.value_date.isoformat()
    return measurement.value_text


def _measurement(measurement: TestMeasurement) -> MeasurementRead:
    parameter = measurement.parameter
    return MeasurementRead(
        id=measurement.id,
        execution_id=measurement.execution_id,
        parameter_definition_id=parameter.id,
        parameter_code=parameter.code,
        parameter_name=parameter.name,
        data_type=parameter.data_type,
        quantity=parameter.quantity,
        value_kind=measurement.value_kind,
        value=_value(measurement),
        raw_value=measurement.raw_value,
        raw_unit=measurement.raw_unit,
        unit=measurement.unit,
        normalized_value=_number(measurement.normalized_value),
        normalized_unit=measurement.normalized_unit,
        phase=measurement.phase,
        measurement_point=measurement.measurement_point,
        direction=measurement.direction,
        elapsed_seconds=_number(measurement.elapsed_seconds),
        measured_at=measurement.measured_at,
        origin=measurement.origin,
        source_reference=measurement.source_reference,
        source_locator=measurement.source_locator,
        formula=measurement.formula,
        inputs=[MeasurementInputRead.model_validate(link) for link in measurement.inputs],
        notes=measurement.notes,
        out_of_informative_range=measurement.out_of_informative_range,
        status=measurement.status,
        void_reason=measurement.void_reason,
        sequence=measurement.sequence,
        created_by=measurement.created_by,
        created_at=measurement.created_at,
        updated_at=measurement.updated_at,
    )


def _summary_fields(execution: TestExecution) -> dict[str, Any]:
    active = [m for m in execution.measurements if m.status == MeasurementStatus.ACTIVE.value]
    return {
        "id": execution.id,
        "asset_id": execution.asset_id,
        "test_type": TestTypeBrief.model_validate(execution.test_type),
        "executed_at": execution.executed_at,
        "modality": execution.modality,
        "status": execution.status,
        "revision_number": execution.revision_number,
        "revision_group_id": execution.revision_group_id,
        "responsible_name": execution.responsible_name,
        "reviewer_name": execution.reviewer_name,
        "self_review": execution.self_review,
        "measurement_count": len(active),
        # Solo una prueba aprobada y no sustituida alimentará tendencias oficiales.
        "is_official": execution.status == ExecutionStatus.APPROVED.value,
        "created_at": execution.created_at,
        "updated_at": execution.updated_at,
    }


def _detail(db: Session, execution: TestExecution) -> ExecutionDetail:
    asset = execution.asset
    return ExecutionDetail(
        **_summary_fields(execution),
        asset=AssetBrief(
            id=asset.id, name=asset.name, plant_tag=asset.plant_tag, unit_code=asset.unit.code
        ),
        test_type_config_version=execution.test_type_config_version,
        supersedes_id=execution.supersedes_id,
        superseded_by_id=service.successor_id(db, execution.id),
        revision_reason=execution.revision_reason,
        responsible_role=execution.responsible_role,
        recorded_by_name=execution.recorded_by_name,
        instrument_name=execution.instrument_name,
        instrument_model=execution.instrument_model,
        instrument_serial=execution.instrument_serial,
        instrument_calibration_date=execution.instrument_calibration_date,
        procedure=execution.procedure,
        operating_condition=execution.operating_condition,
        ambient_temperature_value=_number(execution.ambient_temperature_value),
        ambient_temperature_unit=execution.ambient_temperature_unit,
        relative_humidity_pct=_number(execution.relative_humidity_pct),
        load_value=_number(execution.load_value),
        load_unit=execution.load_unit,
        observations=execution.observations,
        submitted_at=execution.submitted_at,
        reviewed_at=execution.reviewed_at,
        review_note=execution.review_note,
        created_by=execution.created_by,
        row_version=execution.row_version,
        missing_required=service.missing_required(execution),
        measurements=[_measurement(m) for m in execution.measurements],
        revisions=[
            RevisionLink(
                id=item.id,
                revision_number=item.revision_number,
                status=item.status,
                executed_at=item.executed_at,
                created_at=item.created_at,
            )
            for item in service.revisions_of(db, execution)
        ],
    )


@router.get(
    "/assets/{asset_id}/test-executions",
    response_model=ExecutionListResponse,
    summary="Historial de pruebas de un motor, con filtros",
)
def list_executions(
    asset_id: str,
    db: DbSession,
    category: TestCategory | None = None,
    modality: TestModality | None = None,
    test_type_id: Annotated[str | None, Query(max_length=36)] = None,
    execution_status: Annotated[list[ExecutionStatus] | None, Query(alias="status")] = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    responsible: Annotated[str | None, Query(max_length=160)] = None,
    include_superseded: bool = True,
    order: Literal["asc", "desc"] = "desc",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 50,
) -> ExecutionListResponse:
    items, total = service.list_executions(
        db,
        asset_id,
        category=category.value if category else None,
        modality=modality.value if modality else None,
        test_type_id=test_type_id,
        statuses=[item.value for item in execution_status] if execution_status else None,
        date_from=date_from,
        date_to=date_to,
        responsible=responsible,
        include_superseded=include_superseded,
        order=order,
        page=page,
        page_size=page_size,
    )
    return ExecutionListResponse(
        items=[ExecutionSummary(**_summary_fields(item)) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/assets/{asset_id}/test-executions",
    response_model=ExecutionDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar una prueba (queda en borrador)",
)
def create_execution(
    asset_id: str, payload: ExecutionCreate, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    execution = service.create_execution(db, asset_id, payload, actor=actor.identifier)
    return _detail(db, execution)


@router.get(
    "/test-executions/{execution_id}",
    response_model=ExecutionDetail,
    summary="Consultar una prueba con sus mediciones y revisiones",
)
def get_execution(execution_id: str, db: DbSession) -> ExecutionDetail:
    return _detail(db, service.get_execution_or_404(db, execution_id))


@router.patch(
    "/test-executions/{execution_id}",
    response_model=ExecutionDetail,
    summary="Editar los datos generales de un borrador",
)
def update_execution(
    execution_id: str, payload: ExecutionUpdate, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(db, service.update_execution(db, execution_id, payload, actor=actor.identifier))


@router.post(
    "/test-executions/{execution_id}/measurements",
    response_model=ExecutionDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar una o varias mediciones en un borrador",
)
def add_measurements(
    execution_id: str, payload: MeasurementBatch, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    execution = service.add_measurements(
        db, execution_id, payload.version, payload.measurements, actor=actor.identifier
    )
    return _detail(db, execution)


@router.patch(
    "/test-measurements/{measurement_id}",
    response_model=ExecutionDetail,
    summary="Corregir una medición con motivo (conserva el valor anterior)",
)
def correct_measurement(
    measurement_id: str, payload: MeasurementCorrection, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(
        db, service.correct_measurement(db, measurement_id, payload, actor=actor.identifier)
    )


@router.post(
    "/test-measurements/{measurement_id}/void",
    response_model=ExecutionDetail,
    summary="Anular una medición con motivo (no se borra)",
)
def void_measurement(
    measurement_id: str, payload: MeasurementVoid, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(
        db, service.void_measurement(db, measurement_id, payload, actor=actor.identifier)
    )


@router.post(
    "/test-executions/{execution_id}/submit",
    response_model=ExecutionDetail,
    summary="Enviar a revisión",
)
def submit(
    execution_id: str, payload: VersionOnly, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(db, service.submit(db, execution_id, payload.version, actor=actor.identifier))


@router.post(
    "/test-executions/{execution_id}/return-to-draft",
    response_model=ExecutionDetail,
    summary="Devolver a borrador con motivo",
)
def return_to_draft(
    execution_id: str, payload: ReasonRequest, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(db, service.return_to_draft(db, execution_id, payload, actor=actor.identifier))


@router.post(
    "/test-executions/{execution_id}/approve",
    response_model=ExecutionDetail,
    summary="Aprobar (exige nombre del revisor; marca si coincide con el autor)",
)
def approve(
    execution_id: str, payload: ApproveRequest, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(db, service.approve(db, execution_id, payload, actor=actor.identifier))


@router.post(
    "/test-executions/{execution_id}/reject",
    response_model=ExecutionDetail,
    summary="Rechazar con motivo",
)
def reject(
    execution_id: str, payload: RejectRequest, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(db, service.reject(db, execution_id, payload, actor=actor.identifier))


@router.post(
    "/test-executions/{execution_id}/revisions",
    response_model=ExecutionDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Corregir una prueba aprobada o rechazada creando una revisión",
)
def create_revision(
    execution_id: str, payload: RevisionCreate, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(db, service.create_revision(db, execution_id, payload, actor=actor.identifier))


@router.get(
    "/test-executions/{execution_id}/history",
    response_model=ExecutionHistory,
    summary="Trazabilidad: eventos y cambios de mediciones",
)
def execution_history(execution_id: str, db: DbSession) -> ExecutionHistory:
    events, changes = service.history(db, execution_id)
    return ExecutionHistory(
        events=[AuditEventRead.model_validate(event) for event in events],
        measurement_changes=[MeasurementHistoryRead.model_validate(item) for item in changes],
    )
