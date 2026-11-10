"""Endpoints de ejecuciones de prueba, mediciones y revisión."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.models.document import DocumentVersion
from app.models.enums import (
    DocumentCategory,
    EvidenceRole,
    ExecutionStatus,
    MeasurementStatus,
    TestCategory,
    TestModality,
)
from app.models.test import (
    TestEvidence,
    TestExecution,
    TestMeasurement,
    TestSeries,
    ThermalImageAnalysis,
)
from app.schemas.test import (
    ApproveRequest,
    AssetBrief,
    AuditEventRead,
    CalculationRequest,
    CsvSeriesImport,
    DocumentTestUsages,
    EvidenceCheck,
    EvidenceLink,
    EvidenceRead,
    EvidenceVerification,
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
    SeriesCreate,
    SeriesDetail,
    SeriesPointRead,
    SeriesRead,
    SourceDocumentRead,
    TestTypeBrief,
    ThermalAnalyzeRequest,
    ThermalImageRead,
    ThermalItemAccept,
    ThermalItemRead,
    ThermalItemReject,
    ThermalPointCreate,
    ThermalPointRead,
    ThermalPointVoid,
    VersionOnly,
)
from app.services import test_evidence as evidence_service
from app.services import test_executions as service
from app.services import test_thermal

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


def _source(version: DocumentVersion | None) -> SourceDocumentRead | None:
    if version is None:
        return None
    return SourceDocumentRead(
        document_id=version.document_id,
        version_id=version.id,
        version_number=version.version_number,
        title=version.document.title,
        original_filename=version.original_filename,
    )


def _evidence(item: TestEvidence) -> EvidenceRead:
    version = item.document_version
    return EvidenceRead(
        id=item.id,
        document_id=item.document_id,
        document_title=item.document.title,
        document_category=item.document.category,
        document_status=item.document.status,
        version_id=version.id,
        version_number=version.version_number,
        original_filename=version.original_filename,
        mime_type=version.mime_type,
        size_bytes=version.size_bytes,
        sha256=version.sha256,
        role=item.role,
        description=item.description,
        status=item.status,
        void_reason=item.void_reason,
        created_by=item.created_by,
        created_at=item.created_at,
    )


def _series_fields(series: TestSeries) -> dict[str, Any]:
    parameter = series.parameter
    return {
        "id": series.id,
        "execution_id": series.execution_id,
        "parameter_code": parameter.code,
        "parameter_name": parameter.name,
        "x_label": parameter.series_x_label,
        "x_quantity": parameter.series_x_quantity,
        "y_quantity": parameter.quantity,
        "label": series.label,
        "phase": series.phase,
        "measurement_point": series.measurement_point,
        "direction": series.direction,
        "x_unit": series.x_unit,
        "y_unit": series.y_unit,
        "point_count": series.point_count,
        "origin": series.origin,
        "source_reference": series.source_reference,
        "source_locator": series.source_locator,
        "source_document": _source(series.source_document_version),
        "notes": series.notes,
        "status": series.status,
        "void_reason": series.void_reason,
        "created_by": series.created_by,
        "created_at": series.created_at,
    }


def _thermal(analysis: ThermalImageAnalysis) -> ThermalImageRead:
    version = analysis.evidence.document_version
    return ThermalImageRead(
        id=analysis.id,
        evidence_id=analysis.evidence_id,
        document_id=analysis.evidence.document_id,
        version_number=version.version_number,
        original_filename=version.original_filename,
        mime_type=version.mime_type,
        sha256=version.sha256,
        status=analysis.status,
        image_format=analysis.image_format,
        manufacturer=analysis.manufacturer,
        camera_model=analysis.camera_model,
        camera_serial=analysis.camera_serial,
        captured_at_local=analysis.captured_at_local,
        width=analysis.width,
        height=analysis.height,
        thermal_width=analysis.thermal_width,
        thermal_height=analysis.thermal_height,
        decoder=analysis.decoder,
        notes=analysis.notes or [],
        raw_metadata=analysis.raw_metadata or {},
        title=analysis.title,
        inspected_point=analysis.inspected_point,
        description=analysis.description,
        created_at=analysis.created_at,
        items=[ThermalItemRead.model_validate(item) for item in analysis.items],
        points=[ThermalPointRead.model_validate(point) for point in analysis.points],
    )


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
        source_document=_source(measurement.source_document_version),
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
        "series_count": sum(
            1 for s in execution.series if s.status == MeasurementStatus.ACTIVE.value
        ),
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
        evidence=[_evidence(item) for item in execution.evidence],
        series=[SeriesRead(**_series_fields(item)) for item in execution.series],
        thermal_images=[_thermal(item) for item in test_thermal.analyses_of(db, execution.id)],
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


# --- Evidencias (Hito 3B) -------------------------------------------------------


@router.post(
    "/test-executions/{execution_id}/evidence",
    response_model=ExecutionDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Citar como evidencia un documento ya cargado del mismo motor",
)
def link_evidence(
    execution_id: str, payload: EvidenceLink, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(
        db, evidence_service.link_evidence(db, execution_id, payload, actor=actor.identifier)
    )


@router.post(
    "/test-executions/{execution_id}/evidence/upload",
    response_model=ExecutionDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Cargar un original en la biblioteca del motor y citarlo como evidencia",
)
def upload_evidence(
    execution_id: str,
    request: Request,
    db: DbSession,
    actor: ActorInfo,
    file: Annotated[UploadFile, File(description="Archivo original")],
    version: Annotated[int, Form(ge=1)],
    role: Annotated[EvidenceRole, Form()],
    category: Annotated[DocumentCategory, Form()] = DocumentCategory.TEST_REPORT,
    title: Annotated[str | None, Form(max_length=255)] = None,
    description: Annotated[str | None, Form(max_length=2000)] = None,
) -> ExecutionDetail:
    execution, _warnings = evidence_service.upload_evidence(
        db,
        request.app.state.storage,
        execution_id,
        version=version,
        stream=file.file,
        filename=file.filename,
        category=category.value,
        title=title,
        role=role.value,
        description=description,
        actor=actor.identifier,
        max_bytes=request.app.state.settings.document_max_bytes,
    )
    newest = execution.evidence[-1] if execution.evidence else None
    if (
        role == EvidenceRole.THERMOGRAM
        and newest is not None
        and newest.document_version.mime_type in test_thermal.IMAGE_MIME
    ):
        # Un termograma se lee al cargarlo: el resultado es solo un borrador.
        execution = test_thermal.analyze_evidence(
            db,
            request.app.state.storage,
            execution.id,
            newest.id,
            version=execution.row_version,
            title=title,
            inspected_point=None,
            description=description,
            actor=actor.identifier,
        )
    return _detail(db, execution)


@router.post(
    "/test-evidence/{evidence_id}/void",
    response_model=ExecutionDetail,
    summary="Retirar una evidencia de un borrador (queda registrada como anulada)",
)
def void_evidence(
    evidence_id: str, payload: MeasurementVoid, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(
        db, evidence_service.void_evidence(db, evidence_id, payload, actor=actor.identifier)
    )


@router.get(
    "/test-executions/{execution_id}/evidence/verify",
    response_model=EvidenceVerification,
    summary="Verificar el hash de cada original citado como evidencia",
)
def verify_evidence(execution_id: str, request: Request, db: DbSession) -> EvidenceVerification:
    items = [
        EvidenceCheck(**item)
        for item in evidence_service.verify_evidence(db, request.app.state.storage, execution_id)
    ]
    return EvidenceVerification(
        all_ok=all(item.ok for item in items), checked=len(items), items=items
    )


# --- Series (Hito 3B) -------------------------------------------------------------


@router.post(
    "/test-executions/{execution_id}/series",
    response_model=ExecutionDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar una serie de puntos (step voltage, tip-up, espectro)",
)
def add_series(
    execution_id: str, payload: SeriesCreate, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(
        db, evidence_service.add_series(db, execution_id, payload, actor=actor.identifier)
    )


@router.get(
    "/test-series/{series_id}",
    response_model=SeriesDetail,
    summary="Consultar una serie con todos sus puntos",
)
def get_series(series_id: str, db: DbSession) -> SeriesDetail:
    series = evidence_service.get_series(db, series_id)
    return SeriesDetail(
        **_series_fields(series),
        points=[
            SeriesPointRead(
                position=point.position,
                x=_number(point.x_value),
                y=_number(point.y_value),
                x_raw=point.x_raw,
                y_raw=point.y_raw,
                elapsed_seconds=_number(point.elapsed_seconds),
            )
            for point in series.points
        ],
    )


@router.post(
    "/test-series/{series_id}/void",
    response_model=ExecutionDetail,
    summary="Anular una serie de un borrador con motivo",
)
def void_series(
    series_id: str, payload: MeasurementVoid, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(db, evidence_service.void_series(db, series_id, payload, actor=actor.identifier))


# --- Cálculos (Hito 3B) -----------------------------------------------------------


@router.post(
    "/test-executions/{execution_id}/calculations",
    response_model=ExecutionDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Calcular PI o DAR a partir de lecturas de IR registradas",
)
def calculate(
    execution_id: str, payload: CalculationRequest, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(
        db, evidence_service.calculate(db, execution_id, payload, actor=actor.identifier)
    )


# --- Termografía y espectros desde archivo (Hito 3C) ------------------------------


@router.post(
    "/test-executions/{execution_id}/thermal-images",
    response_model=ExecutionDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Leer los metadatos de una imagen citada como evidencia (borrador revisable)",
)
def analyze_thermal_image(
    execution_id: str,
    payload: ThermalAnalyzeRequest,
    request: Request,
    db: DbSession,
    actor: ActorInfo,
) -> ExecutionDetail:
    return _detail(
        db,
        test_thermal.analyze_evidence(
            db,
            request.app.state.storage,
            execution_id,
            payload.evidence_id,
            version=payload.version,
            title=payload.title,
            inspected_point=payload.inspected_point,
            description=payload.description,
            actor=actor.identifier,
        ),
    )


@router.post(
    "/thermal-items/{item_id}/accept",
    response_model=ExecutionDetail,
    summary="Aceptar un valor propuesto: se registra como medición extraída de metadatos",
)
def accept_thermal_item(
    item_id: int, payload: ThermalItemAccept, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(
        db,
        test_thermal.accept_item(
            db,
            item_id,
            version=payload.version,
            reviewer_name=payload.reviewer_name,
            actor=actor.identifier,
        ),
    )


@router.post(
    "/thermal-items/{item_id}/reject",
    response_model=ExecutionDetail,
    summary="Rechazar un valor propuesto con motivo",
)
def reject_thermal_item(
    item_id: int, payload: ThermalItemReject, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(
        db,
        test_thermal.reject_item(
            db,
            item_id,
            version=payload.version,
            reviewer_name=payload.reviewer_name,
            reason=payload.reason,
            actor=actor.identifier,
        ),
    )


@router.post(
    "/thermal-images/{analysis_id}/points",
    response_model=ExecutionDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Marcar un punto (T1, T2…) sobre la imagen sin modificar el original",
)
def add_thermal_point(
    analysis_id: str, payload: ThermalPointCreate, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(
        db,
        test_thermal.add_point(
            db,
            analysis_id,
            version=payload.version,
            label=payload.label,
            x=payload.x,
            y=payload.y,
            description=payload.description,
            actor=actor.identifier,
        ),
    )


@router.post(
    "/thermal-points/{point_id}/void",
    response_model=ExecutionDetail,
    summary="Retirar un punto marcado con motivo",
)
def void_thermal_point(
    point_id: int, payload: ThermalPointVoid, db: DbSession, actor: ActorInfo
) -> ExecutionDetail:
    return _detail(
        db,
        test_thermal.void_point(
            db, point_id, version=payload.version, reason=payload.reason, actor=actor.identifier
        ),
    )


@router.post(
    "/test-executions/{execution_id}/series/from-csv",
    response_model=ExecutionDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Importar una serie (p. ej. un espectro) desde un CSV citado como evidencia",
)
def import_series_csv(
    execution_id: str,
    payload: CsvSeriesImport,
    request: Request,
    db: DbSession,
    actor: ActorInfo,
) -> ExecutionDetail:
    return _detail(
        db,
        test_thermal.import_series_csv(
            db,
            request.app.state.storage,
            execution_id,
            version=payload.version,
            evidence_id=payload.evidence_id,
            parameter_code=payload.parameter_code,
            x_column=payload.x_column,
            y_column=payload.y_column,
            x_unit=payload.x_unit,
            y_unit=payload.y_unit,
            phase=payload.phase,
            measurement_point=payload.measurement_point,
            direction=payload.direction.value if payload.direction else None,
            actor=actor.identifier,
        ),
    )


# --- Integración documentos ↔ pruebas (Hito 2D) -----------------------------------


@router.get(
    "/documents/{document_id}/test-usages",
    response_model=DocumentTestUsages,
    summary="Pruebas, mediciones y series que citan un documento",
)
def document_test_usages(document_id: str, db: DbSession) -> DocumentTestUsages:
    return DocumentTestUsages(**service.document_usages(db, document_id))
