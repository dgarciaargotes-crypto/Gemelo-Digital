"""Informes de vibraciones: base de medición, máquinas y puntos.

Revision ID: 0012_vibration_reports
Revises: 0011_normative_files
Create Date: 2026-12-08

`vibration_reports` guarda cada «Informe básico» del software de vibraciones
(o un conjunto de datos de demostración, `source = 'demo'`) y
`vibration_report_machines` las lecturas de cada máquina, asignada a un motor
solo cuando la coincidencia es única.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from app.database.types import UTCDateTime

revision: str = "0012_vibration_reports"
down_revision: str | None = "0011_normative_files"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "vibration_reports",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("unit_id", sa.Integer(), nullable=False),
        sa.Column("base", sa.String(length=200), nullable=False),
        sa.Column("report_date", sa.String(length=10), nullable=True),
        sa.Column("source", sa.String(length=10), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=True),
        sa.Column("sha256", sa.String(length=64), nullable=True),
        sa.Column("size_bytes", sa.Integer(), nullable=True),
        sa.Column("storage_key", sa.String(length=80), nullable=True),
        sa.Column("page_count", sa.Integer(), nullable=True),
        sa.Column("extractor", sa.String(length=40), nullable=False),
        sa.Column("uploaded_by", sa.String(length=80), nullable=False),
        sa.Column("uploaded_at", UTCDateTime(), nullable=False),
        sa.CheckConstraint("source IN ('pdf', 'demo')", name=op.f("ck_vibration_reports_source")),
        sa.ForeignKeyConstraint(["unit_id"], ["units.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("unit_id", "sha256", name="uq_vibration_report_file"),
    )
    op.create_index("ix_vibration_reports_unit_id", "vibration_reports", ["unit_id"])
    op.create_index("ix_vibration_reports_report_date", "vibration_reports", ["report_date"])

    op.create_table(
        "vibration_report_machines",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("report_id", sa.String(length=36), nullable=False),
        sa.Column("asset_id", sa.String(length=36), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("machine_name", sa.String(length=200), nullable=False),
        sa.Column("page", sa.Integer(), nullable=True),
        sa.Column("measured_at", UTCDateTime(), nullable=True),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(["report_id"], ["vibration_reports.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["asset_id"], ["assets.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_vibration_report_machines_report_id", "vibration_report_machines", ["report_id"]
    )
    op.create_index(
        "ix_vibration_report_machines_asset",
        "vibration_report_machines",
        ["asset_id", "measured_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_vibration_report_machines_asset", table_name="vibration_report_machines")
    op.drop_index("ix_vibration_report_machines_report_id", table_name="vibration_report_machines")
    op.drop_table("vibration_report_machines")
    op.drop_index("ix_vibration_reports_report_date", table_name="vibration_reports")
    op.drop_index("ix_vibration_reports_unit_id", table_name="vibration_reports")
    op.drop_table("vibration_reports")
