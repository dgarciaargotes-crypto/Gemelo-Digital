"""Informe de pruebas de vibraciones por unidad o por motor (PowerPoint, 16:9 horizontal).

Lee el modelo interno de lecturas (`vibration_report_machines.data`: puntos y
espectros), no un formato de archivo. Cualquier origen que llene ese modelo —el PDF
«Informe básico», el CSV exportado de ADASH DDS o datos DEMO— sirve sin cambios
aquí. Todo campo es opcional y se normaliza al leerlo: sin colores de alarma el
motor queda «sin alarma», sin espectros el informe lo dice, y un valor que no es
número se muestra como «—». Los puntos se agrupan según los datos (1-2 motor, 3-4
equipo accionado, el resto «otros puntos») y cada parámetro medido (VEL RMS,
aceleración…) tiene su propia tendencia.

La criticidad es la alarma que pinta el software de vibraciones (verde, amarillo,
naranja, rojo); la aplicación no la calcula. La clasificación por ISO 20816-3 queda
pendiente hasta tener el texto completo de la norma (AGENTS, regla 43).
"""

from __future__ import annotations

import math
from collections import Counter
from dataclasses import dataclass, field
from typing import Any

from app.reports.pptx_kit import BLUE, DARK_BLUE, GRAY, ChartSpec, fmt_date, fmt_number, tone
from app.reports.slides import MARGIN, Slides, W

ALARM_LABEL = {
    "verde": "Verde",
    "amarillo": "Amarillo",
    "naranja": "Naranja",
    "rojo": "Rojo",
    "sin_dato": "Sin alarma",
}
ALARM_ORDER = ["rojo", "naranja", "amarillo", "verde", "sin_dato"]
ALARM_RANK = {"verde": 1, "amarillo": 2, "naranja": 3, "rojo": 4}
# Sin verde: no debe confundirse con el color de la alarma «verde» de los marcadores.
DIRECTIONS = (("H", "Horizontal", BLUE), ("V", "Vertical", GRAY), ("A", "Axial", DARK_BLUE))
LEVEL_LABEL = {
    "NORMAL": "Normal",
    "OBSERVACION": "Observación",
    "PRECAUCION": "Precaución",
    "SEVERO": "Severo",
}


# --- Normalización de datos de cualquier origen --------------------------------------


def _list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _num(value: Any) -> float | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return float(value) if math.isfinite(value) else None


def _text(value: Any) -> str:
    return "" if value is None else str(value)


def _point_number(point: dict[str, Any]) -> int | None:
    value = point.get("punto")
    if isinstance(value, int) and not isinstance(value, bool):
        return value
    try:
        return int(str(value).strip())
    except TypeError, ValueError:
        return None


def _last(values: Any) -> Any:
    items = _list(values)
    return items[-1] if items else None


def _points(data: Any) -> list[dict[str, Any]]:
    if not isinstance(data, dict):
        return []
    return [p for p in _list(data.get("puntos")) if isinstance(p, dict)]


def worst_alarm(points: list[dict[str, Any]]) -> str:
    """Alarma más alta entre las últimas lecturas; «sin_dato» si el origen no trae colores."""

    ranked = [_last(p.get("alarmas")) for p in points if isinstance(p, dict)]
    ranked = [a for a in ranked if a in ALARM_RANK]
    return max(ranked, key=ALARM_RANK.__getitem__) if ranked else "sin_dato"


@dataclass
class VibEntry:
    asset_id: str
    name: str
    latest: dict[str, Any]  # lectura más reciente, con espectros
    # Todas las lecturas, de la más antigua a la más reciente.
    history: list[dict[str, Any]] = field(default_factory=list)
    context: dict[str, Any] = field(default_factory=dict)

    @property
    def points(self) -> list[dict[str, Any]]:
        return _points(self.latest.get("data"))

    @property
    def alarm(self) -> str:
        return worst_alarm(self.points)


def _groups(points: list[dict[str, Any]]) -> list[tuple[str, list[int]]]:
    """Grupos de puntos según los datos: 1-2 motor, 3-4 equipo accionado, el resto aparte."""

    numbers = sorted({n for n in (_point_number(p) for p in points) if n is not None})
    groups = [
        ("Motor", [n for n in numbers if n in (1, 2)]),
        ("Equipo accionado", [n for n in numbers if n in (3, 4)]),
        ("Otros puntos", [n for n in numbers if n not in (1, 2, 3, 4)]),
    ]
    out = [(title, members) for title, members in groups if members]
    if any(_point_number(p) is None for p in points):
        out.append(("Sin número de punto", []))
    return out


