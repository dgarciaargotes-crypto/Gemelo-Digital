"""Sección «Normativas»: PDF por norma, estado de la edición y nota de uso.

Revision ID: 0011_normative_files
Revises: 0010_report_name_test_date
Create Date: 2026-11-16

`normative_files` guarda los PDF de cada referencia normativa: la vista previa
oficial gratuita que publica el organismo o un distribuidor autorizado, o la
copia completa que la organización tenga con licencia. Quitar un PDF lo marca
`removed`; el original sigue en el almacenamiento.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from app.database.types import UTCDateTime

revision: str = "0011_normative_files"
down_revision: str | None = "0010_report_name_test_date"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("normative_references") as batch:
        batch.add_column(sa.Column("edition_status", sa.String(length=20), nullable=True))
        batch.add_column(sa.Column("usage_note", sa.Text(), nullable=True))
        batch.create_check_constraint(
            "edition_status",
            "edition_status IS NULL OR edition_status IN "
            "('vigente', 'reemplazada', 'retirada', 'por_verificar')",
        )

    op.create_table(
        "normative_files",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("reference_id", sa.String(length=36), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column("page_count", sa.Integer(), nullable=True),
        sa.Column("storage_provider", sa.String(length=30), nullable=False),
        sa.Column("storage_key", sa.String(length=255), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("uploaded_by", sa.String(length=120), nullable=False),
        sa.Column("uploaded_at", UTCDateTime(), nullable=False),
        sa.Column("removed_by", sa.String(length=120), nullable=True),
        sa.Column("removed_at", UTCDateTime(), nullable=True),
        sa.CheckConstraint(
            "kind IN ('vista_previa', 'norma_completa', 'otro')",
            name=op.f("ck_normative_files_kind"),
        ),
        sa.CheckConstraint(
            "status IN ('active', 'removed')", name=op.f("ck_normative_files_status")
        ),
        sa.CheckConstraint("size_bytes > 0", name=op.f("ck_normative_files_size_positive")),
        sa.ForeignKeyConstraint(
            ["reference_id"],
            ["normative_references.id"],
            name=op.f("fk_normative_files_reference_id_normative_references"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_normative_files")),
        sa.UniqueConstraint("storage_key", name="uq_normative_files_storage_key"),
    )
    op.create_index(
        "ix_normative_files_reference_status", "normative_files", ["reference_id", "status"]
    )
    op.create_index(op.f("ix_normative_files_sha256"), "normative_files", ["sha256"])


def downgrade() -> None:
    op.drop_index(op.f("ix_normative_files_sha256"), table_name="normative_files")
    op.drop_index("ix_normative_files_reference_status", table_name="normative_files")
    op.drop_table("normative_files")
    with op.batch_alter_table("normative_references") as batch:
        batch.drop_constraint("edition_status", type_="check")
        batch.drop_column("usage_note")
        batch.drop_column("edition_status")
