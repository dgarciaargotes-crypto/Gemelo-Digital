"""Modelo de unidad generadora.

Fase 1 registra únicamente Unidad 1 y Unidad 2. El modelo de motores,
DATA_MOTOR y PRUEBA_MOTOR pertenece a fases posteriores.
"""

from __future__ import annotations

from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class Unit(Base):
    __tablename__ = "units"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(10), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
