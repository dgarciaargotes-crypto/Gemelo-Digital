"""FR-14: informe consolidado de pruebas eléctricas y su resultado por motor.

Un informe es el PDF único que entrega el contratista para una unidad. Al
cargarlo se divide por motor; cada parte guarda los datos extraídos tal como
venían (`original_data`, inmutable) y los datos vigentes (`data`), que el
usuario puede corregir desde la aplicación con el candado de edición. Cada
corrección queda en `electrical_report_edits`.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.database.types import UTCDateTime


def utc_now() -> datetime:
    return datetime.now(UTC)


def new_uuid() -> str:
    return str(uuid.uuid4())


class ElectricalReport(Base):
    __tablename__ = "electrical_reports"
    __table_args__ = (UniqueConstraint("unit_id", "sha256", name="uq_electrical_report_file"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    unit_id: Mapped[int] = mapped_column(
        ForeignKey("units.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    report_date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    # Nombre visible («Informe año 2026»): automático al cargar y editable.
    name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # Fecha de la prueba más reciente del informe (aaaa-mm-dd). Ordena los
    # informes por cuándo se hicieron las pruebas, no por cuándo se subieron.
    test_date: Mapped[str | None] = mapped_column(String(10), nullable=True, index=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_key: Mapped[str] = mapped_column(String(80), nullable=False)
    page_count: Mapped[int] = mapped_column(Integer, nullable=False)
    extractor: Mapped[str] = mapped_column(String(40), nullable=False, default="plantilla-gew/1")
    warnings: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    uploaded_by: Mapped[str] = mapped_column(String(80), nullable=False)
    uploaded_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)

    motors: Mapped[list[ElectricalReportMotor]] = relationship(
        back_populates="report",
        cascade="all, delete-orphan",
        order_by="ElectricalReportMotor.position",
    )


class ElectricalReportMotor(Base):
    __tablename__ = "electrical_report_motors"
    __table_args__ = (
        UniqueConstraint("report_id", "motor_key", name="uq_electrical_report_motor"),
        Index("ix_electrical_report_motors_asset", "asset_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    report_id: Mapped[str] = mapped_column(
        ForeignKey("electrical_reports.id", ondelete="CASCADE"), nullable=False, index=True
    )
    asset_id: Mapped[str | None] = mapped_column(
        ForeignKey("assets.id", ondelete="SET NULL"), nullable=True
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    motor_key: Mapped[str] = mapped_column(String(60), nullable=False)
    report_name: Mapped[str] = mapped_column(String(200), nullable=False)
    pages: Mapped[list[int]] = mapped_column(JSON, nullable=False, default=list)
    images: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    data: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    original_data: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    edited: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    row_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utc_now, onupdate=utc_now
    )

    report: Mapped[ElectricalReport] = relationship(back_populates="motors")


class ElectricalReportEdit(Base):
    __tablename__ = "electrical_report_edits"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    report_motor_id: Mapped[str] = mapped_column(
        ForeignKey("electrical_report_motors.id", ondelete="CASCADE"), nullable=False, index=True
    )
    path: Mapped[str] = mapped_column(String(300), nullable=False)
    before: Mapped[Any] = mapped_column(JSON, nullable=True)
    after: Mapped[Any] = mapped_column(JSON, nullable=True)
    reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    actor: Mapped[str] = mapped_column(String(80), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