def _in_group(point: dict[str, Any], members: list[int]) -> bool:
    number = _point_number(point)
    return number in members if members else number is None


def _group_label(title: str, members: list[int]) -> str:
    if not members:
        return title
    listed = ", ".join(str(n) for n in members[:-1])
    joined = f"{listed} y {members[-1]}" if listed else str(members[-1])
    return f"{title} ({'punto' if len(members) == 1 else 'puntos'} {joined})"


def _stamp(value: Any) -> str:
    text = _text(value)
    if len(text) < 19:
        return text or "—"
    return f"{fmt_date(text[:10])} {text[11:19]}"


def _side(points: list[dict[str, Any]], number: int) -> str:
    text = next((_text(p.get("descripcion")) for p in points if _point_number(p) == number), "")
    for word in ("HORIZONTAL ", "VERTICAL ", "AXIAL "):
        text = text.replace(word, "")
    return text.capitalize() or f"Punto {number}"


def _pct(value: Any) -> str:
    number = _num(value)
    if number is None:
        return "—" if value is None else _text(value)
    return f"{'+' if number > 0 else ''}{fmt_number(number, 0)} %"


def _parameters(points: list[dict[str, Any]]) -> list[str]:
    """Parámetros medidos, el más frecuente primero (VEL RMS en el «Informe básico»)."""

    counts = Counter(_text(p.get("parametro")) for p in points)
    return [name for name, _ in counts.most_common()]


def _short_date(value: Any) -> str:
    text = _text(value)
    return f"{text[5:7]}/{text[2:4]}" if len(text) >= 10 else (text or "—")


def _trend(
    entry: VibEntry, number: int, parameter: str, label_parameter: bool, compact: bool = False
) -> ChartSpec:
    history = entry.history or [entry.latest]
    categories = [
        _short_date(item.get("report_date")) if compact else fmt_date(item.get("report_date"))
        for item in history
    ]
    series = []
    masks: list[list[bool] | None] = []
    for code, name, color in DIRECTIONS:
        values: list[float | None] = []
        fills: list[Any] = []
        flagged: list[bool] = []
        for item in history:
            point = next(
                (
                    p
                    for p in _points(item.get("data"))
                    if _point_number(p) == number
                    and _text(p.get("direccion")).upper() == code
                    and _text(p.get("parametro")) == parameter
                ),
                None,
            )
            values.append(_num(_last(point.get("valores"))) if point else None)
            alarm = _last(point.get("alarmas")) if point else None
            fills.append(tone(alarm)[0] if alarm in ALARM_RANK else None)
            flagged.append(ALARM_RANK.get(alarm, 0) >= ALARM_RANK["amarillo"])
        series.append((name, values, color, fills))
        masks.append(flagged)
    unit = next(
        (
            _text(p.get("unidad"))
            for p in entry.points
            if _point_number(p) == number and _text(p.get("parametro")) == parameter
        ),
        "",
    )
    title = f"Punto {number} · {_side(entry.points, number)}"
    if label_parameter and parameter:
        title += f" · {parameter}"
    y_title = " ".join(part for part in (parameter, f"({unit})" if unit else "") if part)
    if compact:
        return ChartSpec(
            title=title,
            kind="line",
            categories=categories,
            series=series,
            legend=False,
            title_size=8,
            # En la hoja compacta solo se escribe el valor de los puntos en alarma amarilla o peor.
            label_masks=masks,
        )
    return ChartSpec(
        title=title, kind="line", categories=categories, series=series, y_title=y_title
    )


