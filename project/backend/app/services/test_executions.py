"""Ejecuciones de prueba, mediciones y flujo de revisión (ADR-014, ADR-015).

Reglas:
- Una ejecución pertenece a un motor desde su creación y nunca cambia de motor.
- Solo un borrador admite cambios. Cada corrección deja valor anterior, valor
  nuevo, motivo, responsable y fecha. Nada se borra: una medición se anula.
- Una prueba aprobada no se modifica. Corregirla crea una revisión nueva; la
  aprobada sigue vigente hasta que se apruebe la revisión, que la sustituye.
- Solo las ejecuciones aprobadas y no sustituidas son oficiales.
"""

from __future__ import annotations

import math
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import units
from app.core.errors import ApiError
from app.core.text import normalize_key, normalize_search
from app.models.asset import Asset
from app.models.document import Document
from app.models.enums import (
    AssetStatus,
    CatalogStatus,
    ExecutionStatus,
    MeasurementStatus,
    ParameterDataType,
    TestCategory,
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
    TestType,
    new_uuid,
)
from app.schemas.test import (
    ApproveRequest,
    ExecutionCreate,
    ExecutionUpdate,
    MeasurementCorrection,
    MeasurementCreate,
    MeasurementVoid,
    ReasonRequest,
    RejectRequest,
    RevisionCreate,
)
from app.services import audit
from app.services.test_catalog import get_type_or_404

FUTURE_TOLERANCE = timedelta(minutes=10)
LOAD_QUANTITIES = ("fraction", "current", "power")
EXECUTION_FIELDS = (
    "executed_at",
    "responsible_name",
    "responsible_role",
    "recorded_by_name",
    "instrument_name",
    "instrument_model",
    "instrument_serial",
    "instrument_calibration_date",
    "procedure",
    "operating_condition",
    "ambient_temperature_value",
    "ambient_temperature_unit",
    "relative_humidity_pct",
    "load_value",
    "load_unit",
    "observations",
)
MEASUREMENT_SNAPSHOT = (
    "value_numeric",
    "value_text",
    "value_boolean",
    "value_date",
    "raw_value",
    "raw_unit",
    "unit",
    "normalized_value",
    "normalized_unit",
    "phase",
    "measurement_point",
    "direction",
    "elapsed_seconds",
    "measured_at",
    "origin",
    "source_reference",
    "source_locator",
    "source_document_version_id",
    "notes",
    "status",
    "void_reason",
)
TRUE_WORDS = {"true", "1", "si", "sí", "yes"}
FALSE_WORDS = {"false", "0", "no"}


def utc_now() -> datetime:
    return datetime.now(UTC)


def _plain(value: Any) -> Any:
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, datetime | date):
        return value.isoformat()
    return value


def _snapshot(measurement: TestMeasurement) -> dict[str, Any]:
    return {field: _plain(getattr(measurement, field)) for field in MEASUREMENT_SNAPSHOT}


# --- Consultas básicas -------------------------------------------------------


def _get_asset(session: Session, asset_id: str) -> Asset:
    asset = session.get(Asset, asset_id)
    if asset is None:
        raise ApiError(404, "asset_not_found", "El motor solicitado no existe.")
    return asset


def get_execution_or_404(session: Session, execution_id: str) -> TestExecution:
    execution = session.get(TestExecution, execution_id)
    if execution is None:
        raise ApiError(404, "test_execution_not_found", "La prueba solicitada no existe.")
    return execution


def _get_measurement(session: Session, measurement_id: str) -> TestMeasurement:
    measurement = session.get(TestMeasurement, measurement_id)
    if measurement is None:
        raise ApiError(404, "measurement_not_found", "La medición solicitada no existe.")
    return measurement


def _check_version(execution: TestExecution, version: int) -> None:
    if execution.row_version != version:
        raise ApiError(
            409,
            "version_conflict",
            "La prueba fue modificada por otra operación. Recargue e intente de nuevo.",
        )


def _require_status(execution: TestExecution, *allowed: ExecutionStatus, action: str) -> None:
    if execution.status not in {status.value for status in allowed}:
        raise ApiError(
            409,
            "invalid_status",
            f"No se puede {action} una prueba en estado «{execution.status}».",
        )


def _as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def _check_asset_allows(asset: Asset, executed_at: datetime) -> None:
    """Un motor retirado conserva su historial y admite registrar pruebas
    realizadas antes de su retiro, nunca posteriores."""

    if asset.status == AssetStatus.RETIRED.value or asset.retired_at is not None:
        retired_at = _as_utc(asset.retired_at) if asset.retired_at else None
        if retired_at is None or _as_utc(executed_at) > retired_at:
            raise ApiError(
                409,
                "asset_retired",
                "El motor está retirado: solo admite pruebas ejecutadas antes de su retiro.",
            )


def _check_executed_at(executed_at: datetime) -> None:
    if _as_utc(executed_at) > utc_now() + FUTURE_TOLERANCE:
        raise ApiError(
            422, "executed_in_future", "La fecha de ejecución no puede estar en el futuro."
        )


