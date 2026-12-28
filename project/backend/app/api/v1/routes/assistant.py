"""Asistente técnico con IA (ADR-025).

`GET /assistant/status` informa si hay proveedor configurado y qué contiene la
base de conocimiento. `POST /assistant/chat` responde por fragmentos en NDJSON:
`{"type": "text", "text": …}` varias veces y al final `{"type": "done"}` o
`{"type": "error", "message": …}`.

La conversación no se guarda: vive en el navegador. Las respuestas son opinión
de apoyo y nunca modifican datos.
"""

from __future__ import annotations

import json
from collections.abc import Iterator
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.knowledge import KnowledgeScope, build_knowledge
from app.ai.prompts import QUICK_PROMPTS, SYSTEM_PROMPT
from app.ai.providers import AIProvider, AIProviderError, build_provider
from app.core.errors import ApiError
from app.database.session import get_db
from app.models.asset import Asset
from app.models.unit import Unit

router = APIRouter(prefix="/assistant", tags=["Asistente IA"])

DbSession = Annotated[Session, Depends(get_db)]

QUICK_LABELS = {
    "fleet": "Análisis general",
    "caution": "Equipos en precaución",
    "anomalies": "Resultados atípicos",
}


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=20_000)


class ChatFocus(BaseModel):
    asset_id: str | None = Field(default=None, max_length=36)
    unit_code: str | None = Field(default=None, max_length=10)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=40)
    focus: ChatFocus | None = None

    @field_validator("messages")
    @classmethod
    def _last_is_user(cls, value: list[ChatMessage]) -> list[ChatMessage]:
        if value[0].role != "user" or value[-1].role != "user":
            raise ValueError("La conversación debe empezar y terminar con un mensaje del usuario.")
        return value


def get_provider(request: Request) -> AIProvider:
    # Las pruebas sustituyen el proveedor en `app.state.ai_provider`.
    provider = getattr(request.app.state, "ai_provider", None)
    return provider or build_provider(request.app.state.settings)


ProviderDep = Annotated[AIProvider, Depends(get_provider)]


def _context_mode(request: Request, provider: AIProvider) -> str:
    """`AI_CONTEXT`: completo | enfocado | auto (lo que convenga al proveedor)."""
    configured = str(request.app.state.settings.ai_context).strip().lower()
    if configured in ("completo", "enfocado"):
        return configured
    return getattr(provider, "context", "completo")


@router.get("/status", summary="Estado del asistente y contenido de su base de conocimiento")
def assistant_status(request: Request, db: DbSession, provider: ProviderDep) -> dict:
    status = provider.status()
    knowledge = build_knowledge(db, request.app.state.storage)
    stats = knowledge.stats
    return {
        "provider": provider.name,
        "provider_label": provider.label,
        "model": provider.model,
        "configured": status.configured,
        "message": status.message,
        "context": _context_mode(request, provider),
        "knowledge": {
            "motors": stats.motors,
            "reports": stats.reports,
            "results": stats.results,
            "executions": stats.executions,
            "evaluations": stats.evaluations,
            "normative_references": stats.normative_references,
            "normative_files": stats.normative_files,
            "characters": stats.characters,
            "warnings": stats.warnings,
        },
        "quick_prompts": [
            {"id": key, "label": QUICK_LABELS[key], "prompt": text}
            for key, text in QUICK_PROMPTS.items()
        ],
    }


def _focus_note(db: Session, focus: ChatFocus | None) -> str | None:
    if focus is None:
        return None
    if focus.asset_id:
        asset = db.get(Asset, focus.asset_id)
        if asset is not None:
            unit = db.get(Unit, asset.unit_id)
            code = unit.code if unit else "?"
            return f"[Pantalla actual: el usuario está viendo el motor «{asset.name}» de {code}.]"
    if focus.unit_code:
        unit = db.scalar(select(Unit).where(Unit.code == focus.unit_code.upper()))
        if unit is not None:
            return f"[Pantalla actual: el usuario está viendo la {unit.name} ({unit.code}).]"
    return None


def _event(payload: dict) -> bytes:
    return (json.dumps(payload, ensure_ascii=False) + "\n").encode("utf-8")


@router.post("/chat", summary="Consultar al asistente (respuesta por fragmentos NDJSON)")
def assistant_chat(
    body: ChatRequest, request: Request, db: DbSession, provider: ProviderDep
) -> StreamingResponse:
    status = provider.status()
    if not status.configured:
        raise ApiError(503, "assistant_not_configured", status.message)

    # La base de conocimiento se arma antes de responder: la sesión de base de
    # datos se cierra al terminar el endpoint, no al terminar el streaming.
    # Con el contexto enfocado, las dos últimas preguntas eligen las páginas de normas.
    questions = [m.content for m in body.messages if m.role == "user"][-2:]
    focus = body.focus or ChatFocus()
    scope = KnowledgeScope(
        mode=_context_mode(request, provider),
        asset_id=focus.asset_id,
        unit_code=focus.unit_code.upper() if focus.unit_code else None,
        question=" ".join(questions),
    )
    knowledge = build_knowledge(db, request.app.state.storage, scope).text
    messages = [{"role": m.role, "content": m.content} for m in body.messages]
    note = _focus_note(db, body.focus)
    if note:
        messages[-1] = {"role": "user", "content": f"{note}\n\n{messages[-1]['content']}"}

    def generate() -> Iterator[bytes]:
        try:
            for text in provider.stream(
                system=SYSTEM_PROMPT, knowledge=knowledge, messages=messages
            ):
                yield _event({"type": "text", "text": text})
        except AIProviderError as exc:
            yield _event({"type": "error", "message": exc.message})
            return
        except Exception:  # noqa: BLE001 - el cliente recibe un error legible
            yield _event({"type": "error", "message": "El asistente falló de forma inesperada."})
            return
        yield _event({"type": "done"})

    return StreamingResponse(
        generate(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )
