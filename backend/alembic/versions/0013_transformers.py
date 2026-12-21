"""Transformadores auxiliares: hoja de vida del aceite (ADR-027).

Revision ID: 0013_transformers
Revises: 0012_vibration_reports
Create Date: 2026-12-20

Crea `transformers`, `transformer_imports`, `transformer_samples` y
`transformer_values`, y registra los transformadores auxiliares de U1 y U2.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime

import sqlalchemy as sa
from alembic import op
from app.database.types import UTCDateTime

revision: str = "0013_transformers"
down_revision: str | None = "0012_vibration_reports"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SEEDS = (
    ("TX-AUX-U1", "Transformador auxiliar U1", "U1"),
    ("TX-AUX-U2", "Transformador auxiliar U2", "U2"),
)


def upgrade() -> None:
    transformers = op.create_table(
        "transformers",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("unit_id", sa.Integer(), nullable=False),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("nameplate", sa.JSON(), nullable=False),
        sa.Column("criteria", sa.JSON(), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.ForeignKeyConstraint(["unit_id"], ["units.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
    )
    op.create_index("ix_transformers_unit_id", "transformers", ["unit_id"])

    op.create_table(
        "transformer_imports",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("transformer_id", sa.String(length=36), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("storage_key", sa.String(length=80), nullable=False),
        sa.Column("workbook_title", sa.String(length=200), nullable=True),
        sa.Column("sample_count", sa.Integer(), nullable=False),
        sa.Column("warnings", sa.JSON(), nullable=False),
        sa.Column("sheet_comments", sa.JSON(), nullable=False),
        sa.Column("notes", sa.JSON(), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("imported_by", sa.String(length=80), nullable=False),
        sa.Column("imported_at", UTCDateTime(), nullable=False),
        sa.ForeignKeyConstraint(["transformer_id"], ["transformers.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("transformer_id", "sha256", name="uq_transformer_import_file"),
    )
    op.create_index(
        "ix_transformer_imports_transformer_id", "transformer_imports", ["transformer_id"]
    )

    op.create_table(
        "transformer_samples",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("transformer_id", sa.String(length=36), nullable=False),
        sa.Column("sample_date", sa.String(length=10), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("source", sa.String(length=10), nullable=False),
        sa.Column("import_id", sa.String(length=36), nullable=True),
        sa.Column("laboratory", sa.String(length=120), nullable=True),
        sa.Column("report_ref", sa.String(length=200), nullable=True),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(length=80), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.CheckConstraint(
            "source IN ('excel', 'manual')", name=op.f("ck_transformer_samples_source")
        ),
        sa.CheckConstraint(
            "length(sample_date) = 10", name=op.f("ck_transformer_samples_sample_date_iso")
        ),
        sa.ForeignKeyConstraint(["transformer_id"], ["transformers.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["import_id"], ["transformer_imports.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_transformer_samples_transformer_id", "transformer_samples", ["transformer_id"]
    )
    op.create_index("ix_transformer_samples_sample_date", "transformer_samples", ["sample_date"])
    op.create_index("ix_transformer_samples_import_id", "transformer_samples", ["import_id"])

    op.create_table(
        "transformer_values",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("sample_id", sa.String(length=36), nullable=False),
        sa.Column("parameter", sa.String(length=40), nullable=False),
        sa.Column("value", sa.Float(), nullable=True),
        sa.Column("text", sa.String(length=300), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("source_ref", sa.String(length=200), nullable=True),
        sa.ForeignKeyConstraint(["sample_id"], ["transformer_samples.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("sample_id", "parameter", name="uq_transformer_value"),
    )
    op.create_index("ix_transformer_values_sample_id", "transformer_values", ["sample_id"])

    connection = op.get_bind()
    units = dict(connection.execute(sa.text("SELECT code, id FROM units")).all())
    now = datetime.now(UTC)
    rows = [
        {
            "id": str(uuid.uuid4()),
            "unit_id": units[unit],
            "code": code,
            "name": name,
            "nameplate": [],
            "criteria": [],
            "created_at": now,
        }
        for code, name, unit in SEEDS
        if unit in units
    ]
    if rows:
        op.bulk_insert(transformers, rows)


def downgrade() -> None:
    op.drop_index("ix_transformer_values_sample_id", table_name="transformer_values")
    op.drop_table("transformer_values")
    op.drop_index("ix_transformer_samples_import_id", table_name="transformer_samples")
    op.drop_index("ix_transformer_samples_sample_date", table_name="transformer_samples")
    op.drop_index("ix_transformer_samples_transformer_id", table_name="transformer_samples")
    op.drop_table("transformer_samples")
    op.drop_index("ix_transformer_imports_transformer_id", table_name="transformer_imports")
    op.drop_table("transformer_imports")
    op.drop_index("ix_transformers_unit_id", table_name="transformers")
    op.drop_table("transformers")
