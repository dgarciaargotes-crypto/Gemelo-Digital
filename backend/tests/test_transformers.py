"""Hoja de vida de transformadores (ADR-027) con un libro sintético."""

from __future__ import annotations

import io
from datetime import date, datetime, timedelta

from openpyxl import Workbook
from openpyxl.comments import Comment


def _workbook(*, unit: int = 1, extra_value: float | None = None) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Inicio"
    ws["D2"] = f"TRANSFORMADOR AUXILIAR UNIDAD {unit} CUBA"
    ws["A5"] = "Análisis dieléctrico y fisicoquímico"
    ws["D5"] = "Criterios de aceptabilidad"
    ws["D6"], ws["E6"], ws["F6"] = "Aceptable", "Cuestionable", "Inaceptable"
    ws["A7"], ws["D7"], ws["E7"], ws["F7"] = "Rigidez dieléctrica", ">=30", "[ 25 , 30 )", "<25"
    ws["A8"], ws["D8"], ws["F8"] = "Contenido de agua", "<30", ">=35"
    ws["A18"] = "DATOS DEL TRANSFORMADOR"
    ws["A19"], ws["B19"], ws["C19"], ws["D19"] = "Marca", "MARCA-X", "Nº serie", "000001"
    ws["A20"], ws["B20"] = "Potencia (MVA)", 17

    rig = wb.create_sheet("Rigidez dieléctrica ")
    rig["A18"], rig["B18"] = "Fecha", "Rigidez dieléctrica (kV/2,5mm)"
    rig["A19"], rig["B19"] = datetime(2003, 6, 11), 30.66
    rig["A20"], rig["B20"] = datetime(2003, 6, 11), 58.5
    rig["A21"], rig["B21"] = datetime(2025, 7, 9), "<11,3"
    rig["B21"].comment = Comment("Autor:\nLecturas 10,9 / 10,1 kV.", "Autor")
    rig["A21"].comment = Comment("Fuente: informe sintético p1.", "Autor")
    rig["D40"] = "COMENTARIOS"
    rig["D41"] = "Muestra repetida por resultado bajo."
    if extra_value is not None:
        rig["A22"], rig["B22"] = datetime(2025, 8, 11), extra_value

    for name, value in (("Hidrógeno", 7), ("Metano", 4.5), ("Etileno", 40), ("Etano", 1)):
        sheet = wb.create_sheet(name)
        sheet["A18"], sheet["B18"] = "Fecha", f"{name} (ppm)"
        sheet["A19"], sheet["B19"] = datetime(2025, 7, 9), value
    ace = wb.create_sheet("Acetileno")
    ace["A18"], ace["B18"] = "Fecha", "Acetileno (ppm)"
    ace["A19"], ace["B19"] = datetime(2025, 7, 9), 0

    rog = wb.create_sheet("Relación de Rogers")
    rog["A18"], rog["B18"] = "Fecha", "Razón de gases"
    rog["B19"], rog["C19"], rog["D19"], rog["E19"] = (
        "CH4/H2",
        "C2H4/C2H6",
        "C2H2/C2H4",
        "Diagnóstico",
    )
    rog["A20"], rog["B20"], rog["C20"], rog["D20"], rog["E20"] = (
        datetime(2025, 7, 9),
        0.643,
        40,
        "#DIV/0!",
        "Condición normal",
    )
    wb.create_sheet("Caluculo_Rogers_Dorn")
    notes = wb.create_sheet("Notas actualización")
    notes["A1"] = "Actualización sintética"
    notes["A2"], notes["B2"] = "Fecha", "2026-12-20"
    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def _transformers(client):
    response = client.get("/api/v1/transformers")
    assert response.status_code == 200
    return {item["code"]: item for item in response.json()["items"]}


def _import(client, transformer_id, content, name="hoja.xlsx"):
    return client.post(
        f"/api/v1/transformers/{transformer_id}/imports",
        files={"file": (name, content, "application/octet-stream")},
    )


def test_each_unit_has_its_auxiliary_transformer(client):
    items = _transformers(client)
    assert set(items) == {"TX-AUX-U1", "TX-AUX-U2"}
    assert items["TX-AUX-U1"]["unit_code"] == "U1"
    assert items["TX-AUX-U1"]["sample_count"] == 0


