"""Pruebas de CORS para el frontend local."""

from __future__ import annotations


def test_cors_preflight_allows_local_frontend(client):
    response = client.options(
        "/api/v1/units",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "GET" in response.headers["access-control-allow-methods"]


def test_cors_does_not_allow_unknown_origin(client):
    response = client.options(
        "/api/v1/units",
        headers={
            "Origin": "https://example.invalid",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.headers.get("access-control-allow-origin") is None
