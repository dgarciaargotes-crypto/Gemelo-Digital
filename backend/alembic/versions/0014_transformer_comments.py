"""Comentarios de la hoja de vida de transformadores escritos en la aplicación.

Revision ID: 0014_transformer_comments
Revises: 0013_transformers
Create Date: 2026-12-20

Crea `transformer_comments`: comentario por tema (hoja del libro), con la fecha
que digita el usuario. Los comentarios del Excel no se copian: se siguen leyendo
de las notas de celda y del área de comentarios de cada hoja.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from app.database.types import UTCDateTime

revision: str = "0014_transformer_comments"
down_revision: str | None = "0013_transformers"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "transformer_comments",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("transformer_id", sa.String(length=36), nullable=False),
        sa.Column("topic", sa.String(length=80), nullable=False),
        sa.Column("comment_date", sa.String(length=10), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("author", sa.String(length=80), nullable=False),
        sa.Column("created_at", UTCDateTime(), nullable=False),
        sa.CheckConstraint(
            "length(comment_date) = 10",
            name=op.f("ck_transformer_comments_comment_date_iso"),
        ),
        sa.ForeignKeyConstraint(["transformer_id"], ["transformers.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_transformer_comments_transformer_id", "transformer_comments", ["transformer_id"]
    )
    op.create_index("ix_transformer_comments_topic", "transformer_comments", ["topic"])


def downgrade() -> None:
    op.drop_index("ix_transformer_comments_topic", table_name="transformer_comments")
    op.drop_index("ix_transformer_comments_transformer_id", table_name="transformer_comments")
    op.drop_table("transformer_comments")
