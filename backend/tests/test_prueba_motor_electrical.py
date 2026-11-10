"""PRUEBA_MOTOR, Hito 3B: catálogo eléctrico, cálculos, series y evidencias.

Datos sintéticos de DEMOSTRACIÓN: motores «Motor DEMO …», documentos «DEMO»
y valores sin relación con ningún motor ni informe real.
"""

from __future__ import annotations

import hashlib
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from app.core.config import Settings
from app.database.test_catalog_seed import ELECTRICAL_CATALOG, seed_electrical_catalog
from app.main import create_app
from app.models.document import DocumentVersion
from fastapi.testclient import TestClient
from sqlalchemy import select

API = "/api/v1"
PDF = b"%PDF-1.4\n% Informe DEMO\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"
CSV = b"frecuencia_hz,amplitud_db\n60,0\n120,-42\n"
EXECUTED = (datetime.now(UTC) - timedelta(days=3)).replace(microsecond=0).isoformat()


@pytest.fixture
def catalog(app):
    with app.state.session_factory() as session:
        seed_electrical_catalog(session)


@pytest.fixture
def types(client, catalog):
    return {item["code"]: item for item in client.get(f"{API}/test-types").json()}


def make_asset(client, name="Motor DEMO eléctrico", tag="DEMO-ELEC"):
    response = client.post(
        f"{API}/assets", json={"unit_code": "U1", "name": name, "plant_tag": tag}
    )
    assert response.status_code == 201, response.text
    return response.json()


