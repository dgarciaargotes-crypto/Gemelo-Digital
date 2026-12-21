"""Informes generados en PowerPoint: alcance, criticidad, contenido y formato.

Datos SINTÉTICOS de demostración; ningún valor corresponde a un motor real.
"""

from __future__ import annotations

import io
from urllib.parse import unquote

import pytest
from app.models.electrical_report import ElectricalReport, ElectricalReportMotor
from app.models.unit import Unit
from app.services.vibration_reports import DEMO_ASSET_NAME, seed_vibration_demo
from pptx import Presentation
from pptx.util import Inches
from sqlalchemy import select

API = "/api/v1"
PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"


def _asset(client, name, unit="U1", tag=None):
    response = client.post(
        f"{API}/assets", json={"unit_code": unit, "name": name, "plant_tag": tag or name[-12:]}
    )
    assert response.status_code == 201, response.text
    return response.json()


def _motor_data(global_level, conditions, *, conflict=None):
    data = {
        "fecha_offline": "2026-10-06",
        "fecha_online": "2026-09-03",
        "condicion_global": global_level,
        "condiciones": {"fp_tan_delta": "NORMAL", "indice_polarizacion": "NORMAL", **conditions},
        "ejecutados": {"offline": True, "online": True},
        "resultados_offline": {"fp_2kv": 3.45, "indice_polarizacion": 1.23, "ir_1min_mohm": 318.0},
        "resultados_online": {"fpp_db": -38.74, "desbalance_corriente_pct": 2.1},
        "conclusiones_offline": ["Conclusión OFF-LINE DEMO."],
        "conclusiones_online": [
            "Conclusión ON-LINE DEMO. Posible barra rota DEMO en el rotor. Ver Anexo 2.1."
        ],
        "recomendaciones": ["Recomendación DEMO."],
        "anexos": {
            "resistencia_aislamiento": {
                "historico_ip": [
                    {
                        "fecha": "2024-06-19",
                        "etiqueta": "19/06/2024",
                        "empresa": "DEMO",
                        "valor": 2.24,
                    },
                    {
                        "fecha": "2025-09-07",
                        "etiqueta": "07/09/2025",
                        "empresa": "DEMO",
                        "valor": 1.04,
                    },
                ]
            }
        },
        "informe": {"paginas": [10, 11]},
        "discrepancias": [],
    }
    if conflict:
        data["discrepancias"].append(
            {
                "campo": "condicion_global",
                "titulo": "Condición global del motor",
                "valor": global_level,
                "fuente": "Resumen general (sección 8) · pág. 7",
                "otros": [{"valor": conflict, "fuente": "Listado de motores (7.1) · pág. 5"}],
            }
        )
    return data


@pytest.fixture
def electrical(app, client):
    normal = _asset(client, "Motor DEMO normal – U1", tag="DEMO-N")
    caution = _asset(client, "Motor DEMO precaución – U1", tag="DEMO-P")
    conflict = _asset(client, "Motor DEMO contradicción – U1", tag="DEMO-C")
    with app.state.session_factory() as session:
        unit = session.scalar(select(Unit).where(Unit.code == "U1"))
        report = ElectricalReport(
            unit_id=unit.id,
            name="Informe DEMO 2026",
            test_date="2026-10-06",
            original_filename="demo.pdf",
            sha256="1" * 64,
            size_bytes=1,
            storage_key="demo",
            page_count=1,
            uploaded_by="prueba",
        )
        for position, (asset, data) in enumerate(
            [
                (normal, _motor_data("NORMAL", {})),
                (caution, _motor_data("PRECAUCION", {"rotor": "PRECAUCION"})),
                (
                    conflict,
                    _motor_data("NORMAL", {"fp_tan_delta": "PRECAUCION"}, conflict="PRECAUCION"),
                ),
            ]
        ):
            report.motors.append(
                ElectricalReportMotor(
                    asset_id=asset["id"],
                    position=position,
                    motor_key=f"m{position}",
                    report_name=asset["name"].upper(),
                    data=data,
                    original_data=data,
                )
            )
        session.add(report)
        session.commit()
    return {"normal": normal, "caution": caution, "conflict": conflict}


def _texts(content: bytes) -> tuple[Presentation, str]:
    deck = Presentation(io.BytesIO(content))
    parts = []
    for slide in deck.slides:
        for shape in slide.shapes:
            if shape.has_text_frame:
                parts.append(shape.text_frame.text)
            if shape.has_table:
                parts.extend(cell.text for row in shape.table.rows for cell in row.cells)
    return deck, "\n".join(parts)


