"""Servicios de alias históricos de activos."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.text import normalize_key
from app.models.asset import AssetAlias
from app.schemas.asset import AliasCreate, AliasUpdate
from app.services import assets as assets_service
from app.services import audit


def _get_alias(session: Session, asset_id: str, alias_id: str) -> AssetAlias:
    alias = session.scalar(
        select(AssetAlias).where(
            AssetAlias.id == alias_id, AssetAlias.asset_id == asset_id
        )
    )
    if alias is None:
        raise ApiError(404, "alias_not_found", "El alias solicitado no existe.")
    return alias


def create_alias(
    session: Session, asset_id: str, payload: AliasCreate, *, actor: str
) -> AssetAlias:
    asset = assets_service.get_asset_or_404(session, asset_id)
    normalized = normalize_key(payload.value)
    if normalized is None:
        raise ApiError(422, "invalid_alias", "El alias no puede estar vacío.")
    existing = session.scalar(
        select(AssetAlias).where(
            AssetAlias.asset_id == asset_id, AssetAlias.normalized_value == normalized
        )
    )
    if existing is not None:
        raise ApiError(409, "alias_exists", "El alias ya está registrado para este motor.")
    if normalized in {asset.plant_tag_key, asset.import_key}:
        raise ApiError(
            409,
            "alias_redundant",
            "El alias coincide con el tag oficial o la clave de importación del mismo motor.",
        )
    conflict = assets_service.alias_conflict(
        session, normalized, exclude_asset_id=asset_id
    )
    if conflict is not None:
        raise ApiError(
            409,
            "alias_ambiguous",
            "El alias coincide con un identificador de otro motor no retirado y sería ambiguo.",
            [{"asset_id": conflict.id, "asset_name": conflict.name}],
        )
    alias = AssetAlias(
        asset_id=asset.id,
        value=payload.value,
        normalized_value=normalized,
        alias_type=payload.alias_type,
        source=payload.source,
        notes=payload.notes,
        status="pending",
    )
    session.add(alias)
    try:
        session.flush()
        assets_service.refresh_search_text(session, asset)
        audit.record(
            session,
            entity_type="asset",
            entity_id=asset.id,
            action="alias_created",
            actor=actor,
            changes={"alias_id": alias.id, "value": alias.value, "status": alias.status},
        )
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ApiError(409, "alias_exists", "El alias ya existe para este motor.") from exc
    session.refresh(alias)
    return alias


def update_alias(
    session: Session,
    asset_id: str,
    alias_id: str,
    payload: AliasUpdate,
    *,
    actor: str,
) -> AssetAlias:
    asset = assets_service.get_asset_or_404(session, asset_id)
    alias = _get_alias(session, asset_id, alias_id)
    if payload.status == "verified":
        conflict = assets_service.alias_conflict(
            session, alias.normalized_value, exclude_asset_id=asset_id
        )
        if conflict is not None:
            raise ApiError(
                409,
                "alias_ambiguous",
                "No se puede verificar: el alias coincide con otro motor no retirado.",
                [{"asset_id": conflict.id, "asset_name": conflict.name}],
            )
        alias.verified_at = datetime.now(UTC)
        alias.verified_by = actor
    elif payload.status == "pending":
        alias.verified_at = None
        alias.verified_by = None
    if payload.source is not None:
        alias.source = payload.source
    alias.status = payload.status
    # El texto de búsqueda se recalcula con una consulta y la sesión no autoenvía.
    session.flush()
    assets_service.refresh_search_text(session, asset)
    audit.record(
        session,
        entity_type="asset",
        entity_id=asset.id,
        action="alias_status_changed",
        actor=actor,
        changes={"alias_id": alias.id, "status": alias.status},
    )
    session.commit()
    session.refresh(alias)
    return alias
