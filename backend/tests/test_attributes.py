"""Pruebas de DATA_MOTOR: catálogo, valores con fuente, verificación e historial."""

from __future__ import annotations

from app.core.config import Settings
from app.main import create_app
from fastapi.testclient import TestClient

from test_assets import create_asset

ASSETS = "/api/v1/assets"
DEFINITIONS = "/api/v1/attribute-definitions"
SOURCE = {"source_type": "nameplate", "source_reference": "Placa sintética de prueba"}


def attribute(client, asset_id, key):
    items = client.get(f"{ASSETS}/{asset_id}/attributes").json()["items"]
    return next(item for item in items if item["definition"]["key"] == key)


def put_value(client, asset_id, key, value, **extra):
    return client.put(
        f"{ASSETS}/{asset_id}/attributes/{key}", json={"value": value, **SOURCE, **extra}
    )


def test_catalog_is_seeded_and_asset_starts_without_values(client):
    asset = create_asset(client)
    items = client.get(f"{ASSETS}/{asset['id']}/attributes").json()["items"]

    assert len(items) >= 15
    assert {"electrical", "mechanical", "manufacturer"} <= {
        item["definition"]["category"] for item in items
    }
    assert all(item["current"] is None for item in items)


def test_new_attribute_needs_no_schema_change(client):
    response = client.post(
        DEFINITIONS,
        json={
            "key": "custom_test_field",
            "label": "Dato nuevo",
            "category": "other",
            "data_type": "text",
        },
    )
    assert response.status_code == 201, response.text
    asset = create_asset(client)

    saved = put_value(client, asset["id"], "custom_test_field", "Valor sintético")
    assert saved.status_code == 200, saved.text
    assert attribute(client, asset["id"], "custom_test_field")["current"]["value"] == (
        "Valor sintético"
    )


def test_duplicate_key_and_inconsistent_definition_are_rejected(client):
    base = {"key": "motor_type", "label": "Repetido", "category": "other", "data_type": "text"}
    assert client.post(DEFINITIONS, json=base).status_code == 409
    invalid = {**base, "key": "nuevo", "data_type": "enum"}
    assert client.post(DEFINITIONS, json=invalid).status_code == 422
    ranged = {**base, "key": "nuevo", "min_value": 1}
    assert client.post(DEFINITIONS, json=ranged).status_code == 422
    assert client.post(DEFINITIONS, json={**base, "key": "Mala Clave"}).status_code == 422


def test_values_are_validated_by_definition(client):
    asset_id = create_asset(client)["id"]

    assert put_value(client, asset_id, "rated_efficiency_pct", 94.5).status_code == 200
    cases = [
        ("rated_efficiency_pct", 120),
        ("rated_efficiency_pct", "abc"),
        ("rated_efficiency_pct", True),
        ("phases", 2.5),
        ("insulation_class", "Z"),
        ("installation_date", "03/11/2026"),
        ("motor_type", "   "),
    ]
    for key, value in cases:
        response = put_value(client, asset_id, key, value)
        assert response.status_code == 422, (key, value, response.text)
        assert response.json()["error"]["code"] == "invalid_attribute_value"

    assert put_value(client, asset_id, "insulation_class", "F").status_code == 200
    assert put_value(client, asset_id, "phases", 3).status_code == 200
    assert put_value(client, asset_id, "installation_date", "2019-05-20").status_code == 200
    assert put_value(client, asset_id, "no_existe", "x").status_code == 404


def test_decimal_keeps_the_exact_written_value(client):
    asset_id = create_asset(client)["id"]
    put_value(client, asset_id, "rated_efficiency_pct", "94,75")
    assert attribute(client, asset_id, "rated_efficiency_pct")["current"]["value"] == "94.75"


def test_source_is_mandatory(client):
    asset_id = create_asset(client)["id"]
    url = f"{ASSETS}/{asset_id}/attributes/motor_type"

    assert client.put(url, json={"value": "Inducción"}).status_code == 422
    response = client.put(
        url, json={"value": "Inducción", "source_type": "manual", "source_reference": "  "}
    )
    assert response.status_code == 422