def _check_condition_units(execution: TestExecution) -> None:
    if execution.ambient_temperature_unit is not None:
        unit = units.resolve_unit("temperature", execution.ambient_temperature_unit)
        if unit is None:
            raise ApiError(
                422, "invalid_unit", "La temperatura ambiente debe expresarse en °C, K o °F."
            )
        execution.ambient_temperature_unit = unit.symbol
    if execution.load_unit is not None:
        resolved = None
        for quantity in LOAD_QUANTITIES:
            resolved = units.resolve_unit(quantity, execution.load_unit)
            if resolved:
                break
        if resolved is None:
            raise ApiError(
                422, "invalid_unit", "La carga debe expresarse en %, en corriente o en potencia."
            )
        execution.load_unit = resolved.symbol
    if (execution.ambient_temperature_value is None) != (
        execution.ambient_temperature_unit is None
    ):
        raise ApiError(
            422, "incomplete_condition", "La temperatura ambiente necesita valor y unidad."
        )
    if (execution.load_value is None) != (execution.load_unit is None):
        raise ApiError(422, "incomplete_condition", "La carga necesita valor y unidad.")


# --- Ejecuciones -------------------------------------------------------------


def create_execution(
    session: Session, asset_id: str, payload: ExecutionCreate, *, actor: str
) -> TestExecution:
    asset = _get_asset(session, asset_id)
    test_type = get_type_or_404(session, payload.test_type_id)
    if test_type.status != CatalogStatus.ACTIVE.value:
        raise ApiError(409, "test_type_inactive", "El tipo de prueba está inactivo.")
    _check_executed_at(payload.executed_at)
    _check_asset_allows(asset, payload.executed_at)

    execution = TestExecution(
        asset_id=asset.id,
        test_type_id=test_type.id,
        test_type_config_version=test_type.config_version,
        modality=test_type.modality,
        status=ExecutionStatus.DRAFT.value,
        revision_number=1,
        created_by=actor,
    )
    for field in EXECUTION_FIELDS:
        setattr(execution, field, getattr(payload, field))
    _check_condition_units(execution)
    # La primera ejecución abre su propio grupo de revisiones.
    execution.id = new_uuid()
    execution.revision_group_id = execution.id
    session.add(execution)
    session.flush()
    audit.record(
        session,
        entity_type="test_execution",
        entity_id=execution.id,
        action="created",
        actor=actor,
        changes={
            "asset_id": asset.id,
            "test_type": test_type.code,
            "executed_at": execution.executed_at.isoformat(),
            "responsible_name": execution.responsible_name,
        },
    )
    session.commit()
    session.refresh(execution)
    return execution


def update_execution(
    session: Session, execution_id: str, payload: ExecutionUpdate, *, actor: str
) -> TestExecution:
    execution = get_execution_or_404(session, execution_id)
    _check_version(execution, payload.version)
    _require_status(execution, ExecutionStatus.DRAFT, action="editar")
    changes: dict[str, Any] = {}
    for field in payload.model_fields_set - {"version"}:
        value = getattr(payload, field)
        if field in {"executed_at", "responsible_name"} and value is None:
            raise ApiError(422, "required_field", "La fecha y el responsable son obligatorios.")
        before = getattr(execution, field)
        if before != value:
            changes[field] = {"before": _plain(before), "after": _plain(value)}
            setattr(execution, field, value)
    if not changes:
        return execution
    if "executed_at" in changes:
        _check_executed_at(execution.executed_at)
        _check_asset_allows(execution.asset, execution.executed_at)
    _check_condition_units(execution)
    execution.row_version += 1
    audit.record(
        session,
        entity_type="test_execution",
        entity_id=execution.id,
        action="updated",
        actor=actor,
        changes=changes,
    )
    session.commit()
    session.refresh(execution)
    return execution


def missing_required(execution: TestExecution) -> list[str]:
    present = {
        measurement.parameter_definition_id
        for measurement in execution.measurements
        if measurement.status == MeasurementStatus.ACTIVE.value
    }
    present |= {
        series.parameter_definition_id
        for series in execution.series
        if series.status == MeasurementStatus.ACTIVE.value
    }
    return [
        parameter.code
        for parameter in execution.test_type.parameters
        if parameter.is_required
        and parameter.status == CatalogStatus.ACTIVE.value
        and parameter.id not in present
    ]


def _transition(
    session: Session,
    execution: TestExecution,
    *,
    status: ExecutionStatus,
    action: str,
    actor: str,
    changes: dict[str, Any],
) -> TestExecution:
    changes = {"status": {"before": execution.status, "after": status.value}, **changes}
    execution.status = status.value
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


