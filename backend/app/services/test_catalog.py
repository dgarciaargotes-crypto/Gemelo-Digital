"""Catálogo configurable de tipos de prueba y parámetros (ADR-014)."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import units
from app.core.errors import ApiError
from app.models.enums import ParameterDataType
from app.models.test import TestExecution, TestMeasurement, TestParameterDefinition, TestType
from app.schemas.test import ParameterCreate, ParameterUpdate, TestTypeCreate, TestTypeUpdate
from app.services import audit

NUMERIC_TYPES = {ParameterDataType.DECIMAL.value, ParameterDataType.INTEGER.value}


def _plain(value: Any) -> Any:
    if isinstance(value, Decimal):
        return str(value)
    return value


def get_type_or_404(session: Session, type_id: str) -> TestType:
    test_type = session.get(TestType, type_id)
    if test_type is None:
        raise ApiError(404, "test_type_not_found", "El tipo de prueba no existe.")
    return test_type


def get_parameter_or_404(session: Session, parameter_id: str) -> TestParameterDefinition:
    parameter = session.get(TestParameterDefinition, parameter_id)
    if parameter is None:
        raise ApiError(404, "parameter_not_found", "El parámetro no existe.")
    return parameter


def list_types(
    session: Session,
    *,
    category: str | None = None,
    modality: str | None = None,
    status: str | None = None,
) -> list[TestType]:
    query = select(TestType)
    if category:
        query = query.where(TestType.category == category)
    if modality:
        query = query.where(TestType.modality == modality)
    if status:
        query = query.where(TestType.status == status)
    return list(session.scalars(query.order_by(TestType.category, TestType.name)).all())


def _validate_parameter_shape(
    *,
    data_type: str,
    quantity: str | None,
    default_unit: str | None,
    enum_options: list[str] | None,
    informative_min: Decimal | None,
    informative_max: Decimal | None,
) -> str | None:
    """Comprueba la coherencia del parámetro y devuelve la unidad canónica."""

    if data_type in NUMERIC_TYPES:
        if not quantity:
            raise ApiError(
                422, "quantity_required", "Un parámetro numérico debe declarar su magnitud."
            )
        if not units.is_known_quantity(quantity):
            raise ApiError(422, "unknown_quantity", f"La magnitud «{quantity}» no existe.")
        canonical = None
        if default_unit is not None:
            unit = units.resolve_unit(quantity, default_unit)
            if unit is None:
                raise ApiError(
                    422,
                    "invalid_unit",
                    f"La unidad «{default_unit}» no corresponde a la magnitud «{quantity}».",
                )
            canonical = unit.symbol
        if (informative_min is not None or informative_max is not None) and canonical is None:
            raise ApiError(
                422,
                "range_needs_unit",
                "Un rango informativo necesita la unidad en la que está expresado.",
            )
        if (
            informative_min is not None
            and informative_max is not None
            and informative_min > informative_max
        ):
            raise ApiError(422, "invalid_range", "El mínimo informativo supera el máximo.")
    else:
        if quantity or default_unit:
            raise ApiError(
                422, "unit_not_applicable", "Solo los parámetros numéricos llevan unidad."
            )
        if informative_min is not None or informative_max is not None:
            raise ApiError(
                422, "range_not_applicable", "Solo los parámetros numéricos llevan rango."
            )
        canonical = None
    if data_type == ParameterDataType.ENUM.value:
        if not enum_options:
            raise ApiError(422, "options_required", "Una lista de opciones necesita opciones.")
    elif enum_options:
        raise ApiError(422, "options_not_applicable", "Solo una lista de opciones lleva opciones.")
    return canonical


def _check_code_free(session: Session, type_id: str, code: str) -> None:
    exists = session.scalar(
        select(TestParameterDefinition.id).where(
            TestParameterDefinition.test_type_id == type_id,
            TestParameterDefinition.code == code,
        )
    )
    if exists:
        raise ApiError(409, "parameter_code_taken", f"El parámetro {code} ya existe en este tipo.")


def _validate_series_axis(payload: ParameterCreate) -> str | None:
    """Un parámetro de serie es decimal, medido y declara la magnitud del eje x."""

    if payload.series_x_quantity is None:
        if payload.series_x_label or payload.series_x_default_unit:
            raise ApiError(
                422, "series_axis_required", "Indique la magnitud del eje x de la serie."
            )
        return None
    if payload.data_type != ParameterDataType.DECIMAL:
        raise ApiError(422, "series_not_decimal", "Una serie solo admite valores decimales.")
    if payload.value_kind.value != "measured":
        raise ApiError(422, "series_not_measured", "Una serie registra valores medidos.")
    if not units.is_known_quantity(payload.series_x_quantity):
        raise ApiError(
            422, "unknown_quantity", f"La magnitud «{payload.series_x_quantity}» no existe."
        )
    if payload.series_x_default_unit is None:
        return None
    unit = units.resolve_unit(payload.series_x_quantity, payload.series_x_default_unit)
    if unit is None:
        raise ApiError(
            422,
            "invalid_unit",
            f"La unidad «{payload.series_x_default_unit}» no corresponde al eje x.",
        )
    return unit.symbol


def _build_parameter(type_id: str, payload: ParameterCreate) -> TestParameterDefinition:
    canonical = _validate_parameter_shape(
        data_type=payload.data_type.value,
        quantity=payload.quantity,
        default_unit=payload.default_unit,
        enum_options=payload.enum_options,
        informative_min=payload.informative_min,
        informative_max=payload.informative_max,
    )
    series_unit = _validate_series_axis(payload)
    return TestParameterDefinition(
        series_x_quantity=payload.series_x_quantity,
        series_x_label=payload.series_x_label,
        series_x_default_unit=series_unit,
        test_type_id=type_id,
        code=payload.code,
        name=payload.name,
        description=payload.description,
        data_type=payload.data_type.value,
        quantity=payload.quantity if payload.data_type.value in NUMERIC_TYPES else None,
        default_unit=canonical,
        enum_options=payload.enum_options,
        value_kind=payload.value_kind.value,
        is_required=payload.is_required,
        allows_multiple=payload.allows_multiple,
        uses_phase=payload.uses_phase,
        uses_point=payload.uses_point,
        uses_direction=payload.uses_direction,
        uses_elapsed_time=payload.uses_elapsed_time,
        informative_min=payload.informative_min,
        informative_max=payload.informative_max,
        technical_reference=payload.technical_reference,
        display_order=payload.display_order,
    )


def create_type(session: Session, payload: TestTypeCreate, *, actor: str) -> TestType:
    if session.scalar(select(TestType.id).where(TestType.code == payload.code)):
        raise ApiError(409, "test_type_code_taken", f"El tipo de prueba {payload.code} ya existe.")
    codes = [parameter.code for parameter in payload.parameters]
    if len(set(codes)) != len(codes):
        raise ApiError(422, "duplicate_parameter_code", "Hay códigos de parámetro repetidos.")
    test_type = TestType(
        code=payload.code,
        name=payload.name,
        category=payload.category.value,
        modality=payload.modality.value,
        description=payload.description,
        validation_status=payload.validation_status.value,
        created_by=actor,
    )
    session.add(test_type)
    session.flush()
    for parameter in payload.parameters:
        session.add(_build_parameter(test_type.id, parameter))
    audit.record(
        session,
        entity_type="test_type",
        entity_id=test_type.id,
        action="created",
        actor=actor,
        changes={"code": test_type.code, "parameters": codes},
    )
    session.commit()
    session.refresh(test_type)
    return test_type


def update_type(session: Session, type_id: str, payload: TestTypeUpdate, *, actor: str) -> TestType:
    test_type = get_type_or_404(session, type_id)
    if test_type.row_version != payload.version:
        raise ApiError(
            409, "version_conflict", "El tipo de prueba cambió. Recargue e intente de nuevo."
        )
    changes: dict[str, Any] = {}
    for field in ("name", "modality", "description", "status", "validation_status"):
        if field not in payload.model_fields_set:
            continue
        value = getattr(payload, field)
        value = value.value if hasattr(value, "value") else value
        if field == "name" and not value:
            raise ApiError(422, "invalid_name", "El nombre no puede quedar vacío.")
        if getattr(test_type, field) != value:
            changes[field] = {"before": getattr(test_type, field), "after": value}
            setattr(test_type, field, value)
    if changes:
        if "modality" in changes:
            test_type.config_version += 1
        test_type.row_version += 1
        audit.record(
            session,
            entity_type="test_type",
            entity_id=test_type.id,
            action="updated",
            actor=actor,
            changes=changes,
        )
        session.commit()
        session.refresh(test_type)
    return test_type


def add_parameter(
    session: Session, type_id: str, payload: ParameterCreate, *, actor: str
) -> TestParameterDefinition:
    test_type = get_type_or_404(session, type_id)
    _check_code_free(session, type_id, payload.code)
    parameter = _build_parameter(type_id, payload)
    session.add(parameter)
    test_type.config_version += 1
    test_type.row_version += 1
    session.flush()
    audit.record(
        session,
        entity_type="test_type",
        entity_id=type_id,
        action="parameter_added",
        actor=actor,
        changes={"parameter": payload.code, "config_version": test_type.config_version},
    )
    session.commit()
    session.refresh(parameter)
    return parameter


def _measurement_count(session: Session, parameter_id: str) -> int:
    return int(
        session.scalar(
            select(func.count())
            .select_from(TestMeasurement)
            .where(TestMeasurement.parameter_definition_id == parameter_id)
        )
        or 0
    )


def update_parameter(
    session: Session, parameter_id: str, payload: ParameterUpdate, *, actor: str
) -> TestParameterDefinition:
    parameter = get_parameter_or_404(session, parameter_id)
    fields = payload.model_fields_set
    proposed = {
        "default_unit": payload.default_unit
        if "default_unit" in fields
        else parameter.default_unit,
        "enum_options": payload.enum_options
        if "enum_options" in fields
        else parameter.enum_options,
        "informative_min": (
            payload.informative_min if "informative_min" in fields else parameter.informative_min
        ),
        "informative_max": (
            payload.informative_max if "informative_max" in fields else parameter.informative_max
        ),
    }
    canonical = _validate_parameter_shape(
        data_type=parameter.data_type,
        quantity=parameter.quantity,
        **proposed,
    )
    if "enum_options" in fields and parameter.enum_options:
        removed = set(parameter.enum_options) - set(payload.enum_options or [])
        if removed and _measurement_count(session, parameter.id):
            raise ApiError(
                409,
                "options_in_use",
                "No se pueden quitar opciones de un parámetro con mediciones registradas.",
            )
    changes: dict[str, Any] = {}
    for field in fields:
        value = getattr(payload, field)
        value = value.value if hasattr(value, "value") else value
        if field == "default_unit":
            value = canonical
        if field == "name" and not value:
            raise ApiError(422, "invalid_name", "El nombre no puede quedar vacío.")
        if getattr(parameter, field) != value:
            changes[field] = {"before": _plain(getattr(parameter, field)), "after": _plain(value)}
            setattr(parameter, field, value)
    if changes:
        test_type = parameter.test_type
        test_type.config_version += 1
        test_type.row_version += 1
        audit.record(
            session,
            entity_type="test_type",
            entity_id=test_type.id,
            action="parameter_updated",
            actor=actor,
            changes={"parameter": parameter.code, **changes},
        )
        session.commit()
        session.refresh(parameter)
    return parameter


def execution_count(session: Session, type_id: str) -> int:
    return int(
        session.scalar(
            select(func.count())
            .select_from(TestExecution)
            .where(TestExecution.test_type_id == type_id)
        )
        or 0
    )


def quantities() -> list[dict[str, Any]]:
    result = []
    for quantity in units.QUANTITIES.values():
        result.append(
            {
                "code": quantity.code,
                "name": quantity.name,
                "units": [
                    {
                        "symbol": unit.symbol,
                        "name": unit.name,
                        "family": unit.family,
                        "convertible": unit.factor is not None,
                    }
                    for unit in units.units_for(quantity.code)
                ],
            }
        )
    return result
