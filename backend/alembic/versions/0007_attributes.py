"""DATA_MOTOR: catálogo de atributos, valores con documento fuente e historial.

Revision ID: 0007_attributes
Revises: 0006_thermal
Create Date: 2026-11-08

Hito 2B (DATA_MOTOR), recuperado de la rama `respaldo/fase3-expediente` a pedido
del usuario el 2026-11-08 para los datos de placa y las tablas técnicas del
módulo de documentación. Solo agrega tablas; no carga valores de motores. El
catálogo se siembra con `seed --attributes`.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007_attributes"
down_revision: str | None = "0006_thermal"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ONE_VALUE_CHECK = (
    "(CASE WHEN value_decimal IS NULL THEN 0 ELSE 1 END"
    " + CASE WHEN value_integer IS NULL THEN 0 ELSE 1 END"
    " + CASE WHEN value_text IS NULL THEN 0 ELSE 1 END"
    " + CASE WHEN value_boolean IS NULL THEN 0 ELSE 1 END"
    " + CASE WHEN value_date IS NULL THEN 0 ELSE 1 END) = 1"
)


def upgrade() -> None:
    op.create_table(
        "attribute_definitions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("key", sa.String(length=80), nullable=False),
        sa.Column("label", sa.String(length=160), nullable=False),
        sa.Column("category", sa.String(length=20), nullable=False),
        sa.Column("data_type", sa.String(length=20), nullable=False),
        sa.Column("unit", sa.String(length=30), nullable=True),
        sa.Column("allowed_values", sa.JSON(), nullable=True),
        sa.Column("min_value", sa.Numeric(precision=18, scale=6), nullable=True),
        sa.Column("max_value", sa.Numeric(precision=18, scale=6), nullable=True),
        sa.Column("equipment_families", sa.JSON(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "category IN ('manufacturer', 'electrical', 'mechanical', 'other')",
            name=op.f("ck_attribute_definitions_category"),
        ),
        sa.CheckConstraint(
            "data_type IN ('decimal', 'integer', 'text', 'enum', 'boolean', 'date')",
            name=op.f("ck_attribute_definitions_data_type"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_attribute_definitions")),
        sa.UniqueConstraint("key", name="uq_attribute_definitions_key"),
    )
    op.create_index(
        "ix_attribute_definitions_category_order",
        "attribute_definitions",
        ["category", "sort_order"],
    )

    op.create_table(
        "asset_attribute_values",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("asset_id", sa.String(length=36), nullable=False),
        sa.Column("definition_id", sa.String(length=36), nullable=False),
        sa.Column("value_decimal", sa.Numeric(precision=18, scale=6), nullable=True),
        sa.Column("value_integer", sa.Integer(), nullable=True),
        sa.Column("value_text", sa.Text(), nullable=True),
        sa.Column("value_boolean", sa.Boolean(), nullable=True),
        sa.Column("value_date", sa.Date(), nullable=True),
        sa.Column("original_value", sa.String(length=255), nullable=True),
        sa.Column("original_unit", sa.String(length=30), nullable=True),
        sa.Column("source_type", sa.String(length=30), nullable=False),
        sa.Column("source_reference", sa.Text(), nullable=False),
        sa.Column("source_document_id", sa.String(length=36), nullable=True),
        sa.Column("verification_status", sa.String(length=20), nullable=False),
        sa.Column("recorded_by", sa.String(length=120), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("verified_by", sa.String(length=120), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("row_version", sa.Integer(), nullable=False),
        sa.CheckConstraint(ONE_VALUE_CHECK, name=op.f("ck_asset_attribute_values_one_value")),
        sa.CheckConstraint(
            "source_type IN ('nameplate', 'datasheet', 'manual', 'drawing', 'report', "
            "'field_inspection', 'other')",
            name=op.f("ck_asset_attribute_values_source_type"),
        ),
        sa.CheckConstraint(
            "verification_status IN ('pending', 'verified', 'rejected')",
            name=op.f("ck_asset_attribute_values_verification_status"),
        ),
        sa.CheckConstraint(
            "row_version > 0", name=op.f("ck_asset_attribute_values_row_version_positive")
        ),
        sa.ForeignKeyConstraint(
            ["asset_id"],
            ["assets.id"],
            name=op.f("fk_asset_attribute_values_asset_id_assets"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["definition_id"],
            ["attribute_definitions.id"],
            name=op.f("fk_asset_attribute_values_definition_id_attribute_definitions"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["source_document_id"],
            ["documents.id"],
            name=op.f("fk_asset_attribute_values_source_document_id_documents"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_asset_attribute_values")),
        sa.UniqueConstraint(
            "asset_id", "definition_id", name="uq_asset_attribute_values_asset_def"
        ),
    )
    op.create_index(
        op.f("ix_asset_attribute_values_asset_id"), "asset_attribute_values", ["asset_id"]
    )
    op.create_index(
        op.f("ix_asset_attribute_values_source_document_id"),
        "asset_attribute_values",
        ["source_document_id"],
    )
    op.create_index(
        op.f("ix_asset_attribute_values_definition_id"),
        "asset_attribute_values",
        ["definition_id"],
    )

    op.create_table(
        "asset_attribute_history",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("value_id", sa.String(length=36), nullable=False),
        sa.Column("asset_id", sa.String(length=36), nullable=False),
        sa.Column("definition_id", sa.String(length=36), nullable=False),
        sa.Column("action", sa.String(length=30), nullable=False),
        sa.Column("before", sa.JSON(), nullable=True),
        sa.Column("after", sa.JSON(), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("actor", sa.String(length=120), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["value_id"],
            ["asset_attribute_values.id"],
            name=op.f("fk_asset_attribute_history_value_id_asset_attribute_values"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_asset_attribute_history")),
    )
    op.create_index(
        op.f("ix_asset_attribute_history_asset_id"), "asset_attribute_history", ["asset_id"]
    )
    op.create_index(
        "ix_asset_attribute_history_value_time",
        "asset_attribute_history",
        ["value_id", "occurred_at"],
    )


def downgrade() -> None:
    op.drop_table("asset_attribute_history")
    op.drop_table("asset_attribute_values")
    op.drop_table("attribute_definitions")