def submit(session: Session, execution_id: str, version: int, *, actor: str) -> TestExecution:
    execution = get_execution_or_404(session, execution_id)
    _check_version(execution, version)
    _require_status(execution, ExecutionStatus.DRAFT, action="enviar a revisión")
    active = [m for m in execution.measurements if m.status == MeasurementStatus.ACTIVE.value]
    active += [s for s in execution.series if s.status == MeasurementStatus.ACTIVE.value]
    if not active:
        raise ApiError(422, "no_measurements", "Registre al menos una medición antes de enviar.")
    missing = missing_required(execution)
    if missing:
        raise ApiError(
            422,
            "missing_required_parameters",
            "Faltan parámetros obligatorios: " + ", ".join(missing) + ".",
            [{"parameter_code": code} for code in missing],
        )
    execution.submitted_at = utc_now()
    return _transition(
        session,
        execution,
        status=ExecutionStatus.PENDING_REVIEW,
        action="submitted",
        actor=actor,
        changes={},
    )


def return_to_draft(
    session: Session, execution_id: str, payload: ReasonRequest, *, actor: str
) -> TestExecution:
    execution = get_execution_or_404(session, execution_id)
    _check_version(execution, payload.version)
    _require_status(execution, ExecutionStatus.PENDING_REVIEW, action="devolver a borrador")
    return _transition(
        session,
        execution,
        status=ExecutionStatus.DRAFT,
        action="returned_to_draft",
        actor=actor,
        changes={"reason": payload.reason},
    )


def _is_self_review(execution: TestExecution, reviewer_name: str) -> bool:
    reviewer = normalize_key(reviewer_name)
    authors = {normalize_key(execution.responsible_name), normalize_key(execution.recorded_by_name)}
    return reviewer in authors


def approve(
    session: Session, execution_id: str, payload: ApproveRequest, *, actor: str
) -> TestExecution:
    execution = get_execution_or_404(session, execution_id)
    _check_version(execution, payload.version)
    _require_status(execution, ExecutionStatus.PENDING_REVIEW, action="aprobar")
    execution.reviewer_name = payload.reviewer_name
    execution.review_note = payload.note
    execution.reviewed_at = utc_now()
    execution.self_review = _is_self_review(execution, payload.reviewer_name)

    replaced = None
    if execution.supersedes_id:
        replaced = session.get(TestExecution, execution.supersedes_id)
        if replaced is not None and replaced.status in {
            ExecutionStatus.APPROVED.value,
            ExecutionStatus.REJECTED.value,
        }:
            before = replaced.status
            replaced.status = ExecutionStatus.SUPERSEDED.value
            replaced.row_version += 1
            audit.record(
                session,
                entity_type="test_execution",
                entity_id=replaced.id,
                action="superseded",
                actor=actor,
                changes={
                    "status": {"before": before, "after": replaced.status},
                    "superseded_by": execution.id,
                },
            )
    return _transition(
        session,
        execution,
        status=ExecutionStatus.APPROVED,
        action="approved",
        actor=actor,
        changes={
            "reviewer_name": payload.reviewer_name,
            "self_review": execution.self_review,
            "note": payload.note,
            "supersedes": replaced.id if replaced is not None else None,
        },
    )


def reject(
    session: Session, execution_id: str, payload: RejectRequest, *, actor: str
) -> TestExecution:
    execution = get_execution_or_404(session, execution_id)
    _check_version(execution, payload.version)
    _require_status(execution, ExecutionStatus.PENDING_REVIEW, action="rechazar")
    execution.reviewer_name = payload.reviewer_name
    execution.review_note = payload.reason
    execution.reviewed_at = utc_now()
    execution.self_review = _is_self_review(execution, payload.reviewer_name)
    return _transition(
        session,
        execution,
        status=ExecutionStatus.REJECTED,
        action="rejected",
        actor=actor,
        changes={
            "reviewer_name": payload.reviewer_name,
            "self_review": execution.self_review,
            "reason": payload.reason,
        },
    )


def _successor(session: Session, execution_id: str) -> TestExecution | None:
    return session.scalar(select(TestExecution).where(TestExecution.supersedes_id == execution_id))


def _copy_evidence_and_series(
    session: Session, original: TestExecution, revision: TestExecution, *, actor: str
) -> None:
    # Importación local: test_thermal depende de este módulo.
    from app.services.test_thermal import copy_analyses

    evidence_map: dict[str, TestEvidence] = {}
    for link in original.evidence:
        if link.status != MeasurementStatus.ACTIVE.value:
            continue
        new_link = TestEvidence(
            execution_id=revision.id,
            document_id=link.document_id,
            document_version_id=link.document_version_id,
            role=link.role,
            description=link.description,
            created_by=actor,
        )
        session.add(new_link)
        evidence_map[link.id] = new_link
    session.flush()
    copy_analyses(session, evidence_map, revision, actor)
    for series in original.series:
        if series.status != MeasurementStatus.ACTIVE.value:
            continue
        copy = TestSeries(
            execution_id=revision.id,
            parameter_definition_id=series.parameter_definition_id,
            label=series.label,
            phase=series.phase,
            measurement_point=series.measurement_point,
            direction=series.direction,
            x_unit=series.x_unit,
            y_unit=series.y_unit,
            point_count=series.point_count,
            origin=series.origin,
            source_reference=series.source_reference,
            source_locator=series.source_locator,
            source_document_version_id=series.source_document_version_id,
            notes=series.notes,
            sequence=series.sequence,
            created_by=actor,
        )
        session.add(copy)
        session.flush()
        for point in series.points:
            session.add(
                TestSeriesPoint(
                    series_id=copy.id,
                    position=point.position,
                    x_value=point.x_value,
                    y_value=point.y_value,
                    x_raw=point.x_raw,
                    y_raw=point.y_raw,
                    elapsed_seconds=point.elapsed_seconds,
                )
            )


