"""Esquemas de DATA_MOTOR: catálogo de atributos, valores e historial."""

from __future__ import annotations

import re
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.text import clean_text
from app.models.enums import (
    AttributeCategory,
    AttributeDataType,
    AttributeSourceType,
    AttributeVerificationStatus,
    VerificationStatus,
)

KEY_PATTERN = re.compile(r"^[a-z][a-z0-9_]{1,79}$")


def _clean_list(values: list[str] | None) -> list[str] | None:
    if values is None:
        return None
    cleaned = [item for item in (clean_text(value) for value in values) if item]
    return list(dict.fromkeys(cleaned)) or None


class AttributeDefinitionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: str = Field(min_length=2, max_length=80)
    label: str = Field(min_length=2, max_length=160)
    category: AttributeCategory
    data_type: AttributeDataType
    unit: str | None = Field(default=None, max_length=30)
    allowed_values: list[str] | None = None
    min_value: float | None = None
    max_value: float | None = None
    equipment_families: list[str] | None = None
    sort_order: int = Field(default=0, ge=0, le=100_000)

    @field_validator("key")
    @classmethod
    def validate_key(cls, value: str) -> str:
        if not KEY_PATTERN.fullmatch(value):
            raise ValueError("La clave usa minúsculas, números y guion bajo.")
        return value

    @field_validator("label", "unit")
    @classmethod
    def clean_strings(cls, value: str | None) -> str | None:
        return clean_text(value)

    @field_validator("allowed_values", "equipment_families")
    @classmethod
    def clean_lists(cls, value: list[str] | None) -> list[str] | None:
        return _clean_list(value)

    @model_validator(mode="after")
    def validate_rules(self) -> AttributeDefinitionCreate:
        if self.data_type == AttributeDataType.ENUM and not self.allowed_values:
            raise ValueError("Un atributo de lista necesita valores permitidos.")
        if self.data_type != AttributeDataType.ENUM and self.allowed_values:
            raise ValueError("Solo un atributo de lista admite valores permitidos.")
        numeric = self.data_type in {AttributeDataType.DECIMAL, AttributeDataType.INTEGER}
        has_range = self.min_value is not None or self.max_value is not None
        if has_range and not numeric:
            raise ValueError("Solo un atributo numérico admite rango.")
        if (
            self.min_value is not None
            and self.max_value is not None
            and self.min_value > self.max_value
        ):
            raise ValueError("El mínimo no puede superar el máximo.")
        return self


class AttributeDefinitionUpdate(BaseModel):
    """La clave y el tipo de dato no cambian: darían otro sentido a valores ya guardados."""

    model_config = ConfigDict(extra="forbid")

    label: str | None = Field(default=None, min_length=2, max_length=160)
    is_active: bool | None = None
    sort_order: int | None = Field(default=None, ge=0, le=100_000)

    @field_validator("label")
    @classmethod
    def clean_label(cls, value: str | None) -> str | None:
        return clean_text(value)


class AttributeDefinitionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    key: str
    label: str
    category: str
    data_type: str
    unit: str | None
    allowed_values: list[str] | None
    min_value: float | None
    max_value: float | None
    equipment_families: list[str] | None
    is_active: bool
    sort_order: int
    created_at: datetime


class AttributeValueWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    value: bool | int | float | str
    original_value: str | None = Field(default=None, max_length=255)
    original_unit: str | None = Field(default=None, max_length=30)
    source_type: AttributeSourceType
    source_reference: str = Field(min_length=3, max_length=2000)
    source_document_id: str | None = Field(default=None, max_length=36)
    version: int | None = Field(default=None, ge=1)
    reason: str | None = Field(default=None, max_length=2000)

    @field_validator("original_value", "original_unit", "reason")
    @classmethod
    def clean_optional(cls, value: str | None) -> str | None:
        return clean_text(value)

    @field_validator("source_reference")
    @classmethod
    def clean_source(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned or len(cleaned) < 3:
            raise ValueError("Indique la fuente del valor.")
        return cleaned


class AttributeReview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: AttributeVerificationStatus
    version: int = Field(ge=1)
    reason: str | None = Field(default=None, max_length=2000)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: str | None) -> str | None:
        return clean_text(value)


class SourceDocumentLink(BaseModel):
    id: str
    title: str


class AttributeValueRead(BaseModel):
    id: str
    value: str | int | bool
    original_value: str | None
    original_unit: str | None
    source_type: str
    source_reference: str
    source_document: SourceDocumentLink | None
    verification_status: str
    recorded_by: str
    recorded_at: datetime
    verified_by: str | None
    verified_at: datetime | None
    row_version: int


class AssetAttributeRead(BaseModel):
    definition: AttributeDefinitionRead
    current: AttributeValueRead | None


class AssetAttributeList(BaseModel):
    items: list[AssetAttributeRead]


class AttributeHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    action: str
    before: dict[str, Any] | None
    after: dict[str, Any]
    reason: str | None
    actor: str
    occurred_at: datetime


class AttributeHistoryList(BaseModel):
    items: list[AttributeHistoryRead]


class AssetVerificationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: VerificationStatus
    version: int = Field(ge=1)
    note: str | None = Field(default=None, max_length=2000)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        return clean_text(value)


class AssetVerificationRead(BaseModel):
    verification_status: Literal["pending", "partial", "verified", "rejected"]
    row_version: int
