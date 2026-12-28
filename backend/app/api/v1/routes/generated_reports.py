"""Endpoints de los informes generados en PowerPoint (pruebas eléctricas y vibraciones)."""

from __future__ import annotations

from typing import Annotated, Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.services import generated_reports as service

router = APIRouter(tags=["Informes generados"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]


class ReportCandidate(BaseModel):
    asset_id: str
    name: str
    level: str | None
    # Eléctricas: condición de los anexos cuando el informe contradice su resumen.
    conflict_level: str | None = None
    test_date: str | None
    source: str | None


class Campaign(BaseModel):
    report_id: str
    name: str | None
    test_date: str | None


class CandidateList(BaseModel):
    items: list[ReportCandidate]
    campaigns: list[Campaign]


class GenerateRequest(BaseModel):
    """Alcance del informe: motores (vacío = toda la unidad) y criticidades a incluir."""

    asset_ids: list[Annotated[str, Field(max_length=36)]] | None = Field(
        default=None, max_length=200
    )
    levels: list[Annotated[str, Field(max_length=20)]] | None = Field(default=None, max_length=10)
    # Solo eléctricas: una campaña concreta; vacío = prueba más reciente de cada motor.
    report_id: str | None = Field(default=None, max_length=36)
    # «Observaciones y análisis»: recuadro en blanco para comentarios propios («own») o el
    # texto de la contratista («contractor»). Pedido del usuario el 2026-12-27.
    comments: Literal["own", "contractor"] = "own"


def _pptx(content: bytes, filename: str) -> Response:
    fallback = filename.encode("ascii", "replace").decode().replace("?", "_")
    return Response(
        content=content,
        media_type=service.PPTX_MIME,
        headers={
            "Content-Disposition": f'attachment; filename="{fallback}"; '
            f"filename*=UTF-8''{quote(filename)}",
        },
    )


@router.get(
    "/units/{unit_code}/generated-reports/candidates",
    response_model=CandidateList,
    summary="Motores disponibles para un informe, con su criticidad",
)
def candidates(
    unit_code: str,
    db: DbSession,
    kind: Literal["electrical", "vibration"] = "electrical",
    report_id: Annotated[str | None, Query(max_length=36)] = None,
) -> CandidateList:
    if kind == "electrical":
        return CandidateList(**service.electrical_candidates(db, unit_code, report_id))
    return CandidateList(**service.vibration_candidates(db, unit_code))


@router.post(
    "/units/{unit_code}/generated-reports/electrical",
    summary="Generar el informe de pruebas eléctricas en PowerPoint (16:9, horizontal)",
    response_class=Response,
    responses={200: {"content": {service.PPTX_MIME: {}}}},
)
def generate_electrical(
    unit_code: str, payload: GenerateRequest, request: Request, db: DbSession, actor: ActorInfo
) -> Response:
    content, filename = service.build_electrical(
        db,
        unit_code,
        asset_ids=payload.asset_ids,
        levels=payload.levels,
        report_id=payload.report_id,
        actor=actor.identifier,
        storage=request.app.state.storage,
        comments=payload.comments,
    )
    return _pptx(content, filename)


@router.post(
    "/units/{unit_code}/generated-reports/vibration",
    summary="Generar el informe de pruebas de vibraciones en PowerPoint (16:9, horizontal)",
    response_class=Response,
    responses={200: {"content": {service.PPTX_MIME: {}}}},
)
def generate_vibration(
    unit_code: str, payload: GenerateRequest, db: DbSession, actor: ActorInfo
) -> Response:
    content, filename = service.build_vibration(
        db,
        unit_code,
        asset_ids=payload.asset_ids,
        levels=payload.levels,
        actor=actor.identifier,
        comments=payload.comments,
    )
    return _pptx(content, filename)