def resolve_source_document(
    session: Session, execution: TestExecution, document_id: str | None
) -> str | None:
    """Versión vigente de un documento del mismo motor, para citarla como fuente."""

    if document_id is None:
        return None
    document = session.get(Document, document_id)
    if document is None or document.asset_id != execution.asset_id:
        raise ApiError(
            422,
            "invalid_source_document",
            "El documento de origen no existe o pertenece a otro motor.",
        )
    return document.current_version.id


def create_revision(
    session: Session, execution_id: str, payload: RevisionCreate, *, actor: str
) -> TestExecution:
    original = get_execution_or_404(session, execution_id)
    _check_version(original, payload.version)
    _require_status(original, ExecutionStatus.APPROVED, ExecutionStatus.REJECTED, action="corregir")
    if _successor(session, original.id) is not None:
        raise ApiError(
            409, "revision_exists", "Esta prueba ya tiene una revisión. Corrija la más reciente."
        )
    _check_asset_allows(original.asset, original.executed_at)

    revision = TestExecution(
        asset_id=original.asset_id,
        test_type_id=original.test_type_id,
        test_type_config_version=original.test_type_config_version,
        modality=original.modality,
        status=ExecutionStatus.DRAFT.value,
        revision_group_id=original.revision_group_id,
        revision_number=original.revision_number + 1,
        supersedes_id=original.id,
        revision_reason=payload.reason,
        created_by=actor,
    )
    for field in EXECUTION_FIELDS:
        setattr(revision, field, getattr(original, field))
    session.add(revision)
    session.flush()

    copies: dict[str, TestMeasurement] = {}
    for measurement in original.measurements:
        if measurement.status != MeasurementStatus.ACTIVE.value:
            continue
        copy = TestMeasurement(
            execution_id=revision.id,
            parameter_definition_id=measurement.parameter_definition_id,
            value_kind=measurement.value_kind,
            formula=measurement.formula,
            out_of_informative_range=measurement.out_of_informative_range,
            sequence=measurement.sequence,
            created_by=actor,
        )
        for field in MEASUREMENT_SNAPSHOT:
            setattr(copy, field, getattr(measurement, field))
        session.add(copy)
        copies[measurement.id] = copy
    session.flush()
    for original_id, copy in copies.items():
        source = session.get(TestMeasurement, original_id)
        for link in source.inputs if source is not None else []:
            target = copies.get(link.input_measurement_id)
            if target is not None:
                session.add(
                    TestMeasurementInput(
                        calculated_measurement_id=copy.id,
                        input_measurement_id=target.id,
                        role=link.role,
                    )
                )
        session.add(
            TestMeasurementHistory(
                measurement_id=copy.id,
                execution_id=revision.id,
                action="copied",
                new_values={**_snapshot(copy), "copied_from": original_id},
                reason=payload.reason,
                responsible_name=payload.requested_by_name,
                actor=actor,
            )
        )
    _copy_evidence_and_series(session, original, revision, actor=actor)
    original.row_version += 1
    audit.record(
        session,
        entity_type="test_execution",
        entity_id=original.id,
        action="revision_requested",
        actor=actor,
        changes={
            "revision_id": revision.id,
            "reason": payload.reason,
            "requested_by_name": payload.requested_by_name,
        },
    )
    audit.record(
        session,
        entity_type="test_execution",
        entity_id=revision.id,
        action="created_as_revision",
        actor=actor,
        changes={
            "supersedes": original.id,
            "revision_number": revision.revision_number,
            "reason": payload.reason,
            "requested_by_name": payload.requested_by_name,
        },
    )
    session.commit()
    session.refresh(revision)
    return revision


# --- Mediciones --------------------------------------------------------------


def _parse_decimal(value: Any) -> Decimal:
    if isinstance(value, bool):
        raise ValueError
    if isinstance(value, float):
        if not math.isfinite(value):
            raise ValueError
        value = repr(value)
    if isinstance(value, int | Decimal):
        number = Decimal(value)
    else:
        text = str(value).strip().replace(" ", "")
        if "," in text and "." in text:
            # «1,500.5» y «1.500,5» son ambiguos: se pide reescribirlo.
            raise ValueError
        number = Decimal(text.replace(",", "."))
    if not number.is_finite():
        raise ValueError
    return number


