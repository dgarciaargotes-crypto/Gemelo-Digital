"""PRUEBA_MOTOR, Hito 3B: documentos originales, evidencias y series.

Revision ID: 0005_documents_evidence
Revises: 0004_test_core
Create Date: 2026-11-08

Crea la biblioteca documental (recuperada de la rama de respaldo, con
categorías para evidencias de prueba), las evidencias de prueba, las series de
puntos y el enlace de cada medición con la versión exacta de su documento de
origen. La base solo guarda metadatos y una clave opaca: el downgrade no borra
archivos del almacenamiento privado.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005_documents_evidence"
down_revision: str | None = "0004_test_core"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

DOCUMENT_CATEGORIES = (
    "nameplate",
    "datasheet",
    "manual",
    "dimensional_drawing",
    "electrical_drawing",
    "schematic",
    "photo",
    "technical_report",
    "test_report",
    "test_data",
    "thermogram",
    "chart",
    "other",
)
EVIDENCE_ROLES = ("report", "data", "photo", "thermogram", "chart", "other")
ORIGINS = (
    "manual_entry",
    "transcribed_report",
    "extracted_metadata",
    "extracted_parser",
    "calculated",
)
STATUS = ("active", "voided")
DIRECTIONS = ("horizontal", "vertical", "axial")


def _in(column: str, values: tuple[str, ...], *, nullable: bool = False) -> str:
    listed = ", ".join(f"'{value}'" for value in values)
    if nullable:
        return f"{column} IS NULL OR {column} IN ({listed})"
    return f"{column} IN ({listed})"


def upgrade() -> None:
    op.create_table(
        "documents",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("asset_id", sa.String(length=36), nullable=False),
        sa.Column("category", sa.String(length=30), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("document_date", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            _in("category", DOCUMENT_CATEGORIES), name=op.f("ck_documents_category")
        ),
        sa.CheckConstraint("status IN ('active', 'archived')", name=op.f("ck_documents_status")),
        sa.ForeignKeyConstraint(
            ["asset_id"],
            ["assets.id"],
            name=op.f("fk_documents_asset_id_assets"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_documents")),
    )
    op.create_index("ix_documents_asset_status", "documents", ["asset_id", "status"])

    op.create_table(
        "document_versions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("document_id", sa.String(length=36), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("mime_type", sa.String(length=120), nullable=False),
        sa.Column("extension", sa.String(length=10), nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column("storage_provider", sa.String(length=30), nullable=False),
        sa.Column("storage_key", sa.String(length=255), nullable=False),
        sa.Column("uploaded_by", sa.String(length=120), nullable=False),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "version_number > 0", name=op.f("ck_document_versions_version_number_positive")
        ),
        sa.CheckConstraint("size_bytes > 0", name=op.f("ck_document_versions_size_positive")),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.id"],
            name=op.f("fk_document_versions_document_id_documents"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_document_versions")),
        sa.UniqueConstraint(
            "document_id", "version_number", name="uq_document_versions_document_number"
        ),
        sa.UniqueConstraint("storage_key", name="uq_document_versions_storage_key"),
    )
    op.create_index(op.f("ix_document_versions_document_id"), "document_versions", ["document_id"])
    op.create_index("ix_document_versions_sha256", "document_versions", ["sha256"])

    with op.batch_alter_table("test_parameter_definitions") as batch:
        batch.add_column(sa.Column("series_x_quantity", sa.String(length=40), nullable=True))
        batch.add_column(sa.Column("series_x_label", sa.String(length=120), nullable=True))
        batch.add_column(sa.Column("series_x_default_unit", sa.String(length=20), nullable=True))
        batch.create_check_constraint(
            "series_is_decimal", "series_x_quantity IS NULL OR data_type = 'decimal'"
        )

    with op.batch_alter_table("test_measurements") as batch:
        batch.add_column(
            sa.Column("source_document_version_id", sa.String(length=36), nullable=True)
        )
        batch.create_index(
            batch.f("ix_test_measurements_source_document_version_id"),
            ["source_document_version_id"],
        )
        batch.create_foreign_key(
            batch.f("fk_test_measurements_source_document_version_id_document_versions"),
            "document_versions",
            ["source_document_version_id"],
            ["id"],
            ondelete="RESTRICT",
        )

    op.create_table(
        "test_evidence",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("execution_id", sa.String(length=36), nullable=False),
        sa.Column("document_id", sa.String(length=36), nullable=False),
        sa.Column("document_version_id", sa.String(length=36), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("void_reason", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(_in("role", EVIDENCE_ROLES), name=op.f("ck_test_evidence_role")),
        sa.CheckConstraint(_in("status", STATUS), name=op.f("ck_test_evidence_status")),
        sa.ForeignKeyConstraint(
            ["execution_id"],
            ["test_executions.id"],
            name=op.f("fk_test_evidence_execution_id_test_executions"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.id"],
            name=op.f("fk_test_evidence_document_id_documents"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["document_version_id"],
            ["document_versions.id"],
            name=op.f("fk_test_evidence_document_version_id_document_versions"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_test_evidence")),
    )
    op.create_index("ix_test_evidence_execution", "test_evidence", ["execution_id"])
    op.create_index("ix_test_evidence_document", "test_evidence", ["document_id"])

    op.create_table(
        "test_series",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("execution_id", sa.String(length=36), nullable=False),
        sa.Column("parameter_definition_id", sa.String(length=36), nullable=False),
        sa.Column("label", sa.String(length=160), nullable=True),
        sa.Column("phase", sa.String(length=60), nullable=True),
        sa.Column("measurement_point", sa.String(length=120), nullable=True),
        sa.Column("direction", sa.String(length=20), nullable=True),
        sa.Column("x_unit", sa.String(length=20), nullable=False),
        sa.Column("y_unit", sa.String(length=20), nullable=False),
        sa.Column("point_count", sa.Integer(), nullable=False),
        sa.Column("origin", sa.String(length=30), nullable=False),
        sa.Column("source_reference", sa.String(length=255), nullable=True),
        sa.Column("source_locator", sa.String(length=255), nullable=True),
        sa.Column("source_document_version_id", sa.String(length=36), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("void_reason", sa.Text(), nullable=True),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(_in("origin", ORIGINS), name=op.f("ck_test_series_origin")),
        sa.CheckConstraint(_in("status", STATUS), name=op.f("ck_test_series_status")),
        sa.CheckConstraint(
            _in("direction", DIRECTIONS, nullable=True), name=op.f("ck_test_series_direction")
        ),
        sa.CheckConstraint("point_count > 0", name=op.f("ck_test_series_point_count_positive")),
        sa.ForeignKeyConstraint(
            ["execution_id"],
            ["test_executions.id"],
            name=op.f("fk_test_series_execution_id_test_executions"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["parameter_definition_id"],
            ["test_parameter_definitions.id"],
            name=op.f("fk_test_series_parameter_definition_id_test_parameter_definitions"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["source_document_version_id"],
            ["document_versions.id"],
            name=op.f("fk_test_series_source_document_version_id_document_versions"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_test_series")),
    )
    op.create_index("ix_test_series_execution", "test_series", ["execution_id"])
    op.create_index(
        op.f("ix_test_series_source_document_version_id"),
        "test_series",
        ["source_document_version_id"],
    )

    op.create_table(
        "test_series_points",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("series_id", sa.String(length=36), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("x_value", sa.Numeric(30, 12), nullable=False),
        sa.Column("y_value", sa.Numeric(30, 12), nullable=False),
        sa.Column("x_raw", sa.String(length=60), nullable=False),
        sa.Column("y_raw", sa.String(length=60), nullable=False),
        sa.Column("elapsed_seconds", sa.Numeric(14, 3), nullable=True),
        sa.CheckConstraint("position > 0", name=op.f("ck_test_series_points_position_positive")),
        sa.CheckConstraint(
            "elapsed_seconds IS NULL OR elapsed_seconds >= 0",
            name=op.f("ck_test_series_points_elapsed_non_negative"),
        ),
        sa.ForeignKeyConstraint(
            ["series_id"],
            ["test_series.id"],
            name=op.f("fk_test_series_points_series_id_test_series"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_test_series_points")),
        sa.UniqueConstraint("series_id", "position", name="uq_test_series_points_position"),
    )
    op.create_index(op.f("ix_test_series_points_series_id"), "test_series_points", ["series_id"])


def downgrade() -> None:
    op.drop_table("test_series_points")
    op.drop_table("test_series")
    op.drop_table("test_evidence")
    with op.batch_alter_table("test_measurements") as batch:
        batch.drop_constraint(
            batch.f("fk_test_measurements_source_document_version_id_document_versions"),
            type_="foreignkey",
        )
        batch.drop_index(batch.f("ix_test_measurements_source_document_version_id"))
        batch.drop_column("source_document_version_id")
    with op.batch_alter_table("test_parameter_definitions") as batch:
        batch.drop_constraint("series_is_decimal", type_="check")
        batch.drop_column("series_x_default_unit")
        batch.drop_column("series_x_label")
        batch.drop_column("series_x_quantity")
    op.drop_table("document_versions")
    op.drop_table("documents")
