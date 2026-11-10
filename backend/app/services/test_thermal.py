"""Termografía y espectros desde archivo (Hito 3C, ADR-019).

- La lectura de una imagen crea un registro de análisis y un borrador de
  extracción. Nada se incorpora a la prueba hasta que una persona lo acepta.
- Aceptar un valor crea una medición con origen «extraído de metadatos» que cita
  la versión exacta de la imagen. Rechazarlo exige motivo.
- Los puntos T1…Tn son marcadores de la vista: el archivo original no cambia.
- Un espectro se importa de un CSV citado como evidencia; la serie conserva el
  documento y las columnas de origen.
"""

from __future__ import annotations

import csv
import io
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.text import normalize_key
from app.models.enums import MeasurementOrigin, MeasurementStatus
from app.models.test import (
    TestEvidence,
    TestExecution,
    TestMeasurement,
    TestMeasurementHistory,
    ThermalExtractionItem,
    ThermalImageAnalysis,
    ThermalImagePoint,
)
from app.schemas.test import SeriesCreate, SeriesPointIn
from app.services import documents as documents_service
from app.services.test_evidence import _bump, _draft, add_series
from app.services.test_executions import (
    _check_duplicate,
    _fill_measurement,
    _parameter_by_code,
    _parse_decimal,
    _snapshot,
    get_execution_or_404,
)
from app.storage.base import StorageProvider
from app.thermal import read_image

IMAGE_MIME = {"image/jpeg", "image/png"}
CSV_MIME = {"text/csv"}
MAX_CSV_ROWS = 20_000
EXECUTION_TARGETS = {"instrument_name", "instrument_model", "instrument_serial"}


def _now() -> datetime:
    return datetime.now(UTC)


def _read_original(session: Session, storage: StorageProvider, evidence: TestEvidence) -> bytes:
    version = documents_service.get_verified_version(
        session, storage, evidence.document_id, evidence.document_version.version_number
    )
    with storage.get(version.storage_key) as stream:
        return stream.read()


def _evidence_of(execution: TestExecution, evidence_id: str) -> TestEvidence:
    for evidence in execution.evidence:
        if evidence.id == evidence_id:
            if evidence.status != MeasurementStatus.ACTIVE.value:
                raise ApiError(409, "evidence_voided", "La evidencia está retirada.")
            return evidence
    raise ApiError(404, "evidence_not_found", "La evidencia no pertenece a esta prueba.")


def _analysis(session: Session, analysis_id: str) -> ThermalImageAnalysis:
    analysis = session.get(ThermalImageAnalysis, analysis_id)
    if analysis is None:
        raise ApiError(404, "thermal_image_not_found", "La imagen analizada no existe.")
    return analysis


def analyses_of(session: Session, execution_id: str) -> list[ThermalImageAnalysis]:
    return (
        session.query(ThermalImageAnalysis)
        .filter(ThermalImageAnalysis.execution_id == execution_id)
        .order_by(ThermalImageAnalysis.created_at, ThermalImageAnalysis.id)
        .all()
    )


# --- Lectura de imágenes -----------------------------------------------------------


