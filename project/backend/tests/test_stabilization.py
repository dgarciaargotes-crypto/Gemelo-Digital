"""Regresiones de los defectos D1 a D5 de la auditoría de la Fase 3."""

from __future__ import annotations

from datetime import UTC, datetime

from test_assets import create_asset

ASSETS = "/api/v1/assets"
IMPORTS = f"{ASSETS}/imports"
HEADER = "clave_importacion_temporal;unidad;nombre_motor;tag_oficial_planta\n"


def retire(client, asset):
    response = client.post(
        f"{ASSETS}/{asset['id']}/retire",
        json={"version": asset["row_version"], "reason": "Motivo de prueba"},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_retired_asset_cannot_be_reactivated_or_edited(client):
    retired = retire(client, create_asset(client, plant_tag="TAG-D1", serial_number="D1"))
    url = f"{ASSETS}/{retired['id']}"

    for change in ({"status": "in_service"}, {"name": "Nombre nuevo"}, {"status": None}):
        response = client.patch(url, json={"version": retired["row_version"], **change})
        assert response.status_code == 409, response.text
        assert response.json()["error"]["code"] == "asset_retired"

    current = client.get(url).json()
    assert current["status"] == "retired"
    assert current["retired_at"] is not None
    assert current["name"] == retired["name"]


def test_retired_tag_stays_available_only_for_one_active_asset(client):
    retire(client, create_asset(client, plant_tag="TAG-D1B", serial_number="D1B"))
    successor = create_asset(client, plant_tag="TAG-D1B", serial_number="D1C")
    assert successor["plant_tag"] == "TAG-D1B"
    response = client.post(ASSETS, json={"unit_code": "U2", "name": "Otro", "plant_tag": "tag-d1b"})
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "duplicate_plant_tag"


def test_tag_cannot_repeat_identifier_of_another_active_asset(client):
    owner = create_asset(client, plant_tag="TAG-D2", serial_number="D2")
    alias = client.post(f"{ASSETS}/{owner['id']}/aliases", json={"value": "Código histórico"})
    assert alias.status_code == 201

    created = client.post(
        ASSETS, json={"unit_code": "U1", "name": "Motor nuevo", "plant_tag": "CODIGO HISTORICO"}
    )
    assert created.status_code == 409
    assert created.json()["error"]["code"] == "plant_tag_ambiguous"

    other = client.post(ASSETS, json={"unit_code": "U1", "name": "Motor libre"}).json()
    edited = client.patch(
        f"{ASSETS}/{other['id']}", json={"version": 1, "plant_tag": "código histórico"}
    )
    assert edited.status_code == 409
    assert edited.json()["error"]["code"] == "plant_tag_ambiguous"

    # El propio motor sí puede adoptar su alias como tag oficial.
    own = client.patch(
        f"{ASSETS}/{owner['id']}",
        json={"version": owner["row_version"], "plant_tag": "Código histórico"},
    )
    assert own.status_code == 200, own.text


def test_import_flags_tag_that_matches_another_asset_alias(client):
    owner = create_asset(client, plant_tag="TAG-D2B", serial_number="D2B")
    client.post(f"{ASSETS}/{owner['id']}/aliases", json={"value": "ALIAS-IMPORT"})

    content = (HEADER + "IMP-1;U1;Motor importado;ALIAS-IMPORT\n").encode()
    response = client.post(IMPORTS, files={"file": ("motores.csv", content, "text/csv")})

    assert response.status_code == 201, response.text
    row = response.json()["rows"][0]
    assert row["status"] == "duplicate"
    assert row["duplicate_kind"] == "plant_tag_alias_db"
    assert row["duplicate_asset_id"] == owner["id"]


def test_rejected_alias_stops_blocking_and_leaves_search(client):
    owner = create_asset(client, plant_tag="TAG-D4", serial_number="D4")
    alias = client.post(f"{ASSETS}/{owner['id']}/aliases", json={"value": "ALIAS-ERRADO"}).json()
    assert client.get(ASSETS, params={"q": "alias-errado"}).json()["total"] == 1

    response = client.patch(
        f"{ASSETS}/{owner['id']}/aliases/{alias['id']}", json={"status": "rejected"}
    )
    assert response.status_code == 200, response.text
    assert client.get(ASSETS, params={"q": "alias-errado"}).json()["total"] == 0

    created = client.post(
        ASSETS, json={"unit_code": "U1", "name": "Motor correcto", "plant_tag": "ALIAS-ERRADO"}
    )
    assert created.status_code == 201, created.text


def test_search_treats_wildcards_as_text(client):
    create_asset(client, plant_tag="TAG-D5", serial_number="D5")
    assert client.get(ASSETS, params={"q": "%"}).json()["total"] == 0
    assert client.get(ASSETS, params={"q": "_"}).json()["total"] == 0
    assert client.get(ASSETS, params={"manufacturer": "%"}).json()["total"] == 0


def test_timestamps_are_returned_in_utc_with_zone(client):
    before = datetime.now(UTC)
    asset = create_asset(client, plant_tag="TAG-D3", serial_number="D3")
    stamp = datetime.fromisoformat(asset["created_at"])

    assert stamp.tzinfo is not None
    assert stamp.utcoffset().total_seconds() == 0
    assert abs((stamp - before).total_seconds()) < 60
    detail = client.get(f"{ASSETS}/{asset['id']}").json()
    assert detail["created_at"].endswith(("Z", "+00:00"))
    audit = client.get(f"{ASSETS}/{asset['id']}/audit").json()
    assert audit["items"][0]["occurred_at"].endswith(("Z", "+00:00"))


def test_timestamp_with_offset_is_stored_as_the_same_instant(client):
    retired = retire(client, create_asset(client, plant_tag="TAG-D3B", serial_number="D3B"))
    response = client.post(
        f"{ASSETS}/{retired['id']}/replacement",
        json={
            "new_asset": {"unit_code": "U1", "name": "Motor sucesor"},
            "replaced_at": "2026-11-03T22:00:00-05:00",
        },
    )
    assert response.status_code == 201, response.text
    assert datetime.fromisoformat(response.json()["replaced_at"]) == datetime(
        2026, 11, 4, 3, 0, tzinfo=UTC
    )
