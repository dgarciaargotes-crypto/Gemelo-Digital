"""Esquemas de PRUEBA_MOTOR: catálogo, ejecuciones, mediciones y revisión."""

from __future__ import annotations

import re
from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.text import clean_text
from app.models.enums import (
    CatalogStatus,
    CatalogValidation,
    EvidenceRole,
    ExecutionStatus,
    MeasurementDirection,
    MeasurementOrigin,
    ParameterDataType,
    TestCategory,
    TestModality,
    ValueKind,
)

_CODE = re.compile(r"^[A-Z0-9][A-Z0-9_\-.]*$")


def _clean_optional(value: str | None) -> str | None:
    return clean_text(value) if isinstance(value, str) else value


def _code(value: str) -> str:
    cleaned = (clean_text(value) or "").upper().replace(" ", "_")
    if not _CODE.match(cleaned):
        raise ValueError("Use letras sin tilde, números, guion, punto o guion bajo.")
    return cleaned


def _aware(value: datetime | None) -> datetime | None:
    if value is not None and value.tzinfo is None:
        raise ValueError("La fecha y hora debe incluir la zona horaria.")
    return value


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


# --- Catálogo ----------------------------------------------------------------


class ParameterBase(StrictModel):
    name: str = Field(min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=4000)
    default_unit: str | None = Field(default=None, max_length=20)
    enum_options: list[str] | None = Field(default=None, max_length=100)
    is_required: bool = False
    allows_multiple: bool = False
    uses_phase: bool = False
    uses_point: bool = False
    uses_direction: bool = False
    uses_elapsed_time: bool = False
    informative_min: Decimal | None = None
    informative_max: Decimal | None = None
    technical_reference: str | None = Field(default=None, max_length=4000)
    display_order: int = Field(default=0, ge=0, le=10_000)

    @field_validator("name", "description", "default_unit", "technical_reference")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)

    @field_validator("enum_options")
    @classmethod
    def _options(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        cleaned = [item for item in (clean_text(option) for option in value) if item]
        if len({item.casefold() for item in cleaned}) != len(cleaned):
            raise ValueError("Las opciones no pueden repetirse.")
        return cleaned or None


class ParameterCreate(ParameterBase):
    code: str = Field(min_length=1, max_length=60)
    data_type: ParameterDataType
    quantity: str | None = Field(default=None, max_length=40)
    value_kind: ValueKind = ValueKind.MEASURED
    # Parámetro de serie: eje x de la tabla de puntos (el eje y es `quantity`).
    series_x_quantity: str | None = Field(default=None, max_length=40)
    series_x_label: str | None = Field(default=None, max_length=120)
    series_x_default_unit: str | None = Field(default=None, max_length=20)

    @field_validator("code")
    @classmethod
    def _code(cls, value: str) -> str:
        return _code(value)


class ParameterUpdate(StrictModel):
    """`code`, `data_type`, `quantity` y `value_kind` no cambian: las mediciones
    ya registradas dependen de ellos. Para cambiarlos se crea otro parámetro."""

    name: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=4000)
    default_unit: str | None = Field(default=None, max_length=20)
    enum_options: list[str] | None = Field(default=None, max_length=100)
    is_required: bool | None = None
    allows_multiple: bool | None = None
    uses_phase: bool | None = None
    uses_point: bool | None = None
    uses_direction: bool | None = None
    uses_elapsed_time: bool | None = None
    informative_min: Decimal | None = None
    informative_max: Decimal | None = None
    technical_reference: str | None = Field(default=None, max_length=4000)
    display_order: int | None = Field(default=None, ge=0, le=10_000)
    status: CatalogStatus | None = None

    @field_validator("name", "description", "default_unit", "technical_reference")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class ParameterRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    test_type_id: str
    code: str
    name: str
    description: str | None
    data_type: str
    quantity: str | None
    default_unit: str | None
    enum_options: list[str] | None
    value_kind: str
    is_required: bool
    allows_multiple: bool
    uses_phase: bool
    uses_point: bool
    uses_direction: bool
    uses_elapsed_time: bool
    informative_min: Decimal | None
    informative_max: Decimal | None
    technical_reference: str | None
    display_order: int
    status: str
    series_x_quantity: str | None
    series_x_label: str | None
    series_x_default_unit: str | None


