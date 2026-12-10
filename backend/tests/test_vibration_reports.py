"""Informes de vibraciones: consulta por motor y unidad, eliminación y semilla DEMO.

Los datos son SINTÉTICOS de demostración; no corresponden a ninguna medición real.
"""

from __future__ import annotations

from app.services.vibration_reports import (
    DEMO_ASSET_NAME,
    DEMO_CAMPAIGNS,
    seed_vibration_demo,
)

API = "/api/v1"


def _demo_asset(client):
    response = client.post(
        f"{API}/assets", json={"unit_code": "U1", "name": DEMO_ASSET_NAME, "plant_tag": "DEMO-BCA"}
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_demo_seed_creates_one_campaign_per_report_and_is_idempotent(app, client):
    asset = _demo_asset(client)
    with app.state.session_factory() as session:
        first = seed_vibration_demo(session)
        second = seed_vibration_demo(session)
    assert first.reports == DEMO_CAMPAIGNS and first.removed == 0
    assert second.removed == DEMO_CAMPAIGNS

    results = client.get(f"{API}/assets/{asset['id']}/vibration-results").json()
    assert results["total"] == DEMO_CAMPAIGNS
    items = results["items"]
    # De la más antigua a la más reciente, todas marcadas como demostración.
    dates = [item["measured_at"] for item in items]
    assert dates == sorted(dates)
    assert {item["source"] for item in items} == {"demo"}

    points = items[-1]["data"]["puntos"]
    assert [p["codigo"] for p in points] == [
        f"{n}{d}" for n in (1, 2, 3, 4) for d in ("H", "V", "A")
    ]
    for point in points:
        assert len(point["valores"]) == 3 and len(point["alarmas"]) == 3
        assert point["unidad"] == "mm/s"
        assert point["fecha_hora"].endswith("-05:00")
    # La última lectura de una campaña es el valor −1 de la siguiente.
    previous = {p["codigo"]: p["valores"][2] for p in items[-2]["data"]["puntos"]}
    assert all(p["valores"][1] == previous[p["codigo"]] for p in points)


def test_unit_lists_reports_and_delete_removes_them(app, client):
    asset = _demo_asset(client)
    with app.state.session_factory() as session:
        seed_vibration_demo(session)

    reports = client.get(f"{API}/units/u1/vibration-reports").json()
    assert reports["total"] == DEMO_CAMPAIGNS
    first = reports["items"][0]
    assert first["source"] == "demo"
    assert first["machines"][0]["asset_name"] == DEMO_ASSET_NAME
    assert client.get(f"{API}/units/U2/vibration-reports").json()["total"] == 0

    assert client.delete(f"{API}/vibration-reports/{first['id']}").status_code == 204
    left = client.get(f"{API}/assets/{asset['id']}/vibration-results").json()
    assert left["total"] == DEMO_CAMPAIGNS - 1
    assert client.delete(f"{API}/vibration-reports/{first['id']}").status_code == 404


def test_unknown_asset_or_unit_is_404(client):
    assert client.get(f"{API}/assets/no-existe/vibration-results").status_code == 404
    assert client.get(f"{API}/units/U9/vibration-reports").status_code == 404


def test_demo_needs_the_motor(app):
    import pytest
    from app.core.errors import ApiError

    with app.state.session_factory() as session, pytest.raises(ApiError):
        seed_vibration_demo(session)


def _electrical_result(app, asset_id, **placa):
    """Resultado eléctrico SINTÉTICO mínimo (sin PDF) para la correlación."""

    from app.models.electrical_report import ElectricalReport, ElectricalReportMotor
    from app.models.unit import Unit
    from sqlalchemy import select

    data = {
        "fecha_offline": "2026-10-06",
        "placa": {
            "potencia": 1080.0,
            "potencia_unidad": "kW",
            "rpm": 394.0,
            "polos": 18.0,
            "frecuencia_hz": 60.0,
            **placa,
        },
        "condiciones": {"rotor": "NORMAL", "air_gap": "OBSERVACION", "estator": "NORMAL"},
        "anexos": {"excentricidad": {"condicion": "NORMAL"}},
    }
    with app.state.session_factory() as session:
        unit = session.scalar(select(Unit).where(Unit.code == "U1"))
        report = ElectricalReport(
            unit_id=unit.id,
            name="Informe DEMO",
            test_date="2026-10-06",
            original_filename="demo.pdf",
            sha256="0" * 64,
            size_bytes=1,
            storage_key="demo",
            page_count=1,
            uploaded_by="prueba",
        )
        report.motors.append(
            ElectricalReportMotor(
                asset_id=asset_id,
                motor_key="demo",
                report_name="DEMO",
                data=data,
                original_data=data,
            )
        )
        session.add(report)
        session.commit()


def test_context_takes_nameplate_and_findings_from_the_electrical_report(app, client):
    asset = _demo_asset(client)
    empty = client.get(f"{API}/assets/{asset['id']}/vibration-context").json()
    assert empty["placa"] is None and empty["frecuencias"] == []
    # La norma no clasifica sin su texto completo (AGENTS, regla 43).
    assert empty["norma"]["estado"] == "sin_criterio"

    _electrical_result(app, asset["id"])
    context = client.get(f"{API}/assets/{asset['id']}/vibration-context").json()
    assert context["placa"]["potencia"] == 1080.0 and context["placa"]["rpm"] == 394.0
    assert context["fuente"]["informe"] == "Informe DEMO"
    assert {f["clave"]: f["hz"] for f in context["frecuencias"]} == {
        "1X": 6.567,
        "2X": 13.133,
        "3X": 19.7,
        "2FL": 120.0,
    }
    findings = {f["clave"]: f["condicion"] for f in context["hallazgos"]}
    assert findings == {"rotor": "NORMAL", "air_gap": "OBSERVACION", "excentricidad": "NORMAL"}
    assert context["cimentacion"] is None


def test_spectra_travel_only_in_the_detail_and_match_the_overall_value(app, client):
    asset = _demo_asset(client)
    _electrical_result(app, asset["id"])
    with app.state.session_factory() as session:
        seed_vibration_demo(session)

    listed = client.get(f"{API}/assets/{asset['id']}/vibration-results").json()["items"][-1]
    assert "espectros" not in listed["data"]
    assert len(listed["spectra"]) == 12

    detail = client.get(f"{API}/vibration-results/{listed['id']}").json()
    spectrum = detail["data"]["espectros"]["3H"]
    assert spectrum["unidad"] == "mm/s" and spectrum["paso_hz"] == 0.25
    amplitudes = spectrum["amplitudes"]
    # El pico mayor está en 1X de la placa (394 rpm → 6,57 Hz).
    peak = max(range(len(amplitudes)), key=amplitudes.__getitem__) * spectrum["paso_hz"]
    assert abs(peak - 394 / 60) < 0.3
    # La altura de los picos guarda relación con el valor global de la lectura.
    overall = next(p for p in detail["data"]["puntos"] if p["codigo"] == "3H")["valores"][2]
    assert 0.4 * overall < max(amplitudes) < overall
    assert client.get(f"{API}/vibration-results/no-existe").status_code == 404