def test_import_transcribes_values_with_source_cell(client):
    tx = _transformers(client)["TX-AUX-U1"]
    response = _import(client, tx["id"], _workbook())
    assert response.status_code == 201, response.text
    record = response.json()
    assert record["workbook_title"] == "TRANSFORMADOR AUXILIAR UNIDAD 1 CUBA"
    assert record["sample_count"] == 3  # 2003-06-11 ×2 y 2025-07-09
    assert record["sheet_comments"] == {
        "Rigidez dieléctrica": ["Muestra repetida por resultado bajo."]
    }
    assert ["Fecha", "2026-12-20"] in record["notes"]
    assert any("#DIV/0!" in w for w in record["warnings"])
    assert any("Caluculo_Rogers_Dorn" in w for w in record["warnings"])

    detail = client.get(f"/api/v1/transformers/{tx['id']}").json()
    assert {"etiqueta": "Nº serie", "valor": "000001"} in detail["nameplate"]
    rigidez = next(c for c in detail["criteria"] if c["parametro"] == "Rigidez dieléctrica")
    assert rigidez["niveles"][0] == {"nombre": "Aceptable", "rango": ">=30"}
    assert detail["active_import"]["id"] == record["id"]

    samples = client.get(f"/api/v1/transformers/{tx['id']}/samples").json()["items"]
    assert [(s["sample_date"], s["sequence"]) for s in samples] == [
        ("2003-06-11", 0),
        ("2003-06-11", 1),
        ("2025-07-09", 0),
    ]
    last = {v["parameter"]: v for v in samples[2]["values"]}
    assert last["rigidez"]["value"] is None
    assert last["rigidez"]["text"] == "<11,3"
    assert last["rigidez"]["note"] == "Lecturas 10,9 / 10,1 kV."
    assert last["rigidez"]["source_ref"] == "Rigidez dieléctrica!B21"
    assert last["rogers_ch4_h2"]["value"] == 0.643
    assert last["rogers_c2h2_c2h4"]["text"] == "#DIV/0!"
    assert last["rogers_diagnostico"]["text"] == "Condición normal"
    assert last["c2h2"]["value"] == 0
    assert samples[2]["comment"] == "Fuente: informe sintético p1."
    assert samples[2]["source"] == "excel"


def test_import_rejects_duplicates_wrong_unit_and_xls(client):
    items = _transformers(client)
    content = _workbook()
    assert _import(client, items["TX-AUX-U1"]["id"], content).status_code == 201
    duplicate = _import(client, items["TX-AUX-U1"]["id"], content)
    assert duplicate.status_code == 409
    wrong = _import(client, items["TX-AUX-U2"]["id"], _workbook(extra_value=1))
    assert wrong.status_code == 422
    assert wrong.json()["error"]["code"] == "workbook_unit_mismatch"
    xls = _import(client, items["TX-AUX-U2"]["id"], b"\xd0\xcf\x11\xe0" + b"0" * 64, "a.xls")
    assert xls.status_code == 415
    assert xls.json()["error"]["code"] == "workbook_xls"


def test_manual_sample_computes_ratios_and_survives_reimport(client):
    tx = _transformers(client)["TX-AUX-U1"]
    assert _import(client, tx["id"], _workbook()).status_code == 201
    payload = {
        "sample_date": "2026-01-15",
        "laboratory": "Laboratorio sintético",
        "report_ref": "INF-001",
        "comment": "Prueba digitada",
        "values": [
            {"parameter": "rigidez", "value": 41},
            {"parameter": "neutralizacion", "value": 0.011, "note": "valor determinado"},
            {"parameter": "h2", "value": 6.3},
            {"parameter": "ch4", "value": 4.6},
            {"parameter": "c2h4", "value": 40},
            {"parameter": "c2h6", "value": 1},
            {"parameter": "c2h2", "value": 0},
            {"parameter": "agua_papel", "value": None, "text": ""},
        ],
    }
    response = client.post(f"/api/v1/transformers/{tx['id']}/samples", json=payload)
    assert response.status_code == 201, response.text
    sample = response.json()
    values = {v["parameter"]: v for v in sample["values"]}
    assert "agua_papel" not in values
    assert values["rogers_ch4_h2"]["value"] == round(4.6 / 6.3, 6)
    assert values["rogers_ch4_h2"]["source_ref"].startswith("calculado")
    assert values["dorn_c2h6_c2h2"]["value"] is None
    assert values["dorn_c2h6_c2h2"]["text"] == "No calculable (denominador 0)"
    assert "rogers_diagnostico" not in values  # sin regla aprobada no hay diagnóstico
    assert values["neutralizacion"]["note"] == "valor determinado"

    # Reimportar reemplaza las muestras del Excel, no las digitadas.
    assert _import(client, tx["id"], _workbook(extra_value=33)).status_code == 201
    samples = client.get(f"/api/v1/transformers/{tx['id']}/samples").json()["items"]
    assert [s["source"] for s in samples].count("manual") == 1
    assert [s["source"] for s in samples].count("excel") == 4

    excel_id = next(s["id"] for s in samples if s["source"] == "excel")
    assert client.delete(f"/api/v1/transformer-samples/{excel_id}").status_code == 409
    assert client.delete(f"/api/v1/transformer-samples/{sample['id']}").status_code == 204
    samples = client.get(f"/api/v1/transformers/{tx['id']}/samples").json()["items"]
    assert all(s["source"] == "excel" for s in samples)