class TestTypeCreate(StrictModel):
    code: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=2, max_length=160)
    category: TestCategory
    modality: TestModality
    description: str | None = Field(default=None, max_length=4000)
    validation_status: CatalogValidation = CatalogValidation.PENDING
    parameters: list[ParameterCreate] = Field(default_factory=list, max_length=200)

    @field_validator("code")
    @classmethod
    def _code(cls, value: str) -> str:
        return _code(value)

    @field_validator("name", "description")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class TestTypeUpdate(StrictModel):
    """El código y la categoría no cambian después de crear el tipo."""

    version: int = Field(ge=1)
    name: str | None = Field(default=None, min_length=2, max_length=160)
    modality: TestModality | None = None
    description: str | None = Field(default=None, max_length=4000)
    status: CatalogStatus | None = None
    validation_status: CatalogValidation | None = None

    @field_validator("name", "description")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class TestTypeRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name: str
    category: str
    modality: str
    description: str | None
    status: str
    validation_status: str
    config_version: int
    row_version: int
    created_at: datetime
    updated_at: datetime
    parameters: list[ParameterRead]


class UnitRead(BaseModel):
    symbol: str
    name: str
    family: str
    convertible: bool


class QuantityRead(BaseModel):
    code: str
    name: str
    units: list[UnitRead]


# --- Ejecuciones -------------------------------------------------------------


