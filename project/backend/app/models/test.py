"""PRUEBA_MOTOR: catálogo de pruebas, ejecuciones y mediciones (ADR-014).

Un núcleo común sirve para todas las técnicas. Los tipos de prueba y sus
parámetros son datos de configuración: una técnica nueva no requiere tablas
ni código nuevos.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.database.types import UTCDateTime
from app.models.enums import (
    CATALOG_STATUS_VALUES,
    CATALOG_VALIDATION_VALUES,
    EVIDENCE_ROLE_VALUES,
    EXECUTION_STATUS_VALUES,
    EXTRACTION_ITEM_STATUS_VALUES,
    MEASUREMENT_DIRECTION_VALUES,
    MEASUREMENT_ORIGIN_VALUES,
    MEASUREMENT_STATUS_VALUES,
    PARAMETER_DATA_TYPE_VALUES,
    TEST_CATEGORY_VALUES,
    TEST_MODALITY_VALUES,
    THERMAL_STATUS_VALUES,
    VALUE_KIND_VALUES,
)


def utc_now() -> datetime:
    return datetime.now(UTC)


def new_uuid() -> str:
    return str(uuid.uuid4())


def _in(column: str, values: tuple[str, ...], *, nullable: bool = False) -> str:
    listed = ", ".join(f"'{value}'" for value in values)
    if nullable:
        return f"{column} IS NULL OR {column} IN ({listed})"
    return f"{column} IN ({listed})"


class TestType(Base):
    __test__ = False  # evita que pytest lo confunda con una clase de prueba
    __tablename__ = "test_types"
    __table_args__ = (
        CheckConstraint(_in("category", TEST_CATEGORY_VALUES), name="category"),
        CheckConstraint(_in("modality", TEST_MODALITY_VALUES), name="modality"),
        CheckConstraint(_in("status", CATALOG_STATUS_VALUES), name="status"),
        CheckConstraint(
            _in("validation_status", CATALOG_VALIDATION_VALUES), name="validation_status"
        ),
        CheckConstraint("config_version > 0", name="config_version_positive"),
        Index("ix_test_types_category_modality", "category", "modality"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(20), nullable=False)
    modality: Mapped[str] = mapped_column(String(20), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    validation_status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    config_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    row_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utc_now, onupdate=utc_now
    )

    parameters = relationship(
        "TestParameterDefinition",
        back_populates="test_type",
        cascade="save-update, merge",
        order_by=lambda: [TestParameterDefinition.display_order, TestParameterDefinition.code],
        lazy="selectin",
    )


class TestParameterDefinition(Base):
    __test__ = False  # evita que pytest lo confunda con una clase de prueba
    __tablename__ = "test_parameter_definitions"
    __table_args__ = (
        UniqueConstraint("test_type_id", "code", name="uq_test_parameter_type_code"),
        CheckConstraint(_in("data_type", PARAMETER_DATA_TYPE_VALUES), name="data_type"),
        CheckConstraint(_in("value_kind", VALUE_KIND_VALUES), name="value_kind"),
        CheckConstraint(_in("status", CATALOG_STATUS_VALUES), name="status"),
        CheckConstraint(
            "informative_min IS NULL OR informative_max IS NULL "
            "OR informative_min <= informative_max",
            name="informative_range",
        ),
        CheckConstraint(
            "(data_type IN ('decimal', 'integer')) = (quantity IS NOT NULL)",
            name="numeric_has_quantity",
        ),
        CheckConstraint(
            "series_x_quantity IS NULL OR data_type = 'decimal'",
            name="series_is_decimal",
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    test_type_id: Mapped[str] = mapped_column(
        ForeignKey("test_types.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    code: Mapped[str] = mapped_column(String(60), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    data_type: Mapped[str] = mapped_column(String(20), nullable=False)
    quantity: Mapped[str | None] = mapped_column(String(40), nullable=True)
    default_unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    enum_options: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    value_kind: Mapped[str] = mapped_column(String(20), nullable=False, default="measured")
    is_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    allows_multiple: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    uses_phase: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    uses_point: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    uses_direction: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    uses_elapsed_time: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # Parámetro de serie (Hito 3B): se registra como tabla de puntos x-y, p. ej.
    # step voltage (tensión → resistencia) o tip-up (tensión → tan δ).
    series_x_quantity: Mapped[str | None] = mapped_column(String(40), nullable=True)
    series_x_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    series_x_default_unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # Rango informativo: solo advierte de posibles errores de captura.
    # Nunca es un criterio de aceptación (ADR-014).
    informative_min: Mapped[Decimal | None] = mapped_column(Numeric(30, 12), nullable=True)
    informative_max: Mapped[Decimal | None] = mapped_column(Numeric(30, 12), nullable=True)
    technical_reference: Mapped[str | None] = mapped_column(Text, nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utc_now, onupdate=utc_now
    )

    test_type = relationship("TestType", back_populates="parameters")


class TestExecution(Base):
    __test__ = False  # evita que pytest lo confunda con una clase de prueba
    __tablename__ = "test_executions"
    __table_args__ = (
        CheckConstraint(_in("status", EXECUTION_STATUS_VALUES), name="status"),
        CheckConstraint(_in("modality", TEST_MODALITY_VALUES), name="modality"),
        CheckConstraint("revision_number > 0", name="revision_number_positive"),
        CheckConstraint("row_version > 0", name="row_version_positive"),
        CheckConstraint(
            "relative_humidity_pct IS NULL "
            "OR (relative_humidity_pct >= 0 AND relative_humidity_pct <= 100)",
            name="relative_humidity_range",
        ),
        CheckConstraint(
            "(ambient_temperature_value IS NULL) = (ambient_temperature_unit IS NULL)",
            name="ambient_temperature_pair",
        ),
        CheckConstraint("(load_value IS NULL) = (load_unit IS NULL)", name="load_pair"),
        UniqueConstraint("supersedes_id", name="uq_test_executions_supersedes"),
        UniqueConstraint(
            "revision_group_id", "revision_number", name="uq_test_executions_group_revision"
        ),
        Index("ix_test_executions_asset_executed", "asset_id", "executed_at"),
        Index("ix_test_executions_asset_status", "asset_id", "status"),
        Index("ix_test_executions_type", "test_type_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    # El motor se fija al crear la ejecución y nunca cambia (no se transfieren pruebas).
    asset_id: Mapped[str] = mapped_column(
        ForeignKey("assets.id", ondelete="RESTRICT"), nullable=False
    )
    test_type_id: Mapped[str] = mapped_column(
        ForeignKey("test_types.id", ondelete="RESTRICT"), nullable=False
    )
    test_type_config_version: Mapped[int] = mapped_column(Integer, nullable=False)
    executed_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    modality: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")

    revision_group_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    supersedes_id: Mapped[str | None] = mapped_column(
        ForeignKey("test_executions.id", ondelete="RESTRICT"), nullable=True
    )
    revision_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    responsible_name: Mapped[str] = mapped_column(String(160), nullable=False)
    responsible_role: Mapped[str | None] = mapped_column(String(160), nullable=True)
    recorded_by_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    instrument_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    instrument_model: Mapped[str | None] = mapped_column(String(160), nullable=True)
    instrument_serial: Mapped[str | None] = mapped_column(String(120), nullable=True)
    instrument_calibration_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    procedure: Mapped[str | None] = mapped_column(String(255), nullable=True)
    operating_condition: Mapped[str | None] = mapped_column(Text, nullable=True)
    ambient_temperature_value: Mapped[Decimal | None] = mapped_column(Numeric(12, 4), nullable=True)
    ambient_temperature_unit: Mapped[str | None] = mapped_column(String(10), nullable=True)
    relative_humidity_pct: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    load_value: Mapped[Decimal | None] = mapped_column(Numeric(16, 4), nullable=True)
    load_unit: Mapped[str | None] = mapped_column(String(10), nullable=True)
    observations: Mapped[str | None] = mapped_column(Text, nullable=True)

    submitted_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    reviewer_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Sin roles todavía: se marca cuando el revisor coincide con el autor.
    self_review: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    row_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utc_now, onupdate=utc_now
    )

    asset = relationship("Asset", lazy="joined")
    test_type = relationship("TestType", lazy="joined")
    measurements = relationship(
        "TestMeasurement",
        back_populates="execution",
        cascade="save-update, merge",
        order_by=lambda: [TestMeasurement.sequence, TestMeasurement.created_at],
        lazy="selectin",
    )
    evidence = relationship(
        "TestEvidence",
        back_populates="execution",
        cascade="save-update, merge",
        order_by=lambda: [TestEvidence.created_at, TestEvidence.id],
        lazy="selectin",
    )
    series = relationship(
        "TestSeries",
        back_populates="execution",
        cascade="save-update, merge",
        order_by=lambda: [TestSeries.sequence, TestSeries.created_at],
        lazy="selectin",
    )


class TestMeasurement(Base):
    __test__ = False  # evita que pytest lo confunda con una clase de prueba
    __tablename__ = "test_measurements"
    __table_args__ = (
        CheckConstraint(_in("value_kind", VALUE_KIND_VALUES), name="value_kind"),
        CheckConstraint(_in("origin", MEASUREMENT_ORIGIN_VALUES), name="origin"),
        CheckConstraint(_in("status", MEASUREMENT_STATUS_VALUES), name="status"),
        CheckConstraint(
            _in("direction", MEASUREMENT_DIRECTION_VALUES, nullable=True), name="direction"
        ),
        CheckConstraint(
            "elapsed_seconds IS NULL OR elapsed_seconds >= 0", name="elapsed_non_negative"
        ),
        # Un cálculo del sistema siempre declara su fórmula. Un valor calculado
        # transcrito de un informe (p. ej. el PI impreso) conserva su origen.
        CheckConstraint(
            "origin <> 'calculated' OR (value_kind = 'calculated' AND formula IS NOT NULL)",
            name="calculated_origin",
        ),
        CheckConstraint("row_version > 0", name="row_version_positive"),
        Index("ix_test_measurements_execution", "execution_id"),
        Index("ix_test_measurements_parameter", "parameter_definition_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    execution_id: Mapped[str] = mapped_column(
        ForeignKey("test_executions.id", ondelete="RESTRICT"), nullable=False
    )
    parameter_definition_id: Mapped[str] = mapped_column(
        ForeignKey("test_parameter_definitions.id", ondelete="RESTRICT"), nullable=False
    )
    value_kind: Mapped[str] = mapped_column(String(20), nullable=False, default="measured")
    # Valor tipado: solo una columna se llena según el tipo del parámetro.
    value_numeric: Mapped[Decimal | None] = mapped_column(Numeric(30, 12), nullable=True)
    value_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    value_boolean: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    value_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # Texto y unidad tal como aparecen en la fuente; nunca se reescriben.
    raw_value: Mapped[str] = mapped_column(String(120), nullable=False)
    raw_unit: Mapped[str | None] = mapped_column(String(30), nullable=True)
    unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    normalized_value: Mapped[Decimal | None] = mapped_column(Numeric(30, 12), nullable=True)
    normalized_unit: Mapped[str | None] = mapped_column(String(20), nullable=True)

    phase: Mapped[str | None] = mapped_column(String(60), nullable=True)
    measurement_point: Mapped[str | None] = mapped_column(String(120), nullable=True)
    direction: Mapped[str | None] = mapped_column(String(20), nullable=True)
    elapsed_seconds: Mapped[Decimal | None] = mapped_column(Numeric(14, 3), nullable=True)
    measured_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    origin: Mapped[str] = mapped_column(String(30), nullable=False, default="manual_entry")
    source_reference: Mapped[str | None] = mapped_column(String(255), nullable=True)
    source_locator: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Versión exacta del documento original del que se tomó el dato (Hito 3B).
    source_document_version_id: Mapped[str | None] = mapped_column(
        ForeignKey("document_versions.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    formula: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    out_of_informative_range: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    void_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    row_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utc_now, onupdate=utc_now
    )

    execution = relationship("TestExecution", back_populates="measurements")
    parameter = relationship("TestParameterDefinition", lazy="joined")
    source_document_version = relationship("DocumentVersion", lazy="joined")
    inputs = relationship(
        "TestMeasurementInput",
        foreign_keys="TestMeasurementInput.calculated_measurement_id",
        cascade="save-update, merge",
        lazy="selectin",
    )


class TestMeasurementInput(Base):
    """Mediciones originales usadas por un valor calculado (p. ej. PI)."""

    __test__ = False  # evita que pytest lo confunda con una clase de prueba

    __tablename__ = "test_measurement_inputs"
    __table_args__ = (
        UniqueConstraint(
            "calculated_measurement_id", "role", name="uq_test_measurement_input_role"
        ),
        CheckConstraint(
            "calculated_measurement_id <> input_measurement_id", name="different_measurements"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    calculated_measurement_id: Mapped[str] = mapped_column(
        ForeignKey("test_measurements.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    input_measurement_id: Mapped[str] = mapped_column(
        ForeignKey("test_measurements.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    role: Mapped[str] = mapped_column(String(40), nullable=False)


class TestMeasurementHistory(Base):
    """Cada alta, corrección o anulación de una medición, con su motivo."""

    __test__ = False  # evita que pytest lo confunda con una clase de prueba

    __tablename__ = "test_measurement_history"
    __table_args__ = (Index("ix_test_measurement_history_execution", "execution_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    measurement_id: Mapped[str] = mapped_column(
        ForeignKey("test_measurements.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    execution_id: Mapped[str] = mapped_column(
        ForeignKey("test_executions.id", ondelete="RESTRICT"), nullable=False
    )
    action: Mapped[str] = mapped_column(String(20), nullable=False)
    previous_values: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    new_values: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    responsible_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    actor: Mapped[str] = mapped_column(String(120), nullable=False)
    changed_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)


class TestEvidence(Base):
    """Documento original que respalda una prueba (Hito 3B).

    Enlaza una versión concreta de un documento del mismo motor: el archivo no
    se duplica y la evidencia no cambia si después se carga otra versión.
    """

    __test__ = False  # evita que pytest lo confunda con una clase de prueba
    __tablename__ = "test_evidence"
    __table_args__ = (
        CheckConstraint(_in("role", EVIDENCE_ROLE_VALUES), name="role"),
        CheckConstraint(_in("status", MEASUREMENT_STATUS_VALUES), name="status"),
        Index("ix_test_evidence_execution", "execution_id"),
        Index("ix_test_evidence_document", "document_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    execution_id: Mapped[str] = mapped_column(
        ForeignKey("test_executions.id", ondelete="RESTRICT"), nullable=False
    )
    document_id: Mapped[str] = mapped_column(
        ForeignKey("documents.id", ondelete="RESTRICT"), nullable=False
    )
    document_version_id: Mapped[str] = mapped_column(
        ForeignKey("document_versions.id", ondelete="RESTRICT"), nullable=False
    )
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    void_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)

    execution = relationship("TestExecution", back_populates="evidence")
    document = relationship("Document", lazy="joined")
    document_version = relationship("DocumentVersion", lazy="joined")


class TestSeries(Base):
    """Tabla de puntos x-y de una ejecución (step voltage, tip-up, espectros)."""

    __test__ = False  # evita que pytest lo confunda con una clase de prueba
    __tablename__ = "test_series"
    __table_args__ = (
        CheckConstraint(_in("origin", MEASUREMENT_ORIGIN_VALUES), name="origin"),
        CheckConstraint(_in("status", MEASUREMENT_STATUS_VALUES), name="status"),
        CheckConstraint(
            _in("direction", MEASUREMENT_DIRECTION_VALUES, nullable=True), name="direction"
        ),
        CheckConstraint("point_count > 0", name="point_count_positive"),
        Index("ix_test_series_execution", "execution_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    execution_id: Mapped[str] = mapped_column(
        ForeignKey("test_executions.id", ondelete="RESTRICT"), nullable=False
    )
    parameter_definition_id: Mapped[str] = mapped_column(
        ForeignKey("test_parameter_definitions.id", ondelete="RESTRICT"), nullable=False
    )
    label: Mapped[str | None] = mapped_column(String(160), nullable=True)
    phase: Mapped[str | None] = mapped_column(String(60), nullable=True)
    measurement_point: Mapped[str | None] = mapped_column(String(120), nullable=True)
    direction: Mapped[str | None] = mapped_column(String(20), nullable=True)
    x_unit: Mapped[str] = mapped_column(String(20), nullable=False)
    y_unit: Mapped[str] = mapped_column(String(20), nullable=False)
    point_count: Mapped[int] = mapped_column(Integer, nullable=False)
    origin: Mapped[str] = mapped_column(String(30), nullable=False, default="manual_entry")
    source_reference: Mapped[str | None] = mapped_column(String(255), nullable=True)
    source_locator: Mapped[str | None] = mapped_column(String(255), nullable=True)
    source_document_version_id: Mapped[str | None] = mapped_column(
        ForeignKey("document_versions.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    void_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)

    execution = relationship("TestExecution", back_populates="series")
    parameter = relationship("TestParameterDefinition", lazy="joined")
    source_document_version = relationship("DocumentVersion", lazy="joined")
    points = relationship(
        "TestSeriesPoint",
        cascade="save-update, merge",
        order_by=lambda: TestSeriesPoint.position,
        lazy="select",
    )


class TestSeriesPoint(Base):
    __test__ = False  # evita que pytest lo confunda con una clase de prueba
    __tablename__ = "test_series_points"
    __table_args__ = (
        UniqueConstraint("series_id", "position", name="uq_test_series_points_position"),
        CheckConstraint("position > 0", name="position_positive"),
        CheckConstraint(
            "elapsed_seconds IS NULL OR elapsed_seconds >= 0", name="elapsed_non_negative"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    series_id: Mapped[str] = mapped_column(
        ForeignKey("test_series.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    x_value: Mapped[Decimal] = mapped_column(Numeric(30, 12), nullable=False)
    y_value: Mapped[Decimal] = mapped_column(Numeric(30, 12), nullable=False)
    x_raw: Mapped[str] = mapped_column(String(60), nullable=False)
    y_raw: Mapped[str] = mapped_column(String(60), nullable=False)
    elapsed_seconds: Mapped[Decimal | None] = mapped_column(Numeric(14, 3), nullable=True)


class ThermalImageAnalysis(Base):
    """Lectura de metadatos de una imagen citada como evidencia (Hito 3C, ADR-019)."""

    __test__ = False  # evita que pytest lo confunda con una clase de prueba
    __tablename__ = "thermal_image_analyses"
    __table_args__ = (
        CheckConstraint(_in("status", THERMAL_STATUS_VALUES), name="status"),
        UniqueConstraint("evidence_id", name="uq_thermal_image_analyses_evidence"),
        Index("ix_thermal_image_analyses_execution", "execution_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    execution_id: Mapped[str] = mapped_column(
        ForeignKey("test_executions.id", ondelete="RESTRICT"), nullable=False
    )
    evidence_id: Mapped[str] = mapped_column(
        ForeignKey("test_evidence.id", ondelete="RESTRICT"), nullable=False
    )
    document_version_id: Mapped[str] = mapped_column(
        ForeignKey("document_versions.id", ondelete="RESTRICT"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(40), nullable=False)
    image_format: Mapped[str] = mapped_column(String(20), nullable=False)
    manufacturer: Mapped[str | None] = mapped_column(String(120), nullable=True)
    camera_model: Mapped[str | None] = mapped_column(String(160), nullable=True)
    camera_serial: Mapped[str | None] = mapped_column(String(160), nullable=True)
    captured_at_local: Mapped[str | None] = mapped_column(String(25), nullable=True)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    thermal_width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    thermal_height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    decoder: Mapped[str] = mapped_column(String(120), nullable=False)
    notes: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    # Metadatos tal como se leyeron (EXIF, XMP, bloques): registro de procedencia.
    raw_metadata: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    inspected_point: Mapped[str | None] = mapped_column(String(160), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)

    evidence = relationship("TestEvidence", lazy="joined")
    items = relationship(
        "ThermalExtractionItem",
        cascade="save-update, merge",
        order_by=lambda: ThermalExtractionItem.id,
        lazy="selectin",
    )
    points = relationship(
        "ThermalImagePoint",
        cascade="save-update, merge",
        order_by=lambda: ThermalImagePoint.id,
        lazy="selectin",
    )


class ThermalExtractionItem(Base):
    """Borrador de extracción: un valor propuesto que alguien acepta o rechaza."""

    __test__ = False  # evita que pytest lo confunda con una clase de prueba
    __tablename__ = "thermal_extraction_items"
    __table_args__ = (CheckConstraint(_in("status", EXTRACTION_ITEM_STATUS_VALUES), name="status"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    analysis_id: Mapped[str] = mapped_column(
        ForeignKey("thermal_image_analyses.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    field: Mapped[str] = mapped_column(String(40), nullable=False)
    label: Mapped[str] = mapped_column(String(160), nullable=False)
    value: Mapped[str] = mapped_column(String(160), nullable=False)
    unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    target: Mapped[str] = mapped_column(String(60), nullable=False)
    source_locator: Mapped[str] = mapped_column(String(160), nullable=False)
    confidence: Mapped[str] = mapped_column(String(40), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    measurement_id: Mapped[str | None] = mapped_column(
        ForeignKey("test_measurements.id", ondelete="RESTRICT"), nullable=True
    )
    reviewed_by_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    review_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)


class ThermalImagePoint(Base):
    """Marcador T1…Tn sobre la imagen: capa de la vista, el original no cambia."""

    __test__ = False  # evita que pytest lo confunda con una clase de prueba
    __tablename__ = "thermal_image_points"
    __table_args__ = (
        CheckConstraint("x_ratio >= 0 AND x_ratio <= 1", name="x_ratio_range"),
        CheckConstraint("y_ratio >= 0 AND y_ratio <= 1", name="y_ratio_range"),
        CheckConstraint(_in("status", MEASUREMENT_STATUS_VALUES), name="status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    analysis_id: Mapped[str] = mapped_column(
        ForeignKey("thermal_image_analyses.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    label: Mapped[str] = mapped_column(String(20), nullable=False)
    x_ratio: Mapped[Decimal] = mapped_column(Numeric(7, 6), nullable=False)
    y_ratio: Mapped[Decimal] = mapped_column(Numeric(7, 6), nullable=False)
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    void_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
