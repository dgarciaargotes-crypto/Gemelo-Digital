"""Esquemas del Hito 3D: referencias normativas, clasificaciones, evaluaciones e historial."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.text import clean_text
from app.models.enums import (
    CatalogStatus,
    EditionStatus,
    EvaluationSource,
    ExecutionStatus,
    NormativeValidation,
    TestCategory,
)
from app.schemas.test import SourceDocumentRead, StrictModel, TestTypeBrief, _aware, _code


def _line(value: str | None) -> str | None:
    return clean_text(value) if isinstance(value, str) else value


def _block(value: str | None) -> str | None:
    """Texto largo: conserva los saltos de línea y descarta los vacíos."""

    if not isinstance(value, str):
        return value
    cleaned = "\n".join(line.rstrip() for line in value.strip().splitlines())
    return cleaned or None


# --- Referencias normativas ----------------------------------------------------


class NormativeReferenceCreate(StrictModel):
    organization: str = Field(min_length=2, max_length=80)
    code: str = Field(min_length=1, max_length=120)
    title: str = Field(min_length=2, max_length=1000)
    edition: str | None = Field(default=None, max_length=80)
    year: int | None = Field(default=None, ge=1900, le=2100)
    test_category: TestCategory | None = None
    scope: str | None = Field(default=None, max_length=4000)
    applicable_clause: str | None = Field(default=None, max_length=2000)
    source_document: str | None = Field(default=None, max_length=2000)
    validation_status: NormativeValidation = NormativeValidation.PENDING
    validation_note: str | None = Field(default=None, max_length=4000)
    validated_by: str | None = Field(default=None, max_length=160)
    edition_status: EditionStatus | None = None
    usage_note: str | None = Field(default=None, max_length=4000)

    @field_validator("organization", "code", "title", "edition", "validated_by")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _line(value)

    @field_validator(
        "scope", "applicable_clause", "source_document", "validation_note", "usage_note"
    )
    @classmethod
    def _text(cls, value: str | None) -> str | None:
        return _block(value)


class NormativeReferenceUpdate(StrictModel):
    version: int = Field(ge=1)
    title: str | None = Field(default=None, min_length=2, max_length=1000)
    edition: str | None = Field(default=None, max_length=80)
    year: int | None = Field(default=None, ge=1900, le=2100)
    test_category: TestCategory | None = None
    scope: str | None = Field(default=None, max_length=4000)
    applicable_clause: str | None = Field(default=None, max_length=2000)
    source_document: str | None = Field(default=None, max_length=2000)
    validation_status: NormativeValidation | None = None
    validation_note: str | None = Field(default=None, max_length=4000)
    validated_by: str | None = Field(default=None, max_length=160)
    edition_status: EditionStatus | None = None
    usage_note: str | None = Field(default=None, max_length=4000)
    status: CatalogStatus | None = None

    @field_validator("title", "edition", "validated_by")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _line(value)

    @field_validator(
        "scope", "applicable_clause", "source_document", "validation_note", "usage_note"
    )
    @classmethod
    def _text(cls, value: str | None) -> str | None:
        return _block(value)


class NormativeFileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    reference_id: str
    kind: str
    title: str
    original_filename: str
    size_bytes: int
    sha256: str
    page_count: int | None
    source_url: str | None
    uploaded_by: str
    uploaded_at: datetime


class NormativeReferenceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    organization: str
    code: str
    title: str
    edition: str | None
    year: int | None
    test_category: str | None
    scope: str | None
    applicable_clause: str | None
    source_document: str | None
    validation_status: str
    validation_note: str | None
    validated_by: str | None
    validated_at: datetime | None
    edition_status: str | None = None
    usage_note: str | None = None
    status: str
    row_version: int
    created_at: datetime
    updated_at: datetime
    # PDF vigentes de la norma (sección «Normativas»).
    files: list[NormativeFileRead] = Field(default_factory=list)


# --- Clasificaciones -----------------------------------------------------------


class ClassificationCreate(StrictModel):
    code: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    severity_order: int = Field(default=0, ge=0, le=1000)
    is_condition: bool = True

    @field_validator("code")
    @classmethod
    def _valid_code(cls, value: str) -> str:
        return _code(value)

    @field_validator("name")
    @classmethod
    def _clean(cls, value: str) -> str:
        cleaned = _line(value)
        if not cleaned:
            raise ValueError("Campo obligatorio.")
        return cleaned

    @field_validator("description")
    @classmethod
    def _text(cls, value: str | None) -> str | None:
        return _block(value)


class ClassificationUpdate(StrictModel):
    version: int = Field(ge=1)
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    severity_order: int | None = Field(default=None, ge=0, le=1000)
    is_condition: bool | None = None
    status: CatalogStatus | None = None

    @field_validator("name")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _line(value)

    @field_validator("description")
    @classmethod
    def _text(cls, value: str | None) -> str | None:
        return _block(value)


class ClassificationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name: str
    description: str | None
    severity_order: int
    is_condition: bool
    status: str
    row_version: int


# --- Evaluaciones --------------------------------------------------------------


class EvaluationReferenceInput(StrictModel):
    reference_id: str = Field(min_length=1, max_length=36)
    clause: str | None = Field(default=None, max_length=255)
    note: str | None = Field(default=None, max_length=2000)

    @field_validator("clause")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _line(value)

    @field_validator("note")
    @classmethod
    def _text(cls, value: str | None) -> str | None:
        return _block(value)


class EvaluationCreate(StrictModel):
    source_kind: Literal["engineer", "contractor_report"] = "engineer"
    classification_id: str | None = Field(default=None, max_length=36)
    result: str = Field(min_length=3, max_length=4000)
    findings: str | None = Field(default=None, max_length=8000)
    observations: str | None = Field(default=None, max_length=8000)
    justification: str | None = Field(default=None, max_length=8000)
    recommendations: str | None = Field(default=None, max_length=8000)
    evaluator_name: str = Field(min_length=2, max_length=160)
    evaluator_role: str | None = Field(default=None, max_length=160)
    evaluated_at: datetime | None = None
    reported_by_organization: str | None = Field(default=None, max_length=160)
    source_document_id: str | None = Field(default=None, max_length=36)
    source_locator: str | None = Field(default=None, max_length=255)
    references: list[EvaluationReferenceInput] = Field(default_factory=list, max_length=30)

    @field_validator(
        "evaluator_name", "evaluator_role", "reported_by_organization", "source_locator"
    )
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return _line(value)

    @field_validator("result", "findings", "observations", "justification", "recommendations")
    @classmethod
    def _text(cls, value: str | None) -> str | None:
        return _block(value)

    @field_validator("evaluated_at")
    @classmethod
    def _tz(cls, value: datetime | None) -> datetime | None:
        return _aware(value)

    @model_validator(mode="after")
    def _shape(self) -> EvaluationCreate:
        if not self.result or len(self.result) < 3:
            raise ValueError("Escriba el resultado de la evaluación.")
        if not self.evaluator_name:
            raise ValueError("Indique quién registra la evaluación.")
        if self.source_kind == EvaluationSource.CONTRACTOR_REPORT.value:
            if not self.source_document_id:
                raise ValueError("Cite el informe del que se transcribe la condición.")
            if not self.reported_by_organization:
                raise ValueError("Indique la empresa que emitió el informe.")
        ids = [item.reference_id for item in self.references]
        if len(ids) != len(set(ids)):
            raise ValueError("Una referencia normativa solo se cita una vez por evaluación.")
        return self


class EvaluationVoid(StrictModel):
    reason: str = Field(min_length=3, max_length=4000)
    voided_by_name: str = Field(min_length=2, max_length=160)

    @field_validator("reason", "voided_by_name")
    @classmethod
    def _clean(cls, value: str) -> str:
        cleaned = _line(value)
        if not cleaned or len(cleaned) < 2:
            raise ValueError("Campo obligatorio.")
        return cleaned


class EvaluationCorrection(StrictModel):
    """Corrige una evaluación: anula la anterior con motivo y registra la nueva."""

    reason: str = Field(min_length=3, max_length=4000)
    evaluation: EvaluationCreate

    @field_validator("reason")
    @classmethod
    def _clean(cls, value: str) -> str:
        cleaned = _line(value)
        if not cleaned or len(cleaned) < 3:
            raise ValueError("Explique el motivo.")
        return cleaned


class EvaluationReferenceRead(BaseModel):
    reference_id: str
    organization: str
    code: str
    title: str
    edition: str | None
    year: int | None
    validation_status: str
    clause: str | None
    note: str | None


class EvaluationExecutionBrief(BaseModel):
    id: str
    test_type: TestTypeBrief
    executed_at: datetime
    modality: str
    status: ExecutionStatus
    revision_number: int


class EvaluationRead(BaseModel):
    id: str
    execution_id: str
    asset_id: str
    execution: EvaluationExecutionBrief
    source_kind: str
    classification: ClassificationRead | None
    result: str
    findings: str | None
    observations: str | None
    justification: str | None
    recommendations: str | None
    evaluator_name: str
    evaluator_role: str | None
    evaluated_at: datetime
    reported_by_organization: str | None
    source_document: SourceDocumentRead | None
    source_locator: str | None
    references: list[EvaluationReferenceRead]
    status: str
    void_reason: str | None
    voided_by_name: str | None
    voided_at: datetime | None
    replaces_id: str | None
    replaced_by_id: str | None
    created_by: str
    created_at: datetime


class EvaluationListResponse(BaseModel):
    items: list[EvaluationRead]
    total: int
    page: int
    page_size: int


# --- Historial cronológico -----------------------------------------------------


class TimelineEvent(BaseModel):
    """Un hecho del historial técnico del motor, con enlace a su prueba."""

    id: str
    occurred_at: datetime
    kind: str
    execution_id: str
    evaluation_id: str | None = None
    test_type: TestTypeBrief
    modality: str
    execution_status: str
    revision_number: int
    actor_name: str | None
    summary: str | None
    classification: ClassificationRead | None = None
    source_kind: str | None = None
    details: dict[str, Any] | None = None


class TimelineResponse(BaseModel):
    items: list[TimelineEvent]
    total: int
    page: int
    page_size: int


# --- Señal de condición por tipo de prueba ------------------------------------------


class UnitTestCondition(BaseModel):
    """Clasificación vigente de un motor para un tipo de prueba (vibraciones, termografía)."""

    asset_id: str
    category: TestCategory
    classification: ClassificationRead
    executed_at: datetime
    source_kind: EvaluationSource
    evaluation_id: str
    execution_id: str


class UnitTestConditionList(BaseModel):
    items: list[UnitTestCondition]
