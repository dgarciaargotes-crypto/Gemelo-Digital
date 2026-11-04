"""Esquemas de activos, alias, reemplazos, auditoría e importación."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.text import clean_text
from app.models.enums import AssetStatus
from app.schemas.unit import UnitRead

CURRENT_YEAR = date.today().year


class AssetBase(BaseModel):
    model_config = ConfigDict(extra="forbid")

    unit_code: str = Field(min_length=1, max_length=10)
    name: str = Field(min_length=2, max_length=200)
    equipment_family: str | None = Field(default=None, max_length=160)
    plant_tag: str | None = Field(default=None, max_length=120)
    manufacturer: str | None = Field(default=None, max_length=160)
    model: str | None = Field(default=None, max_length=160)
    serial_number: str | None = Field(default=None, max_length=160)
    manufacturing_year: int | None = Field(default=None, ge=1900, le=CURRENT_YEAR)
    location: str | None = Field(default=None, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    notes: str | None = Field(default=None, max_length=4000)

    rated_power_kw: float | None = Field(default=None, gt=0, le=1_000_000)
    rated_voltage_v: float | None = Field(default=None, gt=0, le=1_000_000)
    rated_current_a: float | None = Field(default=None, gt=0, le=1_000_000)
    frequency_hz: float | None = Field(default=None, gt=0, le=1000)
    rated_speed_rpm: float | None = Field(default=None, gt=0, le=1_000_000)
    power_factor: float | None = Field(default=None, gt=0, le=1)

    status: AssetStatus | None = None

    @field_validator("unit_code")
    @classmethod
    def clean_unit_code(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned:
            raise ValueError("La unidad es obligatoria.")
        return cleaned.upper()

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned or len(cleaned) < 2:
            raise ValueError("El nombre del motor debe tener al menos 2 caracteres.")
        return cleaned

    @field_validator(
        "equipment_family",
        "plant_tag",
        "manufacturer",
        "model",
        "serial_number",
        "location",
        "description",
        "notes",
    )
    @classmethod
    def clean_optional_text(cls, value: str | None) -> str | None:
        return clean_text(value)


class AssetCreate(AssetBase):
    pass


class AssetUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: int = Field(ge=1)
    unit_code: str | None = Field(default=None, min_length=1, max_length=10)
    name: str | None = Field(default=None, min_length=2, max_length=200)
    equipment_family: str | None = Field(default=None, max_length=160)
    plant_tag: str | None = Field(default=None, max_length=120)
    manufacturer: str | None = Field(default=None, max_length=160)
    model: str | None = Field(default=None, max_length=160)
    serial_number: str | None = Field(default=None, max_length=160)
    manufacturing_year: int | None = Field(default=None, ge=1900, le=CURRENT_YEAR)
    location: str | None = Field(default=None, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    notes: str | None = Field(default=None, max_length=4000)

    rated_power_kw: float | None = Field(default=None, gt=0, le=1_000_000)
    rated_voltage_v: float | None = Field(default=None, gt=0, le=1_000_000)
    rated_current_a: float | None = Field(default=None, gt=0, le=1_000_000)
    frequency_hz: float | None = Field(default=None, gt=0, le=1000)
    rated_speed_rpm: float | None = Field(default=None, gt=0, le=1_000_000)
    power_factor: float | None = Field(default=None, gt=0, le=1)

    status: AssetStatus | None = None

    @field_validator("unit_code")
    @classmethod
    def clean_unit_code(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = clean_text(value)
        if not cleaned:
            raise ValueError("La unidad no puede quedar vacía.")
        return cleaned.upper()

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = clean_text(value)
        if not cleaned or len(cleaned) < 2:
            raise ValueError("El nombre del motor debe tener al menos 2 caracteres.")
        return cleaned

    @field_validator(
        "equipment_family",
        "plant_tag",
        "manufacturer",
        "model",
        "serial_number",
        "location",
        "description",
        "notes",
    )
    @classmethod
    def clean_optional_text(cls, value: str | None) -> str | None:
        return clean_text(value)

    @model_validator(mode="after")
    def prevent_retired_transition(self) -> AssetUpdate:
        if self.status == AssetStatus.RETIRED:
            raise ValueError("El retiro debe realizarse mediante la acción de retiro.")
        return self


class AssetRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    unit: UnitRead
    name: str
    equipment_family: str | None
    plant_tag: str | None
    import_key: str | None
    manufacturer: str | None
    model: str | None
    serial_number: str | None
    manufacturing_year: int | None
    location: str | None
    description: str | None
    notes: str | None
    rated_power_kw: float | None
    rated_voltage_v: float | None
    rated_current_a: float | None
    frequency_hz: float | None
    rated_speed_rpm: float | None
    power_factor: float | None
    status: AssetStatus | None
    verification_status: str
    retired_at: datetime | None
    retirement_reason: str | None
    row_version: int
    created_at: datetime
    updated_at: datetime


class AssetLink(BaseModel):
    id: str
    name: str
    plant_tag: str | None
    status: AssetStatus | None


class AliasCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    value: str = Field(min_length=1, max_length=160)
    alias_type: str = Field(default="historical", max_length=40)
    source: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("value")
    @classmethod
    def clean_value(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned:
            raise ValueError("El alias no puede estar vacío.")
        return cleaned

    @field_validator("source", "notes")
    @classmethod
    def clean_optional(cls, value: str | None) -> str | None:
        return clean_text(value)


class AliasUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["pending", "verified", "rejected"]
    source: str | None = Field(default=None, max_length=2000)

    @field_validator("source")
    @classmethod
    def clean_source(cls, value: str | None) -> str | None:
        return clean_text(value)


class AliasRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    value: str
    alias_type: str
    source: str | None
    notes: str | None
    status: str
    verified_by: str | None
    verified_at: datetime | None
    created_at: datetime


class AssetDetail(AssetRead):
    aliases: list[AliasRead]
    predecessor: AssetLink | None = None
    successor: AssetLink | None = None


class RetireRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: int = Field(ge=1)
    reason: str = Field(min_length=3, max_length=2000)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned or len(cleaned) < 3:
            raise ValueError("El motivo del retiro es obligatorio.")
        return cleaned


class ReplacementCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    new_asset: AssetCreate
    replaced_at: datetime | None = None
    reason: str | None = Field(default=None, max_length=2000)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: str | None) -> str | None:
        return clean_text(value)


class ReplacementRead(BaseModel):
    predecessor: AssetRead
    successor: AssetRead
    replacement_id: str
    replaced_at: datetime


class AssetListResponse(BaseModel):
    items: list[AssetRead]
    page: int
    page_size: int
    total: int
    pages: int


class UnitCount(BaseModel):
    code: str
    name: str
    count: int


class StatusCount(BaseModel):
    status: str | None
    count: int


class AssetSummary(BaseModel):
    total: int
    by_unit: list[UnitCount]
    by_status: list[StatusCount]


class AuditRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    entity_type: str
    entity_id: str
    action: str
    actor: str
    occurred_at: datetime
    changes: dict[str, Any] | None


class AuditListResponse(BaseModel):
    items: list[AuditRead]
    total: int


class ImportErrorRead(BaseModel):
    field: str | None = None
    code: str
    message: str


class ImportRowRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    row_number: int
    sheet_name: str | None
    raw_data: dict[str, Any]
    normalized_data: dict[str, Any] | None
    status: str
    include: bool
    errors: list[ImportErrorRead]
    duplicate_kind: str | None
    duplicate_asset_id: str | None
    asset_id: str | None


class ImportBatchRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    original_filename: str
    file_sha256: str
    size_bytes: int
    content_type: str | None
    status: str
    total_rows: int
    valid_rows: int
    invalid_rows: int
    duplicate_rows: int
    imported_rows: int
    excluded_rows: int
    warnings: list[str] | None
    summary: dict[str, Any] | None
    created_at: datetime
    confirmed_at: datetime | None
    rows: list[ImportRowRead]


class ImportConfirmResponse(BaseModel):
    batch: ImportBatchRead
    created_assets: list[AssetRead]


class ImportRowUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    include: bool | None = None
    values: dict[str, Any] | None = None