def analyze_evidence(
    session: Session,
    storage: StorageProvider,
    execution_id: str,
    evidence_id: str,
    *,
    version: int,
    title: str | None,
    inspected_point: str | None,
    description: str | None,
    actor: str,
) -> TestExecution:
    execution = _draft(session, execution_id, version, "analizar imágenes de")
    evidence = _evidence_of(execution, evidence_id)
    if evidence.document_version.mime_type not in IMAGE_MIME:
        raise ApiError(422, "not_an_image", "Solo se analizan imágenes JPEG o PNG.")
    if session.query(ThermalImageAnalysis).filter_by(evidence_id=evidence.id).first():
        raise ApiError(409, "already_analyzed", "Esta imagen ya fue analizada.")

    reading = read_image(_read_original(session, storage, evidence))
    count = len(analyses_of(session, execution.id))
    analysis = ThermalImageAnalysis(
        execution_id=execution.id,
        evidence_id=evidence.id,
        document_version_id=evidence.document_version_id,
        status=reading.status,
        image_format=reading.image_format,
        manufacturer=reading.manufacturer,
        camera_model=reading.model,
        camera_serial=reading.serial_number,
        captured_at_local=reading.captured_at,
        width=reading.width,
        height=reading.height,
        thermal_width=reading.thermal_width,
        thermal_height=reading.thermal_height,
        decoder=reading.decoder,
        notes=reading.notes,
        raw_metadata=reading.metadata,
        title=title or f"Imagen {count + 1}",
        inspected_point=inspected_point,
        description=description,
        created_by=actor,
    )
    session.add(analysis)
    session.flush()
    for candidate in reading.candidates:
        session.add(
            ThermalExtractionItem(
                analysis_id=analysis.id,
                field=candidate.field,
                label=candidate.label,
                value=candidate.value,
                unit=candidate.unit,
                target=candidate.target,
                source_locator=candidate.source_locator,
                confidence=candidate.confidence,
                note=candidate.note,
            )
        )
    return _bump(
        session,
        execution,
        "thermal_image_analyzed",
        actor,
        {
            "analysis_id": analysis.id,
            "evidence_id": evidence.id,
            "status": reading.status,
            "manufacturer": reading.manufacturer,
            "model": reading.model,
            "decoder": reading.decoder,
            "candidates": len(reading.candidates),
        },
    )


def _item(session: Session, item_id: int) -> tuple[ThermalExtractionItem, ThermalImageAnalysis]:
    item = session.get(ThermalExtractionItem, item_id)
    if item is None:
        raise ApiError(404, "extraction_item_not_found", "El valor propuesto no existe.")
    if item.status != "pending":
        raise ApiError(409, "already_reviewed", "Este valor ya fue revisado.")
    return item, _analysis(session, item.analysis_id)


def accept_item(
    session: Session, item_id: int, *, version: int, reviewer_name: str, actor: str
) -> TestExecution:
    item, analysis = _item(session, item_id)
    execution = _draft(session, analysis.execution_id, version, "aceptar valores en")
    changes: dict[str, Any] = {"item_id": item.id, "field": item.field, "value": item.value}
    if item.target.startswith("parameter:"):
        parameter = _parameter_by_code(execution, item.target.split(":", 1)[1])
        context = {
            "phase": None,
            "measurement_point": analysis.title,
            "direction": None,
            "elapsed_seconds": None,
        }
        _check_duplicate(execution, parameter, context)
        measurement = TestMeasurement(
            execution_id=execution.id,
            parameter_definition_id=parameter.id,
            value_kind=parameter.value_kind,
            origin=MeasurementOrigin.EXTRACTED_METADATA.value,
            source_reference=f"{analysis.title} · {analysis.decoder}",
            source_locator=item.source_locator,
            source_document_version_id=analysis.document_version_id,
            notes=item.note,
            sequence=max((m.sequence for m in execution.measurements), default=0) + 1,
            created_by=actor,
            measurement_point=analysis.title if parameter.uses_point else None,
        )
        _fill_measurement(
            measurement,
            parameter,
            value=item.value,
            raw_value=item.value,
            raw_unit=item.unit if parameter.quantity else None,
        )
        measurement.parameter = parameter
        session.add(measurement)
        session.flush()
        execution.measurements.append(measurement)
        item.measurement_id = measurement.id
        session.add(
            TestMeasurementHistory(
                measurement_id=measurement.id,
                execution_id=execution.id,
                action="created",
                new_values=_snapshot(measurement),
                reason=f"Aceptado del borrador de extracción ({item.source_locator}).",
                responsible_name=reviewer_name,
                actor=actor,
            )
        )
        changes["measurement_id"] = measurement.id
    elif item.target.startswith("execution:"):
        field = item.target.split(":", 1)[1]
        if field not in EXECUTION_TARGETS:
            raise ApiError(422, "invalid_target", "El destino del valor no es válido.")
        changes["execution_field"] = {"field": field, "before": getattr(execution, field)}
        setattr(execution, field, item.value[:160])
    item.status = "accepted"
    item.reviewed_by_name = reviewer_name
    item.reviewed_at = _now()
    return _bump(session, execution, "extraction_accepted", actor, changes)


