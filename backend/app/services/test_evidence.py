"""Evidencias documentales, series de puntos y cálculos de PRUEBA_MOTOR (Hito 3B).

- Una evidencia enlaza una versión exacta de un documento del mismo motor: el
  archivo no se duplica. Solo se agregan o anulan en borrador.
- Una serie es una tabla x-y (step voltage, tip-up, espectro). Se registra
  completa; para corregirla se anula y se registra otra.
- PI y DAR se calculan solo con lecturas de resistencia de aislamiento
  existentes y convertibles. La fórmula y los valores usados quedan guardados.
  DAR no tiene tiempos por defecto: dependen del procedimiento aplicado.
"""

from __future__ import annotations

import hashlib
from decimal import ROUND_HALF_EVEN, Decimal, localcontext
from typing import Any, BinaryIO

from sqlalchemy.orm import Session

from app.core import units
from app.core.errors import ApiError
from app.core.text import normalize_key
from app.models.document import Document, DocumentVersion
from app.models.enums import (
    DocumentStatus,
    ExecutionStatus,
    MeasurementStatus,
)
from app.models.test import (
    TestEvidence,
    TestExecution,
    TestMeasurement,
    TestMeasurementHistory,
    TestMeasurementInput,
    TestParameterDefinition,
    TestSeries,
    TestSeriesPoint,
)
from app.schemas.test import CalculationRequest, EvidenceLink, MeasurementVoid, SeriesCreate
from app.services import audit
from app.services import documents as documents_service
from app.services.test_executions import (
    _check_context,
    _check_version,
    _parameter_by_code,
    _parse_decimal,
    _require_status,
    get_execution_or_404,
    resolve_source_document,
)
from app.storage.base import StorageError, StorageProvider

CHUNK_SIZE = 1024 * 1024
PI_SECONDS = (Decimal(600), Decimal(60))
RESULT_QUANTUM = Decimal("0.000001")


def _bump(session: Session, execution: TestExecution, action: str, actor: str, changes: dict):
    execution.row_version += 1
    audit.record(
        session,
        entity_type="test_execution",
        entity_id=execution.id,
        action=action,
        actor=actor,
        changes=changes,
    )
    session.commit()
    session.refresh(execution)
    return execution


def _draft(session: Session, execution_id: str, version: int, action: str) -> TestExecution:
    execution = get_execution_or_404(session, execution_id)
    _check_version(execution, version)
    _require_status(execution, ExecutionStatus.DRAFT, action=action)
    return execution


# --- Evidencias --------------------------------------------------------------


def _version_of(session: Session, document: Document, number: int | None) -> DocumentVersion:
    if number is None:
        return document.current_version
    for version in document.versions:
        if version.version_number == number:
            return version
    raise ApiError(404, "document_version_not_found", "La versión solicitada no existe.")


def _link(
    session: Session,
    execution: TestExecution,
    document: Document,
    version: DocumentVersion,
    *,
    role: str,
    description: str | None,
    actor: str,
) -> TestEvidence:
    if document.asset_id != execution.asset_id:
        raise ApiError(
            422,
            "evidence_other_asset",
            "El documento pertenece a otro motor: una prueba solo cita documentos de su motor.",
        )
    if document.status != DocumentStatus.ACTIVE.value:
        raise ApiError(409, "document_archived", "El documento está archivado.")
    for existing in execution.evidence:
        if (
            existing.status == MeasurementStatus.ACTIVE.value
            and existing.document_version_id == version.id
        ):
            raise ApiError(409, "evidence_exists", "Esa versión del documento ya es evidencia.")
    evidence = TestEvidence(
        execution_id=execution.id,
        document_id=document.id,
        document_version_id=version.id,
        role=role,
        description=description,
        created_by=actor,
    )
    session.add(evidence)
    execution.evidence.append(evidence)
    return evidence


def link_evidence(
    session: Session, execution_id: str, payload: EvidenceLink, *, actor: str
) -> TestExecution:
    execution = _draft(session, execution_id, payload.version, "agregar evidencias a")
    document = session.get(Document, payload.document_id)
    if document is None:
        raise ApiError(404, "document_not_found", "El documento no existe.")
    version = _version_of(session, document, payload.version_number)
    evidence = _link(
        session,
        execution,
        document,
        version,
        role=payload.role.value,
        description=payload.description,
        actor=actor,
    )
    session.flush()
    return _bump(
        session,
        execution,
        "evidence_linked",
        actor,
        {
            "evidence_id": evidence.id,
            "document_id": document.id,
            "version_number": version.version_number,
            "sha256": version.sha256,
            "role": evidence.role,
        },
    )


