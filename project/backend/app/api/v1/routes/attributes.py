"""Endpoints de DATA_MOTOR."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.schemas.attribute import (
    AssetAttributeList,
    AssetVerificationRead,
    AssetVerificationUpdate,
    AttributeDefinitionCreate,
    AttributeDefinitionRead,
    AttributeDefinitionUpdate,
    AttributeHistoryList,
    AttributeHistoryRead,
    AttributeReview,
    AttributeValueRead,
    AttributeValueWrite,
)
from app.services import attributes as attributes_service

router = APIRouter(tags=["DATA_MOTOR"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]


@router.get(
    "/attribute-definitions",
    response_model=list[AttributeDefinitionRead],
    summary="Listar el catálogo de atributos",
)
def list_definitions(
    db: DbSession, include_inactive: Annotated[bool, Query()] = False
) -> list[AttributeDefinitionRead]:
    items = attributes_service.list_definitions(db, include_inactive=include_inactive)
    return [AttributeDefinitionRead.model_validate(item) for item in items]


@router.post(
    "/attribute-definitions",
    response_model=AttributeDefinitionRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear un atributo sin cambiar el esquema",
)
def create_definition(
    payload: AttributeDefinitionCreate, db: DbSession, actor: ActorInfo
) -> AttributeDefinitionRead:
    definition = attributes_service.create_definition(db, payload, actor=actor.identifier)
    return AttributeDefinitionRead.model_validate(definition)


@router.patch(
    "/attribute-definitions/{definition_id}",
    response_model=AttributeDefinitionRead,
    summary="Renombrar, ordenar, activar o desactivar un atributo",
)
def update_definition(
    definition_id: str, payload: AttributeDefinitionUpdate, db: DbSession, actor: ActorInfo
) -> AttributeDefinitionRead:
    definition = attributes_service.update_definition(
        db, definition_id, payload, actor=actor.identifier
    )
    return AttributeDefinitionRead.model_validate(definition)


@router.get(
    "/assets/{asset_id}/attributes",
    response_model=AssetAttributeList,
    summary="Consultar la ficha técnica de un motor",
)
def list_attributes(asset_id: str, db: DbSession) -> AssetAttributeList:
    return AssetAttributeList(items=attributes_service.list_for_asset(db, asset_id))


@router.put(
    "/assets/{asset_id}/attributes/{key}",
    response_model=AttributeValueRead,
    summary="Registrar o corregir un valor con su fuente",
)
def record_attribute(
    asset_id: str, key: str, payload: AttributeValueWrite, db: DbSession, actor: ActorInfo
) -> AttributeValueRead:
    return attributes_service.record_value(db, asset_id, key, payload, actor=actor.identifier)


@router.post(
    "/assets/{asset_id}/attributes/{key}/review",
    response_model=AttributeValueRead,
    summary="Verificar, rechazar o reabrir un valor",
)
def review_attribute(
    asset_id: str, key: str, payload: AttributeReview, db: DbSession, actor: ActorInfo
) -> AttributeValueRead:
    return attributes_service.review_value(db, asset_id, key, payload, actor=actor.identifier)


@router.get(
    "/assets/{asset_id}/attributes/{key}/history",
    response_model=AttributeHistoryList,
    summary="Consultar el historial de un valor",
)
def attribute_history(asset_id: str, key: str, db: DbSession) -> AttributeHistoryList:
    items = attributes_service.history(db, asset_id, key)
    return AttributeHistoryList(items=[AttributeHistoryRead.model_validate(i) for i in items])


@router.post(
    "/assets/{asset_id}/verification",
    response_model=AssetVerificationRead,
    summary="Cambiar el estado de verificación de la ficha",
)
def set_verification(
    asset_id: str, payload: AssetVerificationUpdate, db: DbSession, actor: ActorInfo
) -> AssetVerificationRead:
    asset = attributes_service.set_asset_verification(
        db, asset_id, payload, actor=actor.identifier
    )
    return AssetVerificationRead(
        verification_status=asset.verification_status, row_version=asset.row_version
    )
