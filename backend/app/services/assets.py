"""Servicios de activos, identidad y ciclo de vida."""

from __future__ import annotations

import math
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.text import normalize_key, normalize_search
from app.models.asset import Asset, AssetAlias, AssetReplacement
from app.models.enums import ASSET_STATUS_VALUES, VERIFICATION_STATUS_VALUES, AssetStatus
from app.models.unit import Unit
from app.schemas.asset import AssetCreate, AssetUpdate

SORT_FIELDS = {
    "id": Asset.id,
    "name": Asset.name,
    "unit": Unit.code,
    "plant_tag": Asset.plant_tag,
    "manufacturer": Asset.manufacturer,
    "model": Asset.model,
    "serial_number": Asset.serial_number,
    "location": Asset.location,
    "status": Asset.status,
    "verification_status": Asset.verification_status,
    "updated_at": Asset.updated_at,
    "created_at": Asset.created_at,
}

TECHNICAL_FIELDS = (
    "rated_power_kw",
    "rated_voltage_v",
    "rated_current_a",
    "frequency_hz",
    "rated_speed_rpm",
    "power_factor",
)

AUDIT_FIELDS = (
    "name",
    "equipment_family",
    "plant_tag",
    "manufacturer",
    "model",
    "serial_number",
    "manufacturing_year",
    "location",
    "description",
    "notes",
    *TECHNICAL_FIELDS,
    "status",
)


def utc_now() -> datetime:
    return datetime.now(UTC)


def get_asset_or_404(session: Session, asset_id: str) -> Asset:
    asset = session.get(Asset, asset_id)
    if asset is None:
        raise ApiError(404, "asset_not_found", "El motor solicitado no existe.")
    return asset


def ensure_not_retired(asset: Asset) -> None:
    if asset.retired_at is not None or asset.status == AssetStatus.RETIRED.value:
        raise ApiError(
            409,
            "asset_retired",
            "El motor está retirado: su registro se conserva y no admite cambios.",
        )


def get_unit(session: Session, code: str) -> Unit:
    unit = session.scalar(select(Unit).where(Unit.code == code.upper()))
    if unit is None:
        raise ApiError(404, "unit_not_found", f"La unidad {code} no está registrada.")
    return unit


def _alias_values(session: Session, asset_id: str) -> list[str]:
    return list(
        session.scalars(
            select(AssetAlias.value).where(
                AssetAlias.asset_id == asset_id, AssetAlias.status != "rejected"
            )
        ).all()
    )


def build_search_text(asset: Asset, aliases: list[str] | None = None) -> str:
    values = [
        asset.id,
        asset.name,
        asset.equipment_family,
        asset.plant_tag,
        asset.import_key,
        asset.manufacturer,
        asset.model,
        asset.serial_number,
        asset.location,
        asset.description,
        *(aliases or []),
    ]
    return normalize_search(" ".join(value for value in values if value))


def refresh_search_text(session: Session, asset: Asset) -> None:
    asset.search_text = build_search_text(asset, _alias_values(session, asset.id))


def to_decimal(value: float | None) -> Decimal | None:
    return None if value is None else Decimal(str(value))


def _check_plant_tag_conflict(
    session: Session, plant_tag_key: str | None, *, exclude_asset_id: str | None = None
) -> None:
    if not plant_tag_key:
        return
    query = select(Asset.id).where(
        Asset.plant_tag_key == plant_tag_key,
        Asset.retired_at.is_(None),
    )
    if exclude_asset_id:
        query = query.where(Asset.id != exclude_asset_id)
    if session.scalar(query) is not None:
        raise ApiError(
            409,
            "duplicate_plant_tag",
            "Ya existe un motor no retirado con ese tag oficial de planta.",
        )
    conflict = alias_conflict(session, plant_tag_key, exclude_asset_id=exclude_asset_id)
    if conflict is not None:
        raise ApiError(
            409,
            "plant_tag_ambiguous",
            "El tag coincide con un alias o una clave de importación de otro motor no retirado.",
            [{"asset_id": conflict.id, "asset_name": conflict.name}],
        )


def _check_serial_conflict(
    session: Session,
    serial_number: str | None,
    manufacturer: str | None,
    model: str | None,
    *,
    exclude_asset_id: str | None = None,
) -> None:
    if not serial_number or not manufacturer:
        return
    query = select(Asset.id).where(
        func.lower(Asset.serial_number) == serial_number.lower(),
        func.lower(Asset.manufacturer) == manufacturer.lower(),
        Asset.retired_at.is_(None),
    )
    if model:
        query = query.where(func.lower(Asset.model) == model.lower())
    if exclude_asset_id:
        query = query.where(Asset.id != exclude_asset_id)
    if session.scalar(query) is not None:
        raise ApiError(
            409,
            "duplicate_serial",
            "Ya existe un motor activo con el mismo fabricante, modelo y número de serie.",
        )


