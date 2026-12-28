"""Carpeta de documentación de los transformadores auxiliares.

Revision ID: 0015_transformer_documents
Revises: 0014_transformer_comments
Create Date: 2026-12-21

Un documento pertenece a un motor (`asset_id`) o a un transformador auxiliar
(`transformer_id`), nunca a los dos. Los documentos existentes son de motores y
no cambian.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0015_transformer_documents"
down_revision: str | None = "0014_transformer_comments"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("documents") as batch:
        batch.add_column(sa.Column("transformer_id", sa.String(length=36), nullable=True))
        batch.alter_column("asset_id", existing_type=sa.String(length=36), nullable=True)
        batch.create_foreign_key(
            batch.f("fk_documents_transformer_id_transformers"),
            "transformers",
            ["transformer_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        batch.create_check_constraint(
            "single_owner", "(asset_id IS NULL) <> (transformer_id IS NULL)"
        )
        batch.create_index(
            "ix_documents_transformer_status", ["transformer_id", "status"], unique=False
        )


def downgrade() -> None:
    op.execute(
        "DELETE FROM document_versions WHERE document_id IN "
        "(SELECT id FROM documents WHERE transformer_id IS NOT NULL)"
    )
    op.execute("DELETE FROM documents WHERE transformer_id IS NOT NULL")
    with op.batch_alter_table("documents") as batch:
        batch.drop_index("ix_documents_transformer_status")
        batch.drop_constraint(batch.f("ck_documents_single_owner"), type_="check")
        batch.drop_constraint(
            batch.f("fk_documents_transformer_id_transformers"), type_="foreignkey"
        )
        batch.alter_column("asset_id", existing_type=sa.String(length=36), nullable=False)
        batch.drop_column("transformer_id")
