"""FR-14: informes consolidados de pruebas eléctricas por unidad.

Revision ID: 0009_electrical_reports
Revises: 0008_evaluations
Create Date: 2026-11-16

Agrega el informe (PDF original), su resultado por motor (datos extraídos,
vigentes y originales) y el registro de correcciones hechas con el candado.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from app.database.types import UTCDateTime

revision: str = "0009_electrical_reports"
down_revision: str | None = "0008_evaluations"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "electrical_reports",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("unit_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=True),
        sa.Column("report_date", sa.String(length=10), nullable=True),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("storage_key", sa.String(length=80), nullable=False),
        sa.Column("page_count", sa.Integer(), nullable=False),
        sa.Column("extractor", sa.String(length=40), nullable=False),
        sa.Column("warnings", sa.JSON(), nullable=True),
        sa.Column("uploaded_by", sa.String(length=80), nullable=False),
        sa.Column("uploaded_at", UTCDateTime(), nullable=False),
        sa.ForeignKeyConstraint(["unit_id"], ["units.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("unit_id", "sha256", name="uq_electrical_report_file"),
    )
    op.create_index("ix_electrical_reports_unit_id", "electrical_reports", ["unit_id"])
    op.create_table(
        "electrical_report_motors",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("report_id", sa.String(length=36), nullable=False),
        sa.Column("asset_id", sa.String(length=36), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("motor_key", sa.String(length=60), nullable=False),
        sa.Column("report_name", sa.String(length=200), nullable=False),
        sa.Column("pages", sa.JSON(), nullable=False),
        sa.Column("images", sa.JSON(), nullable=False),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("original_data", sa.JSON(), nullable=False),
        sa.Column("edited", sa.Boolean(), nullable=False),
        sa.Column("row_version", sa.Integer(), nullable=False),
        sa.Column("updated_at", UTCDateTime(), nullable=False),
        sa.ForeignKeyConstraint(["report_id"], ["electrical_reports.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["asset_id"], ["assets.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("report_id", "motor_key", name="uq_electrical_report_motor"),
    )
    op.create_index(
        "ix_electrical_report_motors_report_id", "electrical_report_motors", ["report_id"]
    )
    op.create_index("ix_electrical_report_motors_asset", "electrical_report_motors", ["asset_id"])
    op.create_table(
        "electrical_report_edits",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("report_motor_id", sa.String(length=36), nullable=False),
        sa.Column("path", sa.String(length=300), nullable=False),
        sa.Column("before", sa.JSON(), nullable=True),
        sa.Column("after", sa.JSON(), nullable=True),
        sa.Column("reason", sa.String(length=300), nullable=True),
        sa.Column("actor", sa.String(length=80), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["report_motor_id"], ["electrical_report_motors.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_electrical_report_edits_report_motor_id",
        "electrical_report_edits",
        ["report_motor_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_electrical_report_edits_report_motor_id",
        table_name="electrical_report_edits",
    )
    op.drop_table("electrical_report_edits")
    op.drop_index("ix_electrical_report_motors_asset", table_name="electrical_report_motors")
    op.drop_index("ix_electrical_report_motors_report_id", table_name="electrical_report_motors")
    op.drop_table("electrical_report_motors")
    op.drop_index("ix_electrical_reports_unit_id", table_name="electrical_reports")
    op.drop_table("electrical_reports")
