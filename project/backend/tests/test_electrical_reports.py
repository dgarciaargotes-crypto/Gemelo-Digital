"""FR-14: lector del informe consolidado y API de resultados por motor."""

from __future__ import annotations

import pymupdf
from app.services.electrical_report_parser import (
    DECIMAL,
    detect_decimal,
    motor_key,
    parse_date,
    parse_number,
    reconcile,
)


def test_parse_number_handles_report_formats() -> None:
    assert parse_number("116.571,60") == 116571.6
    assert parse_number("1,05") == 1.05
    assert parse_number("-48,97") == -48.97
    assert parse_number("93.6") == 93.6
    assert parse_number("6600") == 6600
    assert parse_number("S/D") is None


def test_parse_date() -> None:
    assert parse_date("6/10/2026") == "2026-10-06"
    assert parse_date("03/09/2026 - GEW") == "2026-09-03"
    assert parse_date("AÑO 2018") is None


def test_motor_key_matches_report_and_inventory_names() -> None:
    assert motor_key("MOTOR BOMBA AGUA DE ALIMENTACION A - U1") == "alimentacion:A:U1"
    assert motor_key("Motor bomba de agua de alimentación A – U1") == "alimentacion:A:U1"
    assert motor_key("MOTOR VENTILADOR DE AIRE DE SELLO B - U1") == "aire_sello:B:U1"
    assert motor_key("Motor pulverizador de carbón C – U2") == "pulverizador:C:U2"


def _synthetic_report(date: str = "6/10/2026") -> bytes:
    doc = pymupdf.open()
    page = doc.new_page(width=612, height=792)
    page.insert_text((24, 30), "INF-OGE 18063 MOT U1-TGUAJIRA U1.", fontsize=8)
    page = doc.new_page(width=612, height=792)
    page.insert_text((24, 30), "8.1. RESULTADOS MOTOR PULVERIZADOR DE CARBON A - U1", fontsize=8)
    page.insert_text((24, 122), "FABRICANTE:", fontsize=6)
    page.insert_text((95, 122), "MITSUBISHI", fontsize=6)
    page.insert_text((235, 48), "FECHA DE PRUEBAS OFF-LINE", fontsize=6)
    page.insert_text((356, 48), date, fontsize=6)
    return doc.tobytes()


