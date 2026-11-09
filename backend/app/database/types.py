"""Tipos de columna compartidos."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import DateTime
from sqlalchemy.types import TypeDecorator


class UTCDateTime(TypeDecorator[datetime]):
    """Fecha y hora guardada siempre en UTC y devuelta con zona horaria.

    SQLite descarta la zona horaria: sin este tipo, una fecha leída vuelve sin
    zona y el navegador la interpreta como hora local. Una fecha de ejecución
    de prueba no puede desplazarse, así que las tablas de PRUEBA_MOTOR usan
    este tipo (ADR-017).
    """

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("Las fechas deben incluir zona horaria.")
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)
