"""Enumeraciones persistidas del módulo de activos."""

from __future__ import annotations

from enum import StrEnum


class AssetStatus(StrEnum):
    IN_SERVICE = "in_service"
    OUT_OF_SERVICE = "out_of_service"
    MAINTENANCE = "maintenance"
    RESERVE = "reserve"
    RETIRED = "retired"


class VerificationStatus(StrEnum):
    PENDING = "pending"
    PARTIAL = "partial"
    VERIFIED = "verified"
    REJECTED = "rejected"


class AliasStatus(StrEnum):
    PENDING = "pending"
    VERIFIED = "verified"
    REJECTED = "rejected"


class ImportBatchStatus(StrEnum):
    PREVIEW_READY = "preview_ready"
    CONFIRMED = "confirmed"
    CANCELLED = "cancelled"
    FAILED = "failed"


class ImportRowStatus(StrEnum):
    VALID = "valid"
    INVALID = "invalid"
    DUPLICATE = "duplicate"
    EXCLUDED = "excluded"
    IMPORTED = "imported"


ASSET_STATUS_VALUES = tuple(status.value for status in AssetStatus)
VERIFICATION_STATUS_VALUES = tuple(status.value for status in VerificationStatus)
ALIAS_STATUS_VALUES = tuple(status.value for status in AliasStatus)


class AttributeCategory(StrEnum):
    MANUFACTURER = "manufacturer"
    ELECTRICAL = "electrical"
    MECHANICAL = "mechanical"
    OTHER = "other"


class AttributeDataType(StrEnum):
    DECIMAL = "decimal"
    INTEGER = "integer"
    TEXT = "text"
    ENUM = "enum"
    BOOLEAN = "boolean"
    DATE = "date"


class AttributeSourceType(StrEnum):
    NAMEPLATE = "nameplate"
    DATASHEET = "datasheet"
    MANUAL = "manual"
    DRAWING = "drawing"
    REPORT = "report"
    FIELD_INSPECTION = "field_inspection"
    OTHER = "other"


class AttributeVerificationStatus(StrEnum):
    PENDING = "pending"
    VERIFIED = "verified"
    REJECTED = "rejected"


ATTRIBUTE_CATEGORY_VALUES = tuple(item.value for item in AttributeCategory)
ATTRIBUTE_DATA_TYPE_VALUES = tuple(item.value for item in AttributeDataType)
ATTRIBUTE_SOURCE_VALUES = tuple(item.value for item in AttributeSourceType)
ATTRIBUTE_VERIFICATION_VALUES = tuple(item.value for item in AttributeVerificationStatus)


class DocumentCategory(StrEnum):
    NAMEPLATE = "nameplate"
    DATASHEET = "datasheet"
    MANUAL = "manual"
    DIMENSIONAL_DRAWING = "dimensional_drawing"
    ELECTRICAL_DRAWING = "electrical_drawing"
    SCHEMATIC = "schematic"
    PHOTO = "photo"
    TECHNICAL_REPORT = "technical_report"
    # Categorías de evidencia de pruebas (Fase 3, Hito 3B).
    TEST_REPORT = "test_report"
    TEST_DATA = "test_data"
    THERMOGRAM = "thermogram"
    CHART = "chart"
    OTHER = "other"


class DocumentStatus(StrEnum):
    ACTIVE = "active"
    ARCHIVED = "archived"


DOCUMENT_CATEGORY_VALUES = tuple(item.value for item in DocumentCategory)
DOCUMENT_STATUS_VALUES = tuple(item.value for item in DocumentStatus)


# --- PRUEBA_MOTOR (Fase 3) ---------------------------------------------------


class TestCategory(StrEnum):
    ELECTRICAL = "electrical"
    VIBRATION = "vibration"
    THERMOGRAPHY = "thermography"
    OTHER = "other"


class TestModality(StrEnum):
    ONLINE = "online"
    OFFLINE = "offline"
    NOT_APPLICABLE = "not_applicable"


class CatalogStatus(StrEnum):
    ACTIVE = "active"
    INACTIVE = "inactive"


class CatalogValidation(StrEnum):
    """Validación técnica de una entrada del catálogo por la planta."""

    PENDING = "pending"
    VALIDATED = "validated"


