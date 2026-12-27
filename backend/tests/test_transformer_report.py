"""Informe del aceite de los transformadores auxiliares (PowerPoint) y niveles del libro."""

from __future__ import annotations

import io

import pytest
from app.reports.transformer import book_level, level_name, parse_range, readable_range
from pptx import Presentation
from pptx.dml.color import RGBColor
from tests.test_transformers import _import, _transformers, _workbook

PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"

RIGIDEZ = {
    "parametro": "Rigidez dieléctrica",
    "niveles": [
        {"nombre": "Aceptable", "rango": ">=30"},
        {"nombre": "Cuestionable", "rango": "[ 25 , 30 )"},
        {"nombre": "Inaceptable", "rango": "<25"},
    ],
}
HIDROGENO = {
    "parametro": "Contenído de hidrógeno",
    "niveles": [
        {"nombre": "Satisfactorio", "rango": "<100"},
        {"nombre": "Sobre lo normal", "rango": "101 - 700"},
        {"nombre": "Alta desc.", "rango": "701 - 1800"},
        {"nombre": "Desc. excesiva", "rango": ">1800"},
    ],
}


def test_parse_range_reads_the_book_as_written():
    assert parse_range(">=30").contains(30)
    assert not parse_range(">30").contains(30)
    interval = parse_range("( 0,05 , 0,10 ]")
    assert interval.contains(0.1) and not interval.contains(0.05)
    assert parse_range("<=0.05").contains(0.05)  # el libro mezcla punto y coma
    assert parse_range("101 - 700").contains(101) and parse_range("101 - 700").contains(700)
    assert parse_range("texto libre") is None
    assert readable_range("[ 25 , 30 )") == "≥ 25 y < 30"
    assert readable_range("<=0.05") == "≤ 0,05"


def test_book_level_colors_first_middle_and_worst():
    assert book_level(RIGIDEZ, 33).mark == "verde"
    level = book_level(RIGIDEZ, 27)
    assert (level.text, level.mark, level.index) == ("Cuestionable (≥ 25 y < 30)", "naranja", 1)
    assert book_level(RIGIDEZ, 11.3).mark == "rojo"
    assert book_level(HIDROGENO, 900).mark == "naranja"  # «Alta desc.» es intermedio
    assert book_level(HIDROGENO, 900).text == "Alta descomposición (701–1800)"
    assert book_level(HIDROGENO, 2000).mark == "rojo"


def test_abbreviated_level_names_are_written_in_full():
    # El libro abrevia dos niveles de los gases; se escriben completos (pedido del usuario).
    assert level_name("Alta desc.") == "Alta descomposición"
    assert level_name("Desc. excesiva") == "Descomposición excesiva"
    assert level_name("Satisfactorio") == "Satisfactorio"


def test_book_level_never_guesses():
    gap = book_level(HIDROGENO, 100.5)  # el libro salta de «<100» a «101 - 700»
    assert gap.text == "No cae en ningún rango del libro" and gap.mark is None
    assert book_level(None, 1).text == "Sin criterio en el libro"
    empty = {"parametro": "Agua en papel", "niveles": [{"nombre": "Aceptable", "rango": None}]}
    assert book_level(empty, 1).text == "El libro no declara rango"


def _texts(content: bytes) -> list[str]:
    deck = Presentation(io.BytesIO(content))
    out = []
    for slide in deck.slides:
        for shape in slide.shapes:
            if shape.has_text_frame:
                out.append(shape.text_frame.text)
            if shape.has_table:
                out += [cell.text for row in shape.table.rows for cell in row.cells]
    return out


def _cell(content: bytes, text: str):
    deck = Presentation(io.BytesIO(content))
    for slide in deck.slides:
        for shape in slide.shapes:
            if shape.has_table:
                for row in shape.table.rows:
                    for cell in row.cells:
                        if cell.text == text:
                            return cell
    raise AssertionError(f"No está la celda «{text}»")


@pytest.fixture
def transformer(client):
    tx = _transformers(client)["TX-AUX-U1"]
    assert _import(client, tx["id"], _workbook(extra_value=27)).status_code == 201
    return tx