def _typed_value(parameter: TestParameterDefinition, value: Any) -> dict[str, Any]:
    data_type = parameter.data_type
    result: dict[str, Any] = {
        "value_numeric": None,
        "value_text": None,
        "value_boolean": None,
        "value_date": None,
    }
    try:
        if data_type in {ParameterDataType.DECIMAL.value, ParameterDataType.INTEGER.value}:
            number = _parse_decimal(value)
            if data_type == ParameterDataType.INTEGER.value and number != number.to_integral():
                raise ValueError
            result["value_numeric"] = number
        elif data_type == ParameterDataType.BOOLEAN.value:
            if isinstance(value, bool):
                result["value_boolean"] = value
            elif normalize_search(str(value)) in TRUE_WORDS:
                result["value_boolean"] = True
            elif normalize_search(str(value)) in FALSE_WORDS:
                result["value_boolean"] = False
            else:
                raise ValueError
        elif data_type == ParameterDataType.DATE.value:
            if isinstance(value, bool | int | float | Decimal):
                raise ValueError
            result["value_date"] = date.fromisoformat(str(value).strip())
        elif data_type == ParameterDataType.ENUM.value:
            text = str(value).strip()
            options = parameter.enum_options or []
            match = next(
                (option for option in options if option.casefold() == text.casefold()), None
            )
            if match is None:
                raise ApiError(
                    422,
                    "invalid_option",
                    f"«{text}» no es una opción de {parameter.code}: " + ", ".join(options) + ".",
                )
            result["value_text"] = match
        else:
            if isinstance(value, bool | int | float | Decimal):
                raise ValueError
            text = str(value).strip()
            if not text:
                raise ValueError
            result["value_text"] = text
    except (ValueError, InvalidOperation, ArithmeticError) as error:
        raise ApiError(
            422,
            "invalid_value",
            f"El valor «{value}» no es válido para {parameter.code} ({data_type}).",
        ) from error
    return result


def _resolve_unit(parameter: TestParameterDefinition, raw_unit: str | None) -> units.UnitDef | None:
    if parameter.quantity is None:
        if raw_unit:
            raise ApiError(
                422, "unit_not_applicable", f"{parameter.code} no es numérico: no lleva unidad."
            )
        return None
    if raw_unit is None and parameter.quantity in {"dimensionless", "count"}:
        raw_unit = "1"
    if raw_unit is None:
        raise ApiError(422, "unit_required", f"Indique la unidad de {parameter.code}.")
    unit = units.resolve_unit(parameter.quantity, raw_unit)
    if unit is None:
        valid = ", ".join(item.symbol for item in units.units_for(parameter.quantity))
        raise ApiError(
            422,
            "invalid_unit",
            f"La unidad «{raw_unit}» no es válida para {parameter.code}. Use: {valid}.",
        )
    return unit


def _out_of_range(parameter: TestParameterDefinition, value: Decimal, unit: units.UnitDef) -> bool:
    if parameter.informative_min is None and parameter.informative_max is None:
        return False
    range_unit = units.resolve_unit(parameter.quantity or "", parameter.default_unit)
    if range_unit is None:
        return False
    if range_unit.family != unit.family:
        return False
    value_base, _ = units.normalize(value, unit)
    if value_base is None:
        if unit.symbol != range_unit.symbol:
            return False
        value_base = value
        to_base = lambda limit: limit  # noqa: E731
    else:
        to_base = lambda limit: units.normalize(Decimal(limit), range_unit)[0]  # noqa: E731
    low = to_base(parameter.informative_min) if parameter.informative_min is not None else None
    high = to_base(parameter.informative_max) if parameter.informative_max is not None else None
    return (low is not None and value_base < low) or (high is not None and value_base > high)


def _check_context(parameter: TestParameterDefinition, data: dict[str, Any]) -> None:
    rules = (
        ("phase", parameter.uses_phase, "fase o devanado"),
        ("measurement_point", parameter.uses_point, "punto de medición"),
        ("direction", parameter.uses_direction, "dirección"),
        ("elapsed_seconds", parameter.uses_elapsed_time, "tiempo de lectura"),
    )
    for field, allowed, label in rules:
        if data.get(field) is not None and not allowed:
            raise ApiError(422, "field_not_applicable", f"{parameter.code} no admite {label}.")


def _check_duplicate(
    execution: TestExecution,
    parameter: TestParameterDefinition,
    data: dict[str, Any],
    *,
    exclude_id: str | None = None,
) -> None:
    if parameter.allows_multiple:
        return
    key = (
        normalize_key(data.get("phase")),
        normalize_key(data.get("measurement_point")),
        data.get("direction"),
        data.get("elapsed_seconds"),
    )
    for other in execution.measurements:
        if other.id == exclude_id or other.status != MeasurementStatus.ACTIVE.value:
            continue
        if other.parameter_definition_id != parameter.id:
            continue
        other_key = (
            normalize_key(other.phase),
            normalize_key(other.measurement_point),
            other.direction,
            other.elapsed_seconds,
        )
        if other_key == key:
            raise ApiError(
                409,
                "duplicate_measurement",
                f"Ya existe una lectura de {parameter.code} con la misma fase, punto, "
                "dirección y tiempo. Corríjala o anúlela.",
            )


