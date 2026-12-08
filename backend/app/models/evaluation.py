"""PRUEBA_MOTOR, Hito 3D: evaluaciones técnicas y referencias normativas.

Una evaluación es una capa distinta de la prueba: no modifica mediciones ni
estados. Conserva por separado quién la emitió y con qué origen (ADR-023):
- `engineer`: evaluación del ingeniero de GECELCA.
- `contractor_report`: condición que declara el informe de un contratista,
  transcrita con cita del documento.
- `rule`: reservada para la condición calculada por reglas (ADR-022). Ningún
  endpoint la crea todavía.

El sistema no asigna la clasificación: la elige una persona entre las
clasificaciones configuradas.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.database.types import UTCDateTime
from app.models.enums import (
    CATALOG_STATUS_VALUES,
    EDITION_STATUS_VALUES,
    EVALUATION_SOURCE_VALUES,
    MEASUREMENT_STATUS_VALUES,
    NORMATIVE_FILE_KIND_VALUES,
    NORMATIVE_VALIDATION_VALUES,
    TEST_CATEGORY_VALUES,
)
from app.models.test import _in, new_uuid, utc_now


class NormativeReference(Base):
    """Norma o documento técnico de referencia. No contiene límites ni valores."""

    __tablename__ = "normative_references"
    __table_args__ = (
        CheckConstraint(_in("validation_status", NORMATIVE_VALIDATION_VALUES), name="validation"),
        CheckConstraint(_in("status", CATALOG_STATUS_VALUES), name="status"),
        CheckConstraint(
            _in("test_category", TEST_CATEGORY_VALUES, nullable=True), name="test_category"
        ),
        CheckConstraint("year IS NULL OR (year >= 1900 AND year <= 2100)", name="year_range"),
        CheckConstraint("row_version > 0", name="row_version_positive"),
        CheckConstraint(
            _in("edition_status", EDITION_STATUS_VALUES, nullable=True), name="edition_status"
        ),
        UniqueConstraint("reference_key", name="uq_normative_references_reference_key"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    # Clave normalizada de organismo + código + edición: evita duplicados.
    reference_key: Mapped[str] = mapped_column(String(255), nullable=False)
    organization: Mapped[str] = mapped_column(String(80), nullable=False)
    code: Mapped[str] = mapped_column(String(120), nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    edition: Mapped[str | None] = mapped_column(String(80), nullable=True)
    year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Nula cuando la referencia es general y no de una sola técnica.
    test_category: Mapped[str | None] = mapped_column(String(20), nullable=True)
    scope: Mapped[str | None] = mapped_column(Text, nullable=True)
    applicable_clause: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_document: Mapped[str | None] = mapped_column(Text, nullable=True)
    validation_status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="referencia_pendiente"
    )
    validation_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    validated_by: Mapped[str | None] = mapped_column(String(160), nullable=True)
    validated_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    # Sección «Normativas»: estado de la edición en el catálogo del organismo y
    # dónde se usa la norma (por ejemplo, «citada en los informes de GEW»).
    edition_status: Mapped[str | None] = mapped_column(String(20), nullable=True)
    usage_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    row_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utc_now, onupdate=utc_now
    )

    # Solo los PDF vigentes; los quitados siguen en la tabla y en la auditoría.
    files = relationship(
        "NormativeFile",
        primaryjoin="and_(NormativeReference.id == NormativeFile.reference_id, "
        "NormativeFile.status == 'active')",
        order_by="NormativeFile.uploaded_at",
        viewonly=True,
        lazy="selectin",
    )


class NormativeFile(Base):
    """PDF de una norma: vista previa oficial gratuita o copia con licencia.

    El archivo se guarda tal cual, con su SHA-256 y su fuente. Quitarlo de la
    sección no lo borra del almacenamiento (los originales son inmutables).
    """

    __tablename__ = "normative_files"
    __table_args__ = (
        CheckConstraint(_in("kind", NORMATIVE_FILE_KIND_VALUES), name="kind"),
        CheckConstraint("status IN ('active', 'removed')", name="status"),
        CheckConstraint("size_bytes > 0", name="size_positive"),
        UniqueConstraint("storage_key", name="uq_normative_files_storage_key"),
        Index("ix_normative_files_reference_status", "reference_id", "status"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    reference_id: Mapped[str] = mapped_column(
        ForeignKey("normative_references.id", ondelete="RESTRICT"), nullable=False
    )
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    page_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    storage_provider: Mapped[str] = mapped_column(String(30), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(255), nullable=False)
    # Dirección pública de donde se descargó (vistas previas) o nota de origen.
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    uploaded_by: Mapped[str] = mapped_column(String(120), nullable=False)
    uploaded_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
    removed_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    removed_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    reference = relationship("NormativeReference", lazy="joined")


class EvaluationClassification(Base):
    """Clasificación configurable que una persona asigna a una evaluación."""

    __tablename__ = "evaluation_classifications"
    __table_args__ = (
        CheckConstraint(_in("status", CATALOG_STATUS_VALUES), name="status"),
        CheckConstraint("row_version > 0", name="row_version_positive"),
        UniqueConstraint("code", name="uq_evaluation_classifications_code"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Orden de menor a mayor severidad; solo ordena la presentación.
    severity_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # Falso para «no aplica» o «no test»: describen que no hubo evaluación.
    is_condition: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    row_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utc_now, onupdate=utc_now
    )


class TestEvaluation(Base):
    __test__ = False  # evita que pytest lo confunda con una clase de prueba
    __tablename__ = "test_evaluations"
    __table_args__ = (
        CheckConstraint(_in("source_kind", EVALUATION_SOURCE_VALUES), name="source_kind"),
        CheckConstraint(_in("status", MEASUREMENT_STATUS_VALUES), name="status"),
        # La condición de un informe siempre cita el documento y la empresa.
        CheckConstraint(
            "source_kind <> 'contractor_report' "
            "OR (source_document_version_id IS NOT NULL AND reported_by_organization IS NOT NULL)",
            name="contractor_source",
        ),
        CheckConstraint("status <> 'voided' OR void_reason IS NOT NULL", name="void_reason"),
        UniqueConstraint("replaces_id", name="uq_test_evaluations_replaces"),
        Index("ix_test_evaluations_execution", "execution_id"),
        Index("ix_test_evaluations_asset_time", "asset_id", "evaluated_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    execution_id: Mapped[str] = mapped_column(
        ForeignKey("test_executions.id", ondelete="RESTRICT"), nullable=False
    )
    # Copia del motor de la ejecución, para consultar por motor sin uniones.
    asset_id: Mapped[str] = mapped_column(
        ForeignKey("assets.id", ondelete="RESTRICT"), nullable=False
    )
    source_kind: Mapped[str] = mapped_column(String(30), nullable=False, default="engineer")
    classification_id: Mapped[str | None] = mapped_column(
        ForeignKey("evaluation_classifications.id", ondelete="RESTRICT"), nullable=True
    )
    result: Mapped[str] = mapped_column(Text, nullable=False)
    findings: Mapped[str | None] = mapped_column(Text, nullable=True)
    observations: Mapped[str | None] = mapped_column(Text, nullable=True)
    justification: Mapped[str | None] = mapped_column(Text, nullable=True)
    recommendations: Mapped[str | None] = mapped_column(Text, nullable=True)
    evaluator_name: Mapped[str] = mapped_column(String(160), nullable=False)
    evaluator_role: Mapped[str | None] = mapped_column(String(160), nullable=True)
    evaluated_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    reported_by_organization: Mapped[str | None] = mapped_column(String(160), nullable=True)
    source_document_version_id: Mapped[str | None] = mapped_column(
        ForeignKey("document_versions.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    source_locator: Mapped[str | None] = mapped_column(String(255), nullable=True)

    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    void_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    voided_by_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    voided_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    # Evaluación anulada a la que esta corrige.
    replaces_id: Mapped[str | None] = mapped_column(
        ForeignKey("test_evaluations.id", ondelete="RESTRICT"), nullable=True
    )
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)

    execution = relationship("TestExecution", lazy="joined")
    classification = relationship("EvaluationClassification", lazy="joined")
    source_version = relationship("DocumentVersion", lazy="joined")
    references = relationship(
        "TestEvaluationReference",
        back_populates="evaluation",
        cascade="save-update, merge",
        order_by=lambda: [TestEvaluationReference.sequence, TestEvaluationReference.id],
        lazy="selectin",
    )


class TestEvaluationReference(Base):
    """Cita de una referencia normativa en una evaluación, con su cláusula."""

    __test__ = False
    __tablename__ = "test_evaluation_references"
    __table_args__ = (
        UniqueConstraint(
            "evaluation_id", "reference_id", name="uq_test_evaluation_references_pair"
        ),
        Index("ix_test_evaluation_references_reference", "reference_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    evaluation_id: Mapped[str] = mapped_column(
        ForeignKey("test_evaluations.id", ondelete="RESTRICT"), nullable=False
    )
    reference_id: Mapped[str] = mapped_column(
        ForeignKey("normative_references.id", ondelete="RESTRICT"), nullable=False
    )
    # Cláusula o tabla tal como la citó la persona; el sistema no la deduce.
    clause: Mapped[str | None] = mapped_column(String(255), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    evaluation = relationship("TestEvaluation", back_populates="references")
    reference = relationship("NormativeReference", lazy="joined")