def test_furan_sample_computes_total_and_chendong_dp(client):
    """Furanos digitados (ADR-027 §11): total de los compuestos y DP de Chendong."""
    tx = _transformers(client)["TX-AUX-U1"]
    url = f"/api/v1/transformers/{tx['id']}/samples"
    payload = {
        "sample_date": "2026-02-10",
        "values": [
            {"parameter": "furan_2fal", "value": 5315},
            {"parameter": "furan_5hmf", "value": 12},
            {"parameter": "furan_2fol", "value": None, "text": "< 5"},
        ],
    }
    response = client.post(url, json=payload)
    assert response.status_code == 201, response.text
    values = {v["parameter"]: v for v in response.json()["values"]}
    # Dato de validación publicado (Energies 2025, 18(22), 5990): 5,315 mg/kg -> DP 224.
    assert values["dp_chendong"]["value"] == 224
    assert "Chendong" in values["dp_chendong"]["source_ref"]
    # El total suma solo los compuestos con número; «< 5» no entra.
    assert values["furan_total"]["value"] == 5327
    assert values["furan_total"]["source_ref"] == "calculado: suma de 2-FAL, 5-HMF"

    # 2-FAL igual a 0 (no detectado): el DP no se calcula y se dice por qué.
    zero = client.post(
        url,
        json={"sample_date": "2026-02-11", "values": [{"parameter": "furan_2fal", "value": 0}]},
    )
    values = {v["parameter"]: v for v in zero.json()["values"]}
    assert values["dp_chendong"]["value"] is None
    assert values["dp_chendong"]["text"].startswith("No calculable")
    assert "furan_total" not in values  # con un solo compuesto no hay total

    # El total y el DP se calculan: no se digitan.
    for key in ("furan_total", "dp_chendong"):
        bad = client.post(
            url, json={"sample_date": "2026-02-12", "values": [{"parameter": key, "value": 1}]}
        )
        assert bad.status_code == 422
        assert bad.json()["error"]["code"] == "parameter_not_allowed"


def test_manual_sample_validation(client):
    tx = _transformers(client)["TX-AUX-U2"]
    url = f"/api/v1/transformers/{tx['id']}/samples"
    future = (date.today() + timedelta(days=2)).isoformat()
    cases = [
        (
            {"sample_date": future, "values": [{"parameter": "rigidez", "value": 1}]},
            "sample_date_future",
        ),
        ({"sample_date": "2025-01-01", "values": []}, "sample_without_values"),
        (
            {"sample_date": "2025-01-01", "values": [{"parameter": "rogers_ch4_h2", "value": 1}]},
            "parameter_not_allowed",
        ),
        (
            {"sample_date": "2025-01-01", "values": [{"parameter": "agua", "value": -1}]},
            "value_negative",
        ),
    ]
    for payload, code in cases:
        response = client.post(url, json=payload)
        assert response.status_code == 422, payload
        assert response.json()["error"]["code"] == code