def _check_import_key_conflict(
    session: Session, import_key: str | None, *, exclude_asset_id: str | None = None
) -> None:
    if not import_key:
        return
    query = select(Asset.id).where(Asset.import_key == import_key)
    if exclude_asset_id:
        query = query.where(Asset.id != exclude_asset_id)
    if session.scalar(query) is not None:
        raise ApiError(
            409,
            "duplicate_import_key",
            "La clave de importación ya está asociada a otro motor.",
        )


def _as_audit_value(value: Any) -> Any:
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, datetime):
        return value.isoformat()
    return value


def _apply_create(
    session: Session, payload: AssetCreate, *, import_key: str | None = None
) -> Asset:
    if payload.status == AssetStatus.RETIRED:
        raise ApiError(
            422,
            "invalid_status",
            "Un motor nuevo no puede crearse directamente como retirado.",
        )
    unit = get_unit(session, payload.unit_code)
    plant_tag_key = normalize_key(payload.plant_tag)
    import_key = normalize_key(import_key)
    _check_plant_tag_conflict(session, plant_tag_key)
    _check_serial_conflict(
        session, payload.serial_number, payload.manufacturer, payload.model
    )
    _check_import_key_conflict(session, import_key)

    asset = Asset(
        unit_id=unit.id,
        name=payload.name,
        equipment_family=payload.equipment_family,
        plant_tag=payload.plant_tag,
        plant_tag_key=plant_tag_key,
        import_key=import_key,
        manufacturer=payload.manufacturer,
        model=payload.model,
        serial_number=payload.serial_number,
        manufacturing_year=payload.manufacturing_year,
        location=payload.location,
        description=payload.description,
        notes=payload.notes,
        rated_power_kw=to_decimal(payload.rated_power_kw),
        rated_voltage_v=to_decimal(payload.rated_voltage_v),
        rated_current_a=to_decimal(payload.rated_current_a),
        frequency_hz=to_decimal(payload.frequency_hz),
        rated_speed_rpm=to_decimal(payload.rated_speed_rpm),
        power_factor=to_decimal(payload.power_factor),
        status=payload.status.value if payload.status else None,
        verification_status="pending",
    )
    asset.search_text = build_search_text(asset)
    session.add(asset)
    session.flush()
    return asset


def create_asset(
    session: Session, payload: AssetCreate, *, actor: str
) -> Asset:
    try:
        asset = _apply_create(session, payload)
        from app.services import audit

        audit.record(
            session,
            entity_type="asset",
            entity_id=asset.id,
            action="asset_created",
            actor=actor,
            changes={
                "after": {
                    field: _as_audit_value(getattr(asset, field)) for field in AUDIT_FIELDS
                }
            },
        )
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ApiError(
            409,
            "asset_conflict",
            "No fue posible crear el motor porque un dato único ya está registrado.",
        ) from exc
    session.refresh(asset)
    return asset


def update_asset(
    session: Session, asset_id: str, payload: AssetUpdate, *, actor: str
) -> Asset:
    asset = get_asset_or_404(session, asset_id)
    if asset.row_version != payload.version:
        raise ApiError(
            409,
            "version_conflict",
            "El motor fue modificado por otra operación. Recargue la ficha e intente de nuevo.",
        )
    ensure_not_retired(asset)

    before = {field: _as_audit_value(getattr(asset, field)) for field in AUDIT_FIELDS}
    data = payload.model_fields_set
    try:
        if "unit_code" in data:
            if not payload.unit_code:
                raise ApiError(422, "invalid_unit", "La unidad no puede quedar vacía.")
            asset.unit_id = get_unit(session, payload.unit_code).id
        if "name" in data:
            if not payload.name:
                raise ApiError(422, "invalid_name", "El nombre no puede quedar vacío.")
            asset.name = payload.name
        for field in (
            "equipment_family",
            "manufacturer",
            "model",
            "serial_number",
            "manufacturing_year",
            "location",
            "description",
            "notes",
        ):
            if field in data:
                setattr(asset, field, getattr(payload, field))
        for field in TECHNICAL_FIELDS:
            if field in data:
                setattr(asset, field, to_decimal(getattr(payload, field)))
        if "status" in data:
            asset.status = payload.status.value if payload.status else None
        if "plant_tag" in data:
            plant_tag_key = normalize_key(payload.plant_tag)
            _check_plant_tag_conflict(
                session, plant_tag_key, exclude_asset_id=asset.id
            )
            asset.plant_tag = payload.plant_tag
            asset.plant_tag_key = plant_tag_key

        _check_serial_conflict(
            session,
            asset.serial_number,
            asset.manufacturer,
            asset.model,
            exclude_asset_id=asset.id,
        )
        asset.row_version += 1
        asset.updated_at = utc_now()
        refresh_search_text(session, asset)
        after = {field: _as_audit_value(getattr(asset, field)) for field in AUDIT_FIELDS}
        changed = {
            field: {"before": before[field], "after": after[field]}
            for field in AUDIT_FIELDS
            if before[field] != after[field]
        }
        from app.services import audit

        audit.record(
            session,
            entity_type="asset",
            entity_id=asset.id,
            action="asset_updated",
            actor=actor,
            changes=changed or None,
        )
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ApiError(
            409,
            "asset_conflict",
            "No fue posible actualizar el motor porque un dato único ya está registrado.",
        ) from exc
    session.refresh(asset)
    return asset


