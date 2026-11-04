"""Pruebas del formato uniforme de errores."""

from __future__ import annotations


def test_unknown_route_returns_structured_404(client):
    response = client.get("/ruta-inexistente")

    assert response.status_code == 404
    body = response.json()
    assert body["error"]["code"] == "not_found"
    assert body["error"]["message"] == "Recurso no encontrado"
