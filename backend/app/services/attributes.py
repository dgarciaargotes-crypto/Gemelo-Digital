"""Servicios de DATA_MOTOR: catálogo, valores con procedencia y verificación."""

from __future__ import annotations

from datetime import UTC, date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.text import normalize_search
from app.models.asset import Asset
from app.models.attribute import AssetAttributeHistory, AssetAttributeValue, AttributeDefinition
from app.models.document import Document
from app.models.enums import AttributeDataType
from app.schemas.attribute import (
    AssetAttributeRead,
    AssetVerificationUpdate,
    AttributeDefinitionCreate,
    AttributeDefinitionRead,
    AttributeDefinitionUpdate,
    AttributeReview,
    AttributeValueRead,
    AttributeValueWrite,
    SourceDocumentLink,
)
from app.services import assets as assets_service
from app.services import audit

VALUE_COLUMNS = ("value_decimal", "value_integer", "value_text", "value_boolean", "value_date")
TEXT_MAX_LENGTH = 2000
DECIMAL_MAX_SCALE = 6
REVIEW_ACTIONS = {"verified": "verified", "rejected": "rejected", "pending": "reopened"}


def utc_now() -> datetime:
    return datetime.now(UTC)


def _decimal_text(value: Decimal) -> str:
    return format(value.normalize(), "f")


def stored_value(row: AssetAttributeValue) -> str | int | bool:
    if row.value_decimal is not None:
        return _decimal_text(row.value_decimal)
    if row.value_integer is not None:
        return row.value_integer
    if row.value_boolean is not None:
        return row.value_boolean
    if row.value_date is not None:
        return row.value_date.isoformat()
    return row.value_text or ""


def _snapshot(row: AssetAttributeValue) -> dict[str, Any]:
    return {
        "value": stored_value(row),
        "original_value": row.original_value,
        "original_unit": row.original_unit,
        "source_type": row.source_type,
        "source_reference": row.source_reference,
        "source_document_id": row.source_document_id,
        "verification_status": row.verification_status,
    }


def value_read(row: AssetAttributeValue) -> AttributeValueRead:
    document = row.source_document
    return AttributeValueRead(
        id=row.id,
        value=stored_value(row),
        original_value=row.original_value,
        original_unit=row.original_unit,
        source_type=row.source_type,
        source_reference=row.source_reference,
        source_document=(
            SourceDocumentLink(id=document.id, title=document.title) if document else None
        ),
        verification_status=row.verification_status,
        recorded_by=row.recorded_by,
        recorded_at=row.recorded_at,
        verified_by=row.verified_by,
        verified_at=row.verified_at,
        row_version=row.row_version,
    )


def list_definitions(
    session: Session, *, include_inactive: bool = False
) -> list[AttributeDefinition]:
    query = select(AttributeDefinition).order_by(
        AttributeDefinition.category, AttributeDefinition.sort_order, AttributeDefinition.label
    )
    if not include_inactive:
        query = query.where(AttributeDefinition.is_active.is_(True))
    return list(session.scalars(query).all())


def _get_definition(session: Session, definition_id: str) -> AttributeDefinition:
    definition = session.get(AttributeDefinition, definition_id)
    if definition is None:
        raise ApiError(404, "attribute_not_found", "El atributo solicitado no existe.")
    return definition


def _definition_by_key(session: Session, key: str) -> AttributeDefinition:
    definition = session.scalar(select(AttributeDefinition).where(AttributeDefinition.key == key))
    if definition is None:
        raise ApiError(404, "attribute_not_found", "El atributo solicitado no existe.")
    return definition