def upload_evidence(
    session: Session,
    storage: StorageProvider,
    execution_id: str,
    *,
    version: int,
    stream: BinaryIO,
    filename: str | None,
    category: str,
    title: str | None,
    role: str,
    description: str | None,
    actor: str,
    max_bytes: int,
) -> tuple[TestExecution, list[str]]:
    """Guarda el original en la biblioteca del motor y lo enlaza a la prueba."""

    execution = _draft(session, execution_id, version, "agregar evidencias a")
    asset_id = execution.asset_id
    document, warnings = documents_service.create_document(
        session,
        storage,
        asset_id,
        stream=stream,
        filename=filename,
        category=category,
        title=title,
        document_date=None,
        notes=f"Evidencia de la prueba {execution.id}",
        actor=actor,
        max_bytes=max_bytes,
    )
    execution = get_execution_or_404(session, execution_id)
    evidence = _link(
        session,
        execution,
        document,
        document.current_version,
        role=role,
        description=description,
        actor=actor,
    )
    session.flush()
    execution = _bump(
        session,
        execution,
        "evidence_uploaded",
        actor,
        {
            "evidence_id": evidence.id,
            "document_id": document.id,
            "sha256": document.current_version.sha256,
            "role": role,
        },
    )
    return execution, warnings


def void_evidence(
    session: Session, evidence_id: str, payload: MeasurementVoid, *, actor: str
) -> TestExecution:
    evidence = session.get(TestEvidence, evidence_id)
    if evidence is None:
        raise ApiError(404, "evidence_not_found", "La evidencia no existe.")
    execution = _draft(session, evidence.execution_id, payload.version, "retirar evidencias de")
    if evidence.status != MeasurementStatus.ACTIVE.value:
        raise ApiError(409, "evidence_voided", "La evidencia ya está anulada.")
    evidence.status = MeasurementStatus.VOIDED.value
    evidence.void_reason = payload.reason
    return _bump(
        session,
        execution,
        "evidence_voided",
        actor,
        {
            "evidence_id": evidence.id,
            "reason": payload.reason,
            "responsible_name": payload.responsible_name,
        },
    )


def verify_evidence(
    session: Session, storage: StorageProvider, execution_id: str
) -> list[dict[str, Any]]:
    """Recalcula el SHA-256 de cada original citado y lo compara con el registrado."""

    execution = get_execution_or_404(session, execution_id)
    results = []
    for evidence in execution.evidence:
        if evidence.status != MeasurementStatus.ACTIVE.value:
            continue
        version = evidence.document_version
        digest = hashlib.sha256()
        code, message, ok = "ok", "El original conserva su hash registrado.", True
        try:
            with storage.get(version.storage_key) as stream:
                while chunk := stream.read(CHUNK_SIZE):
                    digest.update(chunk)
            if digest.hexdigest() != version.sha256:
                code, ok = "hash_mismatch", False
                message = "El archivo almacenado no coincide con su hash registrado."
        except StorageError:
            code, ok = "missing", False
            message = "El archivo original no está disponible."
        results.append(
            {
                "evidence_id": evidence.id,
                "document_id": evidence.document_id,
                "version_number": version.version_number,
                "ok": ok,
                "code": code,
                "message": message,
            }
        )
    return results


# --- Series --------------------------------------------------------------------


def _series_parameter(execution: TestExecution, code: str) -> TestParameterDefinition:
    parameter = _parameter_by_code(execution, code)
    if parameter.series_x_quantity is None:
        raise ApiError(
            422,
            "not_a_series_parameter",
            f"{parameter.code} no es una serie: regístrelo como medición.",
        )
    return parameter


def _axis_unit(quantity: str, raw: str, axis: str) -> units.UnitDef:
    unit = units.resolve_unit(quantity, raw)
    if unit is None:
        valid = ", ".join(item.symbol for item in units.units_for(quantity))
        raise ApiError(
            422, "invalid_unit", f"La unidad «{raw}» no es válida para el eje {axis}. Use: {valid}."
        )
    return unit


