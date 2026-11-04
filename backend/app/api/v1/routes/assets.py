"""Endpoints del inventario de motores."""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.schemas.asset import (
    AliasCreate,
    AliasRead,
    AliasUpdate,
    AssetCreate,
    AssetDetail,
    AssetLink,
    AssetListResponse,
    AssetRead,
    AssetSummary,
    AssetUpdate,
    AuditListResponse,
    AuditRead,
    ReplacementCreate,
    ReplacementRead,
    RetireRequest,
)
from app.services import asset_aliases, audit
from app.services import assets as assets_service

router = APIRouter(prefix="/assets", tags=["Inventario de motores"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]


def _detail(session: Session, asset_id: str) -> AssetDetail:
    asset = assets_service.get_detail(session, asset_id)
    predecessor_link, successor_link = assets_service.get_replacement_links(session, asset.id)
    base = AssetRead.model_validate(asset).model_dump()
    predecessor = None
    successor = None
    if predecessor_link is not None:
        link = predecessor_link.predecessor
        predecessor = AssetLink(
            id=link.id, name=link.name, plant_tag=link.plant_tag, status=link.status
        )
    if successor_link is not None:
        link = successor_link.successor
        successor = AssetLink(
            id=link.id, name=link.name, plant_tag=link.plant_tag, status=link.status
        )
    return AssetDetail(
        **base,
        aliases=[AliasRead.model_validate(alias) for alias in asset.aliases],
        predecessor=predecessor,
        successor=successor,
    )


@router.get(
    "/summary",
    response_model=AssetSummary,
    summary="Resumen real del inventario por unidad y estado",
)
def asset_summary(db: DbSession) -> AssetSummary:
    return AssetSummary(**assets_service.summary(db))


@router.get(
    "",
    response_model=AssetListResponse,
    summary="Listar, buscar, filtrar y ordenar motores",
)
def list_assets(
    db: DbSession,
    q: Annotated[str | None, Query(max_length=200)] = None,
    unit: Annotated[str | None, Query(max_length=10)] = None,
    asset_status: Annotated[
        str | None, Query(alias="status", max_length=30)
    ] = None,
    verification_status: Annotated[str | None, Query(max_length=20)] = None,
    manufacturer: Annotated[str | None, Query(max_length=160)] = None,
    location: Annotated[str | None, Query(max_length=200)] = None,
    equipment_family: Annotated[str | None, Query(max_length=160)] = None,
    has_plant_tag: Annotated[bool | None, Query()] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    sort_by: Annotated[str, Query(max_length=40)] = "name",
    sort_dir: Annotated[Literal["asc", "desc"], Query()] = "asc",
) -> AssetListResponse:
    items, total, pages = assets_service.list_assets(
        db,
        q=q,
        unit=unit,
        status=asset_status,
        verification_status=verification_status,
        manufacturer=manufacturer,
        location=location,
        equipment_family=equipment_family,
        has_plant_tag=has_plant_tag,
        page=page,
        page_size=page_size,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
    return AssetListResponse(
        items=[AssetRead.model_validate(asset) for asset in items],
        page=page,
        page_size=page_size,
        total=total,
        pages=pages,
    )


@router.post(
    "",
    response_model=AssetRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear un motor",
)
def create_asset(payload: AssetCreate, db: DbSession, actor: ActorInfo) -> AssetRead:
    asset = assets_service.create_asset(db, payload, actor=actor.identifier)
    return AssetRead.model_validate(asset)


@router.get("/{asset_id}", response_model=AssetDetail, summary="Consultar la ficha de un motor")
def get_asset(asset_id: str, db: DbSession) -> AssetDetail:
    return _detail(db, asset_id)


@router.patch("/{asset_id}", response_model=AssetRead, summary="Editar un motor")
def update_asset(
    asset_id: str, payload: AssetUpdate, db: DbSession, actor: ActorInfo
) -> AssetRead:
    asset = assets_service.update_asset(db, asset_id, payload, actor=actor.identifier)
    return AssetRead.model_validate(asset)


@router.post(
    "/{asset_id}/retire",
    response_model=AssetRead,
    summary="Retirar un motor sin eliminar su historial",
)
def retire_asset(
    asset_id: str, payload: RetireRequest, db: DbSession, actor: ActorInfo
) -> AssetRead:
    asset = assets_service.retire_asset(
        db,
        asset_id,
        version=payload.version,
        reason=payload.reason,
        actor=actor.identifier,
    )
    return AssetRead.model_validate(asset)


@router.post(
    "/{asset_id}/replacement",
    response_model=ReplacementRead,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar el motor sucesor de un motor retirado",
)
def create_replacement(
    asset_id: str, payload: ReplacementCreate, db: DbSession, actor: ActorInfo
) -> ReplacementRead:
    predecessor, successor, replacement = assets_service.create_replacement(
        db, asset_id, payload, actor=actor.identifier
    )
    return ReplacementRead(
        predecessor=AssetRead.model_validate(predecessor),
        successor=AssetRead.model_validate(successor),
        replacement_id=replacement.id,
        replaced_at=replacement.replaced_at,
    )


@router.get(
    "/{asset_id}/audit",
    response_model=AuditListResponse,
    summary="Consultar la auditoría de un motor",
)
def asset_audit(
    asset_id: str,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> AuditListResponse:
    assets_service.get_asset_or_404(db, asset_id)
    items, total = audit.list_for_entity(db, asset_id, limit=limit, offset=offset)
    return AuditListResponse(
        items=[AuditRead.model_validate(item) for item in items], total=total
    )


@router.post(
    "/{asset_id}/aliases",
    response_model=AliasRead,
    status_code=status.HTTP_201_CREATED,
    summary="Agregar un alias histórico",
)
def create_alias(
    asset_id: str, payload: AliasCreate, db: DbSession, actor: ActorInfo
) -> AliasRead:
    alias = asset_aliases.create_alias(db, asset_id, payload, actor=actor.identifier)
    return AliasRead.model_validate(alias)


@router.patch(
    "/{asset_id}/aliases/{alias_id}",
    response_model=AliasRead,
    summary="Verificar, rechazar o volver a pendiente un alias",
)
def update_alias(
    asset_id: str,
    alias_id: str,
    payload: AliasUpdate,
    db: DbSession,
    actor: ActorInfo,
) -> AliasRead:
    alias = asset_aliases.update_alias(
        db, asset_id, alias_id, payload, actor=actor.identifier
    )
    return AliasRead.model_validate(alias)
