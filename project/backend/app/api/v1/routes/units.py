"""Endpoint de solo lectura para las unidades registradas."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.unit import UnitRead
from app.services import units as units_service

router = APIRouter(tags=["Unidades"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get(
    "/units",
    response_model=list[UnitRead],
    summary="Listar las unidades registradas",
)
def list_units(db: DbSession) -> list[UnitRead]:
    return [UnitRead.model_validate(unit) for unit in units_service.list_units(db)]
