"""FR-14: nombre editable y fecha de prueba del informe consolidado.

Revision ID: 0010_report_name_test_date
Revises: 0009_electrical_reports
Create Date: 2026-11-16

`name` es el nombre visible del informe («Informe año 2026»): se propone solo al
cargar y el usuario lo puede cambiar. `test_date` es la fecha de la prueba más
reciente del informe; con ella se ordenan los informes y se elige qué resultado
se muestra en cada motor (el de la prueba más reciente, no el último subido).
Los informes ya cargados se completan a partir de sus propios datos.
"""

from __future__ import annotations

import json
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010_report_name_test_date"
down_revision: str | None = "0009_electrical_reports"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _motor_dates(data: object) -> list[str]:
    if isinstance(data, str):
        try:
            data = json.loads(data)
        except ValueError:
            return []
    if not isinstance(data, dict):
        return []
    return [d for d in (data.get("fecha_offline"), data.get("fecha_online")) if d]


def upgrade() -> None:
    with op.batch_alter_table("electrical_reports") as batch:
        batch.add_column(sa.Column("name", sa.String(length=120), nullable=True))
        batch.add_column(sa.Column("test_date", sa.String(length=10), nullable=True))
        batch.create_index("ix_electrical_reports_test_date", ["test_date"])

    bind = op.get_bind()
    reports = bind.execute(sa.text("SELECT id, unit_id, report_date FROM electrical_reports")).all()
    used: dict[tuple[int, str], int] = {}
    for report_id, unit_id, report_date in sorted(reports, key=lambda r: r[2] or ""):
        rows = bind.execute(
            sa.text("SELECT data FROM electrical_report_motors WHERE report_id = :id"),
            {"id": report_id},
        ).all()
        dates = [d for (data,) in rows for d in _motor_dates(data)]
        test_date = max(dates) if dates else report_date
        base = f"Informe año {test_date[:4]}" if test_date else "Informe sin fecha"
        count = used.get((unit_id, base), 0) + 1
        used[(unit_id, base)] = count
        name = base if count == 1 else f"{base} ({count})"
        bind.execute(
            sa.text("UPDATE electrical_reports SET name = :name, test_date = :date WHERE id = :id"),
            {"name": name, "date": test_date, "id": report_id},
        )


def downgrade() -> None:
    with op.batch_alter_table("electrical_reports") as batch:
        batch.drop_index("ix_electrical_reports_test_date")
        batch.drop_column("test_date")
        batch.drop_column("name")
