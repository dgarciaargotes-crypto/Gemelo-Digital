"""Servicios de consulta de unidades."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.unit import Unit


def list_units(session: Session) -> list[Unit]:
    return list(session.scalars(select(Unit).order_by(Unit.code)).all())