def _fill_measurement(
    measurement: TestMeasurement,
    parameter: TestParameterDefinition,
    *,
    value: Any,
    raw_value: str | None,
    raw_unit: str | None,
) -> None:
    typed = _typed_value(parameter, value)
    unit = _resolve_unit(parameter, raw_unit)
    for field, item in typed.items():
        setattr(measurement, field, item)
    measurement.raw_value = (raw_value or str(value)).strip()[:120]
    measurement.raw_unit = raw_unit
    measurement.unit = unit.symbol if unit else None
    measurement.normalized_value = None
    measurement.normalized_unit = None
    measurement.out_of_informative_range = False
    if unit is not None and typed["value_numeric"] is not None:
        normalized, base = units.normalize(typed["value_numeric"], unit)
        measurement.normalized_value = normalized
        measurement.normalized_unit = base
        measurement.out_of_informative_range = _out_of_range(
            parameter, typed["value_numeric"], unit
        )


def _parameter_by_code(execution: TestExecution, code: str) -> TestParameterDefinition:
    for parameter in execution.test_type.parameters:
        if parameter.code == code:
            if parameter.status != CatalogStatus.ACTIVE.value:
                raise ApiError(409, "parameter_inactive", f"El parámetro {code} está inactivo.")
            return parameter
    raise ApiError(
        422,
        "unknown_parameter",
        f"{code} no es un parámetro de {execution.test_type.code}.",
    )


def add_measurements(
    session: Session,
    execution_id: str,
    version: int,
    items: list[MeasurementCreate],
    *,
    actor: str,
) -> TestExecution:
    execution = get_execution_or_404(session, execution_id)
    _check_version(execution, version)
    _require_status(execution, ExecutionStatus.DRAFT, action="registrar mediciones en")
    next_sequence = max((m.sequence for m in execution.measurements), default=0)
    created: list[TestMeasurement] = []
    for item in items:
        parameter = _parameter_by_code(execution, item.parameter_code)
        if parameter.series_x_quantity is not None:
            raise ApiError(
                422,
                "series_parameter",
                f"{parameter.code} se registra como serie de puntos, no como valor suelto.",
            )
        if parameter.value_kind == "calculated" and item.origin.value == "manual_entry":
            # Un valor calculado solo entra transcrito de un informe; los
            # cálculos propios del sistema llevan fórmula y entradas (ADR-014).
            raise ApiError(
                422,
                "calculated_requires_source",
                f"{parameter.code} es un valor calculado: regístrelo como transcrito de un "
                "informe o deje que el sistema lo calcule.",
            )
        context = {
            "phase": item.phase,
            "measurement_point": item.measurement_point,
            "direction": item.direction.value if item.direction else None,
            "elapsed_seconds": item.elapsed_seconds,
        }
        _check_context(parameter, context)
        _check_duplicate(execution, parameter, context)
        next_sequence += 1
        measurement = TestMeasurement(
            execution_id=execution.id,
            parameter_definition_id=parameter.id,
            value_kind=parameter.value_kind,
            measured_at=item.measured_at,
            origin=item.origin.value,
            source_reference=item.source_reference,
            source_locator=item.source_locator,
            source_document_version_id=resolve_source_document(
                session, execution, item.source_document_id
            ),
            notes=item.notes,
            sequence=next_sequence,
            created_by=actor,
            **context,
        )
        _fill_measurement(
            measurement, parameter, value=item.value, raw_value=item.raw_value, raw_unit=item.unit
        )
        measurement.parameter = parameter
        session.add(measurement)
        execution.measurements.append(measurement)
        created.append(measurement)
    session.flush()
    for measurement in created:
        session.add(
            TestMeasurementHistory(
                measurement_id=measurement.id,
                execution_id=execution.id,
                action="created",
                new_values=_snapshot(measurement),
                responsible_name=execution.recorded_by_name or execution.responsible_name,
                actor=actor,
            )
        )
    execution.row_version += 1
    audit.record(
        session,
        entity_type="test_execution",
        entity_id=execution.id,
        action="measurements_added",
        actor=actor,
        changes={"count": len(created), "parameters": sorted({m.parameter.code for m in created})},
    )
    session.commit()
    session.refresh(execution)
    return execution