def _spectrum(
    entry: VibEntry, point: dict[str, Any], references: list[tuple[str, float]]
) -> ChartSpec | None:
    spectra = (entry.latest.get("data") or {}).get("espectros")
    spectrum = spectra.get(_text(point.get("codigo"))) if isinstance(spectra, dict) else None
    if not isinstance(spectrum, dict):
        return None
    start = _num(spectrum.get("inicio_hz"))
    step = _num(spectrum.get("paso_hz"))
    if step is None or step <= 0:
        return None
    start = start or 0.0
    data = [
        (round(start + i * step, 4), amplitude)
        for i, amplitude in enumerate(_num(a) for a in _list(spectrum.get("amplitudes")))
        if amplitude is not None
    ]
    if len(data) < 2:
        return None
    top_hz = data[-1][0]
    # Motores lentos: se recorta el eje para no amontonar 1X-3X, sin perder 2FL.
    marks = dict(references)
    wanted = [hz for hz in (12 * marks.get("1X", 0), 1.25 * marks.get("2FL", 0)) if hz > 0]
    x_max = min(top_hz, math.ceil(max(wanted) / 10) * 10) if wanted else top_hz
    overall = _num(_last(point.get("valores")))
    return ChartSpec(
        title=f"Espectro {_text(point.get('codigo'))} · global "
        f"{fmt_number(overall, 2)} {_text(point.get('unidad'))}".strip(),
        title_size=8,
        legend=False,
        kind="xy",
        series=[(_text(spectrum.get("magnitud") or "Amplitud").capitalize(), data, BLUE, None)],
        references=[(name, hz) for name, hz in references if start <= hz <= x_max],
        y_title=_text(spectrum.get("unidad")),
        x_title="Frecuencia (Hz)",
        x_max=x_max,
        number_format="0.0",
    )


def _top_point(points: list[dict[str, Any]]) -> dict[str, Any]:
    scored = [(p, _num(_last(p.get("valores")))) for p in points]
    scored = [(p, v) for p, v in scored if v is not None]
    return max(scored, key=lambda item: item[1])[0] if scored else {}


# --- Hojas horizontales, al estilo del resumen de GECELCA -----------------------------

LEFT_W = 5.0
RIGHT_X = MARGIN + LEFT_W + 0.35
RIGHT_W = W - MARGIN - RIGHT_X


def _alarm_rank(point: dict[str, Any]) -> tuple[int, float]:
    alarm = _last(point.get("alarmas"))
    return ALARM_RANK.get(alarm, 0), _num(_last(point.get("valores"))) or 0.0


