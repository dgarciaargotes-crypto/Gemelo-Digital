"""Pruebas del inventario: alta, edición, búsqueda, alias y ciclo de vida."""

from __future__ import annotations

from app.models.asset import Asset
from sqlalchemy import func, select


def payload(**overrides):
    data = {
        "unit_code": "U1",
        "name": "Motor de prueba A",
        "equipment_family": "Familia de prueba",
        "plant_tag": "MOT-TEST-001",
        "manufacturer": "Fabricante de prueba",
        "model": "Modelo de prueba",
        "serial_number": "SERIE-TEST-001",
        "manufacturing_year": 2020,
        "location": "Sala de prueba",
        "description": "Registro sintético para pruebas.",
        "notes": None,
        "rated_power_kw": 100,
        "rated_voltage_v": 4160,
        "rated_current_a": 18.5,
        "frequency_hz": 60,
        "rated_speed_rpm": 1780,
        "power_factor": 0.89,
        "status": "in_service",
    }
    data.update(overrides)
    return data


def create_asset(client, **overrides):
    response = client.post("/api/v1/assets", json=payload(**overrides))
    assert response.status_code == 201, response.text
    return response.json()


def test_create_and_get_asset(client):
    created = create_asset(client)

    assert created["id"]
    assert created["unit"]["code"] == "U1"
    assert created["plant_tag"] == "MOT-TEST-001"
    assert created["verification_status"] == "pending"
    assert created["row_version"] == 1

    response = client.get(f"/api/v1/assets/{created['id']}")
    assert response.status_code == 200
    detail = response.json()
    assert detail["aliases"] == []
    assert detail["predecessor"] is None
    assert detail["successor"] is None


def test_unknown_unit_and_invalid_payload_are_rejected(client):
    response = client.post("/api/v1/assets", json=payload(unit_code="U9"))
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "unit_not_found"

    response = client.post("/api/v1/assets", json=payload(rated_power_kw=-1))
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_edit_uses_optimistic_version(client):
    created = create_asset(client)
    url = f"/api/v1/assets/{created['id']}"

    response = client.patch(
        url,
        json={"version": 1, "name": "Motor de prueba editado", "status": "maintenance"},
    )
    assert response.status_code == 200, response.text
    updated = response.json()
    assert updated["name"] == "Motor de prueba editado"
    assert updated["status"] == "maintenance"
    assert updated["row_version"] == 2

    stale = client.patch(url, json={"version": 1, "name": "Otro nombre"})
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "version_conflict"


def test_list_search_filters_sort_and_pagination(client):
    create_asset(client)
    second = create_asset(
        client,
        unit_code="U2",
        name="Motor de prueba B",
        plant_tag="MOT-TEST-002",
        manufacturer="Otro fabricante",
        location="Otra sala",
        status="out_of_service",
    )
    create_asset(
        client,
        name="Motor de prueba C",
        plant_tag=None,
        serial_number=None,
        status=None,
    )

    response = client.get("/api/v1/assets")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 3
    assert body["pages"] == 1
    assert [item["name"] for item in body["items"]] == [
        "Motor de prueba A",
        "Motor de prueba B",
        "Motor de prueba C",
    ]

    by_unit = client.get("/api/v1/assets", params={"unit": "U2"}).json()
    assert by_unit["total"] == 1
    assert by_unit["items"][0]["id"] == second["id"]

    by_status = client.get("/api/v1/assets", params={"status": "unregistered"}).json()
    assert by_status["total"] == 1
    assert by_status["items"][0]["status"] is None

    by_manufacturer = client.get(
        "/api/v1/assets", params={"manufacturer": "otro"}
    ).json()
    assert by_manufacturer["total"] == 1

    by_tag = client.get(
        "/api/v1/assets", params={"has_plant_tag": "false"}
    ).json()
    assert by_tag["total"] == 1

    searched = client.get("/api/v1/assets", params={"q": "MOT-TEST-002"}).json()
    assert searched["total"] == 1
    assert searched["items"][0]["id"] == second["id"]

    sorted_desc = client.get(
        "/api/v1/assets", params={"sort_by": "name", "sort_dir": "desc"}
    ).json()
    assert sorted_desc["items"][0]["name"] == "Motor de prueba C"

    paged = client.get(
        "/api/v1/assets", params={"page": 2, "page_size": 2}
    ).json()
    assert paged["page"] == 2
    assert paged["total"] == 3
    assert paged["pages"] == 2
    assert len(paged["items"]) == 1

    summary = client.get("/api/v1/assets/summary").json()
    assert summary["total"] == 3
    assert {item["code"]: item["count"] for item in summary["by_unit"]} == {
        "U1": 2,
        "U2": 1,
    }


def test_inventory_supports_more_than_thirty_assets(client):
    for index in range(35):
        create_asset(
            client,
            name=f"Motor de prueba {index:02d}",
            plant_tag=f"MOT-MANY-{index:03d}",
            serial_number=f"SERIE-MANY-{index:03d}",
        )

    response = client.get("/api/v1/assets", params={"page_size": 100})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 35
    assert len(body["items"]) == 35