def reject_item(
    session: Session,
    item_id: int,
    *,
    version: int,
    reviewer_name: str,
    reason: str,
    actor: str,
) -> TestExecution:
    item, analysis = _item(session, item_id)
    execution = _draft(session, analysis.execution_id, version, "rechazar valores en")
    item.status = "rejected"
    item.reviewed_by_name = reviewer_name
    item.review_reason = reason
    item.reviewed_at = _now()
    return _bump(
        session,
        execution,
        "extraction_rejected",
        actor,
        {"item_id": item.id, "field": item.field, "reason": reason},
    )


# --- Puntos sobre la imagen ------------------------------------------------------


def add_point(
    session: Session,
    analysis_id: str,
    *,
    version: int,
    label: str,
    x: Decimal,
    y: Decimal,
    description: str | None,
    actor: str,
) -> TestExecution:
    analysis = _analysis(session, analysis_id)
    execution = _draft(session, analysis.execution_id, version, "marcar puntos en")
    if not (0 <= x <= 1 and 0 <= y <= 1):
        raise ApiError(422, "point_out_of_image", "El punto debe quedar dentro de la imagen.")
    key = normalize_key(label)
    if any(
        normalize_key(point.label) == key and point.status == MeasurementStatus.ACTIVE.value
        for point in analysis.points
    ):
        raise ApiError(409, "duplicate_point", f"Ya existe el punto {label} en esta imagen.")
    point = ThermalImagePoint(
        analysis_id=analysis.id,
        label=label,
        x_ratio=x,
        y_ratio=y,
        description=description,
        created_by=actor,
    )
    session.add(point)
    analysis.points.append(point)
    session.flush()
    return _bump(
        session,
        execution,
        "thermal_point_added",
        actor,
        {"analysis_id": analysis.id, "label": label, "x": str(x), "y": str(y)},
    )


def void_point(
    session: Session, point_id: int, *, version: int, reason: str, actor: str
) -> TestExecution:
    point = session.get(ThermalImagePoint, point_id)
    if point is None:
        raise ApiError(404, "point_not_found", "El punto no existe.")
    analysis = _analysis(session, point.analysis_id)
    execution = _draft(session, analysis.execution_id, version, "retirar puntos de")
    if point.status != MeasurementStatus.ACTIVE.value:
        raise ApiError(409, "point_voided", "El punto ya está retirado.")
    point.status = MeasurementStatus.VOIDED.value
    point.void_reason = reason
    return _bump(
        session,
        execution,
        "thermal_point_voided",
        actor,
        {"point_id": point.id, "label": point.label, "reason": reason},
    )


# --- Espectros desde CSV -------------------------------------------------------


def _column(header: list[str] | None, wanted: str, width: int) -> int:
    if wanted.isdigit():
        index = int(wanted) - 1
    elif header:
        names = [normalize_key(name) for name in header]
        if normalize_key(wanted) not in names:
            raise ApiError(422, "unknown_column", f"El CSV no tiene la columna «{wanted}».")
        index = names.index(normalize_key(wanted))
    else:
        raise ApiError(422, "unknown_column", "Indique el número de columna (1, 2…).")
    if not 0 <= index < width:
        raise ApiError(422, "unknown_column", f"La columna {wanted} no existe en el CSV.")
    return index