def _sheet_titles(deck: Presentation) -> set[str]:
    """Subtítulos de las hojas de motor (cuadros de texto sueltos, no celdas de tabla)."""

    return {
        shape.text_frame.text
        for slide in deck.slides
        for shape in slide.shapes
        if shape.has_text_frame and shape.text_frame.text.startswith("MOTOR ")
    }


def _charts(deck: Presentation) -> int:
    return sum(1 for slide in deck.slides for shape in slide.shapes if shape.has_chart)


def test_candidates_list_level_and_contradiction(client, electrical):
    body = client.get(
        f"{API}/units/U1/generated-reports/candidates", params={"kind": "electrical"}
    ).json()
    items = {item["name"]: item for item in body["items"]}
    assert items["Motor DEMO precaución – U1"]["level"] == "PRECAUCION"
    conflict = items["Motor DEMO contradicción – U1"]
    assert (conflict["level"], conflict["conflict_level"]) == ("NORMAL", "PRECAUCION")
    assert [c["name"] for c in body["campaigns"]] == ["Informe DEMO 2026"]


def test_electrical_report_filters_by_criticality_and_keeps_contradictions(client, electrical):
    response = client.post(
        f"{API}/units/U1/generated-reports/electrical", json={"levels": ["PRECAUCION", "SEVERO"]}
    )
    assert response.status_code == 200, response.text
    assert response.headers["content-type"] == PPTX
    assert "Informe pruebas eléctricas U1" in unquote(response.headers["content-disposition"])
    deck, text = _texts(response.content)
    # Horizontal 16:9 como el resumen de la contratista, editable.
    assert (deck.slide_width, deck.slide_height) == (Inches(13.333), Inches(7.5))
    assert "Motor DEMO precaución – U1".upper() in text
    # El que contradice su resumen entra por la condición del listado 7.1 y lo dice.
    assert "Motor DEMO contradicción – U1".upper() in text
    assert (
        "El informe se contradice: sección 8 Normal, listado de motores (7.1) Precaución." in text
    )
    assert "Listado 7.1: Precaución" in text  # columna de la tabla de condiciones globales
    # La tabla global lista toda la unidad; el motor normal no tiene hoja propia.
    assert "MOTOR DEMO NORMAL – U1" not in _sheet_titles(deck)
    # Fuera de rango: dos marcas distintas, cada una con su nombre, nunca mezcladas.
    assert "Condición de la contratista · Evaluación del rotor: Precaución." in text
    assert (
        "Fuera del criterio del informe · Frecuencia de paso de polos Fpp – Δ(dB): "
        "-38,74 dB (criterio: ≥ 54 dB)." in text
    )
    assert (
        "Fuera del criterio del informe · Factor de potencia @ 2 kV: 3,45 % (criterio: Máx. 1,5 %)."
        in text
    )
    # Un valor fuera del criterio con la condición Normal se muestra con las dos marcas.
    assert (
        "Condición de la contratista · Resistencia de aislamiento e índice de polarización: Normal."
        in text
    )
    # Observaciones y análisis: solo el texto de la contratista de lo señalado, sin remisiones.
    assert "Observaciones y análisis (texto de la contratista)" in text
    assert "Evaluación del rotor: «Posible barra rota DEMO en el rotor.»" in text
    assert "Ver Anexo 2.1." not in text and "Recomendación DEMO." in text
    assert "Qué falla" not in text and "Por qué" not in text
    # La tabla lleva el criterio del informe y marca en rojo el resultado fuera de él.
    assert "Criterio de aceptación (informe)" in text and "3,45 % ▲" in text
    assert "PRUEBAS OFF-LINE · 06/10/2026" in text and "PRUEBAS ON-LINE · 03/09/2026" in text
    # Tipografía de la marca en el texto y gráficas nativas (editables).
    fonts = {
        run.font.name
        for slide in deck.slides
        for shape in slide.shapes
        if shape.has_text_frame
        for paragraph in shape.text_frame.paragraphs
        for run in paragraph.runs
    }
    assert fonts == {"Urbanist"}
    assert _charts(deck) >= 1


