"""Endpoint de salud del sistema."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.health import HealthResponse
from app.services import health as health_service

router = APIRouter(tags=["Sistema"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Estado de la API y de la base de datos",
    responses={503: {"model": HealthResponse, "description": "Servicio degradado"}},
)
def health(request: Request, db: DbSession) -> HealthResponse | JSONResponse:
    database_ok = health_service.check_database(db)
    payload = HealthResponse(
        status="ok" if database_ok else "degraded",
        service="gemelo-digital-api",
        version=request.app.state.settings.app_version,
        environment=request.app.state.settings.environment,
        database="ok" if database_ok else "error",
        timestamp=datetime.now(UTC),
    )
    if not database_ok:
        return JSONResponse(status_code=503, content=payload.model_dump(mode="json"))
    return payload