def create_definition(
    session: Session, payload: AttributeDefinitionCreate, *, actor: str
) -> AttributeDefinition:
    definition = AttributeDefinition(
        key=payload.key,
        label=payload.label,
        category=payload.category.value,
        data_type=payload.data_type.value,
        unit=payload.unit,
        allowed_values=payload.allowed_values,
        min_value=None if payload.min_value is None else Decimal(str(payload.min_value)),
        max_value=None if payload.max_value is None else Decimal(str(payload.max_value)),
        equipment_families=payload.equipment_families,
        sort_order=payload.sort_order,
        created_by=actor,
    )
    session.add(definition)
    try:
        session.flush()
        audit.record(
            session,
            entity_type="attribute_definition",
            entity_id=definition.id,
            action="attribute_definition_created",
            actor=actor,
            changes={"key": definition.key, "label": definition.label},
        )
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ApiError(
            409, "attribute_key_exists", "Ya existe un atributo con esa clave."
        ) from exc
    session.refresh(definition)
    return definition


def update_definition(
    session: Session, definition_id: str, payload: AttributeDefinitionUpdate, *, actor: str
) -> AttributeDefinition:
    definition = _get_definition(session, definition_id)
    changes: dict[str, Any] = {}
    for field in payload.model_fields_set:
        value = getattr(payload, field)
        if value is None or value == getattr(definition, field):
            continue
        changes[field] = {"before": getattr(definition, field), "after": value}
        setattr(definition, field, value)
    if changes:
        audit.record(
            session,
            entity_type="attribute_definition",
            entity_id=definition.id,
            action="attribute_definition_updated",
            actor=actor,
            changes=changes,
        )
    session.commit()
    session.refresh(definition)
    return definition


def _applies_to(definition: AttributeDefinition, asset: Asset) -> bool:
    families = definition.equipment_families
    if not families:
        return True
    family = normalize_search(asset.equipment_family)
    return family in {normalize_search(item) for item in families}


def list_for_asset(session: Session, asset_id: str) -> list[AssetAttributeRead]:
    asset = assets_service.get_asset_or_404(session, asset_id)
    values = {
        row.definition_id: row
        for row in session.scalars(
            select(AssetAttributeValue).where(AssetAttributeValue.asset_id == asset.id)
        ).unique()
    }
    items: list[AssetAttributeRead] = []
    for definition in list_definitions(session, include_inactive=True):
        row = values.get(definition.id)
        # Un valor ya registrado sigue visible aunque el atributo se haya desactivado.
        if row is None and not (definition.is_active and _applies_to(definition, asset)):
            continue
        items.append(
            AssetAttributeRead(
                definition=AttributeDefinitionRead.model_validate(definition),
                current=value_read(row) if row else None,
            )
        )
    return items


def _invalid(message: str) -> ApiError:
    return ApiError(422, "invalid_attribute_value", message)


def _parse_decimal(definition: AttributeDefinition, raw: bool | int | float | str) -> Decimal:
    if isinstance(raw, bool):
        raise _invalid("El valor debe ser numérico.")
    try:
        number = Decimal(str(raw).strip().replace(",", "."))
    except InvalidOperation as exc:
        raise _invalid("El valor debe ser numérico.") from exc
    if not number.is_finite():
        raise _invalid("El valor debe ser numérico.")
    exponent = number.normalize().as_tuple().exponent
    if isinstance(exponent, int) and -exponent > DECIMAL_MAX_SCALE:
        raise _invalid(f"El valor admite como máximo {DECIMAL_MAX_SCALE} decimales.")
    return number


def _check_range(definition: AttributeDefinition, number: Decimal) -> None:
    if definition.min_value is not None and number < definition.min_value:
        raise _invalid(f"El valor es menor que el mínimo ({_decimal_text(definition.min_value)}).")
    if definition.max_value is not None and number > definition.max_value:
        raise _invalid(f"El valor supera el máximo ({_decimal_text(definition.max_value)}).")