def correct_measurement(
    session: Session, measurement_id: str, payload: MeasurementCorrection, *, actor: str
) -> TestExecution:
    measurement = _get_measurement(session, measurement_id)
    execution = measurement.execution
    _check_version(execution, payload.version)
    _require_status(execution, ExecutionStatus.DRAFT, action="corregir mediciones de")
    if measurement.status != MeasurementStatus.ACTIVE.value:
        raise ApiError(409, "measurement_voided", "La medición está anulada.")
    if measurement.origin == "calculated":
        raise ApiError(
            409, "calculated_measurement", "Un valor calculado se corrige desde sus entradas."
        )
    _ensure_not_used_by_calculation(session, measurement)
    parameter = measurement.parameter
    fields = payload.model_fields_set - {"version", "reason", "responsible_name"}
    if not fields:
        raise ApiError(422, "nothing_to_correct", "Indique qué dato se corrige.")
    before = _snapshot(measurement)

    context = {
        "phase": measurement.phase,
        "measurement_point": measurement.measurement_point,
        "direction": measurement.direction,
        "elapsed_seconds": measurement.elapsed_seconds,
    }
    for field in context:
        if field in fields:
            value = getattr(payload, field)
            context[field] = value.value if hasattr(value, "value") else value
    _check_context(parameter, context)
    _check_duplicate(execution, parameter, context, exclude_id=measurement.id)
    for field, value in context.items():
        setattr(measurement, field, value)

    if fields & {"value", "unit", "raw_value"}:
        value = payload.value if "value" in fields else _current_value(measurement)
        if value is None:
            raise ApiError(422, "invalid_value", "El valor no puede quedar vacío.")
        raw_unit = payload.unit if "unit" in fields else measurement.raw_unit
        raw_value = (
            payload.raw_value
            if "raw_value" in fields
            else (None if "value" in fields else measurement.raw_value)
        )
        _fill_measurement(
            measurement, parameter, value=value, raw_value=raw_value, raw_unit=raw_unit
        )
    for field in ("measured_at", "source_reference", "source_locator", "notes"):
        if field in fields:
            setattr(measurement, field, getattr(payload, field))
    if "source_document_id" in fields:
        measurement.source_document_version_id = resolve_source_document(
            session, execution, payload.source_document_id
        )
    if (
        measurement.origin == "transcribed_report"
        and not measurement.source_reference
        and not measurement.source_document_version_id
    ):
        session.rollback()
        raise ApiError(422, "source_required", "Un dato transcrito debe indicar su informe.")

    after = _snapshot(measurement)
    changed_before = {key: before[key] for key in after if before[key] != after[key]}
    changed_after = {key: after[key] for key in after if before[key] != after[key]}
    if not changed_after:
        session.rollback()
        raise ApiError(422, "nothing_to_correct", "Los datos indicados ya son los vigentes.")
    measurement.row_version += 1
    execution.row_version += 1
    session.add(
        TestMeasurementHistory(
            measurement_id=measurement.id,
            execution_id=execution.id,
            action="corrected",
            previous_values=changed_before,
            new_values=changed_after,
            reason=payload.reason,
            responsible_name=payload.responsible_name,
            actor=actor,
        )
    )
    audit.record(
        session,
        entity_type="test_execution",
        entity_id=execution.id,
        action="measurement_corrected",
        actor=actor,
        changes={"measurement_id": measurement.id, "reason": payload.reason},
    )
    session.commit()
    session.refresh(execution)
    return execution


def _current_value(measurement: TestMeasurement) -> Any:
    for field in ("value_numeric", "value_text", "value_boolean", "value_date"):
        value = getattr(measurement, field)
        if value is not None:
            return value.isoformat() if isinstance(value, date) else value
    return None


def _ensure_not_used_by_calculation(session: Session, measurement: TestMeasurement) -> None:
    used_by = session.scalar(
        select(TestMeasurementInput.calculated_measurement_id)
        .join(TestMeasurement, TestMeasurement.id == TestMeasurementInput.calculated_measurement_id)
        .where(
            TestMeasurementInput.input_measurement_id == measurement.id,
            TestMeasurement.status == MeasurementStatus.ACTIVE.value,
        )
    )
    if used_by:
        raise ApiError(
            409, "measurement_in_use", "Un valor calculado usa esta medición: anúlelo primero."
        )


def void_measurement(
    session: Session, measurement_id: str, payload: MeasurementVoid, *, actor: str
) -> TestExecution:
    measurement = _get_measurement(session, measurement_id)
    execution = measurement.execution
    _check_version(execution, payload.version)
    _require_status(execution, ExecutionStatus.DRAFT, action="anular mediciones de")
    if measurement.status != MeasurementStatus.ACTIVE.value:
        raise ApiError(409, "measurement_voided", "La medición ya está anulada.")
    _ensure_not_used_by_calculation(session, measurement)
    measurement.status = MeasurementStatus.VOIDED.value
    measurement.void_reason = payload.reason
    measurement.row_version += 1
    execution.row_version += 1
    session.add(
        TestMeasurementHistory(
            measurement_id=measurement.id,
            execution_id=execution.id,
            action="voided",
            previous_values={"status": MeasurementStatus.ACTIVE.value},
            new_values={"status": MeasurementStatus.VOIDED.value},
            reason=payload.reason,
            responsible_name=payload.responsible_name,
            actor=actor,
        )
    )
    audit.record(
        session,
        entity_type="test_execution",
        entity_id=execution.id,
        action="measurement_voided",
        actor=actor,
        changes={"measurement_id": measurement.id, "reason": payload.reason},
    )
    session.commit()
    session.refresh(execution)
    return execution


# --- Consultas ---------------------------------------------------------------


