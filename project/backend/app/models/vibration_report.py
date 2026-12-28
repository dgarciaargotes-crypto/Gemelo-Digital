"""Informes de vibraciones («Informe básico» del software de vibraciones).

Un informe es una base de medición (p. ej. «CALDERA UNIDAD 2 - SENSOR 1D») con
una o varias máquinas. Por cada máquina se transcriben sus puntos (1H…4A): fecha
y hora, los tres últimos valores, la unidad, la variación y el color de alarma
que pinta el software. La aplicación no calcula niveles de alarma.

`source` distingue los informes leídos de un PDF de los datos sintéticos de
demostración (`demo`), que se cargan con la semilla y se pueden eliminar.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.database.types import UTCDateTime

VIBRATION_SOURCES = ("pdf", "demo")


def utc_now() -> datetime:
    return datetime.now(UTC)


def new_uuid() -> str:
    return str(uuid.uuid4())


class VibrationReport(Base):
    __tablename__ = "vibration_reports"
    __table_args__ = (
        UniqueConstraint("unit_id", "sha256", name="uq_vibration_report_file"),
        CheckConstraint("source IN ('pdf', 'demo')", name="source"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    unit_id: Mapped[int] = mapped_column(
        ForeignKey("units.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    # «Base» del informe: ruta o grupo de medición del software.
    base: Mapped[str] = mapped_column(String(200), nullable=False)
    # Fecha del informe tal como la imprime el software (aaaa-mm-dd).
    report_date: Mapped[str | None] = mapped_column(String(10), nullable=True, index=True)
    source: Mapped[str] = mapped_column(String(10), nullable=False, default="pdf")
    original_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    size_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    storage_key: Mapped[str | None] = mapped_column(String(80), nullable=True)
    page_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    extractor: Mapped[str] = mapped_column(String(40), nullable=False)
    uploaded_by: Mapped[str] = mapped_column(String(80), nullable=False)
    uploaded_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)

    machines: Mapped[list[VibrationReportMachine]] = relationship(
        back_populates="report",
        cascade="all, delete-orphan",
        order_by="VibrationReportMachine.position",
    )


class VibrationReportMachine(Base):
    __tablename__ = "vibration_report_machines"
    __table_args__ = (Index("ix_vibration_report_machines_asset", "asset_id", "measured_at"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    report_id: Mapped[str] = mapped_column(
        ForeignKey("vibration_reports.id", ondelete="CASCADE"), nullable=False, index=True
    )
    asset_id: Mapped[str | None] = mapped_column(
        ForeignKey("assets.id", ondelete="SET NULL"), nullable=True
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # Nombre de la máquina tal como aparece en el informe.
    machine_name: Mapped[str] = mapped_column(String(200), nullable=False)
    page: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Lectura más reciente de la máquina: ordena la tendencia.
    measured_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    # {"puntos": [{"codigo": "1H", "punto": 1, "direccion": "H", "descripcion": …,
    #   "parametro": "VEL RMS", "fecha_hora": ISO con zona, "valores": [v-2, v-1, última],
    #   "alarmas": [color o null ×3], "unidad": "mm/s", "variacion_pct": n}]}
    data: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)

    report: Mapped[VibrationReport] = relationship(back_populates="machines")
