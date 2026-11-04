"""Pruebas de la semilla preliminar de U1: 23 motores, idempotente, sin datos inventados."""

from __future__ import annotations

from app.database.seed import U1_SEED_PATH, seed_u1_assets
from app.models.asset import Asset, AssetAlias
from sqlalchemy import func, select


def test_seed_u1_creates_23_assets_without_invented_data(app, client):
    with app.state.session_factory() as session:
        result = seed_u1_assets(session)

    assert result.total == 23
    assert result.created == 23
    assert result.skipped == 0

    body = client.get("/api/v1/assets", params={"unit": "U1", "page_size": 100}).json()
    assert body["total"] == 23
    keys = sorted(item["import_key"] for item in body["items"])
    assert keys == [f"U1-SEED-{index:03d}" for index in range(1, 24)]

    for item in body["items"]:
        # La clave temporal no se convierte en tag oficial ni se completa la placa.
        assert item["plant_tag"] is None
        assert item["status"] is None
        assert item["verification_status"] == "pending"
        for field in (
            "manufacturer",
            "model",
            "serial_number",
            "location",
            "rated_power_kw",
            "rated_voltage_v",
            "rated_current_a",
        ):
            assert item[field] is None, field

    u2 = client.get("/api/v1/assets", params={"unit": "U2"}).json()
    assert u2["total"] == 0

    with app.state.session_factory() as session:
        assert session.scalar(select(func.count()).select_from(AssetAlias)) == 0


def test_seed_u1_is_idempotent(app):
    with app.state.session_factory() as session:
        first = seed_u1_assets(session)
        second = seed_u1_assets(session)
        count = session.scalar(select(func.count()).select_from(Asset))

    assert first.created == 23
    assert second.created == 0
    assert second.skipped == 23
    assert count == 23


def test_seed_u1_names_match_supplied_inventory(app, client):
    with app.state.session_factory() as session:
        seed_u1_assets(session)

    names = {
        item["name"]
        for item in client.get(
            "/api/v1/assets", params={"unit": "U1", "page_size": 100}
        ).json()["items"]
    }
    assert "Motor ventilador de aire primario A – U1" in names
    assert "Motor bomba de agua de circulación B – U1" in names
    assert len(names) == 23
    assert U1_SEED_PATH.exists()