def import_series_csv(
    session: Session,
    storage: StorageProvider,
    execution_id: str,
    *,
    version: int,
    evidence_id: str,
    parameter_code: str,
    x_column: str,
    y_column: str,
    x_unit: str,
    y_unit: str,
    phase: str | None,
    measurement_point: str | None,
    direction: str | None,
    actor: str,
) -> TestExecution:
    execution = get_execution_or_404(session, execution_id)
    evidence = _evidence_of(execution, evidence_id)
    if evidence.document_version.mime_type not in CSV_MIME:
        raise ApiError(422, "not_a_csv", "La evidencia seleccionada no es un CSV.")
    text = _read_original(session, storage, evidence).decode("utf-8-sig", errors="strict")
    sample = text[:4096]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t")
    except csv.Error:
        dialect = csv.excel
    rows = [
        row for row in csv.reader(io.StringIO(text), dialect) if any(cell.strip() for cell in row)
    ]
    if not rows:
        raise ApiError(422, "empty_csv", "El CSV no tiene filas.")
    header = None
    try:
        _parse_decimal(rows[0][0])
    except ValueError, ArithmeticError, IndexError:
        header, rows = rows[0], rows[1:]
    if len(rows) > MAX_CSV_ROWS:
        raise ApiError(422, "too_many_rows", f"El CSV supera {MAX_CSV_ROWS} filas.")
    width = max(len(row) for row in rows) if rows else 0
    xi = _column(header, x_column.strip(), width)
    yi = _column(header, y_column.strip(), width)
    points = []
    for number, row in enumerate(rows, start=2 if header else 1):
        if len(row) <= max(xi, yi):
            raise ApiError(422, "invalid_point", f"La fila {number} no tiene ambas columnas.")
        points.append(
            SeriesPointIn.model_construct(
                x=row[xi].strip(), y=row[yi].strip(), elapsed_seconds=None
            )
        )
    x_name = header[xi] if header else f"columna {xi + 1}"
    y_name = header[yi] if header else f"columna {yi + 1}"
    payload = SeriesCreate.model_construct(
        version=version,
        parameter_code=parameter_code.strip().upper(),
        label=evidence.document.title,
        phase=phase,
        measurement_point=measurement_point,
        direction=_direction(direction),
        x_unit=x_unit,
        y_unit=y_unit,
        # Origen distinto del digitado: el parser leyó el archivo (ADR-019).
        origin=MeasurementOrigin.EXTRACTED_PARSER,
        source_reference=evidence.document.title,
        source_locator=f"CSV: x = {x_name}, y = {y_name}, {len(points)} filas",
        source_document_id=evidence.document_id,
        notes=None,
        points=points,
    )
    if not points:
        raise ApiError(422, "empty_csv", "El CSV no tiene filas de datos.")
    return add_series(session, execution_id, payload, actor=actor)


def _direction(value: str | None):
    from app.models.enums import MeasurementDirection

    if not value:
        return None
    try:
        return MeasurementDirection(value)
    except ValueError as error:
        raise ApiError(422, "invalid_direction", "La dirección no es válida.") from error


def copy_analyses(
    session: Session, evidence_map: dict[str, TestEvidence], revision: TestExecution, actor: str
) -> None:
    """Copia a una revisión el análisis, el borrador y los puntos de cada imagen."""

    for old_evidence_id, new_evidence in evidence_map.items():
        source = session.query(ThermalImageAnalysis).filter_by(evidence_id=old_evidence_id).first()
        if source is None:
            continue
        copy = ThermalImageAnalysis(
            execution_id=revision.id,
            evidence_id=new_evidence.id,
            document_version_id=source.document_version_id,
            **{
                name: getattr(source, name)
                for name in (
                    "status",
                    "image_format",
                    "manufacturer",
                    "camera_model",
                    "camera_serial",
                    "captured_at_local",
                    "width",
                    "height",
                    "thermal_width",
                    "thermal_height",
                    "decoder",
                    "notes",
                    "raw_metadata",
                    "title",
                    "inspected_point",
                    "description",
                )
            },
            created_by=actor,
        )
        session.add(copy)
        session.flush()
        for item in source.items:
            session.add(
                ThermalExtractionItem(
                    analysis_id=copy.id,
                    **{
                        name: getattr(item, name)
                        for name in (
                            "field",
                            "label",
                            "value",
                            "unit",
                            "target",
                            "source_locator",
                            "confidence",
                            "note",
                            "status",
                            "reviewed_by_name",
                            "review_reason",
                            "reviewed_at",
                        )
                    },
                )
            )
        for point in source.points:
            if point.status == MeasurementStatus.ACTIVE.value:
                session.add(
                    ThermalImagePoint(
                        analysis_id=copy.id,
                        label=point.label,
                        x_ratio=point.x_ratio,
                        y_ratio=point.y_ratio,
                        description=point.description,
                        created_by=actor,
                    )
                )