def test_plant_tag_is_unique_only_among_active_assets(client):
    first = create_asset(client)
    duplicate = client.post("/api/v1/assets", json=payload(name="Duplicado"))
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "duplicate_plant_tag"

    retired = client.post(
        f"/api/v1/assets/{first['id']}/retire",
        json={"version": 1, "reason": "Retiro de prueba para heredar posición."},
    )
    assert retired.status_code == 200
    assert retired.json()["status"] == "retired"
    assert retired.json()["retired_at"]

    successor = create_asset(
        client,
        name="Motor sucesor de la misma posición",
        serial_number="SERIE-TEST-002",
    )
    assert successor["plant_tag"] == "MOT-TEST-001"

    again = client.post(
        f"/api/v1/assets/{first['id']}/retire",
        json={"version": 2, "reason": "Segundo retiro."},
    )
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "already_retired"


def test_aliases_are_separate_searchable_identifiers(client):
    first = create_asset(client)
    second = create_asset(
        client,
        name="Motor de prueba B",
        plant_tag="MOT-TEST-002",
        serial_number="SERIE-TEST-002",
    )
    url = f"/api/v1/assets/{first['id']}/aliases"

    response = client.post(url, json={"value": "M-101 histórico", "alias_type": "historical"})
    assert response.status_code == 201, response.text
    alias = response.json()
    assert alias["status"] == "pending"

    searched = client.get("/api/v1/assets", params={"q": "M-101"}).json()
    assert searched["total"] == 1
    assert searched["items"][0]["id"] == first["id"]

    duplicate = client.post(url, json={"value": "M-101 HISTORICO"})
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "alias_exists"

    ambiguous = client.post(
        f"/api/v1/assets/{second['id']}/aliases",
        json={"value": "MOT-TEST-001"},
    )
    assert ambiguous.status_code == 409
    assert ambiguous.json()["error"]["code"] == "alias_ambiguous"

    verified = client.patch(
        f"{url}/{alias['id']}", json={"status": "verified", "source": "Placa física"}
    )
    assert verified.status_code == 200
    assert verified.json()["status"] == "verified"
    assert verified.json()["verified_by"] == "demo-local"

    detail = client.get(f"/api/v1/assets/{first['id']}").json()
    assert len(detail["aliases"]) == 1

    audit = client.get(f"/api/v1/assets/{first['id']}/audit").json()
    actions = {item["action"] for item in audit["items"]}
    assert {"asset_created", "alias_created", "alias_status_changed"} <= actions


def test_replacement_preserves_separate_histories(client):
    predecessor = create_asset(client)
    client.post(
        f"/api/v1/assets/{predecessor['id']}/aliases",
        json={"value": "Alias exclusivo del predecesor"},
    )
    client.post(
        f"/api/v1/assets/{predecessor['id']}/retire",
        json={"version": 1, "reason": "Fin de vida útil."},
    )

    response = client.post(
        f"/api/v1/assets/{predecessor['id']}/replacement",
        json={
            "new_asset": payload(
                name="Motor sucesor",
                serial_number="SERIE-SUCESOR-001",
            ),
            "reason": "Reemplazo por falla.",
        },
    )
    assert response.status_code == 201, response.text
    replacement = response.json()
    successor_id = replacement["successor"]["id"]
    assert successor_id != predecessor["id"]

    predecessor_detail = client.get(f"/api/v1/assets/{predecessor['id']}").json()
    successor_detail = client.get(f"/api/v1/assets/{successor_id}").json()
    assert predecessor_detail["successor"]["id"] == successor_id
    assert successor_detail["predecessor"]["id"] == predecessor["id"]
    assert len(predecessor_detail["aliases"]) == 1
    assert successor_detail["aliases"] == []

    predecessor_audit = client.get(
        f"/api/v1/assets/{predecessor['id']}/audit"
    ).json()["items"]
    successor_audit = client.get(f"/api/v1/assets/{successor_id}/audit").json()[
        "items"
    ]
    assert any(item["action"] == "asset_replacement_registered" for item in predecessor_audit)
    assert all(item["action"] != "alias_created" for item in successor_audit)
    assert {item["action"] for item in successor_audit} >= {
        "asset_created_as_replacement"
    }

    duplicate = client.post(
        f"/api/v1/assets/{predecessor['id']}/replacement",
        json={"new_asset": payload(name="Otro sucesor", serial_number="SERIE-OTRA")},
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "replacement_exists"

    not_retired = create_asset(
        client,
        name="Motor activo",
        plant_tag="MOT-TEST-003",
        serial_number="SERIE-TEST-003",
    )
    blocked = client.post(
        f"/api/v1/assets/{not_retired['id']}/replacement",
        json={"new_asset": payload(name="Sucesor inválido", serial_number="SERIE-X")},
    )
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "predecessor_not_retired"


def test_retired_asset_cannot_be_deleted_physically(app, client):
    created = create_asset(client)
    client.post(
        f"/api/v1/assets/{created['id']}/retire",
        json={"version": 1, "reason": "Retiro de prueba."},
    )

    with app.state.session_factory() as session:
        count = session.scalar(select(func.count()).select_from(Asset))
        assert count == 1

    response = client.delete(f"/api/v1/assets/{created['id']}")
    assert response.status_code == 405
