"""Pruebas del endpoint de salud."""

from __future__ import annotations

from app.services import health as health_service


def test_health_ok(client):
    response = client.get("/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["service"] == "gemelo-digital-api"
    assert body["environment"] == "test"
    assert body["timestamp"]


def test_health_degraded_when_database_fails(client, monkeypatch):
    monkeypatch.setattr(health_service, "check_database", lambda _session: False)

    response = client.get("/health")

    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "degraded"
    assert body["database"] == "error"
