"""Crear inventario de motores, identidad, auditoría e importación.

Revision ID: 0002_assets
Revises: 0001_units
Create Date: 2026-11-02

Fase 2A. No elimina ni transforma la tabla de unidades existente.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_assets"
down_revision: str | None = "0001_units"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ASSET_STATUS_CHECK = (
    "status IS NULL OR status IN "
    "('in_service', 'out_of_service', 'maintenance', 'reserve', 'retired')"
)
VERIFICATION_STATUS_CHECK = (
    "verification_status IN ('pending', 'partial', 'verified', 'rejected')"
)
ALIAS_STATUS_CHECK = "status IN ('pending', 'verified', 'rejected')"


def upgrade() -> None:
    op.create_table(
        "assets",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("unit_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("equipment_family", sa.String(length=160), nullable=True),
        sa.Column("plant_tag", sa.String(length=120), nullable=True),
        sa.Column("plant_tag_key", sa.String(length=120), nullable=True),
        sa.Column("import_key", sa.String(length=120), nullable=True),
        sa.Column("manufacturer", sa.String(length=160), nullable=True),
        sa.Column("model", sa.String(length=160), nullable=True),
        sa.Column("serial_number", sa.String(length=160), nullable=True),
        sa.Column("manufacturing_year", sa.Integer(), nullable=True),
        sa.Column("location", sa.String(length=200), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("rated_power_kw", sa.Numeric(precision=12, scale=3), nullable=True),
        sa.Column("rated_voltage_v", sa.Numeric(precision=12, scale=3), nullable=True),
        sa.Column("rated_current_a", sa.Numeric(precision=12, scale=3), nullable=True),
        sa.Column("frequency_hz", sa.Numeric(precision=8, scale=3), nullable=True),
        sa.Column("rated_speed_rpm", sa.Numeric(precision=10, scale=2), nullable=True),
        sa.Column("power_factor", sa.Numeric(precision=5, scale=3), nullable=True),
        sa.Column("status", sa.String(length=30), nullable=True),
        sa.Column("verification_status", sa.String(length=20), nullable=False),
        sa.Column("retired_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("retirement_reason", sa.Text(), nullable=True),
        sa.Column("search_text", sa.Text(), nullable=False),
        sa.Column("row_version", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("row_version > 0", name="row_version_positive"),
        sa.CheckConstraint(ASSET_STATUS_CHECK, name="status"),
        sa.CheckConstraint(VERIFICATION_STATUS_CHECK, name="verification_status"),
        sa.CheckConstraint(
            "manufacturing_year IS NULL OR manufacturing_year >= 1900",
            name="manufacturing_year",
        ),
        sa.CheckConstraint(
            "rated_power_kw IS NULL OR rated_power_kw > 0",
            name="rated_power_kw_positive",
        ),
        sa.CheckConstraint(
            "rated_voltage_v IS NULL OR rated_voltage_v > 0",
            name="rated_voltage_v_positive",
        ),
        sa.CheckConstraint(
            "rated_current_a IS NULL OR rated_current_a > 0",
            name="rated_current_a_positive",
        ),
        sa.CheckConstraint(
            "frequency_hz IS NULL OR frequency_hz > 0",
            name="frequency_hz_positive",
        ),
        sa.CheckConstraint(
            "rated_speed_rpm IS NULL OR rated_speed_rpm > 0",
            name="rated_speed_rpm_positive",
        ),
        sa.CheckConstraint(
            "power_factor IS NULL OR (power_factor > 0 AND power_factor <= 1)",
            name="power_factor_range",
        ),
        sa.ForeignKeyConstraint(["unit_id"], ["units.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name="pk_assets"),
        sa.UniqueConstraint("import_key", name="uq_assets_import_key"),
    )
    op.create_index("ix_assets_unit_id", "assets", ["unit_id"])
    op.create_index("ix_assets_unit_status", "assets", ["unit_id", "status"])
    op.create_index("ix_assets_updated_at", "assets", ["updated_at"])
    op.create_index(
        "uq_assets_active_plant_tag_key",
        "assets",
        ["plant_tag_key"],
        unique=True,
        sqlite_where=sa.text("retired_at IS NULL"),
        postgresql_where=sa.text("retired_at IS NULL"),
    )

    op.create_table(
        "asset_aliases",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("asset_id", sa.String(length=36), nullable=False),
        sa.Column("value", sa.String(length=160), nullable=False),
        sa.Column("normalized_value", sa.String(length=160), nullable=False),
        sa.Column("alias_type", sa.String(length=40), nullable=False),
        sa.Column("source", sa.Text(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("verified_by", sa.String(length=120), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(ALIAS_STATUS_CHECK, name="status"),
        sa.ForeignKeyConstraint(["asset_id"], ["assets.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name="pk_asset_aliases"),
        sa.UniqueConstraint(
            "asset_id", "normalized_value", name="uq_asset_alias_asset_value"
        ),
    )
    op.create_index("ix_asset_aliases_asset_id", "asset_aliases", ["asset_id"])
    op.create_index(
        "ix_asset_aliases_normalized_value", "asset_aliases", ["normalized_value"]
    )

    op.create_table(
        "asset_replacements",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("predecessor_asset_id", sa.String(length=36), nullable=False),
        sa.Column("successor_asset_id", sa.String(length=36), nullable=False),
        sa.Column("replaced_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "predecessor_asset_id <> successor_asset_id", name="different_assets"
        ),
        sa.ForeignKeyConstraint(
            ["predecessor_asset_id"], ["assets.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["successor_asset_id"], ["assets.id"], ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_asset_replacements"),
        sa.UniqueConstraint(
            "predecessor_asset_id", name="uq_asset_replacement_predecessor"
        ),
        sa.UniqueConstraint(
            "successor_asset_id", name="uq_asset_replacement_successor"
        ),
    )
    op.create_index(
        "ix_asset_replacements_successor",
        "asset_replacements",
        ["successor_asset_id"],
    )

    op.create_table(
        "audit_events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("entity_type", sa.String(length=40), nullable=False),
        sa.Column("entity_id", sa.String(length=36), nullable=False),
        sa.Column("action", sa.String(length=60), nullable=False),
        sa.Column("actor", sa.String(length=120), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("changes", sa.JSON(), nullable=True),
        sa.PrimaryKeyConstraint("id", name="pk_audit_events"),
    )
    op.create_index(
        "ix_audit_events_entity", "audit_events", ["entity_type", "entity_id"]
    )
    op.create_index("ix_audit_events_occurred_at", "audit_events", ["occurred_at"])

    op.create_table(
        "import_batches",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("file_sha256", sa.String(length=64), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("content_type", sa.String(length=120), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("total_rows", sa.Integer(), nullable=False),
        sa.Column("valid_rows", sa.Integer(), nullable=False),
        sa.Column("invalid_rows", sa.Integer(), nullable=False),
        sa.Column("duplicate_rows", sa.Integer(), nullable=False),
        sa.Column("imported_rows", sa.Integer(), nullable=False),
        sa.Column("excluded_rows", sa.Integer(), nullable=False),
        sa.Column("warnings", sa.JSON(), nullable=True),
        sa.Column("summary", sa.JSON(), nullable=True),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id", name="pk_import_batches"),
    )
    op.create_index("ix_import_batches_created_at", "import_batches", ["created_at"])

    op.create_table(
        "import_rows",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("batch_id", sa.String(length=36), nullable=False),
        sa.Column("row_number", sa.Integer(), nullable=False),
        sa.Column("sheet_name", sa.String(length=120), nullable=True),
        sa.Column("raw_data", sa.JSON(), nullable=False),
        sa.Column("normalized_data", sa.JSON(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("include", sa.Boolean(), nullable=False),
        sa.Column("errors", sa.JSON(), nullable=False),
        sa.Column("duplicate_kind", sa.String(length=40), nullable=True),
        sa.Column("duplicate_asset_id", sa.String(length=36), nullable=True),
        sa.Column("asset_id", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["batch_id"], ["import_batches.id"], ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_import_rows"),
    )
    op.create_index(
        "ix_import_rows_batch_row", "import_rows", ["batch_id", "row_number"]
    )
    op.create_index("ix_import_rows_status", "import_rows", ["batch_id", "status"])


def downgrade() -> None:
    op.drop_index("ix_import_rows_status", table_name="import_rows")
    op.drop_index("ix_import_rows_batch_row", table_name="import_rows")
    op.drop_table("import_rows")
    op.drop_index("ix_import_batches_created_at", table_name="import_batches")
    op.drop_table("import_batches")
    op.drop_index("ix_audit_events_occurred_at", table_name="audit_events")
    op.drop_index("ix_audit_events_entity", table_name="audit_events")
    op.drop_table("audit_events")
    op.drop_index("ix_asset_replacements_successor", table_name="asset_replacements")
    op.drop_table("asset_replacements")
    op.drop_index("ix_asset_aliases_normalized_value", table_name="asset_aliases")
    op.drop_index("ix_asset_aliases_asset_id", table_name="asset_aliases")
    op.drop_table("asset_aliases")
    op.drop_index("uq_assets_active_plant_tag_key", table_name="assets")
    op.drop_index("ix_assets_updated_at", table_name="assets")
    op.drop_index("ix_assets_unit_status", table_name="assets")
    op.drop_index("ix_assets_unit_id", table_name="assets")
    op.drop_table("assets")
