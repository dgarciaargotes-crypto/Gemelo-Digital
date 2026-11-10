"""PRUEBA_MOTOR, Hito 3C: análisis de imágenes termográficas.

Revision ID: 0006_thermal
Revises: 0005_documents_evidence
Create Date: 2026-11-08

Crea la lectura de metadatos por imagen citada como evidencia, el borrador de
extracción revisable y los marcadores de puntos sobre la imagen. No modifica
tablas existentes ni archivos originales.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0006_thermal"
down_revision: str | None = "0005_documents_evidence"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "thermal_image_analyses",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("execution_id", sa.String(length=36), nullable=False),
        sa.Column("evidence_id", sa.String(length=36), nullable=False),
        sa.Column("document_version_id", sa.String(length=36), nullable=False),
        sa.Column("status", sa.String(length=40), nullable=False),
        sa.Column("image_format", sa.String(length=20), nullable=False),
        sa.Column("manufacturer", sa.String(length=120), nullable=True),
        sa.Column("camera_model", sa.String(length=160), nullable=True),
        sa.Column("camera_serial", sa.String(length=160), nullable=True),
        sa.Column("captured_at_local", sa.String(length=25), nullable=True),
        sa.Column("width", sa.Integer(), nullable=True),
        sa.Column("height", sa.Integer(), nullable=True),
        sa.Column("thermal_width", sa.Integer(), nullable=True),
        sa.Column("thermal_height", sa.Integer(), nullable=True),
        sa.Column("decoder", sa.String(length=120), nullable=False),
        sa.Column("notes", sa.JSON(), nullable=True),
        sa.Column("raw_metadata", sa.JSON(), nullable=True),
        sa.Column("title", sa.String(length=160), nullable=True),
        sa.Column("inspected_point", sa.String(length=160), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('common_image', 'radiometric_detected_not_decoded', "
            "'radiometric_decoded', 'unknown_format')",
            name=op.f("ck_thermal_image_analyses_status"),
        ),
        sa.ForeignKeyConstraint(
            ["document_version_id"],
            ["document_versions.id"],
            name=op.f("fk_thermal_image_analyses_document_version_id_document_versions"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["evidence_id"],
            ["test_evidence.id"],
            name=op.f("fk_thermal_image_analyses_evidence_id_test_evidence"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["execution_id"],
            ["test_executions.id"],
            name=op.f("fk_thermal_image_analyses_execution_id_test_executions"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_thermal_image_analyses")),
        sa.UniqueConstraint("evidence_id", name="uq_thermal_image_analyses_evidence"),
    )
    with op.batch_alter_table("thermal_image_analyses", schema=None) as batch_op:
        batch_op.create_index("ix_thermal_image_analyses_execution", ["execution_id"], unique=False)

    op.create_table(
        "thermal_extraction_items",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("analysis_id", sa.String(length=36), nullable=False),
        sa.Column("field", sa.String(length=40), nullable=False),
        sa.Column("label", sa.String(length=160), nullable=False),
        sa.Column("value", sa.String(length=160), nullable=False),
        sa.Column("unit", sa.String(length=20), nullable=True),
        sa.Column("target", sa.String(length=60), nullable=False),
        sa.Column("source_locator", sa.String(length=160), nullable=False),
        sa.Column("confidence", sa.String(length=40), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("measurement_id", sa.String(length=36), nullable=True),
        sa.Column("reviewed_by_name", sa.String(length=160), nullable=True),
        sa.Column("review_reason", sa.Text(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected')",
            name=op.f("ck_thermal_extraction_items_status"),
        ),
        sa.ForeignKeyConstraint(
            ["analysis_id"],
            ["thermal_image_analyses.id"],
            name=op.f("fk_thermal_extraction_items_analysis_id_thermal_image_analyses"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["measurement_id"],
            ["test_measurements.id"],
            name=op.f("fk_thermal_extraction_items_measurement_id_test_measurements"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_thermal_extraction_items")),
    )
    with op.batch_alter_table("thermal_extraction_items", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_thermal_extraction_items_analysis_id"), ["analysis_id"], unique=False
        )

    op.create_table(
        "thermal_image_points",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("analysis_id", sa.String(length=36), nullable=False),
        sa.Column("label", sa.String(length=20), nullable=False),
        sa.Column("x_ratio", sa.Numeric(precision=7, scale=6), nullable=False),
        sa.Column("y_ratio", sa.Numeric(precision=7, scale=6), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("void_reason", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('active', 'voided')", name=op.f("ck_thermal_image_points_status")
        ),
        sa.CheckConstraint(
            "x_ratio >= 0 AND x_ratio <= 1", name=op.f("ck_thermal_image_points_x_ratio_range")
        ),
        sa.CheckConstraint(
            "y_ratio >= 0 AND y_ratio <= 1", name=op.f("ck_thermal_image_points_y_ratio_range")
        ),
        sa.ForeignKeyConstraint(
            ["analysis_id"],
            ["thermal_image_analyses.id"],
            name=op.f("fk_thermal_image_points_analysis_id_thermal_image_analyses"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_thermal_image_points")),
    )
    with op.batch_alter_table("thermal_image_points", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_thermal_image_points_analysis_id"), ["analysis_id"], unique=False
        )


def downgrade() -> None:
    with op.batch_alter_table("thermal_image_points", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_thermal_image_points_analysis_id"))

    op.drop_table("thermal_image_points")
    with op.batch_alter_table("thermal_extraction_items", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_thermal_extraction_items_analysis_id"))

    op.drop_table("thermal_extraction_items")
    with op.batch_alter_table("thermal_image_analyses", schema=None) as batch_op:
        batch_op.drop_index("ix_thermal_image_analyses_execution")

    op.drop_table("thermal_image_analyses")
