"""Modelos registrados para SQLAlchemy y Alembic."""

from app.models.asset import Asset, AssetAlias, AssetReplacement
from app.models.attribute import AssetAttributeHistory, AssetAttributeValue, AttributeDefinition
from app.models.audit_event import AuditEvent
from app.models.document import Document, DocumentVersion
from app.models.electrical_report import (
    ElectricalReport,
    ElectricalReportEdit,
    ElectricalReportMotor,
)
from app.models.evaluation import (
    EvaluationClassification,
    NormativeFile,
    NormativeReference,
    TestEvaluation,
    TestEvaluationReference,
)
from app.models.import_batch import ImportBatch, ImportRow
from app.models.test import (
    TestEvidence,
    TestExecution,
    TestMeasurement,
    TestMeasurementHistory,
    TestMeasurementInput,
    TestParameterDefinition,
    TestSeries,
    TestSeriesPoint,
    TestType,
    ThermalExtractionItem,
    ThermalImageAnalysis,
    ThermalImagePoint,
)
from app.models.transformer import (
    Transformer,
    TransformerComment,
    TransformerImport,
    TransformerSample,
    TransformerValue,
)
from app.models.unit import Unit
from app.models.vibration_report import VibrationReport, VibrationReportMachine

__all__ = [
    "Asset",
    "AssetAlias",
    "AssetAttributeHistory",
    "AssetAttributeValue",
    "AssetReplacement",
    "AttributeDefinition",
    "AuditEvent",
    "Document",
    "DocumentVersion",
    "ElectricalReport",
    "ElectricalReportEdit",
    "ElectricalReportMotor",
    "EvaluationClassification",
    "ImportBatch",
    "ImportRow",
    "NormativeFile",
    "NormativeReference",
    "TestEvaluation",
    "TestEvaluationReference",
    "TestEvidence",
    "TestExecution",
    "TestMeasurement",
    "TestMeasurementHistory",
    "TestMeasurementInput",
    "TestParameterDefinition",
    "TestSeries",
    "TestSeriesPoint",
    "TestType",
    "ThermalExtractionItem",
    "ThermalImageAnalysis",
    "ThermalImagePoint",
    "Transformer",
    "TransformerComment",
    "TransformerImport",
    "TransformerSample",
    "TransformerValue",
    "Unit",
    "VibrationReport",
    "VibrationReportMachine",
]
