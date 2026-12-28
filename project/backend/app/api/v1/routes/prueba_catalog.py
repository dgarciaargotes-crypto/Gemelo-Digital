"""Endpoints del catálogo de pruebas y del registro de unidades."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.models.enums import CatalogStatus, TestCategory, TestModality
from app.schemas.test import (
    ParameterCreate,
    ParameterRead,
    ParameterUpdate,
    QuantityRead,
    TestTypeCreate,
    TestTypeRead,
    TestTypeUpdate,
)
from app.services import test_catalog

router = APIRouter(tags=["PRUEBA_MOTOR · Catálogo"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]


@router.get("/test-types", response_model=list[TestTypeRead], summary="Listar tipos de prueba")
def list_test_types(
    db: DbSession,
    category: TestCategory | None = None,
    modality: TestModality | None = None,
    type_status: Annotated[CatalogStatus | None, Query(alias="status")] = None,
) -> list[TestTypeRead]:
    items = test_catalog.list_types(
        db,
        category=category.value if category else None,
        modality=modality.value if modality else None,
        status=type_status.value if type_status else None,
    )
    return [TestTypeRead.model_validate(item) for item in items]


@router.post(
    "/test-types",
    response_model=TestTypeRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear un tipo de prueba con sus parámetros",
)
def create_test_type(payload: TestTypeCreate, db: DbSession, actor: ActorInfo) -> TestTypeRead:
    return TestTypeRead.model_validate(
        test_catalog.create_type(db, payload, actor=actor.identifier)
    )


@router.get("/test-types/{type_id}", response_model=TestTypeRead, summary="Consultar un tipo")
def get_test_type(type_id: str, db: DbSession) -> TestTypeRead:
    return TestTypeRead.model_validate(test_catalog.get_type_or_404(db, type_id))


@router.patch("/test-types/{type_id}", response_model=TestTypeRead, summary="Editar un tipo")
def update_test_type(
    type_id: str, payload: TestTypeUpdate, db: DbSession, actor: ActorInfo
) -> TestTypeRead:
    return TestTypeRead.model_validate(
        test_catalog.update_type(db, type_id, payload, actor=actor.identifier)
    )


@router.post(
    "/test-types/{type_id}/parameters",
    response_model=ParameterRead,
    status_code=status.HTTP_201_CREATED,
    summary="Agregar un parámetro a un tipo de prueba",
)
def add_parameter(
    type_id: str, payload: ParameterCreate, db: DbSession, actor: ActorInfo
) -> ParameterRead:
    return ParameterRead.model_validate(
        test_catalog.add_parameter(db, type_id, payload, actor=actor.identifier)
    )


@router.patch(
    "/test-parameters/{parameter_id}",
    response_model=ParameterRead,
    summary="Editar un parámetro (no cambia código, tipo de dato ni magnitud)",
)
def update_parameter(
    parameter_id: str, payload: ParameterUpdate, db: DbSession, actor: ActorInfo
) -> ParameterRead:
    return ParameterRead.model_validate(
        test_catalog.update_parameter(db, parameter_id, payload, actor=actor.identifier)
    )


@router.get(
    "/measurement-units",
    response_model=list[QuantityRead],
    summary="Magnitudes y unidades admitidas",
)
def list_units() -> list[QuantityRead]:
    return [QuantityRead.model_validate(item) for item in test_catalog.quantities()]