class ExecutionFields(StrictModel):
    responsible_role: str | None = Field(default=None, max_length=160)
    recorded_by_name: str | None = Field(default=None, max_length=160)
    instrument_name: str | None = Field(default=None, max_length=160)
    instrument_model: str | None = Field(default=None, max_length=160)
    instrument_serial: str | None = Field(default=None, max_length=120)
    instrument_calibration_date: date | None = None
    procedure: str | None = Field(default=None, max_length=255)
    operating_condition: str | None = Field(default=None, max_length=4000)
    ambient_temperature_value: Decimal | None = Field(default=None, ge=-100, le=200)
    ambient_temperature_unit: str | None = Field(default=None, max_length=10)
    relative_humidity_pct: Decimal | None = Field(default=None, ge=0, le=100)
    load_value: Decimal | None = Field(default=None, ge=0)
    load_unit: str | None = Field(default=None, max_length=10)
    observations: str | None = Field(default=None, max_length=8000)

    @field_validator(
        "responsible_role",
        "recorded_by_name",
        "instrument_name",
        "instrument_model",
        "instrument_serial",
        "procedure",
        "operating_condition",
        "ambient_temperature_unit",
        "load_unit",
        "observations",
        check_fields=False,
    )
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class ExecutionCreate(ExecutionFields):
    test_type_id: str = Field(min_length=1, max_length=36)
    executed_at: datetime
    responsible_name: str = Field(min_length=2, max_length=160)

    @field_validator("executed_at")
    @classmethod
    def _executed_aware(cls, value: datetime) -> datetime:
        return _aware(value)  # type: ignore[return-value]

    @field_validator("responsible_name")
    @classmethod
    def _responsible(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned or len(cleaned) < 2:
            raise ValueError("Indique el nombre del responsable de la prueba.")
        return cleaned


class ExecutionUpdate(ExecutionFields):
    """No incluye motor ni tipo de prueba: una prueba no se transfiere."""

    version: int = Field(ge=1)
    executed_at: datetime | None = None
    responsible_name: str | None = Field(default=None, min_length=2, max_length=160)

    @field_validator("executed_at")
    @classmethod
    def _executed_aware(cls, value: datetime | None) -> datetime | None:
        return _aware(value)

    @field_validator("responsible_name")
    @classmethod
    def _responsible(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class VersionOnly(StrictModel):
    version: int = Field(ge=1)


class ReasonRequest(StrictModel):
    version: int = Field(ge=1)
    reason: str = Field(min_length=3, max_length=4000)

    @field_validator("reason")
    @classmethod
    def _reason(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned or len(cleaned) < 3:
            raise ValueError("Explique el motivo.")
        return cleaned


class ApproveRequest(StrictModel):
    version: int = Field(ge=1)
    reviewer_name: str = Field(min_length=2, max_length=160)
    note: str | None = Field(default=None, max_length=4000)

    @field_validator("reviewer_name", "note")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class RejectRequest(StrictModel):
    version: int = Field(ge=1)
    reviewer_name: str = Field(min_length=2, max_length=160)
    reason: str = Field(min_length=3, max_length=4000)

    @field_validator("reviewer_name", "reason")
    @classmethod
    def _clean(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned:
            raise ValueError("Campo obligatorio.")
        return cleaned


class RevisionCreate(StrictModel):
    version: int = Field(ge=1)
    reason: str = Field(min_length=3, max_length=4000)
    requested_by_name: str = Field(min_length=2, max_length=160)

    @field_validator("reason", "requested_by_name")
    @classmethod
    def _clean(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned:
            raise ValueError("Campo obligatorio.")
        return cleaned


# --- Mediciones --------------------------------------------------------------

MeasurementValue = Decimal | int | float | str | bool


class MeasurementCreate(StrictModel):
    parameter_code: str = Field(min_length=1, max_length=60)
    value: MeasurementValue
    raw_value: str | None = Field(default=None, max_length=120)
    unit: str | None = Field(default=None, max_length=30)
    phase: str | None = Field(default=None, max_length=60)
    measurement_point: str | None = Field(default=None, max_length=120)
    direction: MeasurementDirection | None = None
    elapsed_seconds: Decimal | None = Field(default=None, ge=0, le=10_000_000)
    measured_at: datetime | None = None
    origin: MeasurementOrigin = MeasurementOrigin.MANUAL_ENTRY
    source_reference: str | None = Field(default=None, max_length=255)
    source_locator: str | None = Field(default=None, max_length=255)
    source_document_id: str | None = Field(default=None, max_length=36)
    notes: str | None = Field(default=None, max_length=4000)

    @field_validator("parameter_code")
    @classmethod
    def _code(cls, value: str) -> str:
        return _code(value)

    @field_validator(
        "raw_value",
        "unit",
        "phase",
        "measurement_point",
        "source_reference",
        "source_locator",
        "notes",
    )
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)

    @field_validator("measured_at")
    @classmethod
    def _measured_aware(cls, value: datetime | None) -> datetime | None:
        return _aware(value)

    @model_validator(mode="after")
    def _origin_allowed(self) -> MeasurementCreate:
        allowed = {MeasurementOrigin.MANUAL_ENTRY, MeasurementOrigin.TRANSCRIBED_REPORT}
        if self.origin not in allowed:
            raise ValueError(
                "Por este medio solo se registran datos digitados o transcritos de un informe."
            )
        if (
            self.origin == MeasurementOrigin.TRANSCRIBED_REPORT
            and not self.source_reference
            and not self.source_document_id
        ):
            raise ValueError("Un dato transcrito debe indicar el informe de origen.")
        return self


class MeasurementBatch(StrictModel):
    version: int = Field(ge=1)
    measurements: list[MeasurementCreate] = Field(min_length=1, max_length=500)


class MeasurementCorrection(StrictModel):
    version: int = Field(ge=1, description="Versión vigente de la ejecución")
    reason: str = Field(min_length=3, max_length=4000)
    responsible_name: str = Field(min_length=2, max_length=160)
    value: MeasurementValue | None = None
    raw_value: str | None = Field(default=None, max_length=120)
    unit: str | None = Field(default=None, max_length=30)
    phase: str | None = Field(default=None, max_length=60)
    measurement_point: str | None = Field(default=None, max_length=120)
    direction: MeasurementDirection | None = None
    elapsed_seconds: Decimal | None = Field(default=None, ge=0, le=10_000_000)
    measured_at: datetime | None = None
    source_reference: str | None = Field(default=None, max_length=255)
    source_locator: str | None = Field(default=None, max_length=255)
    source_document_id: str | None = Field(default=None, max_length=36)
    notes: str | None = Field(default=None, max_length=4000)

    @field_validator(
        "reason",
        "responsible_name",
        "raw_value",
        "unit",
        "phase",
        "measurement_point",
        "source_reference",
        "source_locator",
        "notes",
    )
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)

    @field_validator("measured_at")
    @classmethod
    def _measured_aware(cls, value: datetime | None) -> datetime | None:
        return _aware(value)


class MeasurementVoid(StrictModel):
    version: int = Field(ge=1, description="Versión vigente de la ejecución")
    reason: str = Field(min_length=3, max_length=4000)
    responsible_name: str = Field(min_length=2, max_length=160)

    @field_validator("reason", "responsible_name")
    @classmethod
    def _clean(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned:
            raise ValueError("Campo obligatorio.")
        return cleaned


class MeasurementInputRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    role: str
    input_measurement_id: str


class SourceDocumentRead(BaseModel):
    document_id: str
    version_id: str
    version_number: int
    title: str
    original_filename: str


class MeasurementRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    execution_id: str
    parameter_definition_id: str
    parameter_code: str
    parameter_name: str
    data_type: str
    quantity: str | None
    value_kind: str
    value: Any
    raw_value: str
    raw_unit: str | None
    unit: str | None
    normalized_value: Decimal | None
    normalized_unit: str | None
    phase: str | None
    measurement_point: str | None
    direction: str | None
    elapsed_seconds: Decimal | None
    measured_at: datetime | None
    origin: str
    source_reference: str | None
    source_locator: str | None
    source_document: SourceDocumentRead | None
    formula: str | None
    inputs: list[MeasurementInputRead]
    notes: str | None
    out_of_informative_range: bool
    status: str
    void_reason: str | None
    sequence: int
    created_by: str
    created_at: datetime
    updated_at: datetime


class EvidenceLink(StrictModel):
    version: int = Field(ge=1, description="Versión vigente de la ejecución")
    document_id: str = Field(min_length=1, max_length=36)
    version_number: int | None = Field(default=None, ge=1)
    role: EvidenceRole
    description: str | None = Field(default=None, max_length=2000)

    @field_validator("description")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class EvidenceRead(BaseModel):
    id: str
    document_id: str
    document_title: str
    document_category: str
    document_status: str
    version_id: str
    version_number: int
    original_filename: str
    mime_type: str
    size_bytes: int
    sha256: str
    role: str
    description: str | None
    status: str
    void_reason: str | None
    created_by: str
    created_at: datetime


class EvidenceCheck(BaseModel):
    evidence_id: str
    document_id: str
    version_number: int
    ok: bool
    code: str
    message: str


class EvidenceVerification(BaseModel):
    all_ok: bool
    checked: int
    items: list[EvidenceCheck]


class SeriesPointIn(StrictModel):
    x: Decimal | int | float | str
    y: Decimal | int | float | str
    elapsed_seconds: Decimal | None = Field(default=None, ge=0, le=10_000_000)


class SeriesCreate(StrictModel):
    version: int = Field(ge=1, description="Versión vigente de la ejecución")
    parameter_code: str = Field(min_length=1, max_length=60)
    label: str | None = Field(default=None, max_length=160)
    phase: str | None = Field(default=None, max_length=60)
    measurement_point: str | None = Field(default=None, max_length=120)
    direction: MeasurementDirection | None = None
    x_unit: str = Field(min_length=1, max_length=30)
    y_unit: str = Field(min_length=1, max_length=30)
    origin: MeasurementOrigin = MeasurementOrigin.MANUAL_ENTRY
    source_reference: str | None = Field(default=None, max_length=255)
    source_locator: str | None = Field(default=None, max_length=255)
    source_document_id: str | None = Field(default=None, max_length=36)
    notes: str | None = Field(default=None, max_length=4000)
    points: list[SeriesPointIn] = Field(min_length=1, max_length=20_000)

    @field_validator("parameter_code")
    @classmethod
    def _code(cls, value: str) -> str:
        return _code(value)

    @field_validator(
        "label", "phase", "measurement_point", "source_reference", "source_locator", "notes"
    )
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)

    @model_validator(mode="after")
    def _origin_allowed(self) -> SeriesCreate:
        allowed = {MeasurementOrigin.MANUAL_ENTRY, MeasurementOrigin.TRANSCRIBED_REPORT}
        if self.origin not in allowed:
            raise ValueError(
                "Por este medio solo se registran datos digitados o transcritos de un informe."
            )
        if (
            self.origin == MeasurementOrigin.TRANSCRIBED_REPORT
            and not self.source_reference
            and not self.source_document_id
        ):
            raise ValueError("Una serie transcrita debe indicar el informe de origen.")
        return self


class SeriesPointRead(BaseModel):
    position: int
    x: Decimal
    y: Decimal
    x_raw: str
    y_raw: str
    elapsed_seconds: Decimal | None


class SeriesRead(BaseModel):
    id: str
    execution_id: str
    parameter_code: str
    parameter_name: str
    x_label: str | None
    x_quantity: str
    y_quantity: str
    label: str | None
    phase: str | None
    measurement_point: str | None
    direction: str | None
    x_unit: str
    y_unit: str
    point_count: int
    origin: str
    source_reference: str | None
    source_locator: str | None
    source_document: SourceDocumentRead | None
    notes: str | None
    status: str
    void_reason: str | None
    created_by: str
    created_at: datetime


class SeriesDetail(SeriesRead):
    points: list[SeriesPointRead]


class CalculationRequest(StrictModel):
    version: int = Field(ge=1, description="Versión vigente de la ejecución")
    calculation: Literal["PI", "DAR"]
    phase: str | None = Field(default=None, max_length=60)
    numerator_seconds: Decimal | None = Field(default=None, gt=0, le=100_000)
    denominator_seconds: Decimal | None = Field(default=None, gt=0, le=100_000)

    @field_validator("phase")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)


# --- Termografía y CSV (Hito 3C) -------------------------------------------------


class ThermalAnalyzeRequest(StrictModel):
    version: int = Field(ge=1, description="Versión vigente de la ejecución")
    evidence_id: str = Field(min_length=1, max_length=36)
    title: str | None = Field(default=None, max_length=160)
    inspected_point: str | None = Field(default=None, max_length=160)
    description: str | None = Field(default=None, max_length=2000)

    @field_validator("title", "inspected_point", "description")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class ThermalItemAccept(StrictModel):
    version: int = Field(ge=1)
    reviewer_name: str = Field(min_length=2, max_length=160)

    @field_validator("reviewer_name")
    @classmethod
    def _clean(cls, value: str) -> str:
        cleaned = clean_text(value)
        if not cleaned:
            raise ValueError("Campo obligatorio.")
        return cleaned


class ThermalItemReject(ThermalItemAccept):
    reason: str = Field(min_length=3, max_length=2000)


class ThermalPointCreate(StrictModel):
    version: int = Field(ge=1)
    label: str = Field(min_length=1, max_length=20)
    x: Decimal = Field(ge=0, le=1)
    y: Decimal = Field(ge=0, le=1)
    description: str | None = Field(default=None, max_length=255)

    @field_validator("label", "description")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class ThermalPointVoid(StrictModel):
    version: int = Field(ge=1)
    reason: str = Field(min_length=3, max_length=2000)


class CsvSeriesImport(StrictModel):
    version: int = Field(ge=1)
    evidence_id: str = Field(min_length=1, max_length=36)
    parameter_code: str = Field(min_length=1, max_length=60)
    x_column: str = Field(min_length=1, max_length=80)
    y_column: str = Field(min_length=1, max_length=80)
    x_unit: str = Field(min_length=1, max_length=30)
    y_unit: str = Field(min_length=1, max_length=30)
    phase: str | None = Field(default=None, max_length=60)
    measurement_point: str | None = Field(default=None, max_length=120)
    direction: MeasurementDirection | None = None


class ThermalItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    field: str
    label: str
    value: str
    unit: str | None
    target: str
    source_locator: str
    confidence: str
    note: str | None
    status: str
    measurement_id: str | None
    reviewed_by_name: str | None
    review_reason: str | None
    reviewed_at: datetime | None


class ThermalPointRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    x_ratio: Decimal
    y_ratio: Decimal
    description: str | None
    status: str
    void_reason: str | None


class ThermalImageRead(BaseModel):
    id: str
    evidence_id: str
    document_id: str
    version_number: int
    original_filename: str
    mime_type: str
    sha256: str
    status: str
    image_format: str
    manufacturer: str | None
    camera_model: str | None
    camera_serial: str | None
    captured_at_local: str | None
    width: int | None
    height: int | None
    thermal_width: int | None
    thermal_height: int | None
    decoder: str
    notes: list[str]
    raw_metadata: dict[str, Any]
    title: str | None
    inspected_point: str | None
    description: str | None
    created_at: datetime
    items: list[ThermalItemRead]
    points: list[ThermalPointRead]


class TestTypeBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name: str
    category: str
    modality: str


class AssetBrief(BaseModel):
    id: str
    name: str
    plant_tag: str | None
    unit_code: str


class RevisionLink(BaseModel):
    id: str
    revision_number: int
    status: str
    executed_at: datetime
    created_at: datetime


class ExecutionSummary(BaseModel):
    id: str
    asset_id: str
    test_type: TestTypeBrief
    executed_at: datetime
    modality: str
    status: ExecutionStatus
    revision_number: int
    revision_group_id: str
    responsible_name: str
    reviewer_name: str | None
    self_review: bool
    measurement_count: int
    series_count: int
    is_official: bool
    created_at: datetime
    updated_at: datetime


class ExecutionDetail(ExecutionSummary):
    asset: AssetBrief
    test_type_config_version: int
    supersedes_id: str | None
    superseded_by_id: str | None
    revision_reason: str | None
    responsible_role: str | None
    recorded_by_name: str | None
    instrument_name: str | None
    instrument_model: str | None
    instrument_serial: str | None
    instrument_calibration_date: date | None
    procedure: str | None
    operating_condition: str | None
    ambient_temperature_value: Decimal | None
    ambient_temperature_unit: str | None
    relative_humidity_pct: Decimal | None
    load_value: Decimal | None
    load_unit: str | None
    observations: str | None
    submitted_at: datetime | None
    reviewed_at: datetime | None
    review_note: str | None
    created_by: str
    row_version: int
    missing_required: list[str]
    measurements: list[MeasurementRead]
    evidence: list[EvidenceRead]
    series: list[SeriesRead]
    thermal_images: list[ThermalImageRead]
    revisions: list[RevisionLink]


class ExecutionListResponse(BaseModel):
    items: list[ExecutionSummary]
    total: int
    page: int
    page_size: int


class MeasurementHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    measurement_id: str
    execution_id: str
    action: str
    previous_values: dict[str, Any] | None
    new_values: dict[str, Any] | None
    reason: str | None
    responsible_name: str | None
    actor: str
    changed_at: datetime


class AuditEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    action: str
    actor: str
    occurred_at: datetime
    changes: dict[str, Any] | None

    @field_validator("occurred_at")
    @classmethod
    def _utc(cls, value: datetime) -> datetime:
        # audit_events es anterior a ADR-017 y SQLite devuelve la fecha sin zona;
        # se guardó en UTC, así que se declara explícitamente.
        return value if value.tzinfo else value.replace(tzinfo=UTC)


class ExecutionHistory(BaseModel):
    events: list[AuditEventRead]
    measurement_changes: list[MeasurementHistoryRead]


class DocumentUsageBase(BaseModel):
    execution_id: str
    test_type: str
    category: str
    executed_at: datetime
    status: str
    revision_number: int


class DocumentEvidenceUsage(DocumentUsageBase):
    role: str
    evidence_status: str


class DocumentMeasurementUsage(DocumentUsageBase):
    parameter_code: str
    parameter_name: str
    raw_value: str
    unit: str | None
    phase: str | None
    measurement_point: str | None
    source_locator: str | None
    origin: str
    measurement_status: str


class DocumentSeriesUsage(DocumentUsageBase):
    parameter_name: str
    point_count: int
    source_locator: str | None
    series_status: str


class DocumentTestUsages(BaseModel):
    evidence: list[DocumentEvidenceUsage]
    measurements: list[DocumentMeasurementUsage]
    series: list[DocumentSeriesUsage]
