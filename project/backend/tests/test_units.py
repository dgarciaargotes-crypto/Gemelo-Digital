"""Pruebas de unidades y de la semilla idempotente."""

from __future__ import annotations

from app.database.seed import seed_units
from app.models.unit import Unit
from sqlalchemy import func, inspect, select


def test_units_are_seeded(client):
    response = client.get("/api/v1/units")

    assert response.status_code == 200
    body = response.json()
    assert [unit["code"] for unit in body] == ["U1", "U2"]
    assert body[0]["name"] == "Unidad 1"
    assert body[1]["name"] == "Unidad 2"


def test_seed_is_idempotent(app):
    with app.state.session_factory() as session:
        created = seed_units(session)
        count = session.scalar(select(func.count()).select_from(Unit))

    assert created == 0
    assert count == 2


def test_asset_inventory_tables_exist_without_legacy_motor_table(app):
    tables = inspect(app.state.engine).get_table_names()

    assert "units" in tables
    assert {"assets", "asset_aliases", "asset_replacements"} <= set(tables)
    # La identidad del motor vive en `assets`; no debe existir una tabla paralela.
    assert "motors" not in tables