def add_series(
    session: Session, execution_id: str, payload: SeriesCreate, *, actor: str
) -> TestExecution:
    execution = _draft(session, execution_id, payload.version, "registrar series en")
    parameter = _series_parameter(execution, payload.parameter_code)
    context = {
        "phase": payload.phase,
        "measurement_point": payload.measurement_point,
        "direction": payload.direction.value if payload.direction else None,
        "elapsed_seconds": None,
    }
    _check_context(parameter, context)
    x_unit = _axis_unit(parameter.series_x_quantity or "", payload.x_unit, "x")
    y_unit = _axis_unit(parameter.quantity or "", payload.y_unit, "y")
    for existing in execution.series:
        if (
            existing.status == MeasurementStatus.ACTIVE.value
            and existing.parameter_definition_id == parameter.id
            and normalize_key(existing.phase) == normalize_key(payload.phase)
            and normalize_key(existing.measurement_point)
            == normalize_key(payload.measurement_point)
            and existing.direction == context["direction"]
            and not parameter.allows_multiple
        ):
            raise ApiError(
                409,
                "duplicate_series",
                f"Ya existe una serie de {parameter.code} con la misma fase, punto y dirección.",
            )
    points = []
    for position, point in enumerate(payload.points, start=1):
        try:
            x_value = _parse_decimal(point.x)
            y_value = _parse_decimal(point.y)
        except (ValueError, ArithmeticError) as error:
            raise ApiError(
                422,
                "invalid_point",
                f"El punto {position} no tiene valores numéricos válidos.",
                [{"position": position}],
            ) from error
        points.append(
            TestSeriesPoint(
                position=position,
                x_value=x_value,
                y_value=y_value,
                x_raw=str(point.x).strip()[:60],
                y_raw=str(point.y).strip()[:60],
                elapsed_seconds=point.elapsed_seconds,
            )
        )
    sequence = max((item.sequence for item in execution.series), default=0) + 1
    series = TestSeries(
        execution_id=execution.id,
        parameter_definition_id=parameter.id,
        label=payload.label,
        x_unit=x_unit.symbol,
        y_unit=y_unit.symbol,
        point_count=len(points),
        origin=payload.origin.value,
        source_reference=payload.source_reference,
        source_locator=payload.source_locator,
        source_document_version_id=resolve_source_document(
            session, execution, payload.source_document_id
        ),
        notes=payload.notes,
        sequence=sequence,
        created_by=actor,
        **{key: value for key, value in context.items() if key != "elapsed_seconds"},
    )
    session.add(series)
    session.flush()
    for point in points:
        point.series_id = series.id
        session.add(point)
    execution.series.append(series)
    return _bump(
        session,
        execution,
        "series_added",
        actor,
        {"series_id": series.id, "parameter": parameter.code, "points": len(points)},
    )


def get_series(session: Session, series_id: str) -> TestSeries:
    series = session.get(TestSeries, series_id)
    if series is None:
        raise ApiError(404, "series_not_found", "La serie no existe.")
    return series


def void_series(
    session: Session, series_id: str, payload: MeasurementVoid, *, actor: str
) -> TestExecution:
    series = get_series(session, series_id)
    execution = _draft(session, series.execution_id, payload.version, "anular series de")
    if series.status != MeasurementStatus.ACTIVE.value:
        raise ApiError(409, "series_voided", "La serie ya está anulada.")
    series.status = MeasurementStatus.VOIDED.value
    series.void_reason = payload.reason
    return _bump(
        session,
        execution,
        "series_voided",
        actor,
        {
            "series_id": series.id,
            "reason": payload.reason,
            "responsible_name": payload.responsible_name,
        },
    )


# --- Cálculos ------------------------------------------------------------------


def _reading(
    execution: TestExecution, source: TestParameterDefinition, phase: str | None, seconds: Decimal
) -> TestMeasurement:
    matches = [
        measurement
        for measurement in execution.measurements
        if measurement.status == MeasurementStatus.ACTIVE.value
        and measurement.parameter_definition_id == source.id
        and normalize_key(measurement.phase) == normalize_key(phase)
        and measurement.elapsed_seconds is not None
        and Decimal(measurement.elapsed_seconds) == seconds
    ]
    if not matches:
        where = f" en la fase {phase}" if phase else ""
        raise ApiError(
            422,
            "insufficient_data",
            f"Falta la lectura de {source.code} a {seconds.normalize():f} s{where}. "
            "No se calcula con datos incompletos.",
        )
    if len(matches) > 1:
        raise ApiError(
            409, "ambiguous_reading", f"Hay varias lecturas de {source.code} a {seconds:f} s."
        )
    return matches[0]


