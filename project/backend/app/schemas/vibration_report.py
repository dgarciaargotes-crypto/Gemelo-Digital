"""Esquemas de los informes de vibraciones."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel


class VibrationResultRead(BaseModel):
    """Lecturas de una máquina en un informe, asignadas a un motor."""

    id: str
    report_id: str
    report_base: str
    report_date: str | None
    source: Literal["pdf", "demo"]
    machine_name: str
    page: int | None
    measured_at: datetime | None
    data: dict[str, Any]
    # Puntos con espectro; los espectros solo viajan en el detalle de la lectura.
    spectra: list[str] = []


class VibrationResultList(BaseModel):
    items: list[VibrationResultRead]
    total: int


class VibrationMachineSummary(BaseModel):
    id: str
    machine_name: str
    asset_id: str | None
    asset_name: str | None


class VibrationReportRead(BaseModel):
    id: str
    unit_code: str
    base: str
    report_date: str | None
    source: Literal["pdf", "demo"]
    original_filename: str | None
    extractor: str
    uploaded_by: str
    uploaded_at: datetime
    machines: list[VibrationMachineSummary]


class VibrationReportList(BaseModel):
    items: list[VibrationReportRead]
    total: int


class VibrationContext(BaseModel):
    """Datos de las pruebas eléctricas que sirven para leer las vibraciones."""

    placa: dict[str, Any] | None
    fuente: dict[str, Any] | None
    hallazgos: list[dict[str, Any]]
    frecuencias: list[dict[str, Any]]
    norma: dict[str, Any]
    cimentacion: str | None