def retire_asset(
    session: Session,
    asset_id: str,
    *,
    version: int,
    reason: str,
    actor: str,
) -> Asset:
    asset = get_asset_or_404(session, asset_id)
    if asset.row_version != version:
        raise ApiError(
            409,
            "version_conflict",
            "El motor fue modificado por otra operación. Recargue la ficha e intente de nuevo.",
        )
    if asset.status == AssetStatus.RETIRED.value or asset.retired_at is not None:
        raise ApiError(409, "already_retired", "El motor ya está retirado.")

    asset.status = AssetStatus.RETIRED.value
    asset.retired_at = utc_now()
    asset.retirement_reason = reason
    asset.row_version += 1
    asset.updated_at = utc_now()
    refresh_search_text(session, asset)
    from app.services import audit

    audit.record(
        session,
        entity_type="asset",
        entity_id=asset.id,
        action="asset_retired",
        actor=actor,
        changes={"reason": reason, "retired_at": asset.retired_at.isoformat()},
    )
    session.commit()
    session.refresh(asset)
    return asset


def create_replacement(
    session: Session,
    predecessor_id: str,
    payload: Any,
    *,
    actor: str,
) -> tuple[Asset, Asset, AssetReplacement]:
    predecessor = get_asset_or_404(session, predecessor_id)
    if predecessor.status != AssetStatus.RETIRED.value:
        raise ApiError(
            409,
            "predecessor_not_retired",
            "El motor predecesor debe estar retirado antes de registrar un reemplazo.",
        )
    existing = session.scalar(
        select(AssetReplacement).where(
            AssetReplacement.predecessor_asset_id == predecessor.id
        )
    )
    if existing is not None:
        raise ApiError(
            409,
            "replacement_exists",
            "El motor ya tiene un reemplazo registrado.",
        )

    try:
        successor = _apply_create(session, payload.new_asset)
        replacement = AssetReplacement(
            predecessor_asset_id=predecessor.id,
            successor_asset_id=successor.id,
            replaced_at=payload.replaced_at or utc_now(),
            reason=payload.reason,
            created_by=actor,
        )
        session.add(replacement)
        session.flush()
        from app.services import audit

        audit.record(
            session,
            entity_type="asset",
            entity_id=predecessor.id,
            action="asset_replacement_registered",
            actor=actor,
            changes={
                "successor_id": successor.id,
                "successor_name": successor.name,
                "replaced_at": replacement.replaced_at.isoformat(),
            },
        )
        audit.record(
            session,
            entity_type="asset",
            entity_id=successor.id,
            action="asset_created_as_replacement",
            actor=actor,
            changes={"predecessor_id": predecessor.id},
        )
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ApiError(
            409,
            "replacement_conflict",
            "No fue posible registrar el reemplazo por un conflicto de identidad.",
        ) from exc
    session.refresh(predecessor)
    session.refresh(successor)
    session.refresh(replacement)
    return predecessor, successor, replacement