def test_electrical_report_for_one_motor_and_invalid_scopes(client, electrical):
    one = client.post(
        f"{API}/units/U1/generated-reports/electrical",
        json={"asset_ids": [electrical["normal"]["id"]], "levels": ["NORMAL"]},
    )
    assert one.status_code == 200, one.text
    assert "Motor DEMO normal - U1" in unquote(one.headers["content-disposition"])
    _deck, text = _texts(one.content)
    # El motor normal también tiene el IP de 1,23 por debajo del 2,0 que declara el informe.
    assert (
        "Fuera del criterio del informe · Índice de polarización: 1,23 (criterio: IP ≥ 2,0)."
        in text
    )
    # Su Fpp también sale del criterio aunque la contratista no declare condición para el rotor.
    assert "Condición de la contratista · Evaluación del rotor: Sin dato." in text

    empty = client.post(f"{API}/units/U1/generated-reports/electrical", json={"levels": ["SEVERO"]})
    assert empty.status_code == 422 and empty.json()["error"]["code"] == "empty_selection"
    bad_level = client.post(
        f"{API}/units/U1/generated-reports/electrical", json={"levels": ["ROJO"]}
    )
    assert bad_level.json()["error"]["code"] == "invalid_levels"
    other = _asset(client, "Motor DEMO otra unidad – U2", unit="U2", tag="DEMO-U2")
    wrong_unit = client.post(
        f"{API}/units/U1/generated-reports/electrical", json={"asset_ids": [other["id"]]}
    )
    assert wrong_unit.json()["error"]["code"] == "invalid_assets"
    assert client.post(f"{API}/units/U9/generated-reports/electrical", json={}).status_code == 404


def test_vibration_report_has_tables_trends_and_spectra(app, client):
    asset = _asset(client, DEMO_ASSET_NAME, tag="DEMO-BCA")
    with app.state.session_factory() as session:
        seed_vibration_demo(session)

    candidates = client.get(
        f"{API}/units/U1/generated-reports/candidates", params={"kind": "vibration"}
    ).json()["items"]
    assert [(c["asset_id"], c["level"]) for c in candidates] == [(asset["id"], "rojo")]

    response = client.post(f"{API}/units/U1/generated-reports/vibration", json={"levels": ["rojo"]})
    assert response.status_code == 200, response.text
    deck, text = _texts(response.content)
    assert (deck.slide_width, deck.slide_height) == (Inches(13.333), Inches(7.5))
    assert DEMO_ASSET_NAME.upper() in text
    assert "DATOS DE DEMOSTRACIÓN" in text
    assert "Lecturas (mm/s)" in text and "Fuera de rango" in text
    assert "El informe de vibraciones no trae análisis escrito" in text
    assert "3H · horizontal lado acople bomba: 7,88 mm/s · alarma roja · +1 %" in text
    # Una hoja por motor: 4 tendencias (puntos 1 a 4) y los espectros de los 2 puntos más críticos.
    assert _charts(deck) == 6

    none = client.post(f"{API}/units/U1/generated-reports/vibration", json={"levels": ["verde"]})
    assert none.status_code == 422 and none.json()["error"]["code"] == "empty_selection"


def test_generation_is_audited(app, client, electrical):
    from app.models.audit_event import AuditEvent

    assert client.post(f"{API}/units/U1/generated-reports/electrical", json={}).status_code == 200
    with app.state.session_factory() as session:
        events = session.scalars(
            select(AuditEvent).where(AuditEvent.action == "electrical_report_generated")
        ).all()
    assert len(events) == 1
    assert events[0].entity_id == "U1" and events[0].changes["motors"] == 3


def test_empty_lists_are_rejected_instead_of_meaning_everything(client, electrical):
    url = f"{API}/units/U1/generated-reports/electrical"
    assert client.post(url, json={"levels": []}).json()["error"]["code"] == "invalid_levels"
    assert client.post(url, json={"asset_ids": []}).json()["error"]["code"] == "invalid_assets"


def test_out_of_range_keeps_both_marks_apart():
    from app.reports import electrical

    clean = _motor_data("NORMAL", {})
    clean["resultados_offline"] = {"fp_2kv": 0.8, "indice_polarizacion": 3.1}
    assert electrical.out_of_range(clean, electrical.OFFLINE_ROWS) == []
    # Condición declarada sin ningún valor fuera del criterio: solo la marca de la contratista.
    declared = _motor_data("OBSERVACION", {"fp_tan_delta": "OBSERVACION"})
    declared["resultados_offline"] = {"fp_2kv": 0.8, "indice_polarizacion": 3.1}
    assert electrical.out_of_range(declared, electrical.OFFLINE_ROWS) == [
        (
            "fp_tan_delta",
            ["Condición de la contratista · Factor de potencia / tan δ y «Tip-Up»: Observación."],
        )
    ]


def test_observations_transcribe_only_the_flagged_groups():
    from app.reports import electrical

    data = _motor_data("OBSERVACION", {"indice_polarizacion": "OBSERVACION"})
    data["conclusiones_offline"] = [
        "El factor de potencia es satisfactorio. Ver Anexo 1.1.",
        "El índice de polarización sugiere humedad superficial. Ver Anexo 1.4.",
    ]
    data["anexos"]["resistencia_aislamiento"]["analisis"] = ["Base para futuros análisis."]
    data["anexos"]["step_voltage"] = {"analisis": ["Sin caída de resistencia en los pasos."]}
    notes = electrical.observations(data, ["indice_polarizacion", "step_voltage"], online=False)
    assert notes == [
        (
            "Resistencia de aislamiento e índice de polarización",
            "«El índice de polarización sugiere humedad superficial. Base para futuros análisis.»",
        ),
        ("Step voltage", "«Sin caída de resistencia en los pasos.»"),
    ]
    # Un grupo sin texto en el informe lo dice, sin inventar.
    assert electrical.observations(data, ["estator"], online=True) == [
        ("Estator", "El informe no trae análisis escrito de este ensayo.")
    ]