def test_complete_report_summarizes_everything(client, transformer):
    response = client.post(f"/api/v1/transformers/{transformer['id']}/report", json={})
    assert response.status_code == 200, response.text
    assert response.headers["content-type"] == PPTX
    assert "Informe aceite Transformador auxiliar U1" in response.headers["content-disposition"]
    texts = _texts(response.content)
    joined = "\n".join(texts)
    assert "Informe del aceite" in joined
    assert "Informe completo: todas las variables" in joined
    # Una hoja por grupo y, después, el resumen de lo que está o no en el primer nivel.
    assert "Placa de datos" in texts
    assert "Análisis del aceite" in texts and "Gases disueltos" in texts
    assert "Resumen según el criterio del libro" in texts
    assert texts.index("Gases disueltos") < texts.index("Resumen según el criterio del libro")

    # Primero las gráficas con su recuadro de comentarios; luego las tablas.
    # Por grupo: gráficas del aceite, tabla del aceite, gráficas de gases, tabla de gases.
    def first(prefix: str) -> int:
        return next(i for i, t in enumerate(texts) if t.startswith(prefix))

    assert (
        first("Análisis del aceite · tend")
        < texts.index("Análisis del aceite")
        < first("Gases disueltos · tend")
        < texts.index("Gases disueltos")
    )
    assert "Fuera del primer nivel del libro" in texts
    # Rigidez: 58,5 (2003) → 27 (2025, contramuestra sintética): cuestionable, en naranja.
    assert "27,0" in texts
    cell = _cell(response.content, "Cuestionable (≥ 25 y < 30)")
    assert cell.fill.fore_color.rgb == RGBColor(0xEB, 0x75, 0x1B)
    # Fecha con el mes en letras y el año en negrita.
    runs = _cell(response.content, "11 ago 2025").text_frame.paragraphs[0].runs
    assert [(run.text, bool(run.font.bold)) for run in runs][:2] == [
        ("11 ago ", False),
        ("2025", True),
    ]
    # Resumen limpio: sin notas (el libro sintético no trae criterios de gases).
    assert "Veces fuera" in texts
    assert not any(text.startswith("Sin criterio en el libro:") for text in texts)
    assert not any(text.startswith("Nivel: rango del criterio") for text in texts)
    # Sin hojas de diagnósticos del libro (pedido del usuario).
    assert "Diagnósticos de las relaciones de gases" not in joined
    # Gráficas con su recuadro para comentarios; sin el extracto de comentarios del libro.
    assert "Análisis del aceite · tendencias" in joined
    assert sum(text.strip() == "Comentarios" for text in texts) >= 2
    assert not any("Muestra repetida por resultado bajo." in text for text in texts)


def test_simple_report_only_has_the_chosen_variables(client, transformer):
    response = client.post(
        f"/api/v1/transformers/{transformer['id']}/report",
        json={"parameters": ["rigidez"], "year_from": 2025, "year_to": 2025},
    )
    assert response.status_code == 200, response.text
    joined = "\n".join(_texts(response.content))
    assert "Informe del aceite (variables elegidas)" in joined
    assert "Periodo 2025" in joined and "1 variable elegida" in joined
    assert "Análisis del aceite · tendencias" in joined
    assert "Hidrógeno" not in joined
    assert "Diagnósticos de las relaciones de gases" not in joined


def test_report_includes_the_furan_analysis(client, transformer):
    """Furanos digitados (ADR-027 §11): su grupo con tendencias y tabla, sin nivel."""
    sample = {
        "sample_date": "2025-09-01",
        "values": [
            {"parameter": "furan_2fal", "value": 310},
            {"parameter": "furan_5hmf", "value": 20},
        ],
    }
    url = f"/api/v1/transformers/{transformer['id']}/samples"
    assert client.post(url, json=sample).status_code == 201
    response = client.post(
        f"/api/v1/transformers/{transformer['id']}/report",
        json={"parameters": ["furan_2fal", "dp_chendong"]},
    )
    assert response.status_code == 200, response.text
    texts = _texts(response.content)
    joined = "\n".join(texts)
    assert "Análisis de furanos · tendencias" in joined
    assert "Análisis de furanos" in texts
    assert "2-Furfural (2-FAL)" in joined and "DP estimado del papel" in joined
    # (1,51 − log10 0,31) / 0,0035 = 576,75 -> 577
    assert "577" in texts


@pytest.mark.parametrize(
    ("body", "code"),
    [
        ({"parameters": ["inventada"]}, "unknown_parameter"),
        ({"parameters": ["rogers_diagnostico"]}, "unknown_parameter"),
        ({"year_from": 2025, "year_to": 2003}, "invalid_period"),
        ({"year_from": 1990, "year_to": 1991}, "empty_period"),
    ],
)
def test_report_rejects_bad_requests(client, transformer, body, code):
    response = client.post(f"/api/v1/transformers/{transformer['id']}/report", json=body)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == code