def test_upload_split_and_edit(client) -> None:
    asset = client.post(
        "/api/v1/assets",
        json={"unit_code": "U1", "name": "Motor pulverizador de carbón A – U1"},
    )
    assert asset.status_code in (200, 201), asset.text
    asset_id = asset.json()["id"]

    pdf = _synthetic_report()
    response = client.post(
        "/api/v1/units/U1/electrical-reports",
        files={"file": ("informe.pdf", pdf, "application/pdf")},
    )
    assert response.status_code == 201, response.text
    report = response.json()
    assert report["motors"][0]["asset_id"] == asset_id

    duplicate = client.post(
        "/api/v1/units/U1/electrical-reports",
        files={"file": ("informe.pdf", pdf, "application/pdf")},
    )
    assert duplicate.status_code == 409

    results = client.get(f"/api/v1/assets/{asset_id}/electrical-report-results").json()
    assert results["total"] == 1
    result = client.get(f"/api/v1/electrical-report-results/{results['items'][0]['id']}").json()
    assert result["data"]["placa"]["fabricante"] == "MITSUBISHI"
    assert result["data"]["fecha_offline"] == "2026-10-06"

    data = result["data"]
    data["placa"]["fabricante"] = "MITSUBISHI ELECTRIC"
    edited = client.patch(
        f"/api/v1/electrical-report-results/{result['id']}",
        json={"data": data, "row_version": result["row_version"], "reason": "Corrección"},
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["edited"] is True
    stale = client.patch(
        f"/api/v1/electrical-report-results/{result['id']}",
        json={"data": data, "row_version": result["row_version"]},
    )
    assert stale.status_code == 409
    edits = client.get(f"/api/v1/electrical-report-results/{result['id']}/edits").json()
    assert edits["items"][0]["path"] == "placa.fabricante"

    restored = client.post(f"/api/v1/electrical-report-results/{result['id']}/restore").json()
    assert restored["data"]["placa"]["fabricante"] == "MITSUBISHI"
    assert restored["edited"] is False


def test_rejects_non_pdf(client) -> None:
    response = client.post(
        "/api/v1/units/U1/electrical-reports",
        files={"file": ("x.pdf", b"hola", "application/pdf")},
    )
    assert response.status_code == 415


def test_reports_with_dot_decimals_are_read_with_their_own_convention() -> None:
    # Informe de 2025: «0.92», «116.303.10», «0.057» (punto decimal).
    assert detect_decimal(["0.92", "1.82", "116.303.10", "0.057", "2577"]) == "."
    assert detect_decimal(["2,68", "87.224,40", "6,579"]) == ","
    token = DECIMAL.set(".")
    try:
        assert parse_number("116.303.10") == 116303.1
        assert parse_number("0.057") == 0.057
        assert parse_number("0.313") == 0.313
        assert parse_number("-55.93") == -55.93
        assert parse_number("2577") == 2577
    finally:
        DECIMAL.reset(token)
    # Con coma decimal, el punto sigue siendo separador de miles.
    assert parse_number("116.571,60") == 116571.6


def test_reconcile_shows_the_measurement_and_records_contradictions() -> None:
    datos = {
        "ejecutados": {"offline": True, "online": True},
        "fecha_offline": "2025-07-02",
        "condiciones": {"step_voltage": "OBSERVACION", "indice_polarizacion": "NORMAL"},
        "condicion_global": "OBSERVACION",
        "resultados_offline": {"fp_2kv": 0.92, "ir_1min_mohm": 19.0},
        "resultados_online": {"desbalance_tension_pct": 0.13, "thd_tension_pct": 0.47},
        "anexos": {
            "factor_potencia": {
                "fecha": "2026-10-05",
                "filas": [{"kv": 2.0, "pf_pct": 0.92, "cap_pf": 116305.6}],
            },
            "step_voltage": {"condicion": "NORMAL"},
            "resistencia_aislamiento": {
                "condicion": "OBSERVACION",
                "filas": [{"tiempo_s": 60, "corregido_40c_mohm": 19.46}],
            },
            "potencia": {
                "desbalance_tension_pct": 0.16,
                "historico_tension": [
                    {"etiqueta": "20/08/2025", "valor": 0.16},
                    {"etiqueta": "06/09/2026", "valor": 0.23},
                ],
                "thd_tension_pct": 0.75,
            },
        },
    }
    reconcile(
        datos,
        {"resumen_motor": 12, "resumen_general": 6, "anexo1_a": 13, "anexo2_b": 16, "listado": 5},
        "PRECAUCION",
    )
    # Se muestra la medición del anexo…
    assert datos["resultados_online"]["desbalance_tension_pct"] == 0.23
    assert datos["resultados_online"]["thd_tension_pct"] == 0.75
    # Las condiciones se transcriben de la sección 8, aunque el anexo diga otra cosa.
    assert datos["condiciones"]["step_voltage"] == "OBSERVACION"
    assert datos["condiciones"]["indice_polarizacion"] == "NORMAL"
    assert datos["condicion_global"] == "OBSERVACION"
    assert datos["fecha_offline"] == "2026-10-05"
    # …el redondeo del resumen («19» frente a 19,46) no es una contradicción…
    assert datos["resultados_offline"]["ir_1min_mohm"] == 19.46
    fields = {d["campo"]: d for d in datos["discrepancias"]}
    assert "resultados_offline.ir_1min_mohm" not in fields
    assert "resultados_offline.fp_2kv" not in fields
    # …y cada contradicción queda con sus dos valores y sus páginas.
    tension = fields["resultados_online.desbalance_tension_pct"]
    assert tension["valor"] == 0.23
    assert {"valor": 0.13, "fuente": "Resumen del motor · pág. 12"} in tension["otros"]
    assert any(o["valor"] == 0.16 for o in tension["otros"])
    step = fields["condiciones.step_voltage"]
    assert step["valor"] == "OBSERVACION" and step["fuente"].startswith("Resumen general")
    assert [other["valor"] for other in step["otros"]] == ["NORMAL"]
    # El listado 7.1 contradice a la sección 8: se registran las dos, no se elige.
    overall = fields["condicion_global"]
    assert overall["valor"] == "OBSERVACION"
    assert overall["otros"] == [
        {"valor": "PRECAUCION", "fuente": "Listado de motores (7.1) · pág. 5"}
    ]
    assert fields["fecha_offline"]["otros"][0]["valor"] == "2025-07-02"


def test_reports_are_named_ordered_by_test_date_renamed_and_deleted(client) -> None:
    asset = client.post(
        "/api/v1/assets",
        json={"unit_code": "U1", "name": "Motor pulverizador de carbón A – U1"},
    ).json()
    newer = client.post(
        "/api/v1/units/U1/electrical-reports",
        files={"file": ("2026.pdf", _synthetic_report("6/10/2026"), "application/pdf")},
    ).json()
    # El informe del año anterior se sube después…
    older = client.post(
        "/api/v1/units/U1/electrical-reports",
        files={"file": ("2025.pdf", _synthetic_report("3/07/2025"), "application/pdf")},
        data={"name": "Campaña 2025"},
    ).json()
    assert newer["name"] == "Informe año 2026"
    assert newer["test_date"] == "2026-10-06"
    assert older["name"] == "Campaña 2025"

    # …pero la unidad y el motor muestran primero la prueba más reciente.
    listed = client.get("/api/v1/units/U1/electrical-reports").json()["items"]
    assert [r["id"] for r in listed] == [newer["id"], older["id"]]
    results = client.get(f"/api/v1/assets/{asset['id']}/electrical-report-results").json()
    assert [r["report_id"] for r in results["items"]] == [newer["id"], older["id"]]
    assert results["items"][0]["report_label"] == "Informe año 2026"
    assert results["items"][0]["test_date"] == "2026-10-06"

    renamed = client.patch(
        f"/api/v1/electrical-reports/{older['id']}", json={"name": "  Informe año 2025  "}
    )
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["name"] == "Informe año 2025"
    blank = client.patch(f"/api/v1/electrical-reports/{older['id']}", json={"name": "   "})
    assert blank.status_code == 422

    again = client.post(f"/api/v1/electrical-reports/{newer['id']}/reprocess")
    assert again.status_code == 200, again.text
    assert again.json()["extractor"] == "plantilla-gew/3"

    assert client.delete(f"/api/v1/electrical-reports/{older['id']}").status_code == 204
    left = client.get(f"/api/v1/assets/{asset['id']}/electrical-report-results").json()
    assert [r["report_id"] for r in left["items"]] == [newer["id"]]
    # El mismo PDF se puede volver a cargar después de eliminarlo.
    reload = client.post(
        "/api/v1/units/U1/electrical-reports",
        files={"file": ("2025.pdf", _synthetic_report("3/07/2025"), "application/pdf")},
    )
    assert reload.status_code == 201, reload.text
    assert reload.json()["name"] == "Informe año 2025"


def _listing_report() -> bytes:
    """Listado 7.1 con el pulverizador B antes que el A; las hojas van al revés."""

    doc = pymupdf.open()
    page = doc.new_page(width=612, height=792)
    page.insert_text((24, 30), "INF-OGE 18063 MOT U1-TGUAJIRA U1.", fontsize=8)
    page = doc.new_page(width=612, height=792)
    page.insert_text((24, 80), "7.1. LISTADO DE MOTORES ELECTRICOS - UNIDAD 1", fontsize=8)
    page.insert_text((60, 120), "MOTOR PULVERIZADOR DE CARBON B - U1", fontsize=6)
    page.insert_text((480, 120), "NORMAL", fontsize=6)
    page.insert_text((60, 140), "MOTOR PULVERIZADOR DE CARBON A - U1", fontsize=6)
    page.insert_text((480, 140), "OBSERVACION", fontsize=6)
    for letter in ("A", "B"):
        page = doc.new_page(width=612, height=792)
        page.insert_text(
            (24, 30), f"8.1. RESULTADOS MOTOR PULVERIZADOR DE CARBON {letter} - U1", fontsize=8
        )
    return doc.tobytes()


def test_motors_follow_the_report_listing_order() -> None:
    from app.services.electrical_report_parser import parse_report

    parsed = parse_report(_listing_report())
    assert [block.key for block in parsed.motores] == ["pulverizador:B:U1", "pulverizador:A:U1"]
    # Sin sección 8, la condición global sale del listado tal cual.
    assert parsed.motores[1].datos["condicion_global"] == "OBSERVACION"
