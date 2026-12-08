"""PRUEBA_MOTOR, Hito 3D: evaluaciones técnicas y referencias normativas.

Revision ID: 0008_evaluations
Revises: 0007_attributes
Create Date: 2026-11-09

Solo agrega tablas: clasificaciones configurables, catálogo de referencias
normativas, evaluaciones de pruebas y las referencias que cita cada una. No
carga datos ni límites. El catálogo inicial se siembra con `seed --normative`.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008_evaluations"
down_revision: str | None = "0007_attributes"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "evaluation_classifications",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("severity_order", sa.Integer(), nullable=False),
        sa.Column("is_condition", sa.Boolean(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("row_version", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('active', 'inactive')", name=op.f("ck_evaluation_classifications_status")
        ),
        sa.CheckConstraint(
            "row_version > 0", name=op.f("ck_evaluation_classifications_row_version_positive")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_evaluation_classifications")),
        sa.UniqueConstraint("code", name="uq_evaluation_classifications_code"),
    )
    op.create_table(
        "normative_references",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("reference_key", sa.String(length=255), nullable=False),
        sa.Column("organization", sa.String(length=80), nullable=False),
        sa.Column("code", sa.String(length=120), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("edition", sa.String(length=80), nullable=True),
        sa.Column("year", sa.Integer(), nullable=True),
        sa.Column("test_category", sa.String(length=20), nullable=True),
        sa.Column("scope", sa.Text(), nullable=True),
        sa.Column("applicable_clause", sa.Text(), nullable=True),
        sa.Column("source_document", sa.Text(), nullable=True),
        sa.Column("validation_status", sa.String(length=30), nullable=False),
        sa.Column("validation_note", sa.Text(), nullable=True),
        sa.Column("validated_by", sa.String(length=160), nullable=True),
        sa.Column("validated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("row_version", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('active', 'inactive')", name=op.f("ck_normative_references_status")
        ),
        sa.CheckConstraint(
            "test_category IS NULL OR test_category IN "
            "('electrical', 'vibration', 'thermography', 'other')",
            name=op.f("ck_normative_references_test_category"),
        ),
        sa.CheckConstraint(
            "validation_status IN ('referencia_pendiente', 'verificada', "
            "'aprobada_para_uso', 'suspendida', 'obsoleta')",
            name=op.f("ck_normative_references_validation"),
        ),
        sa.CheckConstraint(
            "row_version > 0", name=op.f("ck_normative_references_row_version_positive")
        ),
        sa.CheckConstraint(
            "year IS NULL OR (year >= 1900 AND year <= 2100)",
            name=op.f("ck_normative_references_year_range"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_normative_references")),
        sa.UniqueConstraint("reference_key", name="uq_normative_references_reference_key"),
    )
    op.create_table(
        "test_evaluations",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("execution_id", sa.String(length=36), nullable=False),
        sa.Column("asset_id", sa.String(length=36), nullable=False),
        sa.Column("source_kind", sa.String(length=30), nullable=False),
        sa.Column("classification_id", sa.String(length=36), nullable=True),
        sa.Column("result", sa.Text(), nullable=False),
        sa.Column("findings", sa.Text(), nullable=True),
        sa.Column("observations", sa.Text(), nullable=True),
        sa.Column("justification", sa.Text(), nullable=True),
        sa.Column("recommendations", sa.Text(), nullable=True),
        sa.Column("evaluator_name", sa.String(length=160), nullable=False),
        sa.Column("evaluator_role", sa.String(length=160), nullable=True),
        sa.Column("evaluated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("reported_by_organization", sa.String(length=160), nullable=True),
        sa.Column("source_document_version_id", sa.String(length=36), nullable=True),
        sa.Column("source_locator", sa.String(length=255), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("void_reason", sa.Text(), nullable=True),
        sa.Column("voided_by_name", sa.String(length=160), nullable=True),
        sa.Column("voided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("replaces_id", sa.String(length=36), nullable=True),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "source_kind <> 'contractor_report' "
            "OR (source_document_version_id IS NOT NULL AND reported_by_organization IS NOT NULL)",
            name=op.f("ck_test_evaluations_contractor_source"),
        ),
        sa.CheckConstraint(
            "source_kind IN ('engineer', 'contractor_report', 'rule')",
            name=op.f("ck_test_evaluations_source_kind"),
        ),
        sa.CheckConstraint(
            "status <> 'voided' OR void_reason IS NOT NULL",
            name=op.f("ck_test_evaluations_void_reason"),
        ),
        sa.CheckConstraint(
            "status IN ('active', 'voided')", name=op.f("ck_test_evaluations_status")
        ),
        sa.ForeignKeyConstraint(
            ["asset_id"],
            ["assets.id"],
            name=op.f("fk_test_evaluations_asset_id_assets"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["classification_id"],
            ["evaluation_classifications.id"],
            name=op.f("fk_test_evaluations_classification_id_evaluation_classifications"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["execution_id"],
            ["test_executions.id"],
            name=op.f("fk_test_evaluations_execution_id_test_executions"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["replaces_id"],
            ["test_evaluations.id"],
            name=op.f("fk_test_evaluations_replaces_id_test_evaluations"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["source_document_version_id"],
            ["document_versions.id"],
            name=op.f("fk_test_evaluations_source_document_version_id_document_versions"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_test_evaluations")),
        sa.UniqueConstraint("replaces_id", name="uq_test_evaluations_replaces"),
    )
    with op.batch_alter_table("test_evaluations", schema=None) as batch_op:
        batch_op.create_index(
            "ix_test_evaluations_asset_time", ["asset_id", "evaluated_at"], unique=False
        )
        batch_op.create_index("ix_test_evaluations_execution", ["execution_id"], unique=False)
        batch_op.create_index(
            batch_op.f("ix_test_evaluations_source_document_version_id"),
            ["source_document_version_id"],
            unique=False,
        )

    op.create_table(
        "test_evaluation_references",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("evaluation_id", sa.String(length=36), nullable=False),
        sa.Column("reference_id", sa.String(length=36), nullable=False),
        sa.Column("clause", sa.String(length=255), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["evaluation_id"],
            ["test_evaluations.id"],
            name=op.f("fk_test_evaluation_references_evaluation_id_test_evaluations"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["reference_id"],
            ["normative_references.id"],
            name=op.f("fk_test_evaluation_references_reference_id_normative_references"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_test_evaluation_references")),
        sa.UniqueConstraint(
            "evaluation_id", "reference_id", name="uq_test_evaluation_references_pair"
        ),
    )
    with op.batch_alter_table("test_evaluation_references", schema=None) as batch_op:
        batch_op.create_index(
            "ix_test_evaluation_references_reference", ["reference_id"], unique=False
        )


def downgrade() -> None:
    with op.batch_alter_table("test_evaluation_references", schema=None) as batch_op:
        batch_op.drop_index("ix_test_evaluation_references_reference")

    op.drop_table("test_evaluation_references")
    with op.batch_alter_table("test_evaluations", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_test_evaluations_source_document_version_id"))
        batch_op.drop_index("ix_test_evaluations_execution")
        batch_op.drop_index("ix_test_evaluations_asset_time")

    op.drop_table("test_evaluations")
    op.drop_table("normative_references")
    op.drop_table("evaluation_classifications")
