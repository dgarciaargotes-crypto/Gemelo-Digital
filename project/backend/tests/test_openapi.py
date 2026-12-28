"""Pruebas del contrato OpenAPI."""

from __future__ import annotations


def test_openapi_contains_phase_one_endpoints(client):
    response = client.get("/openapi.json")

    assert response.status_code == 200
    document = response.json()
    assert document["info"]["title"]
    assert "/health" in document["paths"]
    assert "/api/v1/units" in document["paths"]
    assert "get" in document["paths"]["/health"]
    assert "get" in document["paths"]["/api/v1/units"]
