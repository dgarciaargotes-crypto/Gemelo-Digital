"""Los datos sobreviven a un reinicio del backend (nueva instancia sobre el mismo SQLite)."""

from __future__ import annotations

from app.core.config import Settings
from app.main import create_app
from fastapi.testclient import TestClient


def test_assets_persist_after_backend_restart(app, client):
    created = client.post(
        "/api/v1/assets",
        json={"unit_code": "U1", "name": "Motor persistente", "plant_tag": "TAG-PERSIST"},
    ).json()
    client.post(
        f"/api/v1/assets/{created['id']}/aliases", json={"value": "Alias persistente"}
    )
    database_url = str(app.state.engine.url)
    app.state.engine.dispose()

    restarted = create_app(
        Settings(database_url=database_url, environment="test", cors_origins="http://localhost:5173")
    )
    try:
        with TestClient(restarted) as new_client:
            detail = new_client.get(f"/api/v1/assets/{created['id']}")
            assert detail.status_code == 200
            body = detail.json()
            assert body["plant_tag"] == "TAG-PERSIST"
            assert [alias["value"] for alias in body["aliases"]] == ["Alias persistente"]
            audit = new_client.get(f"/api/v1/assets/{created['id']}/audit").json()
            assert audit["total"] >= 2
    finally:
        restarted.state.engine.dispose()