def calculate(
    session: Session, execution_id: str, payload: CalculationRequest, *, actor: str
) -> TestExecution:
    execution = _draft(session, execution_id, payload.version, "calcular en")
    target = _parameter_by_code(execution, payload.calculation)
    if target.value_kind != "calculated":
        raise ApiError(422, "not_calculated", f"{target.code} no es un parámetro calculado.")
    source = _parameter_by_code(execution, "IR")
    if source.quantity != "resistance" or not source.uses_elapsed_time:
        raise ApiError(422, "invalid_source", "IR debe ser una resistencia con tiempo de lectura.")

    if payload.calculation == "PI":
        if payload.numerator_seconds is not None or payload.denominator_seconds is not None:
            raise ApiError(
                422,
                "fixed_times",
                "El PI se define como IR a 10 min sobre IR a 1 min; sus tiempos no se cambian.",
            )
        numerator_s, denominator_s = PI_SECONDS
    else:
        if payload.numerator_seconds is None or payload.denominator_seconds is None:
            raise ApiError(
                422,
                "times_required",
                "Indique los dos tiempos del DAR según el procedimiento aplicado.",
            )
        numerator_s, denominator_s = payload.numerator_seconds, payload.denominator_seconds
        if numerator_s <= denominator_s:
            raise ApiError(
                422,
                "invalid_times",
                "El tiempo del numerador debe ser mayor que el del denominador.",
            )
    if target.uses_phase is False and payload.phase:
        raise ApiError(422, "field_not_applicable", f"{target.code} no admite fase.")

    numerator = _reading(execution, source, payload.phase, numerator_s)
    denominator = _reading(execution, source, payload.phase, denominator_s)
    if numerator.normalized_value is None or denominator.normalized_value is None:
        raise ApiError(422, "not_convertible", "Las lecturas no tienen una unidad convertible.")
    if Decimal(denominator.normalized_value) == 0:
        raise ApiError(422, "division_by_zero", "La lectura del denominador es cero.")

    for existing in execution.measurements:
        if (
            existing.status == MeasurementStatus.ACTIVE.value
            and existing.parameter_definition_id == target.id
            and normalize_key(existing.phase) == normalize_key(payload.phase)
        ):
            raise ApiError(
                409,
                "already_registered",
                f"Ya hay un {target.code} activo para esta fase. Anúlelo para recalcular.",
            )

    with localcontext() as context:
        context.prec = 28
        ratio = Decimal(numerator.normalized_value) / Decimal(denominator.normalized_value)
    result = ratio.quantize(RESULT_QUANTUM, rounding=ROUND_HALF_EVEN).normalize()
    formula = (
        f"{target.code} = IR({numerator_s.normalize():f} s) / IR({denominator_s.normalize():f} s)"
        f" = {numerator.raw_value} {numerator.unit} / {denominator.raw_value} {denominator.unit}"
        f" = {result:f}"
    )
    sequence = max((m.sequence for m in execution.measurements), default=0) + 1
    measurement = TestMeasurement(
        execution_id=execution.id,
        parameter_definition_id=target.id,
        value_kind="calculated",
        value_numeric=result,
        raw_value=f"{result:f}",
        raw_unit="1",
        unit="1",
        normalized_value=result,
        normalized_unit="1",
        phase=payload.phase,
        origin="calculated",
        formula=formula,
        sequence=sequence,
        created_by=actor,
    )
    measurement.parameter = target
    session.add(measurement)
    session.flush()
    for role, reading in (("numerator", numerator), ("denominator", denominator)):
        session.add(
            TestMeasurementInput(
                calculated_measurement_id=measurement.id,
                input_measurement_id=reading.id,
                role=role,
            )
        )
    session.add(
        TestMeasurementHistory(
            measurement_id=measurement.id,
            execution_id=execution.id,
            action="calculated",
            new_values={"value": f"{result:f}", "formula": formula},
            actor=actor,
        )
    )
    execution.measurements.append(measurement)
    return _bump(
        session,
        execution,
        "calculated",
        actor,
        {"parameter": target.code, "phase": payload.phase, "formula": formula},
    )