def list_executions(
    session: Session,
    asset_id: str,
    *,
    category: str | None = None,
    modality: str | None = None,
    test_type_id: str | None = None,
    statuses: list[str] | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    responsible: str | None = None,
    include_superseded: bool = True,
    order: str = "desc",
    page: int = 1,
    page_size: int = 50,
) -> tuple[list[TestExecution], int]:
    _get_asset(session, asset_id)
    query = (
        select(TestExecution)
        .join(TestType, TestType.id == TestExecution.test_type_id)
        .where(TestExecution.asset_id == asset_id)
    )
    if category:
        if category not in {item.value for item in TestCategory}:
            raise ApiError(422, "invalid_category", "La categoría no es válida.")
        query = query.where(TestType.category == category)
    if modality:
        query = query.where(TestExecution.modality == modality)
    if test_type_id:
        query = query.where(TestExecution.test_type_id == test_type_id)
    if statuses:
        valid = {item.value for item in ExecutionStatus}
        if not set(statuses) <= valid:
            raise ApiError(422, "invalid_status", "El estado de filtro no es válido.")
        query = query.where(TestExecution.status.in_(statuses))
    elif not include_superseded:
        query = query.where(TestExecution.status != ExecutionStatus.SUPERSEDED.value)
    if date_from is not None:
        query = query.where(TestExecution.executed_at >= _as_utc(date_from))
    if date_to is not None:
        query = query.where(TestExecution.executed_at <= _as_utc(date_to))
    if date_from and date_to and _as_utc(date_from) > _as_utc(date_to):
        raise ApiError(422, "invalid_range", "La fecha inicial es posterior a la final.")
    if responsible:
        pattern = f"%{responsible.strip()}%"
        query = query.where(
            or_(
                TestExecution.responsible_name.ilike(pattern),
                TestExecution.reviewer_name.ilike(pattern),
            )
        )
    total = int(session.scalar(select(func.count()).select_from(query.subquery())) or 0)
    ordering = (
        (TestExecution.executed_at.asc(), TestExecution.revision_number.asc())
        if order == "asc"
        else (TestExecution.executed_at.desc(), TestExecution.revision_number.desc())
    )
    items = list(
        session.scalars(
            query.order_by(*ordering).limit(page_size).offset((page - 1) * page_size)
        ).all()
    )
    return items, total


def revisions_of(session: Session, execution: TestExecution) -> list[TestExecution]:
    return list(
        session.scalars(
            select(TestExecution)
            .where(TestExecution.revision_group_id == execution.revision_group_id)
            .order_by(TestExecution.revision_number)
        ).all()
    )


def successor_id(session: Session, execution_id: str) -> str | None:
    successor = _successor(session, execution_id)
    return successor.id if successor else None


def history(session: Session, execution_id: str) -> tuple[list[Any], list[TestMeasurementHistory]]:
    execution = get_execution_or_404(session, execution_id)
    events = audit.list_events(session, entity_type="test_execution", entity_id=execution.id)
    changes = list(
        session.scalars(
            select(TestMeasurementHistory)
            .where(TestMeasurementHistory.execution_id == execution.id)
            .order_by(TestMeasurementHistory.changed_at, TestMeasurementHistory.id)
        ).all()
    )
    return events, changes


def document_usages(session: Session, document_id: str) -> dict[str, Any]:
    """Dónde se usa un documento en PRUEBA_MOTOR: evidencias, mediciones y series."""

    document = session.get(Document, document_id)
    if document is None:
        raise ApiError(404, "document_not_found", "El documento no existe.")
    version_ids = [version.id for version in document.versions]
    evidence = session.scalars(
        select(TestEvidence).where(TestEvidence.document_id == document_id)
    ).all()
    measurements = session.scalars(
        select(TestMeasurement).where(TestMeasurement.source_document_version_id.in_(version_ids))
    ).all()
    series = session.scalars(
        select(TestSeries).where(TestSeries.source_document_version_id.in_(version_ids))
    ).all()

    def brief(execution: TestExecution) -> dict[str, Any]:
        return {
            "execution_id": execution.id,
            "test_type": execution.test_type.name,
            "category": execution.test_type.category,
            "executed_at": execution.executed_at,
            "status": execution.status,
            "revision_number": execution.revision_number,
        }

    return {
        "evidence": [
            {**brief(item.execution), "role": item.role, "evidence_status": item.status}
            for item in evidence
        ],
        "measurements": [
            {
                **brief(item.execution),
                "parameter_code": item.parameter.code,
                "parameter_name": item.parameter.name,
                "raw_value": item.raw_value,
                "unit": item.unit,
                "phase": item.phase,
                "measurement_point": item.measurement_point,
                "source_locator": item.source_locator,
                "origin": item.origin,
                "measurement_status": item.status,
            }
            for item in measurements
        ],
        "series": [
            {
                **brief(item.execution),
                "parameter_name": item.parameter.name,
                "point_count": item.point_count,
                "source_locator": item.source_locator,
                "series_status": item.status,
            }
            for item in series
        ],
    }