class ParameterDataType(StrEnum):
    DECIMAL = "decimal"
    INTEGER = "integer"
    TEXT = "text"
    ENUM = "enum"
    BOOLEAN = "boolean"
    DATE = "date"


class ValueKind(StrEnum):
    MEASURED = "measured"
    CALCULATED = "calculated"


class ExecutionStatus(StrEnum):
    DRAFT = "draft"
    PENDING_REVIEW = "pending_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    SUPERSEDED = "superseded"


class MeasurementOrigin(StrEnum):
    MANUAL_ENTRY = "manual_entry"
    TRANSCRIBED_REPORT = "transcribed_report"
    EXTRACTED_METADATA = "extracted_metadata"
    EXTRACTED_PARSER = "extracted_parser"
    CALCULATED = "calculated"


class MeasurementStatus(StrEnum):
    ACTIVE = "active"
    VOIDED = "voided"


class MeasurementDirection(StrEnum):
    HORIZONTAL = "horizontal"
    VERTICAL = "vertical"
    AXIAL = "axial"


class EvidenceRole(StrEnum):
    REPORT = "report"
    DATA = "data"
    PHOTO = "photo"
    THERMOGRAM = "thermogram"
    CHART = "chart"
    OTHER = "other"


TEST_CATEGORY_VALUES = tuple(item.value for item in TestCategory)
TEST_MODALITY_VALUES = tuple(item.value for item in TestModality)
CATALOG_STATUS_VALUES = tuple(item.value for item in CatalogStatus)
CATALOG_VALIDATION_VALUES = tuple(item.value for item in CatalogValidation)
PARAMETER_DATA_TYPE_VALUES = tuple(item.value for item in ParameterDataType)
VALUE_KIND_VALUES = tuple(item.value for item in ValueKind)
EXECUTION_STATUS_VALUES = tuple(item.value for item in ExecutionStatus)
MEASUREMENT_ORIGIN_VALUES = tuple(item.value for item in MeasurementOrigin)
MEASUREMENT_STATUS_VALUES = tuple(item.value for item in MeasurementStatus)
MEASUREMENT_DIRECTION_VALUES = tuple(item.value for item in MeasurementDirection)
EVIDENCE_ROLE_VALUES = tuple(item.value for item in EvidenceRole)
THERMAL_STATUS_VALUES = (
    "common_image",
    "radiometric_detected_not_decoded",
    "radiometric_decoded",
    "unknown_format",
)
EXTRACTION_ITEM_STATUS_VALUES = ("pending", "accepted", "rejected")


# --- Evaluaciones técnicas y referencias normativas (Hito 3D) -----------------


class EvaluationSource(StrEnum):
    """Quién emite la evaluación. Los tres orígenes nunca se mezclan (ADR-023)."""

    ENGINEER = "engineer"
    CONTRACTOR_REPORT = "contractor_report"
    RULE = "rule"


class NormativeValidation(StrEnum):
    """Estado de validación técnica de una referencia (docs/NORMAS_TECNICAS.md §E)."""

    PENDING = "referencia_pendiente"
    VERIFIED = "verificada"
    APPROVED = "aprobada_para_uso"
    SUSPENDED = "suspendida"
    OBSOLETE = "obsoleta"


class EditionStatus(StrEnum):
    """Estado de la edición en el catálogo del organismo (sección «Normativas»)."""

    CURRENT = "vigente"
    SUPERSEDED = "reemplazada"
    WITHDRAWN = "retirada"
    UNVERIFIED = "por_verificar"


class NormativeFileKind(StrEnum):
    """Qué es el PDF adjunto a una norma."""

    # Extracto gratuito que publica el organismo o un distribuidor autorizado.
    PREVIEW = "vista_previa"
    # Copia completa adquirida por la organización (con licencia).
    FULL = "norma_completa"
    OTHER = "otro"


EVALUATION_SOURCE_VALUES = tuple(item.value for item in EvaluationSource)
NORMATIVE_VALIDATION_VALUES = tuple(item.value for item in NormativeValidation)
EDITION_STATUS_VALUES = tuple(item.value for item in EditionStatus)
NORMATIVE_FILE_KIND_VALUES = tuple(item.value for item in NormativeFileKind)
