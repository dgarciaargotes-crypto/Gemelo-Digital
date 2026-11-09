"""PRUEBA_MOTOR, Hito 3A: núcleo de pruebas.

Todos los datos son sintéticos de DEMOSTRACIÓN. Los códigos llevan el prefijo
DEMO_ y los valores no corresponden a ningún motor ni informe real.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.core.config import Settings
from app.main import create_app
from fastapi.testclient import TestClient

API = "/api/v1"
NOW = datetime.now(UTC).replace(microsecond=0)


def iso(days_ago: float = 1) -> str:
    return (NOW - timedelta(days=days_ago)).isoformat()


def make_asset(client, name="Motor DEMO A", tag="DEMO-TAG-A"):
    response = client.post(
        f"{API}/assets", json={"unit_code": "U1", "name": name, "plant_tag": tag}
    )
    assert response.status_code == 201, response.text
    return response.json()


def demo_type(client, code="DEMO_IR", **overrides):
    body = {
        "code": code,
        "name": "Resistencia de aislamiento (DEMO)",
        "category": "electrical",
        "modality": "offline",
        "description": "Tipo sintético de demostración para pruebas automatizadas.",
        "parameters": [
            {
                "code": "IR",
                "name": "Resistencia de aislamiento",
                "data_type": "decimal",
                "quantity": "resistance",
                "default_unit": "MΩ",
                "is_required": True,
                "uses_phase": True,
                "uses_elapsed_time": True,
                "informative_min": "0",
                "informative_max": "1000000",
            },
            {
                "code": "TEST_VOLTAGE",
                "name": "Tensión de prueba",
                "data_type": "decimal",
                "quantity": "voltage",
                "default_unit": "V",
                "is_required": True,
            },
            {
                "code": "PI",
                "name": "Índice de polarización",
                "data_type": "decimal",
                "quantity": "dimensionless",
                "value_kind": "calculated",
                "uses_phase": True,
            },
            {
                "code": "WINDING_STATE",
                "name": "Estado visual del devanado",
                "data_type": "enum",
                "enum_options": ["Limpio", "Contaminado"],
            },
            {
                "code": "READINGS",
                "name": "Lectura libre",
                "data_type": "decimal",
                "quantity": "resistance",
                "allows_multiple": True,
            },
        ],
    }
    body.update(overrides)
    response = client.post(f"{API}/test-types", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def new_execution(client, asset_id, type_id, days_ago=1, **fields):
    body = {
        "test_type_id": type_id,
        "executed_at": iso(days_ago),
        "responsible_name": "Técnico DEMO",
        "instrument_name": "Megóhmetro DEMO",
        "instrument_serial": "DEMO-SN-1",
        "ambient_temperature_value": "28.5",
        "ambient_temperature_unit": "°C",
        "relative_humidity_pct": "70",
        **fields,
    }
    response = client.post(f"{API}/assets/{asset_id}/test-executions", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def add(client, execution, *measurements, expect=201):
    response = client.post(
        f"{API}/test-executions/{execution['id']}/measurements",
        json={"version": execution["row_version"], "measurements": list(measurements)},
    )
    assert response.status_code == expect, response.text
    return response.json()


def basic_values(client, execution):
    return add(
        client,
        execution,
        {
            "parameter_code": "IR",
            "value": "1500",
            "unit": "MΩ",
            "phase": "U",
            "elapsed_seconds": 60,
        },
        {"parameter_code": "TEST_VOLTAGE", "value": "5", "unit": "kV"},
    )


def submit(client, execution, expect=200):
    response = client.post(
        f"{API}/test-executions/{execution['id']}/submit",
        json={"version": execution["row_version"]},
    )
    assert response.status_code == expect, response.text
    return response.json()


def approve(client, execution, reviewer="Ingeniero Revisor DEMO", expect=200):
    response = client.post(
        f"{API}/test-executions/{execution['id']}/approve",
        json={"version": execution["row_version"], "reviewer_name": reviewer},
    )
    assert response.status_code == expect, response.text
    return response.json()


def approved_execution(client, asset, test_type, days_ago=1):
    execution = basic_values(client, new_execution(client, asset["id"], test_type["id"], days_ago))
    return approve(client, submit(client, execution))


# --- 1, 2 y 18: crear, asociar al motor correcto, consultar las del motor -----


def test_creates_draft_linked_to_the_right_asset(client):
    asset = make_asset(client)
    other = make_asset(client, name="Motor DEMO B", tag="DEMO-TAG-B")
    test_type = demo_type(client)
    execution = new_execution(client, asset["id"], test_type["id"])

    assert execution["status"] == "draft"
    assert execution["asset"]["id"] == asset["id"]
    assert execution["modality"] == "offline"
    assert execution["revision_number"] == 1
    assert execution["is_official"] is False
    assert execution["missing_required"] == ["IR", "TEST_VOLTAGE"]
    assert execution["executed_at"].endswith("+00:00") or execution["executed_at"].endswith("Z")

    mine = client.get(f"{API}/assets/{asset['id']}/test-executions").json()
    theirs = client.get(f"{API}/assets/{other['id']}/test-executions").json()
    assert [item["id"] for item in mine["items"]] == [execution["id"]]
    assert theirs["total"] == 0


def test_unknown_asset_or_type_is_rejected(client):
    test_type = demo_type(client)
    response = client.post(
        f"{API}/assets/no-existe/test-executions",
        json={"test_type_id": test_type["id"], "executed_at": iso(), "responsible_name": "DEMO"},
    )
    assert response.status_code == 404
    asset = make_asset(client)
    response = client.post(
        f"{API}/assets/{asset['id']}/test-executions",
        json={"test_type_id": "no-existe", "executed_at": iso(), "responsible_name": "DEMO"},
    )
    assert response.status_code == 404


def test_execution_cannot_be_moved_to_another_asset(client):
    asset = make_asset(client)
    other = make_asset(client, name="Motor DEMO B", tag="DEMO-TAG-B")
    execution = new_execution(client, asset["id"], demo_type(client)["id"])
    response = client.patch(
        f"{API}/test-executions/{execution['id']}",
        json={"version": execution["row_version"], "asset_id": other["id"]},
    )
    assert response.status_code == 422
    assert client.get(f"{API}/test-executions/{execution['id']}").json()["asset_id"] == asset["id"]


def test_dates_need_zone_and_cannot_be_future(client):
    asset = make_asset(client)
    test_type = demo_type(client)
    naive = client.post(
        f"{API}/assets/{asset['id']}/test-executions",
        json={
            "test_type_id": test_type["id"],
            "executed_at": "2026-01-10T08:00:00",
            "responsible_name": "DEMO",
        },
    )
    assert naive.status_code == 422
    future = client.post(
        f"{API}/assets/{asset['id']}/test-executions",
        json={
            "test_type_id": test_type["id"],
            "executed_at": (NOW + timedelta(days=2)).isoformat(),
            "responsible_name": "DEMO",
        },
    )
    assert future.json()["error"]["code"] == "executed_in_future"


def test_bogota_time_is_kept_as_the_same_instant(client):
    asset = make_asset(client)
    execution = new_execution(
        client,
        asset["id"],
        demo_type(client)["id"],
        executed_at="2026-01-10T23:30:00-05:00",
    )
    stored = datetime.fromisoformat(execution["executed_at"])
    assert stored == datetime(2026, 1, 11, 4, 30, tzinfo=UTC)


# --- 3, 4, 5, 11 y 12: parámetros, varios valores, fases, datos y unidades ----


def test_registers_several_parameters_and_values_per_phase(client):
    asset = make_asset(client)
    execution = new_execution(client, asset["id"], demo_type(client)["id"])
    result = add(
        client,
        execution,
        {
            "parameter_code": "IR",
            "value": "1500",
            "unit": "MΩ",
            "phase": "U",
            "elapsed_seconds": 60,
        },
        {
            "parameter_code": "IR",
            "value": "1480",
            "unit": "MΩ",
            "phase": "V",
            "elapsed_seconds": 60,
        },
        {
            "parameter_code": "IR",
            "value": "1.52",
            "unit": "GΩ",
            "phase": "W",
            "elapsed_seconds": 60,
        },
        {
            "parameter_code": "IR",
            "value": "3100",
            "unit": "MΩ",
            "phase": "U",
            "elapsed_seconds": 600,
        },
        {"parameter_code": "TEST_VOLTAGE", "value": "5", "unit": "kV"},
        {"parameter_code": "WINDING_STATE", "value": "limpio"},
    )
    values = {
        (m["parameter_code"], m["phase"], m["elapsed_seconds"]): m for m in result["measurements"]
    }
    assert len(result["measurements"]) == 6
    assert result["missing_required"] == []
    phase_w = values[("IR", "W", "60")]
    assert phase_w["raw_value"] == "1.52" and phase_w["unit"] == "GΩ"
    assert phase_w["normalized_value"] == "1520000000" and phase_w["normalized_unit"] == "Ω"
    assert values[("WINDING_STATE", None, None)]["value"] == "Limpio"
    assert values[("TEST_VOLTAGE", None, None)]["normalized_value"] == "5000"


def test_keeps_original_text_and_unit_spelling(client):
    asset = make_asset(client)
    execution = new_execution(client, asset["id"], demo_type(client)["id"])
    result = add(
        client,
        execution,
        {
            "parameter_code": "IR",
            "value": "1,5",
            "raw_value": "1,5 GOhm",
            "unit": "GOhm",
            "phase": "U",
            "origin": "transcribed_report",
            "source_reference": "Informe DEMO-001",
            "source_locator": "Página 3, tabla 2",
        },
    )
    measurement = result["measurements"][0]
    assert measurement["raw_value"] == "1,5 GOhm"
    assert measurement["raw_unit"] == "GOhm"
    assert measurement["unit"] == "GΩ"
    assert measurement["value"] == "1.5"
    assert measurement["origin"] == "transcribed_report"
    assert measurement["source_locator"] == "Página 3, tabla 2"


def test_rejects_incompatible_data(client):
    asset = make_asset(client)
    execution = new_execution(client, asset["id"], demo_type(client)["id"])
    cases = [
        ({"parameter_code": "IR", "value": "alto", "unit": "MΩ"}, "invalid_value"),
        ({"parameter_code": "IR", "value": "1,500.5", "unit": "MΩ"}, "invalid_value"),
        ({"parameter_code": "IR", "value": "NaN", "unit": "MΩ"}, "invalid_value"),
        ({"parameter_code": "WINDING_STATE", "value": "Húmedo"}, "invalid_option"),
        (
            {"parameter_code": "WINDING_STATE", "value": "Limpio", "unit": "V"},
            "unit_not_applicable",
        ),
        (
            {"parameter_code": "TEST_VOLTAGE", "value": "5", "unit": "kV", "phase": "U"},
            "field_not_applicable",
        ),
        ({"parameter_code": "NO_EXISTE", "value": "1"}, "unknown_parameter"),
        ({"parameter_code": "PI", "value": "2.1", "unit": "1"}, "calculated_requires_source"),
    ]
    for measurement, code in cases:
        response = client.post(
            f"{API}/test-executions/{execution['id']}/measurements",
            json={"version": execution["row_version"], "measurements": [measurement]},
        )
        assert response.status_code == 422, (measurement, response.text)
        assert response.json()["error"]["code"] == code, measurement
    detail = client.get(f"{API}/test-executions/{execution['id']}").json()
    assert detail["measurements"] == []


def test_validates_units_against_the_parameter_quantity(client):
    asset = make_asset(client)
    execution = new_execution(client, asset["id"], demo_type(client)["id"])
    for unit, code in [("kV", "invalid_unit"), (None, "unit_required"), ("mohm", "invalid_unit")]:
        body = {"parameter_code": "IR", "value": "10", "phase": "U"}
        if unit:
            body["unit"] = unit
        response = client.post(
            f"{API}/test-executions/{execution['id']}/measurements",
            json={"version": execution["row_version"], "measurements": [body]},
        )
        assert response.status_code == 422
        assert response.json()["error"]["code"] == code, unit
    units = client.get(f"{API}/measurement-units").json()
    resistance = next(item for item in units if item["code"] == "resistance")
    assert {"Ω", "kΩ", "MΩ", "GΩ"} <= {unit["symbol"] for unit in resistance["units"]}


def test_transcribed_value_needs_its_report(client):
    asset = make_asset(client)
    execution = new_execution(client, asset["id"], demo_type(client)["id"])
    response = client.post(
        f"{API}/test-executions/{execution['id']}/measurements",
        json={
            "version": execution["row_version"],
            "measurements": [
                {"parameter_code": "IR", "value": "1", "unit": "MΩ", "origin": "transcribed_report"}
            ],
        },
    )
    assert response.status_code == 422


def test_calculated_value_from_report_is_kept_as_transcribed(client):
    asset = make_asset(client)
    execution = new_execution(client, asset["id"], demo_type(client)["id"])
    result = add(
        client,
        execution,
        {
            "parameter_code": "PI",
            "value": "2.1",
            "phase": "U",
            "origin": "transcribed_report",
            "source_reference": "Informe DEMO-002",
        },
    )
    measurement = result["measurements"][0]
    assert measurement["value_kind"] == "calculated"
    assert measurement["origin"] == "transcribed_report"
    assert measurement["unit"] == "1"


def test_duplicate_reading_is_rejected_unless_multiple_allowed(client):
    asset = make_asset(client)
    execution = new_execution(client, asset["id"], demo_type(client)["id"])
    execution = add(
        client,
        execution,
        {"parameter_code": "IR", "value": "1", "unit": "MΩ", "phase": "U", "elapsed_seconds": 60},
    )
    duplicate = client.post(
        f"{API}/test-executions/{execution['id']}/measurements",
        json={
            "version": execution["row_version"],
            "measurements": [
                {
                    "parameter_code": "IR",
                    "value": "2",
                    "unit": "MΩ",
                    "phase": "u",
                    "elapsed_seconds": "60.0",
                }
            ],
        },
    )
    assert duplicate.status_code == 409
    execution = add(
        client,
        execution,
        {"parameter_code": "READINGS", "value": "1", "unit": "MΩ"},
        {"parameter_code": "READINGS", "value": "1", "unit": "MΩ"},
    )
    assert len(execution["measurements"]) == 3


def test_informative_range_only_flags_and_never_blocks(client):
    asset = make_asset(client)
    execution = new_execution(client, asset["id"], demo_type(client)["id"])
    result = add(
        client,
        execution,
        {"parameter_code": "IR", "value": "2", "unit": "TΩ", "phase": "U"},
        {"parameter_code": "TEST_VOLTAGE", "value": "5", "unit": "kV"},
    )
    flagged = next(m for m in result["measurements"] if m["parameter_code"] == "IR")
    assert flagged["out_of_informative_range"] is True
    approved = approve(client, submit(client, result))
    assert approved["status"] == "approved"


# --- 13, 14: aprobar y rechazar ----------------------------------------------


def test_submit_requires_required_parameters(client):
    asset = make_asset(client)
    execution = new_execution(client, asset["id"], demo_type(client)["id"])
    empty = submit(client, execution, expect=422)
    assert empty["error"]["code"] == "no_measurements"
    execution = add(client, execution, {"parameter_code": "IR", "value": "1", "unit": "MΩ"})
    missing = submit(client, execution, expect=422)
    assert missing["error"]["code"] == "missing_required_parameters"
    assert "TEST_VOLTAGE" in missing["error"]["message"]


def test_approve_requires_reviewer_and_marks_self_review(client):
    asset = make_asset(client)
    test_type = demo_type(client)
    pending = submit(
        client, basic_values(client, new_execution(client, asset["id"], test_type["id"]))
    )
    assert pending["status"] == "pending_review"
    no_name = client.post(
        f"{API}/test-executions/{pending['id']}/approve", json={"version": pending["row_version"]}
    )
    assert no_name.status_code == 422

    own = approve(client, pending, reviewer="  técnico   demo ")
    assert own["status"] == "approved"
    assert own["self_review"] is True
    assert own["is_official"] is True

    other = submit(
        client, basic_values(client, new_execution(client, asset["id"], test_type["id"]))
    )
    independent = approve(client, other, reviewer="Ingeniera Revisora DEMO")
    assert independent["self_review"] is False
    assert independent["reviewer_name"] == "Ingeniera Revisora DEMO"


def test_self_review_also_matches_who_recorded_it(client):
    asset = make_asset(client)
    execution = new_execution(
        client, asset["id"], demo_type(client)["id"], recorded_by_name="Digitador DEMO"
    )
    approved = approve(client, submit(client, basic_values(client, execution)), "Digitador DEMO")
    assert approved["self_review"] is True


def test_reject_requires_reason_and_keeps_the_record(client):
    asset = make_asset(client)
    pending = submit(
        client, basic_values(client, new_execution(client, asset["id"], demo_type(client)["id"]))
    )
    no_reason = client.post(
        f"{API}/test-executions/{pending['id']}/reject",
        json={"version": pending["row_version"], "reviewer_name": "Revisor DEMO"},
    )
    assert no_reason.status_code == 422
    rejected = client.post(
        f"{API}/test-executions/{pending['id']}/reject",
        json={
            "version": pending["row_version"],
            "reviewer_name": "Revisor DEMO",
            "reason": "Tensión de prueba no corresponde al procedimiento.",
        },
    ).json()
    assert rejected["status"] == "rejected"
    assert rejected["is_official"] is False
    assert rejected["review_note"].startswith("Tensión de prueba")
    assert len(rejected["measurements"]) == 2


def test_only_drafts_change_and_transitions_are_ordered(client):
    asset = make_asset(client)
    pending = submit(
        client, basic_values(client, new_execution(client, asset["id"], demo_type(client)["id"]))
    )
    edit = client.patch(
        f"{API}/test-executions/{pending['id']}",
        json={"version": pending["row_version"], "observations": "cambio silencioso"},
    )
    assert edit.status_code == 409
    assert edit.json()["error"]["code"] == "invalid_status"
    add(client, pending, {"parameter_code": "READINGS", "value": "1", "unit": "MΩ"}, expect=409)
    back = client.post(
        f"{API}/test-executions/{pending['id']}/return-to-draft",
        json={"version": pending["row_version"], "reason": "Falta la humedad relativa."},
    ).json()
    assert back["status"] == "draft"
    approve(client, back, expect=409)


def test_stale_version_is_rejected(client):
    asset = make_asset(client)
    execution = basic_values(client, new_execution(client, asset["id"], demo_type(client)["id"]))
    stale = {**execution, "row_version": execution["row_version"] - 1}
    assert submit(client, stale, expect=409)["error"]["code"] == "version_conflict"


# --- 15: correcciones con historial ------------------------------------------


def test_correction_keeps_previous_value_reason_and_responsible(client):
    asset = make_asset(client)
    execution = basic_values(client, new_execution(client, asset["id"], demo_type(client)["id"]))
    ir = next(m for m in execution["measurements"] if m["parameter_code"] == "IR")

    no_reason = client.patch(
        f"{API}/test-measurements/{ir['id']}",
        json={"version": execution["row_version"], "value": "1550"},
    )
    assert no_reason.status_code == 422

    corrected = client.patch(
        f"{API}/test-measurements/{ir['id']}",
        json={
            "version": execution["row_version"],
            "value": "1550",
            "reason": "Error de digitación frente al informe.",
            "responsible_name": "Técnico DEMO",
        },
    )
    assert corrected.status_code == 200, corrected.text
    value = next(m for m in corrected.json()["measurements"] if m["id"] == ir["id"])
    assert value["value"] == "1550" and value["raw_value"] == "1550"

    history = client.get(f"{API}/test-executions/{execution['id']}/history").json()
    change = next(item for item in history["measurement_changes"] if item["action"] == "corrected")
    assert change["previous_values"]["raw_value"] == "1500"
    assert change["new_values"]["raw_value"] == "1550"
    assert change["reason"] == "Error de digitación frente al informe."
    assert change["responsible_name"] == "Técnico DEMO"
    assert change["changed_at"]
    assert "measurement_corrected" in {event["action"] for event in history["events"]}


def test_void_keeps_the_measurement(client):
    asset = make_asset(client)
    execution = basic_values(client, new_execution(client, asset["id"], demo_type(client)["id"]))
    ir = next(m for m in execution["measurements"] if m["parameter_code"] == "IR")
    voided = client.post(
        f"{API}/test-measurements/{ir['id']}/void",
        json={
            "version": execution["row_version"],
            "reason": "Lectura de otra fase.",
            "responsible_name": "Técnico DEMO",
        },
    ).json()
    kept = next(m for m in voided["measurements"] if m["id"] == ir["id"])
    assert kept["status"] == "voided" and kept["void_reason"] == "Lectura de otra fase."
    assert voided["measurement_count"] == 1
    assert voided["missing_required"] == ["IR"]


def test_approved_test_is_corrected_through_a_revision(client):
    asset = make_asset(client)
    original = approved_execution(client, asset, demo_type(client))
    assert (
        client.post(
            f"{API}/test-measurements/{original['measurements'][0]['id']}/void",
            json={
                "version": original["row_version"],
                "reason": "x" * 5,
                "responsible_name": "DEMO",
            },
        ).status_code
        == 409
    )

    revision = client.post(
        f"{API}/test-executions/{original['id']}/revisions",
        json={
            "version": original["row_version"],
            "reason": "El informe corregido cambia IR.",
            "requested_by_name": "Ingeniero DEMO",
        },
    )
    assert revision.status_code == 201, revision.text
    revision = revision.json()
    assert revision["status"] == "draft"
    assert revision["revision_number"] == 2
    assert revision["supersedes_id"] == original["id"]
    assert revision["revision_reason"] == "El informe corregido cambia IR."
    assert len(revision["measurements"]) == 2
    assert {m["id"] for m in revision["measurements"]}.isdisjoint(
        {m["id"] for m in original["measurements"]}
    )

    still = client.get(f"{API}/test-executions/{original['id']}").json()
    assert still["status"] == "approved" and still["is_official"] is True
    assert still["superseded_by_id"] == revision["id"]

    second = client.post(
        f"{API}/test-executions/{original['id']}/revisions",
        json={"version": still["row_version"], "reason": "otra", "requested_by_name": "DEMO"},
    )
    assert second.json()["error"]["code"] == "revision_exists"

    ir = next(m for m in revision["measurements"] if m["parameter_code"] == "IR")
    revision = client.patch(
        f"{API}/test-measurements/{ir['id']}",
        json={
            "version": revision["row_version"],
            "value": "1600",
            "reason": "Valor del informe corregido.",
            "responsible_name": "Ingeniero DEMO",
        },
    ).json()
    approved = approve(client, submit(client, revision))
    assert approved["status"] == "approved"

    old = client.get(f"{API}/test-executions/{original['id']}").json()
    assert old["status"] == "superseded" and old["is_official"] is False
    old_ir = next(m for m in old["measurements"] if m["parameter_code"] == "IR")
    assert old_ir["value"] == "1500"
    assert [item["revision_number"] for item in approved["revisions"]] == [1, 2]


def test_rejected_revision_leaves_the_approved_one_official(client):
    asset = make_asset(client)
    original = approved_execution(client, asset, demo_type(client))
    revision = client.post(
        f"{API}/test-executions/{original['id']}/revisions",
        json={
            "version": original["row_version"],
            "reason": "Revisión propuesta.",
            "requested_by_name": "DEMO",
        },
    ).json()
    pending = submit(client, revision)
    client.post(
        f"{API}/test-executions/{pending['id']}/reject",
        json={
            "version": pending["row_version"],
            "reviewer_name": "Revisor DEMO",
            "reason": "La revisión no se justifica.",
        },
    )
    assert client.get(f"{API}/test-executions/{original['id']}").json()["status"] == "approved"


# --- 16, 17: orden cronológico y filtros --------------------------------------


def test_lists_chronologically_and_filters_by_type_date_status_and_person(client):
    asset = make_asset(client)
    ir_type = demo_type(client)
    other_type = demo_type(
        client,
        code="DEMO_VIB",
        name="Vibración (DEMO)",
        category="vibration",
        modality="online",
        parameters=[
            {
                "code": "V_RMS",
                "name": "Velocidad RMS",
                "data_type": "decimal",
                "quantity": "vibration_velocity",
                "default_unit": "mm/s",
            }
        ],
    )
    old = new_execution(client, asset["id"], ir_type["id"], days_ago=300)
    middle = new_execution(
        client,
        asset["id"],
        other_type["id"],
        days_ago=100,
        responsible_name="Analista Vibraciones DEMO",
    )
    recent = approved_execution(client, asset, ir_type, days_ago=5)

    listing = client.get(f"{API}/assets/{asset['id']}/test-executions").json()
    assert [item["id"] for item in listing["items"]] == [recent["id"], middle["id"], old["id"]]
    ascending = client.get(f"{API}/assets/{asset['id']}/test-executions?order=asc").json()
    assert [item["id"] for item in ascending["items"]] == [old["id"], middle["id"], recent["id"]]

    def ids(query):
        body = client.get(f"{API}/assets/{asset['id']}/test-executions?{query}").json()
        return {item["id"] for item in body["items"]}

    assert ids(f"test_type_id={other_type['id']}") == {middle["id"]}
    assert ids("category=vibration") == {middle["id"]}
    assert ids("modality=offline") == {old["id"], recent["id"]}
    assert ids("status=approved") == {recent["id"]}
    assert ids("status=draft&status=approved") == {old["id"], middle["id"], recent["id"]}
    window = (
        f"date_from={(NOW - timedelta(days=150)).isoformat().replace('+', '%2B')}"
        f"&date_to={(NOW - timedelta(days=50)).isoformat().replace('+', '%2B')}"
    )
    assert ids(window) == {middle["id"]}
    assert ids("responsible=vibraciones") == {middle["id"]}

    page = client.get(f"{API}/assets/{asset['id']}/test-executions?page_size=1&page=2").json()
    assert page["total"] == 3 and [item["id"] for item in page["items"]] == [middle["id"]]


def test_superseded_tests_can_be_hidden_but_never_disappear(client):
    asset = make_asset(client)
    original = approved_execution(client, asset, demo_type(client))
    revision = client.post(
        f"{API}/test-executions/{original['id']}/revisions",
        json={
            "version": original["row_version"],
            "reason": "Corrección.",
            "requested_by_name": "DEMO",
        },
    ).json()
    approve(client, submit(client, revision))
    everything = client.get(f"{API}/assets/{asset['id']}/test-executions").json()
    current = client.get(
        f"{API}/assets/{asset['id']}/test-executions?include_superseded=false"
    ).json()
    assert everything["total"] == 2 and current["total"] == 1


# --- Catálogo -----------------------------------------------------------------


def test_new_test_type_and_parameter_need_no_code_changes(client):
    test_type = demo_type(
        client,
        code="DEMO_NEW",
        name="Técnica nueva (DEMO)",
        category="other",
        modality="not_applicable",
        parameters=[],
    )
    assert test_type["config_version"] == 1
    parameter = client.post(
        f"{API}/test-types/{test_type['id']}/parameters",
        json={
            "code": "lectura nueva",
            "name": "Lectura nueva",
            "data_type": "decimal",
            "quantity": "frequency",
            "default_unit": "cpm",
        },
    )
    assert parameter.status_code == 201, parameter.text
    assert parameter.json()["code"] == "LECTURA_NUEVA"
    assert parameter.json()["default_unit"] == "CPM"
    refreshed = client.get(f"{API}/test-types/{test_type['id']}").json()
    assert refreshed["config_version"] == 2
    asset = make_asset(client)
    execution = new_execution(client, asset["id"], test_type["id"])
    result = add(
        client, execution, {"parameter_code": "LECTURA_NUEVA", "value": "120", "unit": "CPM"}
    )
    assert result["measurements"][0]["normalized_value"] == "2"
    assert result["test_type_config_version"] == 2


def test_catalog_rejects_inconsistent_definitions(client):
    bad = [
        ({"code": "X1", "name": "Sin magnitud", "data_type": "decimal"}, "quantity_required"),
        (
            {
                "code": "X2",
                "name": "Magnitud inventada",
                "data_type": "decimal",
                "quantity": "felicidad",
            },
            "unknown_quantity",
        ),
        (
            {
                "code": "X3",
                "name": "Unidad ajena",
                "data_type": "decimal",
                "quantity": "voltage",
                "default_unit": "MΩ",
            },
            "invalid_unit",
        ),
        (
            {"code": "X4", "name": "Texto con unidad", "data_type": "text", "quantity": "voltage"},
            "unit_not_applicable",
        ),
        ({"code": "X5", "name": "Lista vacía", "data_type": "enum"}, "options_required"),
        (
            {
                "code": "X6",
                "name": "Rango sin unidad",
                "data_type": "decimal",
                "quantity": "voltage",
                "informative_max": "10",
            },
            "range_needs_unit",
        ),
    ]
    test_type = demo_type(client, code="DEMO_CAT", parameters=[])
    for body, code in bad:
        response = client.post(f"{API}/test-types/{test_type['id']}/parameters", json=body)
        assert response.status_code == 422, body
        assert response.json()["error"]["code"] == code, body
    duplicate = client.post(
        f"{API}/test-types",
        json={
            "code": "demo_cat",
            "name": "Repetido",
            "category": "other",
            "modality": "not_applicable",
        },
    )
    assert duplicate.status_code == 409


def test_parameter_core_fields_are_immutable_and_options_in_use_are_kept(client):
    test_type = demo_type(client)
    state = next(p for p in test_type["parameters"] if p["code"] == "WINDING_STATE")
    immutable = client.patch(f"{API}/test-parameters/{state['id']}", json={"data_type": "text"})
    assert immutable.status_code == 422
    asset = make_asset(client)
    add(
        client,
        new_execution(client, asset["id"], test_type["id"]),
        {"parameter_code": "WINDING_STATE", "value": "Limpio"},
    )
    removing = client.patch(
        f"{API}/test-parameters/{state['id']}", json={"enum_options": ["Contaminado"]}
    )
    assert removing.status_code == 409
    adding = client.patch(
        f"{API}/test-parameters/{state['id']}",
        json={"enum_options": ["Limpio", "Contaminado", "Con humedad"]},
    )
    assert adding.status_code == 200


def test_inactive_type_accepts_no_new_tests_but_keeps_history(client):
    asset = make_asset(client)
    test_type = demo_type(client)
    kept = new_execution(client, asset["id"], test_type["id"])
    client.patch(
        f"{API}/test-types/{test_type['id']}",
        json={"version": test_type["row_version"], "status": "inactive"},
    )
    response = client.post(
        f"{API}/assets/{asset['id']}/test-executions",
        json={"test_type_id": test_type["id"], "executed_at": iso(), "responsible_name": "DEMO"},
    )
    assert response.json()["error"]["code"] == "test_type_inactive"
    assert client.get(f"{API}/test-executions/{kept['id']}").status_code == 200


def test_catalog_filters_by_category_and_modality(client):
    demo_type(client)
    demo_type(client, code="DEMO_ON", name="En línea (DEMO)", modality="online", parameters=[])
    offline = client.get(f"{API}/test-types?category=electrical&modality=offline").json()
    assert [item["code"] for item in offline] == ["DEMO_IR"]


# --- Motores retirados y condiciones -----------------------------------------


def test_retired_asset_only_accepts_tests_before_retirement(client):
    asset = make_asset(client)
    test_type = demo_type(client)
    retired = client.post(
        f"{API}/assets/{asset['id']}/retire",
        json={"version": 1, "reason": "Retiro sintético DEMO."},
    )
    assert retired.status_code == 200
    before = client.post(
        f"{API}/assets/{asset['id']}/test-executions",
        json={"test_type_id": test_type["id"], "executed_at": iso(30), "responsible_name": "DEMO"},
    )
    assert before.status_code == 201, before.text
    after = client.post(
        f"{API}/assets/{asset['id']}/test-executions",
        json={
            "test_type_id": test_type["id"],
            "executed_at": datetime.now(UTC).isoformat(),
            "responsible_name": "DEMO",
        },
    )
    assert after.status_code == 409
    assert after.json()["error"]["code"] == "asset_retired"


def test_measurement_conditions_validate_units(client):
    asset = make_asset(client)
    test_type = demo_type(client)
    base = {"test_type_id": test_type["id"], "executed_at": iso(), "responsible_name": "DEMO"}
    url = f"{API}/assets/{asset['id']}/test-executions"
    wrong_temp = client.post(
        url, json={**base, "ambient_temperature_value": "30", "ambient_temperature_unit": "C"}
    )
    assert wrong_temp.json()["error"]["code"] == "invalid_unit"
    half_load = client.post(url, json={**base, "load_value": "80"})
    assert half_load.json()["error"]["code"] == "incomplete_condition"
    humidity = client.post(url, json={**base, "relative_humidity_pct": "120"})
    assert humidity.status_code == 422
    ok = client.post(
        url,
        json={
            **base,
            "load_value": "80",
            "load_unit": "%",
            "ambient_temperature_value": "30",
            "ambient_temperature_unit": "ºC",
        },
    )
    assert ok.status_code == 201
    assert ok.json()["ambient_temperature_unit"] == "°C"


# --- 19: persistencia tras reiniciar -----------------------------------------


def test_tests_and_history_persist_after_backend_restart(app, client):
    asset = make_asset(client)
    original = approved_execution(client, asset, demo_type(client))
    database_url = str(app.state.engine.url)
    app.state.engine.dispose()

    restarted = create_app(
        Settings(
            database_url=database_url, environment="test", cors_origins="http://localhost:5173"
        )
    )
    try:
        with TestClient(restarted) as new_client:
            listing = new_client.get(f"{API}/assets/{asset['id']}/test-executions").json()
            assert [item["id"] for item in listing["items"]] == [original["id"]]
            detail = new_client.get(f"{API}/test-executions/{original['id']}").json()
            assert detail["status"] == "approved"
            assert detail["asset_id"] == asset["id"]
            assert detail["executed_at"] == original["executed_at"]
            assert len(detail["measurements"]) == 2
            history = new_client.get(f"{API}/test-executions/{original['id']}/history").json()
            assert {"created", "submitted", "approved"} <= {e["action"] for e in history["events"]}
            assert all(e["occurred_at"].endswith(("Z", "+00:00")) for e in history["events"])
    finally:
        restarted.state.engine.dispose()