def test_unit_without_defined_conversion_is_rejected(client):
    asset_id = create_asset(client)["id"]
    response = put_value(
        client, asset_id, "weight_kg", 2200, original_value="4850", original_unit="lb"
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "unit_conversion_undefined"

    same = put_value(
        client, asset_id, "weight_kg", 2200, original_value="2200", original_unit="KG"
    )
    assert same.status_code == 200, same.text
    assert same.json()["original_value"] == "2200"
    assert same.json()["original_unit"] == "KG"


def test_correction_needs_version_and_resets_verification(client):
    asset_id = create_asset(client)["id"]
    first = put_value(client, asset_id, "frame", "Carcasa A").json()
    url = f"{ASSETS}/{asset_id}/attributes/frame"

    verified = client.post(
        f"{url}/review", json={"status": "verified", "version": first["row_version"]}
    ).json()
    assert verified["verification_status"] == "verified"
    assert verified["verified_by"] == "demo-local"
    assert verified["verified_at"] is not None

    stale = put_value(client, asset_id, "frame", "Carcasa B", version=first["row_version"])
    assert stale.status_code == 409

    corrected = put_value(
        client, asset_id, "frame", "Carcasa B", version=verified["row_version"], reason="Errata"
    ).json()
    assert corrected["verification_status"] == "pending"
    assert corrected["verified_at"] is None


def test_history_keeps_every_change_with_actor(client):
    asset_id = create_asset(client)["id"]
    first = put_value(client, asset_id, "frame", "Carcasa A").json()
    put_value(
        client,
        asset_id,
        "frame",
        "Carcasa B",
        version=first["row_version"],
        reason="Corrección de lectura",
    )
    current = attribute(client, asset_id, "frame")["current"]
    rejected = client.post(
        f"{ASSETS}/{asset_id}/attributes/frame/review",
        json={"status": "rejected", "version": current["row_version"], "reason": "Placa ilegible"},
    )
    assert rejected.status_code == 200, rejected.text

    items = client.get(f"{ASSETS}/{asset_id}/attributes/frame/history").json()["items"]
    assert [item["action"] for item in items] == ["rejected", "updated", "created"]
    assert items[1]["before"]["value"] == "Carcasa A"
    assert items[1]["after"]["value"] == "Carcasa B"
    assert items[1]["reason"] == "Corrección de lectura"
    assert all(item["actor"] == "demo-local" for item in items)
    actions = [e["action"] for e in client.get(f"{ASSETS}/{asset_id}/audit").json()["items"]]
    assert "attribute_rejected" in actions and "attribute_recorded" in actions


def test_rejection_requires_reason(client):
    asset_id = create_asset(client)["id"]
    value = put_value(client, asset_id, "frame", "Carcasa A").json()
    response = client.post(
        f"{ASSETS}/{asset_id}/attributes/frame/review",
        json={"status": "rejected", "version": value["row_version"]},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "reason_required"


def test_asset_verification_requires_all_values_verified(client):
    asset = create_asset(client)
    asset_id = asset["id"]
    url = f"{ASSETS}/{asset_id}/verification"

    empty = client.post(url, json={"status": "verified", "version": asset["row_version"]})
    assert empty.status_code == 409
    assert empty.json()["error"]["code"] == "attributes_not_verified"

    value = put_value(client, asset_id, "frame", "Carcasa A").json()
    pending = client.post(url, json={"status": "verified", "version": asset["row_version"]})
    assert pending.status_code == 409

    client.post(
        f"{ASSETS}/{asset_id}/attributes/frame/review",
        json={"status": "verified", "version": value["row_version"]},
    )
    response = client.post(url, json={"status": "verified", "version": asset["row_version"]})
    assert response.status_code == 200, response.text
    assert response.json()["verification_status"] == "verified"
    assert client.get(f"{ASSETS}/{asset_id}").json()["verification_status"] == "verified"


def test_retired_asset_rejects_attribute_changes_but_stays_readable(client):
    asset = create_asset(client)
    put_value(client, asset["id"], "frame", "Carcasa A")
    retired = client.post(
        f"{ASSETS}/{asset['id']}/retire",
        json={"version": asset["row_version"], "reason": "Motivo de prueba"},
    )
    assert retired.status_code == 200

    response = put_value(client, asset["id"], "ip_rating", "IP55")
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "asset_retired"
    assert attribute(client, asset["id"], "frame")["current"]["value"] == "Carcasa A"


def test_replacement_does_not_copy_attributes(client):
    asset = create_asset(client)
    put_value(client, asset["id"], "frame", "Carcasa del predecesor")
    client.post(
        f"{ASSETS}/{asset['id']}/retire",
        json={"version": asset["row_version"], "reason": "Motivo de prueba"},
    )
    replacement = client.post(
        f"{ASSETS}/{asset['id']}/replacement",
        json={"new_asset": {"unit_code": "U1", "name": "Motor sucesor"}},
    )
    assert replacement.status_code == 201, replacement.text
    successor_id = replacement.json()["successor"]["id"]

    items = client.get(f"{ASSETS}/{successor_id}/attributes").json()["items"]
    assert all(item["current"] is None for item in items)
    assert attribute(client, asset["id"], "frame")["current"]["value"] == "Carcasa del predecesor"


def test_family_scope_and_deactivation(client):
    definition = client.post(
        DEFINITIONS,
        json={
            "key": "solo_ventiladores",
            "label": "Solo ventiladores",
            "category": "other",
            "data_type": "text",
            "equipment_families": ["Ventilador de aire primario"],
        },
    ).json()
    pump = create_asset(client, equipment_family="Bomba")
    fan = create_asset(
        client,
        equipment_family="ventilador de aire primario",
        plant_tag="TAG-FAN",
        serial_number="FAN",
    )

    assert put_value(client, pump["id"], "solo_ventiladores", "x").status_code == 422
    assert put_value(client, fan["id"], "solo_ventiladores", "x").status_code == 200

    patched = client.patch(f"{DEFINITIONS}/{definition['id']}", json={"is_active": False})
    assert patched.status_code == 200
    assert put_value(client, fan["id"], "solo_ventiladores", "y").status_code == 409
    # El valor ya registrado no desaparece de la ficha.
    assert attribute(client, fan["id"], "solo_ventiladores")["current"]["value"] == "x"
    items = client.get(f"{ASSETS}/{pump['id']}/attributes").json()["items"]
    keys = [item["definition"]["key"] for item in items]
    assert "solo_ventiladores" not in keys


def test_values_persist_after_restart(app, client):
    asset_id = create_asset(client)["id"]
    put_value(client, asset_id, "frame", "Carcasa persistente")

    restarted = create_app(
        Settings(
            database_url=str(app.state.engine.url),
            environment="test",
            cors_origins="http://localhost:5173",
        )
    )
    with TestClient(restarted) as second:
        assert attribute(second, asset_id, "frame")["current"]["value"] == "Carcasa persistente"
    restarted.state.engine.dispose()