def start(client, asset, test_type, **fields):
    response = client.post(
        f"{API}/assets/{asset['id']}/test-executions",
        json={
            "test_type_id": test_type["id"],
            "executed_at": EXECUTED,
            "responsible_name": "Técnico DEMO",
            **fields,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def add(client, execution, *items, expect=201):
    response = client.post(
        f"{API}/test-executions/{execution['id']}/measurements",
        json={"version": execution["row_version"], "measurements": list(items)},
    )
    assert response.status_code == expect, response.text
    return response.json()


def calc(client, execution, expect=201, **body):
    response = client.post(
        f"{API}/test-executions/{execution['id']}/calculations",
        json={"version": execution["row_version"], **body},
    )
    assert response.status_code == expect, response.text
    return response.json()


def ir(value, unit, seconds, phase="U"):
    return {
        "parameter_code": "IR",
        "value": value,
        "unit": unit,
        "phase": phase,
        "elapsed_seconds": seconds,
    }


def upload(
    client,
    execution,
    *,
    name="informe-demo.pdf",
    content=PDF,
    role="report",
    category="test_report",
    expect=201,
):
    response = client.post(
        f"{API}/test-executions/{execution['id']}/evidence/upload",
        data={
            "version": str(execution["row_version"]),
            "role": role,
            "category": category,
            "title": f"DEMO {name}",
        },
        files={"file": (name, content, "application/octet-stream")},
    )
    assert response.status_code == expect, response.text
    return response.json()


def library_upload(client, asset, name="placa-demo.pdf"):
    response = client.post(
        f"{API}/assets/{asset['id']}/documents",
        data={"category": "test_report", "title": f"DEMO {name}"},
        files={"file": (name, PDF, "application/pdf")},
    )
    assert response.status_code == 201, response.text
    return response.json()["document"]


def submit_and_approve(client, execution):
    pending = client.post(
        f"{API}/test-executions/{execution['id']}/submit",
        json={"version": execution["row_version"]},
    )
    assert pending.status_code == 200, pending.text
    pending = pending.json()
    approved = client.post(
        f"{API}/test-executions/{execution['id']}/approve",
        json={"version": pending["row_version"], "reviewer_name": "Ingeniera Revisora DEMO"},
    )
    assert approved.status_code == 200, approved.text
    return approved.json()


# --- Catálogo ---------------------------------------------------------------------


def test_electrical_catalog_is_complete_pending_and_without_limits(client, types):
    types = {code: item for code, item in types.items() if item["category"] == "electrical"}
    offline = {
        "IR",
        "PI",
        "DAR",
        "STEP_VOLTAGE",
        "WINDING_RESISTANCE",
        "IMPEDANCE_INDUCTANCE",
        "TAN_DELTA_CAPACITANCE",
        "PD_OFFLINE",
    }
    online = {"ECCENTRICITY", "MCSA", "PD_ONLINE"}
    assert {code for code, item in types.items() if item["modality"] == "offline"} == offline
    assert {code for code, item in types.items() if item["modality"] == "online"} == online
    for item in types.values():
        assert item["category"] == "electrical"
        assert item["validation_status"] == "pending"
        assert item["description"].startswith("Referencia propuesta")
        for parameter in item["parameters"]:
            assert parameter["informative_min"] is None and parameter["informative_max"] is None
    assert len(ELECTRICAL_CATALOG) == 11


def test_catalog_seed_is_idempotent(app, catalog):
    with app.state.session_factory() as session:
        again = seed_electrical_catalog(session)
    assert again.created == [] and len(again.skipped) == 13


def test_original_and_corrected_winding_resistance_are_separate(client, types):
    parameters = {p["code"]: p for p in types["WINDING_RESISTANCE"]["parameters"]}
    assert parameters["WINDING_R"]["value_kind"] == "measured"
    assert parameters["CORRECTED_R"]["value_kind"] == "calculated"
    asset = make_asset(client)
    execution = start(client, asset, types["WINDING_RESISTANCE"])
    execution = add(
        client,
        execution,
        {"parameter_code": "WINDING_R", "value": "152.4", "unit": "mΩ", "phase": "U-V"},
        {
            "parameter_code": "CORRECTED_R",
            "value": "148.1",
            "unit": "mΩ",
            "phase": "U-V",
            "origin": "transcribed_report",
            "source_reference": "Informe DEMO-RD-1",
        },
    )
    values = {m["parameter_code"]: m for m in execution["measurements"]}
    assert values["WINDING_R"]["raw_value"] == "152.4"
    assert values["CORRECTED_R"]["origin"] == "transcribed_report"


# --- Cálculos ---------------------------------------------------------------------


def test_pi_is_calculated_with_formula_and_original_values(client, types):
    asset = make_asset(client)
    execution = start(client, asset, types["PI"])
    execution = add(
        client,
        execution,
        ir("1500", "MΩ", 60),
        ir("3.1", "GΩ", 600),
        {"parameter_code": "TEST_VOLTAGE", "value": "5", "unit": "kV"},
    )
    result = calc(client, execution, calculation="PI", phase="U")
    pi = next(m for m in result["measurements"] if m["parameter_code"] == "PI")
    assert pi["value_kind"] == "calculated" and pi["origin"] == "calculated"
    assert Decimal(pi["value"]) == Decimal("2.066667")
    assert pi["formula"] == "PI = IR(600 s) / IR(60 s) = 3.1 GΩ / 1500 MΩ = 2.066667"
    inputs = {item["role"]: item["input_measurement_id"] for item in pi["inputs"]}
    by_id = {m["id"]: m for m in result["measurements"]}
    assert by_id[inputs["numerator"]]["raw_value"] == "3.1"
    assert by_id[inputs["denominator"]]["raw_value"] == "1500"
    assert by_id[inputs["denominator"]]["unit"] == "MΩ"


def test_pi_is_not_calculated_with_insufficient_data(client, types):
    asset = make_asset(client)
    execution = add(client, start(client, asset, types["PI"]), ir("1500", "MΩ", 60))
    response = calc(client, execution, expect=422, calculation="PI", phase="U")
    assert response["error"]["code"] == "insufficient_data"
    other_phase = add(client, execution, ir("3000", "MΩ", 600, phase="V"))
    assert calc(client, other_phase, expect=422, calculation="PI", phase="U")["error"]["code"] == (
        "insufficient_data"
    )
    fixed = calc(
        client,
        other_phase,
        expect=422,
        calculation="PI",
        phase="U",
        numerator_seconds=300,
        denominator_seconds=60,
    )
    assert fixed["error"]["code"] == "fixed_times"


def test_dar_needs_the_procedure_times(client, types):
    asset = make_asset(client)
    execution = add(
        client, start(client, asset, types["DAR"]), ir("800", "MΩ", 30), ir("1000", "MΩ", 60)
    )
    missing = calc(client, execution, expect=422, calculation="DAR", phase="U")
    assert missing["error"]["code"] == "times_required"
    reversed_times = calc(
        client,
        execution,
        expect=422,
        calculation="DAR",
        phase="U",
        numerator_seconds=30,
        denominator_seconds=60,
    )
    assert reversed_times["error"]["code"] == "invalid_times"
    result = calc(
        client,
        execution,
        calculation="DAR",
        phase="U",
        numerator_seconds=60,
        denominator_seconds=30,
    )
    dar = next(m for m in result["measurements"] if m["parameter_code"] == "DAR")
    assert Decimal(dar["value"]) == Decimal("1.25")
    assert dar["formula"].startswith("DAR = IR(60 s) / IR(30 s)")


def test_calculation_protects_its_inputs(client, types):
    asset = make_asset(client)
    execution = add(
        client, start(client, asset, types["PI"]), ir("1000", "MΩ", 60), ir("2000", "MΩ", 600)
    )
    execution = calc(client, execution, calculation="PI", phase="U")
    again = calc(client, execution, expect=409, calculation="PI", phase="U")
    assert again["error"]["code"] == "already_registered"

    reading = next(m for m in execution["measurements"] if m["elapsed_seconds"] == "60")
    blocked = client.patch(
        f"{API}/test-measurements/{reading['id']}",
        json={
            "version": execution["row_version"],
            "value": "1100",
            "reason": "Corrección DEMO.",
            "responsible_name": "Técnico DEMO",
        },
    )
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "measurement_in_use"

    pi = next(m for m in execution["measurements"] if m["parameter_code"] == "PI")
    execution = client.post(
        f"{API}/test-measurements/{pi['id']}/void",
        json={
            "version": execution["row_version"],
            "reason": "Se corrige una entrada.",
            "responsible_name": "Técnico DEMO",
        },
    ).json()
    corrected = client.patch(
        f"{API}/test-measurements/{reading['id']}",
        json={
            "version": execution["row_version"],
            "value": "1100",
            "reason": "Corrección DEMO.",
            "responsible_name": "Técnico DEMO",
        },
    )
    assert corrected.status_code == 200
    recalculated = calc(client, corrected.json(), calculation="PI", phase="U")
    active = [
        m
        for m in recalculated["measurements"]
        if m["parameter_code"] == "PI" and m["status"] == "active"
    ]
    assert len(active) == 1 and Decimal(active[0]["value"]) == Decimal("1.818182")


# --- Series ------------------------------------------------------------------------


def step_series(client, execution, phase="U", **overrides):
    body = {
        "version": execution["row_version"],
        "parameter_code": "STEP_IR",
        "phase": phase,
        "x_unit": "kV",
        "y_unit": "MΩ",
        "points": [
            {"x": "1", "y": "5200", "elapsed_seconds": 60},
            {"x": "2", "y": "5100", "elapsed_seconds": 60},
            {"x": "3", "y": "4900", "elapsed_seconds": 60},
            {"x": "4", "y": "4850", "elapsed_seconds": 60},
            {"x": "5", "y": "4700", "elapsed_seconds": 60},
        ],
        **overrides,
    }
    return client.post(f"{API}/test-executions/{execution['id']}/series", json=body)


def test_step_voltage_series_with_multiple_points(client, types):
    asset = make_asset(client)
    execution = start(client, asset, types["STEP_VOLTAGE"])
    created = step_series(client, execution)
    assert created.status_code == 201, created.text
    detail = created.json()
    series = detail["series"][0]
    assert series["point_count"] == 5
    assert series["x_quantity"] == "voltage" and series["x_label"] == "Tensión aplicada"
    assert detail["missing_required"] == []
    full = client.get(f"{API}/test-series/{series['id']}").json()
    assert [point["x"] for point in full["points"]] == ["1", "2", "3", "4", "5"]
    assert full["points"][4]["y_raw"] == "4700"
    approved = submit_and_approve(client, detail)
    assert approved["status"] == "approved"


def test_series_validates_units_points_and_parameter_kind(client, types):
    asset = make_asset(client)
    execution = start(client, asset, types["STEP_VOLTAGE"])
    assert step_series(client, execution, x_unit="MΩ").json()["error"]["code"] == "invalid_unit"
    bad_point = step_series(client, execution, points=[{"x": "1", "y": "alto"}])
    assert bad_point.json()["error"]["code"] == "invalid_point"
    as_value = add(
        client, execution, {"parameter_code": "STEP_IR", "value": "1", "unit": "MΩ"}, expect=422
    )
    assert as_value["error"]["code"] == "series_parameter"
    temperature = step_series(client, execution, parameter_code="WINDING_TEMPERATURE")
    assert temperature.json()["error"]["code"] == "not_a_series_parameter"
    first = step_series(client, execution).json()
    duplicate = step_series(client, first)
    assert duplicate.status_code == 409


def test_series_is_voided_not_deleted(client, types):
    asset = make_asset(client)
    detail = step_series(client, start(client, asset, types["STEP_VOLTAGE"])).json()
    series = detail["series"][0]
    voided = client.post(
        f"{API}/test-series/{series['id']}/void",
        json={
            "version": detail["row_version"],
            "reason": "Escalones mal digitados.",
            "responsible_name": "Técnico DEMO",
        },
    ).json()
    assert voided["series"][0]["status"] == "voided"
    assert voided["missing_required"] == ["STEP_IR"]
    assert client.get(f"{API}/test-series/{series['id']}").json()["point_count"] == 5


def test_tip_up_series_and_spectrum_series(client, types):
    asset = make_asset(client)
    execution = start(client, asset, types["TAN_DELTA_CAPACITANCE"])
    tip_up = client.post(
        f"{API}/test-executions/{execution['id']}/series",
        json={
            "version": execution["row_version"],
            "parameter_code": "TAN_DELTA_STEPS",
            "phase": "U",
            "x_unit": "kV",
            "y_unit": "%",
            "points": [{"x": "0.8", "y": "0.62"}, {"x": "2.4", "y": "0.71"}],
        },
    )
    assert tip_up.status_code == 201, tip_up.text
    mcsa = start(client, asset, types["MCSA"])
    spectrum = client.post(
        f"{API}/test-executions/{mcsa['id']}/series",
        json={
            "version": mcsa["row_version"],
            "parameter_code": "CURRENT_SPECTRUM",
            "phase": "U",
            "x_unit": "Hz",
            "y_unit": "dB",
            "points": [{"x": i, "y": "-40"} for i in range(1, 2001)],
        },
    )
    assert spectrum.status_code == 201
    assert spectrum.json()["series"][0]["point_count"] == 2000


# --- Evidencias --------------------------------------------------------------------


def test_uploads_several_evidences_into_the_asset_library(client, types):
    asset = make_asset(client)
    execution = start(client, asset, types["PD_OFFLINE"])
    execution = upload(client, execution)
    execution = upload(
        client,
        execution,
        name="prpd-demo.png",
        content=b"\x89PNG\r\n\x1a\n" + b"\x00" * 32,
        role="chart",
        category="chart",
    )
    execution = upload(
        client, execution, name="pulsos-demo.csv", content=CSV, role="data", category="test_data"
    )
    assert [item["role"] for item in execution["evidence"]] == ["report", "chart", "data"]
    assert execution["evidence"][0]["sha256"] == hashlib.sha256(PDF).hexdigest()
    library = client.get(f"{API}/assets/{asset['id']}/documents").json()
    assert library["total"] == 3


def test_links_existing_document_without_duplicating_it(client, types):
    asset = make_asset(client)
    document = library_upload(client, asset)
    execution = start(client, asset, types["IR"])
    linked = client.post(
        f"{API}/test-executions/{execution['id']}/evidence",
        json={
            "version": execution["row_version"],
            "document_id": document["id"],
            "role": "report",
            "description": "Informe DEMO de la prueba",
        },
    )
    assert linked.status_code == 201, linked.text
    linked = linked.json()
    assert linked["evidence"][0]["version_id"] == document["current_version"]["id"]
    assert client.get(f"{API}/assets/{asset['id']}/documents").json()["total"] == 1
    again = client.post(
        f"{API}/test-executions/{execution['id']}/evidence",
        json={"version": linked["row_version"], "document_id": document["id"], "role": "report"},
    )
    assert again.status_code == 409


def test_evidence_must_belong_to_the_same_asset(client, types):
    asset = make_asset(client)
    other = make_asset(client, name="Motor DEMO ajeno", tag="DEMO-AJENO")
    foreign = library_upload(client, other)
    execution = start(client, asset, types["IR"])
    response = client.post(
        f"{API}/test-executions/{execution['id']}/evidence",
        json={"version": execution["row_version"], "document_id": foreign["id"], "role": "report"},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "evidence_other_asset"
    source = add(
        client,
        execution,
        {**ir("1", "MΩ", 60), "origin": "transcribed_report", "source_document_id": foreign["id"]},
        expect=422,
    )
    assert source["error"]["code"] == "invalid_source_document"


def test_measurement_cites_the_exact_document_version(client, types):
    asset = make_asset(client)
    document = library_upload(client, asset)
    execution = start(client, asset, types["IR"])
    result = add(
        client,
        execution,
        {
            **ir("1500", "MΩ", 60),
            "origin": "transcribed_report",
            "source_document_id": document["id"],
            "source_locator": "Página 4, tabla 3",
        },
    )
    source = result["measurements"][0]["source_document"]
    assert source["document_id"] == document["id"]
    assert source["version_number"] == 1
    assert result["measurements"][0]["source_locator"] == "Página 4, tabla 3"


def test_rejects_disallowed_evidence_files(client, types):
    asset = make_asset(client)
    execution = start(client, asset, types["IR"])
    fake = upload(client, execution, name="informe.pdf", content=b"MZ ejecutable", expect=415)
    assert fake["error"]["code"] == "unsupported_file"
    script = upload(client, execution, name="macro.exe", content=b"MZ", expect=415)
    assert script["error"]["code"] == "unsupported_file"
    assert client.get(f"{API}/test-executions/{execution['id']}").json()["evidence"] == []


def test_evidence_integrity_is_verified(client, app, types):
    asset = make_asset(client)
    execution = upload(client, start(client, asset, types["IR"]))
    report = client.get(f"{API}/test-executions/{execution['id']}/evidence/verify").json()
    assert report == {
        "all_ok": True,
        "checked": 1,
        "items": [
            {
                "evidence_id": execution["evidence"][0]["id"],
                "document_id": execution["evidence"][0]["document_id"],
                "version_number": 1,
                "ok": True,
                "code": "ok",
                "message": "El original conserva su hash registrado.",
            }
        ],
    }
    with app.state.session_factory() as session:
        version = session.scalar(
            select(DocumentVersion).where(
                DocumentVersion.id == execution["evidence"][0]["version_id"]
            )
        )
        path = app.state.storage._path(version.storage_key)
    path.write_bytes(PDF + b"alterado")
    tampered = client.get(f"{API}/test-executions/{execution['id']}/evidence/verify").json()
    assert tampered["all_ok"] is False
    assert tampered["items"][0]["code"] == "hash_mismatch"
    path.unlink()
    missing = client.get(f"{API}/test-executions/{execution['id']}/evidence/verify").json()
    assert missing["items"][0]["code"] == "missing"


def test_evidence_is_voided_and_locked_after_approval(client, types):
    asset = make_asset(client)
    execution = upload(client, start(client, asset, types["IR"]))
    execution = upload(client, execution, name="segundo-demo.pdf")
    voided = client.post(
        f"{API}/test-evidence/{execution['evidence'][1]['id']}/void",
        json={
            "version": execution["row_version"],
            "reason": "Documento de otra prueba.",
            "responsible_name": "Técnico DEMO",
        },
    ).json()
    assert [item["status"] for item in voided["evidence"]] == ["active", "voided"]
    voided = add(
        client,
        voided,
        ir("1500", "MΩ", 60),
        {"parameter_code": "TEST_VOLTAGE", "value": "5", "unit": "kV"},
    )
    approved = submit_and_approve(client, voided)
    locked = upload(client, approved, name="tarde.pdf", expect=409)
    assert locked["error"]["code"] == "invalid_status"


def test_revision_keeps_evidence_and_series(client, types):
    asset = make_asset(client)
    execution = upload(client, start(client, asset, types["STEP_VOLTAGE"]))
    execution = step_series(client, execution).json()
    approved = submit_and_approve(client, execution)
    revision = client.post(
        f"{API}/test-executions/{approved['id']}/revisions",
        json={
            "version": approved["row_version"],
            "reason": "Revisión DEMO.",
            "requested_by_name": "Ingeniero DEMO",
        },
    ).json()
    assert len(revision["evidence"]) == 1
    assert revision["evidence"][0]["version_id"] == approved["evidence"][0]["version_id"]
    assert revision["series"][0]["point_count"] == 5
    assert revision["series"][0]["id"] != approved["series"][0]["id"]


def test_integer_and_text_parameters(client, types):
    asset = make_asset(client)
    execution = start(client, asset, types["PD_OFFLINE"])
    result = add(
        client,
        execution,
        {"parameter_code": "PD_MAGNITUDE", "value": "850", "unit": "pC", "phase": "U"},
        {"parameter_code": "PULSE_COUNT", "value": "1200", "phase": "U"},
        {
            "parameter_code": "PRPD_PATTERN",
            "value": "Patrón descrito en el informe DEMO",
            "phase": "U",
        },
    )
    assert {m["parameter_code"]: m["value"] for m in result["measurements"]}["PULSE_COUNT"] == (
        "1200"
    )
    bad = add(
        client, result, {"parameter_code": "PULSE_COUNT", "value": "12.5", "phase": "V"}, expect=422
    )
    assert bad["error"]["code"] == "invalid_value"
    mv = add(
        client,
        result,
        {"parameter_code": "PD_MAGNITUDE", "value": "30", "unit": "mV", "phase": "V"},
    )
    pd_v = next(
        m for m in mv["measurements"] if m["phase"] == "V" and m["parameter_code"] == "PD_MAGNITUDE"
    )
    assert pd_v["unit"] == "mV"


def test_electrical_records_persist_after_restart(app, client, types, tmp_path):
    asset = make_asset(client)
    execution = upload(client, start(client, asset, types["STEP_VOLTAGE"]))
    execution = step_series(client, execution).json()
    restarted = create_app(
        Settings(
            database_url=str(app.state.engine.url),
            environment="test",
            cors_origins="http://localhost:5173",
            storage_root=tmp_path / "storage",
        )
    )
    app.state.engine.dispose()
    try:
        with TestClient(restarted) as second:
            detail = second.get(f"{API}/test-executions/{execution['id']}").json()
            assert detail["asset_id"] == asset["id"]
            assert len(detail["evidence"]) == 1 and len(detail["series"]) == 1
            verify = second.get(f"{API}/test-executions/{execution['id']}/evidence/verify").json()
            assert verify["all_ok"] is True
    finally:
        restarted.state.engine.dispose()


def test_document_usages_show_where_a_document_is_cited(client, types):
    asset = make_asset(client)
    document = library_upload(client, asset, name="informe-uso-demo.pdf")
    execution = start(client, asset, types["IR"])
    execution = client.post(
        f"{API}/test-executions/{execution['id']}/evidence",
        json={"version": execution["row_version"], "document_id": document["id"], "role": "report"},
    ).json()
    add(
        client,
        execution,
        {
            **ir("1500", "MΩ", 60),
            "origin": "transcribed_report",
            "source_document_id": document["id"],
            "source_locator": "Página 2",
        },
    )
    usages = client.get(f"{API}/documents/{document['id']}/test-usages").json()
    assert [item["role"] for item in usages["evidence"]] == ["report"]
    assert usages["evidence"][0]["test_type"] == "Resistencia de aislamiento (IR)"
    measurement = usages["measurements"][0]
    assert (measurement["parameter_code"], measurement["raw_value"]) == ("IR", "1500")
    assert measurement["source_locator"] == "Página 2"
    assert usages["series"] == []
    assert client.get(f"{API}/documents/no-existe/test-usages").status_code == 404