def _typed_value(
    definition: AttributeDefinition, raw: bool | int | float | str
) -> dict[str, Any]:
    kind = definition.data_type
    columns: dict[str, Any] = dict.fromkeys(VALUE_COLUMNS)
    if kind == AttributeDataType.DECIMAL:
        number = _parse_decimal(definition, raw)
        _check_range(definition, number)
        columns["value_decimal"] = number
    elif kind == AttributeDataType.INTEGER:
        number = _parse_decimal(definition, raw)
        if number != number.to_integral_value():
            raise _invalid("El valor debe ser un número entero.")
        _check_range(definition, number)
        columns["value_integer"] = int(number)
    elif kind == AttributeDataType.BOOLEAN:
        if not isinstance(raw, bool):
            raise _invalid("El valor debe ser sí o no.")
        columns["value_boolean"] = raw
    elif kind == AttributeDataType.DATE:
        try:
            columns["value_date"] = date.fromisoformat(str(raw).strip())
        except ValueError as exc:
            raise _invalid("La fecha debe tener el formato AAAA-MM-DD.") from exc
    else:
        text = str(raw).strip() if not isinstance(raw, bool) else ""
        if not text:
            raise _invalid("El valor no puede quedar vacío.")
        if len(text) > TEXT_MAX_LENGTH:
            raise _invalid(f"El valor admite como máximo {TEXT_MAX_LENGTH} caracteres.")
        if kind == AttributeDataType.ENUM and text not in (definition.allowed_values or []):
            raise _invalid("El valor no está en la lista permitida para este atributo.")
        columns["value_text"] = text
    return columns


def _check_unit(definition: AttributeDefinition, original_unit: str | None) -> None:
    """No hay conversiones definidas: una unidad distinta a la canónica se rechaza."""
    if not original_unit or not definition.unit:
        return
    if original_unit.casefold() != definition.unit.casefold():
        raise ApiError(
            422,
            "unit_conversion_undefined",
            f"No hay una conversión definida de {original_unit} a {definition.unit}. "
            f"Registre el valor en {definition.unit}.",
        )


def _check_source_document(session: Session, asset: Asset, document_id: str | None) -> None:
    if document_id is None:
        return
    document = session.get(Document, document_id)
    if document is None or document.asset_id != asset.id:
        raise ApiError(
            422,
            "invalid_source_document",
            "El documento fuente debe pertenecer a este mismo motor.",
        )


def _get_value(
    session: Session, asset_id: str, definition_id: str
) -> AssetAttributeValue | None:
    return session.scalars(
        select(AssetAttributeValue).where(
            AssetAttributeValue.asset_id == asset_id,
            AssetAttributeValue.definition_id == definition_id,
        )
    ).unique().one_or_none()


def _check_version(row: AssetAttributeValue, version: int | None) -> None:
    if version != row.row_version:
        raise ApiError(
            409,
            "version_conflict",
            "El valor fue modificado por otra operación. Recargue la ficha e intente de nuevo.",
        )


def _record_history(
    session: Session,
    row: AssetAttributeValue,
    *,
    action: str,
    before: dict[str, Any] | None,
    reason: str | None,
    actor: str,
) -> None:
    session.add(
        AssetAttributeHistory(
            value_id=row.id,
            asset_id=row.asset_id,
            definition_id=row.definition_id,
            action=action,
            before=before,
            after=_snapshot(row),
            reason=reason,
            actor=actor,
        )
    )


def record_value(
    session: Session, asset_id: str, key: str, payload: AttributeValueWrite, *, actor: str
) -> AttributeValueRead:
    asset = assets_service.get_asset_or_404(session, asset_id)
    assets_service.ensure_not_retired(asset)
    definition = _definition_by_key(session, key)
    if not definition.is_active:
        raise ApiError(409, "attribute_inactive", "El atributo está desactivado.")
    if not _applies_to(definition, asset):
        raise ApiError(
            422, "attribute_not_applicable", "El atributo no aplica a la familia de este motor."
        )
    columns = _typed_value(definition, payload.value)
    _check_unit(definition, payload.original_unit)
    _check_source_document(session, asset, payload.source_document_id)

    row = _get_value(session, asset.id, definition.id)
    before = None
    if row is None:
        row = AssetAttributeValue(
            asset_id=asset.id, definition_id=definition.id, recorded_by=actor, row_version=1
        )
        session.add(row)
    else:
        _check_version(row, payload.version)
        before = _snapshot(row)
        row.row_version += 1

    for column, value in columns.items():
        setattr(row, column, value)
    row.original_value = payload.original_value
    row.original_unit = payload.original_unit
    row.source_type = payload.source_type.value
    row.source_reference = payload.source_reference
    row.source_document_id = payload.source_document_id
    # Un valor nuevo o corregido vuelve a requerir verificación.
    row.verification_status = "pending"
    row.verified_by = None
    row.verified_at = None
    row.recorded_by = actor
    row.recorded_at = utc_now()

    try:
        session.flush()
    except IntegrityError as exc:
        session.rollback()
        raise ApiError(
            409, "version_conflict", "El valor fue registrado por otra operación. Recargue."
        ) from exc
    _record_history(
        session,
        row,
        action="created" if before is None else "updated",
        before=before,
        reason=payload.reason,
        actor=actor,
    )
    audit.record(
        session,
        entity_type="asset",
        entity_id=asset.id,
        action="attribute_recorded",
        actor=actor,
        changes={"key": definition.key, "label": definition.label, "value": stored_value(row)},
    )
    session.commit()
    session.refresh(row)
    return value_read(row)


def review_value(
    session: Session, asset_id: str, key: str, payload: AttributeReview, *, actor: str
) -> AttributeValueRead:
    asset = assets_service.get_asset_or_404(session, asset_id)
    assets_service.ensure_not_retired(asset)
    definition = _definition_by_key(session, key)
    row = _get_value(session, asset.id, definition.id)
    if row is None:
        raise ApiError(
            404, "attribute_value_not_found", "El atributo no tiene un valor registrado."
        )
    _check_version(row, payload.version)
    status = payload.status.value
    if status == "rejected" and not payload.reason:
        raise ApiError(422, "reason_required", "Indique el motivo del rechazo.")

    before = _snapshot(row)
    row.verification_status = status
    row.verified_by = None if status == "pending" else actor
    row.verified_at = None if status == "pending" else utc_now()
    row.row_version += 1
    session.flush()
    action = REVIEW_ACTIONS[status]
    _record_history(session, row, action=action, before=before, reason=payload.reason, actor=actor)
    audit.record(
        session,
        entity_type="asset",
        entity_id=asset.id,
        action=f"attribute_{action}",
        actor=actor,
        changes={"key": definition.key, "label": definition.label, "reason": payload.reason},
    )
    session.commit()
    session.refresh(row)
    return value_read(row)


def history(session: Session, asset_id: str, key: str) -> list[AssetAttributeHistory]:
    assets_service.get_asset_or_404(session, asset_id)
    definition = _definition_by_key(session, key)
    return list(
        session.scalars(
            select(AssetAttributeHistory)
            .where(
                AssetAttributeHistory.asset_id == asset_id,
                AssetAttributeHistory.definition_id == definition.id,
            )
            .order_by(AssetAttributeHistory.occurred_at.desc(), AssetAttributeHistory.id.desc())
        ).all()
    )


def set_asset_verification(
    session: Session, asset_id: str, payload: AssetVerificationUpdate, *, actor: str
) -> Asset:
    asset = assets_service.get_asset_or_404(session, asset_id)
    assets_service.ensure_not_retired(asset)
    if asset.row_version != payload.version:
        raise ApiError(
            409,
            "version_conflict",
            "El motor fue modificado por otra operación. Recargue la ficha e intente de nuevo.",
        )
    status = payload.status.value
    if status == "rejected" and not payload.note:
        raise ApiError(422, "reason_required", "Indique el motivo del rechazo.")
    if status == "verified":
        states = list(
            session.scalars(
                select(AssetAttributeValue.verification_status).where(
                    AssetAttributeValue.asset_id == asset.id
                )
            ).all()
        )
        if not states or any(state != "verified" for state in states):
            raise ApiError(
                409,
                "attributes_not_verified",
                "La ficha solo se verifica cuando tiene valores y todos están verificados.",
            )
    previous = asset.verification_status
    asset.verification_status = status
    asset.row_version += 1
    asset.updated_at = utc_now()
    audit.record(
        session,
        entity_type="asset",
        entity_id=asset.id,
        action="asset_verification_changed",
        actor=actor,
        changes={"before": previous, "after": status, "note": payload.note},
    )
    session.commit()
    session.refresh(asset)
    return asset
