"""PRUEBA_MOTOR, Hito 3A: núcleo de pruebas.

Revision ID: 0004_test_core
Revises: 0003_normalize_keys
Create Date: 2026-11-08

Crea el catálogo de tipos de prueba y parámetros, las ejecuciones, las
mediciones, las entradas de valores calculados y el historial de cambios de
mediciones. No modifica tablas existentes ni crea datos.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004_test_core"
down_revision: str | None = "0003_normalize_keys"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Copias congeladas de las enumeraciones: la migración no depende del código.
CATEGORIES = ("electrical", "vibration", "thermography", "other")
MODALITIES = ("online", "offline", "not_applicable")
CATALOG_STATUS = ("active", "inactive")
CATALOG_VALIDATION = ("pending", "validated")
DATA_TYPES = ("decimal", "integer", "text", "enum", "boolean", "date")
VALUE_KINDS = ("measured", "calculated")
EXECUTION_STATUS = ("draft", "pending_review", "approved", "rejected", "superseded")
ORIGINS = (
    "manual_entry",
    "transcribed_report",
    "extracted_metadata",
    "extracted_parser",
    "calculated",
)
MEASUREMENT_STATUS = ("active", "voided")
DIRECTIONS = ("horizontal", "vertical", "axial")


def _in(column: str, values: tuple[str, ...], *, nullable: bool = False) -> str:
    listed = ", ".join(f"'{value}'" for value in values)
    if nullable:
        return f"{column} IS NULL OR {column} IN ({listed})"
    return f"{column} IN ({listed})"


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "test_types",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("code", sa.String(40), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("category", sa.String(20), nullable=False),
        sa.Column("modality", sa.String(20), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("validation_status", sa.String(20), nullable=False),
        sa.Column("config_version", sa.Integer(), nullable=False),
        sa.Column("row_version", sa.Integer(), nullable=False),
        sa.Column("created_by", sa.String(120), nullable=False),
        *_timestamps(),
        sa.UniqueConstraint("code", name=op.f("uq_test_types_code")),
        sa.CheckConstraint(_in("category", CATEGORIES), name=op.f("ck_test_types_category")),
        sa.CheckConstraint(_in("modality", MODALITIES), name=op.f("ck_test_types_modality")),
        sa.CheckConstraint(_in("status", CATALOG_STATUS), name=op.f("ck_test_types_status")),
        sa.CheckConstraint(
            _in("validation_status", CATALOG_VALIDATION),
            name=op.f("ck_test_types_validation_status"),
        ),
        sa.CheckConstraint(
            "config_version > 0", name=op.f("ck_test_types_config_version_positive")
        ),
    )
    op.create_index(
        "ix_test_types_category_modality", "test_types", ["category", "modality"]
    )

    op.create_table(
        "test_parameter_definitions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "test_type_id",
            sa.String(36),
            sa.ForeignKey(
                "test_types.id",
                ondelete="RESTRICT",
                name=op.f("fk_test_parameter_definitions_test_type_id_test_types"),
            ),
            nullable=False,
        ),
        sa.Column("code", sa.String(60), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("data_type", sa.String(20), nullable=False),
        sa.Column("quantity", sa.String(40), nullable=True),
        sa.Column("default_unit", sa.String(20), nullable=True),
        sa.Column("enum_options", sa.JSON(), nullable=True),
        sa.Column("value_kind", sa.String(20), nullable=False),
        sa.Column("is_required", sa.Boolean(), nullable=False),
        sa.Column("allows_multiple", sa.Boolean(), nullable=False),
        sa.Column("uses_phase", sa.Boolean(), nullable=False),
        sa.Column("uses_point", sa.Boolean(), nullable=False),
        sa.Column("uses_direction", sa.Boolean(), nullable=False),
        sa.Column("uses_elapsed_time", sa.Boolean(), nullable=False),
        sa.Column("informative_min", sa.Numeric(30, 12), nullable=True),
        sa.Column("informative_max", sa.Numeric(30, 12), nullable=True),
        sa.Column("technical_reference", sa.Text(), nullable=True),
        sa.Column("display_order", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        *_timestamps(),
        sa.UniqueConstraint("test_type_id", "code", name="uq_test_parameter_type_code"),
        sa.CheckConstraint(
            _in("data_type", DATA_TYPES), name=op.f("ck_test_parameter_definitions_data_type")
        ),
        sa.CheckConstraint(
            _in("value_kind", VALUE_KINDS), name=op.f("ck_test_parameter_definitions_value_kind")
        ),
        sa.CheckConstraint(
            _in("status", CATALOG_STATUS), name=op.f("ck_test_parameter_definitions_status")
        ),
        sa.CheckConstraint(
            "informative_min IS NULL OR informative_max IS NULL "
            "OR informative_min <= informative_max",
            name=op.f("ck_test_parameter_definitions_informative_range"),
        ),
        sa.CheckConstraint(
            "(data_type IN ('decimal', 'integer')) = (quantity IS NOT NULL)",
            name=op.f("ck_test_parameter_definitions_numeric_has_quantity"),
        ),
    )
    op.create_index(
        op.f("ix_test_parameter_definitions_test_type_id"),
        "test_parameter_definitions",
        ["test_type_id"],
    )

    op.create_table(
        "test_executions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "asset_id",
            sa.String(36),
            sa.ForeignKey(
                "assets.id", ondelete="RESTRICT", name=op.f("fk_test_executions_asset_id_assets")
            ),
            nullable=False,
        ),
        sa.Column(
            "test_type_id",
            sa.String(36),
            sa.ForeignKey(
                "test_types.id",
                ondelete="RESTRICT",
                name=op.f("fk_test_executions_test_type_id_test_types"),
            ),
            nullable=False,
        ),
        sa.Column("test_type_config_version", sa.Integer(), nullable=False),
        sa.Column("executed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("modality", sa.String(20), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("revision_group_id", sa.String(36), nullable=False),
        sa.Column("revision_number", sa.Integer(), nullable=False),
        sa.Column(
            "supersedes_id",
            sa.String(36),
            sa.ForeignKey(
                "test_executions.id",
                ondelete="RESTRICT",
                name=op.f("fk_test_executions_supersedes_id_test_executions"),
            ),
            nullable=True,
        ),
        sa.Column("revision_reason", sa.Text(), nullable=True),
        sa.Column("responsible_name", sa.String(160), nullable=False),
        sa.Column("responsible_role", sa.String(160), nullable=True),
        sa.Column("recorded_by_name", sa.String(160), nullable=True),
        sa.Column("instrument_name", sa.String(160), nullable=True),
        sa.Column("instrument_model", sa.String(160), nullable=True),
        sa.Column("instrument_serial", sa.String(120), nullable=True),
        sa.Column("instrument_calibration_date", sa.Date(), nullable=True),
        sa.Column("procedure", sa.String(255), nullable=True),
        sa.Column("operating_condition", sa.Text(), nullable=True),
        sa.Column("ambient_temperature_value", sa.Numeric(12, 4), nullable=True),
        sa.Column("ambient_temperature_unit", sa.String(10), nullable=True),
        sa.Column("relative_humidity_pct", sa.Numeric(6, 2), nullable=True),
        sa.Column("load_value", sa.Numeric(16, 4), nullable=True),
        sa.Column("load_unit", sa.String(10), nullable=True),
        sa.Column("observations", sa.Text(), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewer_name", sa.String(160), nullable=True),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.Column("self_review", sa.Boolean(), nullable=False),
        sa.Column("created_by", sa.String(120), nullable=False),
        sa.Column("row_version", sa.Integer(), nullable=False),
        *_timestamps(),
        sa.UniqueConstraint("supersedes_id", name="uq_test_executions_supersedes"),
        sa.UniqueConstraint(
            "revision_group_id", "revision_number", name="uq_test_executions_group_revision"
        ),
        sa.CheckConstraint(_in("status", EXECUTION_STATUS), name=op.f("ck_test_executions_status")),
        sa.CheckConstraint(_in("modality", MODALITIES), name=op.f("ck_test_executions_modality")),
        sa.CheckConstraint(
            "revision_number > 0", name=op.f("ck_test_executions_revision_number_positive")
        ),
        sa.CheckConstraint("row_version > 0", name=op.f("ck_test_executions_row_version_positive")),
        sa.CheckConstraint(
            "relative_humidity_pct IS NULL "
            "OR (relative_humidity_pct >= 0 AND relative_humidity_pct <= 100)",
            name=op.f("ck_test_executions_relative_humidity_range"),
        ),
        sa.CheckConstraint(
            "(ambient_temperature_value IS NULL) = (ambient_temperature_unit IS NULL)",
            name=op.f("ck_test_executions_ambient_temperature_pair"),
        ),
        sa.CheckConstraint(
            "(load_value IS NULL) = (load_unit IS NULL)", name=op.f("ck_test_executions_load_pair")
        ),
    )
    op.create_index(
        "ix_test_executions_asset_executed", "test_executions", ["asset_id", "executed_at"]
    )
    op.create_index("ix_test_executions_asset_status", "test_executions", ["asset_id", "status"])
    op.create_index("ix_test_executions_type", "test_executions", ["test_type_id"])
    op.create_index(
        op.f("ix_test_executions_revision_group_id"), "test_executions", ["revision_group_id"]
    )

    op.create_table(
        "test_measurements",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "execution_id",
            sa.String(36),
            sa.ForeignKey(
                "test_executions.id",
                ondelete="RESTRICT",
                name=op.f("fk_test_measurements_execution_id_test_executions"),
            ),
            nullable=False,
        ),
        sa.Column(
            "parameter_definition_id",
            sa.String(36),
            sa.ForeignKey(
                "test_parameter_definitions.id",
                ondelete="RESTRICT",
                name=op.f("fk_test_measurements_parameter_definition_id_test_parameter_definitions"),
            ),
            nullable=False,
        ),
        sa.Column("value_kind", sa.String(20), nullable=False),
        sa.Column("value_numeric", sa.Numeric(30, 12), nullable=True),
        sa.Column("value_text", sa.Text(), nullable=True),
        sa.Column("value_boolean", sa.Boolean(), nullable=True),
        sa.Column("value_date", sa.Date(), nullable=True),
        sa.Column("raw_value", sa.String(120), nullable=False),
        sa.Column("raw_unit", sa.String(30), nullable=True),
        sa.Column("unit", sa.String(20), nullable=True),
        sa.Column("normalized_value", sa.Numeric(30, 12), nullable=True),
        sa.Column("normalized_unit", sa.String(20), nullable=True),
        sa.Column("phase", sa.String(60), nullable=True),
        sa.Column("measurement_point", sa.String(120), nullable=True),
        sa.Column("direction", sa.String(20), nullable=True),
        sa.Column("elapsed_seconds", sa.Numeric(14, 3), nullable=True),
        sa.Column("measured_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("origin", sa.String(30), nullable=False),
        sa.Column("source_reference", sa.String(255), nullable=True),
        sa.Column("source_locator", sa.String(255), nullable=True),
        sa.Column("formula", sa.Text(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("out_of_informative_range", sa.Boolean(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("void_reason", sa.Text(), nullable=True),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("row_version", sa.Integer(), nullable=False),
        sa.Column("created_by", sa.String(120), nullable=False),
        *_timestamps(),
        sa.CheckConstraint(
            _in("value_kind", VALUE_KINDS), name=op.f("ck_test_measurements_value_kind")
        ),
        sa.CheckConstraint(_in("origin", ORIGINS), name=op.f("ck_test_measurements_origin")),
        sa.CheckConstraint(
            _in("status", MEASUREMENT_STATUS), name=op.f("ck_test_measurements_status")
        ),
        sa.CheckConstraint(
            _in("direction", DIRECTIONS, nullable=True), name=op.f("ck_test_measurements_direction")
        ),
        sa.CheckConstraint(
            "elapsed_seconds IS NULL OR elapsed_seconds >= 0",
            name=op.f("ck_test_measurements_elapsed_non_negative"),
        ),
        sa.CheckConstraint(
            "origin <> 'calculated' OR (value_kind = 'calculated' AND formula IS NOT NULL)",
            name=op.f("ck_test_measurements_calculated_origin"),
        ),
        sa.CheckConstraint(
            "row_version > 0", name=op.f("ck_test_measurements_row_version_positive")
        ),
    )
    op.create_index("ix_test_measurements_execution", "test_measurements", ["execution_id"])
    op.create_index(
        "ix_test_measurements_parameter", "test_measurements", ["parameter_definition_id"]
    )

    op.create_table(
        "test_measurement_inputs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "calculated_measurement_id",
            sa.String(36),
            sa.ForeignKey(
                "test_measurements.id",
                ondelete="RESTRICT",
                name=op.f("fk_test_measurement_inputs_calculated_measurement_id_test_measurements"),
            ),
            nullable=False,
        ),
        sa.Column(
            "input_measurement_id",
            sa.String(36),
            sa.ForeignKey(
                "test_measurements.id",
                ondelete="RESTRICT",
                name=op.f("fk_test_measurement_inputs_input_measurement_id_test_measurements"),
            ),
            nullable=False,
        ),
        sa.Column("role", sa.String(40), nullable=False),
        sa.UniqueConstraint(
            "calculated_measurement_id", "role", name="uq_test_measurement_input_role"
        ),
        sa.CheckConstraint(
            "calculated_measurement_id <> input_measurement_id",
            name=op.f("ck_test_measurement_inputs_different_measurements"),
        ),
    )
    op.create_index(
        op.f("ix_test_measurement_inputs_calculated_measurement_id"),
        "test_measurement_inputs",
        ["calculated_measurement_id"],
    )
    op.create_index(
        op.f("ix_test_measurement_inputs_input_measurement_id"),
        "test_measurement_inputs",
        ["input_measurement_id"],
    )

    op.create_table(
        "test_measurement_history",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "measurement_id",
            sa.String(36),
            sa.ForeignKey(
                "test_measurements.id",
                ondelete="RESTRICT",
                name=op.f("fk_test_measurement_history_measurement_id_test_measurements"),
            ),
            nullable=False,
        ),
        sa.Column(
            "execution_id",
            sa.String(36),
            sa.ForeignKey(
                "test_executions.id",
                ondelete="RESTRICT",
                name=op.f("fk_test_measurement_history_execution_id_test_executions"),
            ),
            nullable=False,
        ),
        sa.Column("action", sa.String(20), nullable=False),
        sa.Column("previous_values", sa.JSON(), nullable=True),
        sa.Column("new_values", sa.JSON(), nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("responsible_name", sa.String(160), nullable=True),
        sa.Column("actor", sa.String(120), nullable=False),
        sa.Column("changed_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        op.f("ix_test_measurement_history_measurement_id"),
        "test_measurement_history",
        ["measurement_id"],
    )
    op.create_index(
        "ix_test_measurement_history_execution", "test_measurement_history", ["execution_id"]
    )


def downgrade() -> None:
    op.drop_table("test_measurement_history")
    op.drop_table("test_measurement_inputs")
    op.drop_table("test_measurements")
    op.drop_table("test_executions")
    op.drop_table("test_parameter_definitions")
    op.drop_table("test_types")