def list_assets(
    session: Session,
    *,
    q: str | None = None,
    unit: str | None = None,
    status: str | None = None,
    verification_status: str | None = None,
    manufacturer: str | None = None,
    location: str | None = None,
    equipment_family: str | None = None,
    has_plant_tag: bool | None = None,
    page: int = 1,
    page_size: int = 20,
    sort_by: str = "name",
    sort_dir: str = "asc",
) -> tuple[list[Asset], int, int]:
    if page < 1 or page_size < 1 or page_size > 100:
        raise ApiError(422, "invalid_pagination", "Los parámetros de paginación no son válidos.")
    if sort_by not in SORT_FIELDS:
        raise ApiError(422, "invalid_sort", "El campo de ordenamiento no es válido.")
    if sort_dir not in {"asc", "desc"}:
        raise ApiError(422, "invalid_sort", "La dirección de ordenamiento no es válida.")

    conditions = []
    if q and q.strip():
        conditions.append(Asset.search_text.contains(normalize_search(q), autoescape=True))
    if unit:
        conditions.append(func.upper(Unit.code) == unit.upper())
    if status:
        if status == "unregistered":
            conditions.append(Asset.status.is_(None))
        elif status in ASSET_STATUS_VALUES:
            conditions.append(Asset.status == status)
        else:
            raise ApiError(422, "invalid_status", "El estado de filtro no es válido.")
    if verification_status:
        if verification_status not in VERIFICATION_STATUS_VALUES:
            raise ApiError(
                422,
                "invalid_verification_status",
                "El estado de verificación del filtro no es válido.",
            )
        conditions.append(Asset.verification_status == verification_status)
    if manufacturer:
        conditions.append(Asset.manufacturer.icontains(manufacturer.strip(), autoescape=True))
    if location:
        conditions.append(Asset.location.icontains(location.strip(), autoescape=True))
    if equipment_family:
        conditions.append(
            Asset.equipment_family.icontains(equipment_family.strip(), autoescape=True)
        )
    if has_plant_tag is True:
        conditions.append(Asset.plant_tag_key.is_not(None))
    elif has_plant_tag is False:
        conditions.append(Asset.plant_tag_key.is_(None))

    base = select(Asset).join(Unit, Asset.unit_id == Unit.id)
    count_query = (
        select(func.count())
        .select_from(Asset)
        .join(Unit, Asset.unit_id == Unit.id)
    )
    for condition in conditions:
        base = base.where(condition)
        count_query = count_query.where(condition)

    total = int(session.scalar(count_query) or 0)
    column = SORT_FIELDS[sort_by]
    direction = column.desc() if sort_dir == "desc" else column.asc()
    base = base.order_by(case((column.is_(None), 1), else_=0), direction, Asset.id.asc())
    items = list(
        session.scalars(base.limit(page_size).offset((page - 1) * page_size)).all()
    )
    pages = max(1, math.ceil(total / page_size)) if total else 0
    return items, total, pages


def get_detail(session: Session, asset_id: str) -> Asset:
    asset = get_asset_or_404(session, asset_id)
    _ = asset.aliases
    return asset


def get_replacement_links(
    session: Session, asset_id: str
) -> tuple[AssetReplacement | None, AssetReplacement | None]:
    predecessor_link = session.scalar(
        select(AssetReplacement).where(AssetReplacement.successor_asset_id == asset_id)
    )
    successor_link = session.scalar(
        select(AssetReplacement).where(AssetReplacement.predecessor_asset_id == asset_id)
    )
    return predecessor_link, successor_link


def summary(session: Session) -> dict[str, Any]:
    unit_rows = session.execute(
        select(Unit.code, Unit.name, func.count(Asset.id))
        .outerjoin(Asset, Asset.unit_id == Unit.id)
        .group_by(Unit.id, Unit.code, Unit.name)
        .order_by(Unit.code)
    ).all()
    status_rows = session.execute(
        select(Asset.status, func.count(Asset.id))
        .group_by(Asset.status)
        .order_by(Asset.status)
    ).all()
    return {
        "total": int(sum(row[2] for row in unit_rows)),
        "by_unit": [
            {"code": row[0], "name": row[1], "count": int(row[2])} for row in unit_rows
        ],
        "by_status": [
            {"status": row[0], "count": int(row[1])} for row in status_rows
        ],
    }


def find_active_assets(session: Session, *, exclude_id: str | None = None) -> list[Asset]:
    query = select(Asset).where(Asset.retired_at.is_(None))
    if exclude_id:
        query = query.where(Asset.id != exclude_id)
    return list(session.scalars(query).all())


def alias_conflict(
    session: Session,
    normalized_value: str,
    *,
    exclude_asset_id: str | None = None,
) -> Asset | None:
    query = (
        select(Asset)
        .outerjoin(AssetAlias, AssetAlias.asset_id == Asset.id)
        .where(
            Asset.retired_at.is_(None),
            or_(
                Asset.plant_tag_key == normalized_value,
                Asset.import_key == normalized_value,
                and_(
                    AssetAlias.normalized_value == normalized_value,
                    AssetAlias.status != "rejected",
                ),
            ),
        )
    )
    if exclude_asset_id:
        query = query.where(Asset.id != exclude_asset_id)
    return session.scalars(query.limit(1)).first()
