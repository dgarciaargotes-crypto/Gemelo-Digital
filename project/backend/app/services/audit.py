"""Registro de auditoría de operaciones importantes."""

from __future__ import annotations

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.audit_event import AuditEvent


def record(
    session: Session,
    *,
    entity_type: str,
    entity_id: str,
    action: str,
    actor: str,
    changes: dict[str, Any] | None = None,
) -> AuditEvent:
    event = AuditEvent(
        entity_type=entity_type,
        entity_id=entity_id,
        action=action,
        actor=actor,
        changes=changes,
    )
    session.add(event)
    return event


def list_for_entity(
    session: Session, entity_id: str, *, limit: int = 100, offset: int = 0
) -> tuple[list[AuditEvent], int]:
    base = select(AuditEvent).where(
        AuditEvent.entity_type == "asset", AuditEvent.entity_id == entity_id
    )
    total = session.scalar(
        select(func.count())
        .select_from(AuditEvent)
        .where(AuditEvent.entity_type == "asset", AuditEvent.entity_id == entity_id)
    )
    items = list(
        session.scalars(
            base.order_by(AuditEvent.occurred_at.desc(), AuditEvent.id.desc())
            .limit(limit)
            .offset(offset)
        ).all()
    )
    return items, int(total or 0)


def list_events(
    session: Session, *, entity_type: str, entity_id: str, limit: int = 500
) -> list[AuditEvent]:
    return list(
        session.scalars(
            select(AuditEvent)
            .where(AuditEvent.entity_type == entity_type, AuditEvent.entity_id == entity_id)
            .order_by(AuditEvent.occurred_at, AuditEvent.id)
            .limit(limit)
        ).all()
    )
