"""Esquemas de FR-14 (informe consolidado de pruebas eléctricas)."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class ReportImage(BaseModel):
    clave: str
    titulo: str
    pagina: int
    ancho: int
    alto: int


class ReportMotorSummary(BaseModel):
    id: str
    motor_key: str
    report_name: str
    asset_id: str | None
    asset_name: str | None = None
    pages: list[int]
    condicion_global: str | None
    ejecutados: dict[str, bool]
    edited: bool
    # Fecha de la prueba más reciente de este motor en el informe.
    fecha_prueba: str | None = None
    discrepancias: int = 0


class ReportRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    unit_code: str
    title: str | None
    report_date: str | None
    name: str | None = None
    test_date: str | None = None
    original_filename: str
    size_bytes: int
    page_count: int
    extractor: str
    warnings: list[str] | None
    uploaded_by: str
    uploaded_at: datetime
    motors: list[ReportMotorSummary] = Field(default_factory=list)


class ReportRename(BaseModel):
    name: str = Field(min_length=1, max_length=200)


class ReportList(BaseModel):
    items: list[ReportRead]
    total: int


class ReportResultListItem(BaseModel):
    id: str
    report_id: str
    report_title: str | None
    report_date: str | None
    report_label: str | None = None
    test_date: str | None = None
    uploaded_at: datetime
    condicion_global: str | None
    fecha_offline: str | None
    fecha_online: str | None
    edited: bool


class ReportResultList(BaseModel):
    items: list[ReportResultListItem]
    total: int


class ReportResultRead(BaseModel):
    id: str
    report_id: str
    asset_id: str | None
    motor_key: str
    report_name: str
    pages: list[int]
    images: list[ReportImage]
    data: dict[str, Any]
    edited: bool
    row_version: int
    updated_at: datetime
    report_title: str | None
    report_date: str | None
    report_filename: str
    report_label: str | None = None
    report_test_date: str | None = None


class ReportResultUpdate(BaseModel):
    data: dict[str, Any]
    row_version: int = Field(ge=1)
    reason: str | None = Field(default=None, max_length=300)


class ReportEditRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    path: str
    before: Any
    after: Any
    reason: str | None
    actor: str
    created_at: datetime


class ReportEditList(BaseModel):
    items: list[ReportEditRead]
    total: int