def critical_points(points: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Puntos en alarma amarilla o peor, del más grave al menos grave."""

    flagged = [p for p in points if _alarm_rank(p)[0] >= ALARM_RANK["amarillo"]]
    return sorted(flagged, key=_alarm_rank, reverse=True)


ALARM_NOUN = {"rojo": "roja", "naranja": "naranja", "amarillo": "amarilla", "verde": "verde"}


def out_of_range(entry: VibEntry) -> list[str]:
    """Fuera de rango: una línea por punto en alarma amarilla o peor (punto, ubicación,
    valor, alarma y variación). La alarma es la del software de vibraciones."""

    lines = []
    flagged = critical_points(entry.points)
    for point in flagged[:4]:
        alarm = _last(point.get("alarmas"))
        pct = _num(point.get("variacion_pct"))
        trend = f" · {_pct(pct)}" if pct is not None else ""
        lines.append(
            f"{_text(point.get('codigo'))} · {_text(point.get('descripcion')).lower()}: "
            f"{fmt_number(_num(_last(point.get('valores'))), 2)} {_text(point.get('unidad'))} · "
            f"alarma {ALARM_NOUN.get(alarm, _text(alarm))}{trend}"
        )
    if len(flagged) > 4:
        lines.append(f"Y {len(flagged) - 4} puntos más en alarma (ver la tabla).")
    return lines


def _compact_rows(entry: VibEntry):
    rows: list[list[str]] = []
    alarms: list[list[str | None]] = []
    group_rows: set[int] = set()
    for title, members in _groups(entry.points):
        group_rows.add(len(rows))
        sides = sorted({_side(entry.points, n) for n in members}) if members else []
        rows.append(
            [
                f"{_group_label(title, members)}"
                + (f" · {' / '.join(sides).lower()}" if sides else ""),
                "",
                "",
                "",
                "",
            ]
        )
        alarms.append([None] * 5)
        for point in (p for p in entry.points if _in_group(p, members)):
            values = ([None] * 3 + _list(point.get("valores")))[-3:]
            colors = ([None] * 3 + _list(point.get("alarmas")))[-3:]
            rows.append(
                [
                    _text(point.get("codigo")) or "—",
                    *[fmt_number(_num(v), 2) for v in values],
                    _pct(point.get("variacion_pct")),
                ]
            )
            alarms.append([None, *[c if c in ALARM_RANK else None for c in colors], None])
    return rows, alarms, group_rows


def _motor_sheet(deck: Slides, entry: VibEntry) -> None:
    latest = entry.latest
    demo = latest.get("source") == "demo"
    top = deck.sheet(
        "VIBRACIONES · HALLAZGOS",
        entry.name.upper(),
        "DATOS DE DEMOSTRACIÓN: valores sintéticos, no son mediciones reales" if demo else "",
    )
    alarm = entry.alarm
    deck._badge(
        deck.slide,
        W - MARGIN - 2.7,
        1.22,
        2.7,
        0.4,
        f"Alarma: {ALARM_LABEL[alarm]}",
        alarm if alarm != "sin_dato" else None,
        13,
    )
    unit = next((_text(p.get("unidad")) for p in entry.points if p.get("unidad")), "")
    deck._text(
        deck.slide,
        MARGIN,
        top,
        LEFT_W,
        0.28,
        f"INFORME DEL {fmt_date(latest.get('report_date'))} · {_text(latest.get('report_base'))}",
        10.5,
        BLUE,
        bold=True,
    )

    paragraphs: list[tuple[str, bool]] = [("Fuera de rango", False)]
    headings = {0}
    fails = out_of_range(entry)
    if fails:
        paragraphs += [(line, True) for line in fails]
    elif alarm == "sin_dato":
        paragraphs.append(
            ("El informe no trae las alarmas del software; revisar los valores en la tabla.", False)
        )
    else:
        paragraphs.append(("Todas las lecturas están en alarma verde.", False))
    headings.add(len(paragraphs))
    paragraphs.append(("Observaciones y análisis", False))
    paragraphs.append(
        (
            "El informe de vibraciones no trae análisis escrito.",
            True,
        )
    )
    context = entry.context or {}
    findings = [
        f
        for f in _list(context.get("hallazgos"))
        if isinstance(f, dict) and f.get("condicion") in ("OBSERVACION", "PRECAUCION", "SEVERO")
    ]
    if findings:
        paragraphs.append(
            (
                "Pruebas eléctricas del motor: "
                + "; ".join(
                    f"{_text(f.get('nombre'))}: {LEVEL_LABEL.get(f.get('condicion'), '')}"
                    for f in findings
                )
                + " (condición declarada por la contratista).",
                True,
            )
        )

    # La tabla de lecturas manda: se reserva su alto (letra mínima, 6 pt) y el texto usa el resto.
    rows, alarms, group_rows = _compact_rows(entry)
    text_top = top + 0.34
    table_need = (0.28 + (len(rows) + 1) * (6 * 1.2 / 72 + 0.06)) if rows else 0.0
    text_h = max(1.3, 6.9 - text_top - table_need - 0.1)
    used = deck.text_at(
        MARGIN, text_top, LEFT_W, text_h, paragraphs, largest=10, smallest=8, headings=headings
    )

    if rows:
        table_top = text_top + used + 0.1
        deck.table_at(
            MARGIN,
            table_top,
            LEFT_W,
            6.9 - table_top,
            ["Punto", "Valor −2", "Valor −1", "Última", "% Últ./Prev."],
            rows,
            [0.8, 1, 1, 1, 1.1],
            fills=lambda r, c, _t: alarms[r][c] if 1 <= c <= 3 else None,
            size=8,
            group_rows=group_rows,
            align_right={4},
            title=f"Lecturas ({unit}) · color = alarma del software",
        )

    # Derecha: tendencias de cada punto (2 × 2) y espectros de los dos puntos más críticos.
    parameters = _parameters(entry.points)
    trends = [
        _trend(entry, number, parameters[0] if parameters else "", False, compact=True)
        for _title, members in _groups(entry.points)
        for number in members
    ][:4]
    width = (RIGHT_W - 0.15) / 2
    trend_h = 1.3
    for index, chart in enumerate(trends):
        deck.chart_at(
            chart,
            RIGHT_X + (index % 2) * (width + 0.15),
            top + (index // 2) * (trend_h + 0.06),
            width,
            trend_h,
        )
    legend_top = top + 2 * (trend_h + 0.06)
    x = RIGHT_X
    for _code, name, color in DIRECTIONS:
        deck._text(deck.slide, x, legend_top, 0.2, 0.2, "●", 10, color)
        deck._text(deck.slide, x + 0.18, legend_top + 0.02, 0.9, 0.2, name, 8, GRAY)
        x += 1.0
    deck._text(
        deck.slide,
        x + 0.1,
        legend_top + 0.02,
        RIGHT_X + RIGHT_W - x - 0.1,
        0.2,
        "Relleno = alarma del software; con número = amarilla o peor.",
        8,
        GRAY,
        italic=True,
    )

    references = [
        (_text(item.get("clave")), float(item["hz"]))
        for item in _list(context.get("frecuencias"))
        if isinstance(item, dict) and _num(item.get("hz"))
    ]
    chosen = (
        critical_points(entry.points)[:2] or sorted(entry.points, key=_alarm_rank, reverse=True)[:2]
    )
    spectra = [chart for chart in (_spectrum(entry, p, references) for p in chosen) if chart]
    spectra_top = legend_top + 0.3
    if spectra:
        deck._text(
            deck.slide,
            RIGHT_X,
            spectra_top,
            RIGHT_W,
            0.22,
            "Espectros de los puntos más críticos (1X, 2X, 3X y 2FL de la placa)",
            8.5,
            BLUE,
            bold=True,
        )
        for index, chart in enumerate(spectra):
            deck.chart_at(
                chart,
                RIGHT_X + index * (width + 0.15),
                spectra_top + 0.24,
                width,
                6.92 - spectra_top - 0.24,
            )
    else:
        deck._text(
            deck.slide,
            RIGHT_X,
            spectra_top,
            RIGHT_W,
            0.3,
            "El informe más reciente no trae espectros para este motor.",
            9,
            GRAY,
            italic=True,
        )


def build(
    unit_name: str,
    entries: list[VibEntry],
    alarms: list[str],
    scope: str,
    sources: list[str],
    demo: bool,
    unit_entries: list[VibEntry] | None = None,
) -> bytes:
    """`entries`: motores del filtro (una hoja cada uno). `unit_entries`: todos los de la unidad."""

    deck = Slides(f"Gemelo Digital · {unit_name} · Pruebas de vibraciones")
    included = ", ".join(ALARM_LABEL[a] for a in ALARM_ORDER if a in alarms)
    deck.cover_wide(
        ["RESUMEN", "PRUEBAS PREDICTIVAS", "MOTORES DE MEDIA TENSIÓN", "VIBRACIONES"],
        [
            f"{unit_name} · Central Termoguajira",
            f"Alcance: {scope}",
            f"Alarmas incluidas: {included}",
            f"Fuente: {'; '.join(sources)}",
        ],
        warning="DATOS DE DEMOSTRACIÓN: valores sintéticos, no son mediciones reales"
        if demo
        else None,
    )

    top = deck.sheet("CÓMO LEER ESTE INFORME", "VIBRACIONES")
    deck.text_at(
        1.0,
        top + 0.2,
        W - 2.0,
        3.6,
        [
            (
                "Puntos 1 y 2 en el motor (lado libre y lado acople) y 3 y 4 en el equipo accionado, en las "
                "direcciones horizontal (H), vertical (V) y axial (A).",
                True,
            ),
            (
                "El color de cada valor es la alarma que asigna el software de vibraciones; esta presentación no la "
                "calcula. La evaluación por zonas de la ISO 20816-3 queda pendiente de la norma completa y de la "
                "cimentación de cada motor.",
                True,
            ),
            (
                "Las tendencias muestran la última lectura de cada informe; los espectros, los de los puntos más "
                "críticos del informe más reciente, con 1X, 2X y 3X de la velocidad de placa y 2FL.",
                True,
            ),
        ],
        largest=15,
        smallest=10,
    )
    for index, code in enumerate(("verde", "amarillo", "naranja", "rojo")):
        deck._badge(
            deck.slide, 1.0 + index * 2.6, top + 2.6, 2.4, 0.45, ALARM_LABEL[code], code, 13
        )

    everyone = unit_entries or entries
    top = deck.sheet("CONDICIONES GLOBALES", "VIBRACIONES")
    table = []
    for index, entry in enumerate(everyone, start=1):
        best = _top_point(entry.points)
        table.append(
            [
                f"{index:02d}.",
                entry.name.upper(),
                ALARM_LABEL[entry.alarm].upper(),
                f"{_text(best.get('codigo')) or '—'} · {fmt_number(_num(_last(best.get('valores'))), 2)} "
                f"{_text(best.get('unidad'))}".strip(),
                fmt_date(entry.latest.get("report_date")),
            ]
        )
    width = 10.4
    deck.table_at(
        (W - width) / 2,
        top,
        width,
        6.85 - top,
        [
            "No",
            f"Motores con lecturas – {unit_name}",
            "Alarma máxima (software)",
            "Punto más alto",
            "Informe",
        ],
        table,
        [0.6, 5.0, 2.0, 1.6, 1.2],
        fills=lambda r, c, _t: (
            everyone[r].alarm if c == 2 and everyone[r].alarm != "sin_dato" else None
        ),
        size=9,
    )

    for entry in entries:
        _motor_sheet(deck, entry)
    deck.closing()
    return deck.save()