def test_filename_never_carries_unsafe_characters():
    from app.services.generated_reports import _filename

    unit = Unit(code="U1", name="Unidad 1")
    name = _filename("Informe", unit, r'Motor "A": B/C\D? – U1')
    assert not any(ch in name for ch in r'<>:"/\|?*–')
    assert name.startswith("Informe Motor -A-- B-C-D- - U1 ")


def test_electrical_builder_tolerates_odd_data():
    from app.reports import electrical

    odd = _motor_data("PRECAUCION", {"rotor": "PRECAUCION"})
    odd["conclusiones_online"] = "Texto suelto sobre el rotor en vez de lista."
    odd["discrepancias"] = ["no es un diccionario"]
    odd["anexos"]["resistencia_aislamiento"]["historico_ip"].append(
        {"fecha": "2026-01-01", "etiqueta": "x", "empresa": "", "valor": float("nan")}
    )
    odd["anexos"]["rotor"] = {"historico_fpp_db": "no es una lista"}
    not_tested = {"condicion_global": "NO TEST", "ejecutados": {"offline": False, "online": False}}
    motors = [
        electrical.MotorEntry("a", "Motor raro", odd, "Informe DEMO", None),
        electrical.MotorEntry("b", "Motor sin prueba", not_tested, "Informe DEMO", None),
    ]
    unit_rows = [("Motor raro", odd), ("Motor sin prueba", not_tested)]
    content = electrical.build(
        "Unidad 1", motors, ["PRECAUCION", "NO TEST"], "prueba", unit_rows, ["DEMO"]
    )
    _deck, text = _texts(content)
    assert "Texto suelto sobre el rotor en vez de lista." in text
    # El motor sin prueba aparece en la tabla global, pero no ocupa una hoja vacía.
    assert "MOTOR SIN PRUEBA" in text
    assert "MOTOR SIN PRUEBA" not in _sheet_titles(_deck)


def test_vibration_builder_tolerates_csv_like_data():
    """Datos como los de un CSV de ADASH: sin colores, sin espectros, otros puntos y parámetros."""

    from app.reports import vibration

    points = [
        {
            "codigo": "1H",
            "punto": 1,
            "direccion": "H",
            "descripcion": None,
            "parametro": "VEL RMS",
            "valores": None,
            "alarmas": None,
            "unidad": None,
            "variacion_pct": "n/d",
        },
        {
            "codigo": "2V",
            "punto": "2",
            "direccion": "v",
            "descripcion": "VERTICAL LADO ACOPLE MOTOR",
            "parametro": "VEL RMS",
            "valores": [1.2],
            "alarmas": [],
            "unidad": "mm/s",
        },
        {
            "codigo": "5H",
            "punto": 5,
            "direccion": "H",
            "descripcion": "HORIZONTAL REDUCTOR",
            "parametro": "VEL RMS",
            "valores": [0.8, "x", 1.1],
            "unidad": "mm/s",
        },
        {
            "codigo": "1H-ACC",
            "punto": 1,
            "direccion": "H",
            "descripcion": "HORIZONTAL LADO LIBRE MOTOR",
            "parametro": "ACC RMS",
            "valores": [0.4],
            "unidad": "g",
        },
    ]
    latest = {
        "report_base": "CSV",
        "report_date": "2026-12-01",
        "source": "pdf",
        "machine_name": "X",
        "data": {
            "puntos": points,
            "espectros": {
                "1H": {"paso_hz": None, "amplitudes": [1, 2]},
                "2V": {"paso_hz": 0.5, "amplitudes": [0.1, None, 0.3]},
            },
        },
    }
    entry = vibration.VibEntry("a", "Motor CSV", latest, [latest], {})
    assert entry.alarm == "sin_dato"
    content = vibration.build("Unidad 1", [entry], ["sin_dato"], "prueba", ["CSV"], False)
    deck, text = _texts(content)
    assert "Otros puntos (punto 5)" in text and "5H" in text and "1H-ACC" in text
    # Sin colores del software no se afirma que todo esté en verde.
    assert "Todas las lecturas están en alarma verde." not in text
    assert "El informe no trae las alarmas del software" in text
    # Tendencias de VEL RMS de los puntos 1, 2 y 5, y un solo espectro válido (2V).
    assert _charts(deck) == 4