def test_workbook_comments_become_regular_comments(client):
    tx = _transformers(client)["TX-AUX-U1"]
    assert _import(client, tx["id"], _workbook()).status_code == 201
    url = f"/api/v1/transformers/{tx['id']}/comments"

    items = client.get(url).json()["items"]
    # Los comentarios del Excel se copian como comentarios normales: con la fecha de su
    # muestra, a nombre de quien importa y eliminables. No quedan comentarios «excel».
    assert all(c["source"] == "app" and c["deletable"] for c in items)
    note = next(c for c in items if c["body"] == "Lecturas 10,9 / 10,1 kV.")
    assert note["topic"] == "Rigidez dieléctrica"
    assert note["comment_date"] == "2025-07-09"
    assert note["author"] == "demo-local"
    sheet = next(c for c in items if c["body"] == "Muestra repetida por resultado bajo.")
    assert sheet["topic"] == "Rigidez dieléctrica"
    assert len(sheet["comment_date"]) == 10

    # Volver a importar el libro (corregido) no duplica los comentarios.
    assert _import(client, tx["id"], _workbook(extra_value=33), "v2.xlsx").status_code == 201
    again = client.get(url).json()["items"]
    assert len(again) == len(items)

    created = client.post(
        url,
        json={"topic": "Rigidez dieléctrica", "comment_date": "2025-08-01", "body": "  Revisar. "},
    )
    assert created.status_code == 201
    comment = created.json()
    assert comment["body"] == "Revisar."
    items = client.get(url).json()["items"]
    # Del más reciente al más antiguo.
    dates = [c["comment_date"] for c in items]
    assert dates == sorted(dates, reverse=True)

    for bad in (
        {"topic": "Tema inventado", "comment_date": "2025-08-01", "body": "x"},
        {"topic": "Rigidez dieléctrica", "comment_date": "2025-08-01", "body": "   "},
        {"topic": "Rigidez dieléctrica", "comment_date": "no-es-fecha", "body": "x"},
    ):
        assert client.post(url, json=bad).status_code == 422

    # Los copiados del Excel también se eliminan.
    assert client.delete(f"/api/v1/transformer-comments/{note['id']}").status_code == 204
    assert client.delete(f"/api/v1/transformer-comments/{comment['id']}").status_code == 204
    left = {c["id"] for c in client.get(url).json()["items"]}
    assert note["id"] not in left and comment["id"] not in left
    assert client.delete(f"/api/v1/transformer-comments/{note['id']}").status_code == 404


PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"


def test_transformer_has_its_own_document_folder(client):
    """La carpeta de documentación es la de los motores, con el transformador como dueño."""
    txs = _transformers(client)
    u1, u2 = txs["TX-AUX-U1"]["id"], txs["TX-AUX-U2"]["id"]
    url = f"/api/v1/transformers/{u1}/documents"

    uploaded = client.post(
        url,
        data={"category": "technical_report"},
        files={"file": ("placa.pdf", PDF)},
    )
    assert uploaded.status_code == 201
    document = uploaded.json()["document"]
    assert document["transformer_id"] == u1
    assert document["asset_id"] is None
    assert uploaded.json()["warnings"] == []

    # El mismo archivo en la misma carpeta avisa; en la del otro transformador, no.
    again = client.post(
        url, data={"category": "technical_report"}, files={"file": ("copia.pdf", PDF)}
    )
    assert "de este mismo transformador" in again.json()["warnings"][0]
    other = client.post(
        f"/api/v1/transformers/{u2}/documents",
        data={"category": "technical_report"},
        files={"file": ("placa.pdf", PDF)},
    )
    assert other.json()["warnings"] == []

    listed = client.get(url).json()
    assert listed["total"] == 2
    assert {item["title"] for item in listed["items"]} == {"placa.pdf", "copia.pdf"}

    # Renombrar, enviar a la Papelera y descargar funcionan igual que en los motores.
    doc_id = document["id"]
    renamed = client.patch(f"/api/v1/documents/{doc_id}", json={"title": "Placa U1"})
    assert renamed.json()["title"] == "Placa U1.pdf"
    taken = client.patch(
        f"/api/v1/documents/{again.json()['document']['id']}", json={"title": "Placa U1"}
    )
    assert taken.status_code == 409
    assert client.post(f"/api/v1/documents/{doc_id}/archive").json()["status"] == "archived"
    assert client.get(url).json()["total"] == 1
    assert client.get(url, params={"include_archived": True}).json()["total"] == 2
    content = client.get(f"/api/v1/documents/{doc_id}/versions/1/content")
    assert content.content == PDF

    assert client.get("/api/v1/transformers/no-existe/documents").status_code == 404
