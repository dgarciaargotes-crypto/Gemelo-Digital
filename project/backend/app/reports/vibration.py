"""Informe de pruebas de vibraciones por unidad o por motor (PowerPoint, 16:9 horizontal).

Lee el modelo interno de lecturas (`vibration_report_machines.data`: puntos y
espectros), no un formato de archivo. Cualquier origen que llene ese modelo —el PDF
«Informe básico», el CSV exportado de ADASH DDS o datos DEMO— sirve sin cambios
aquí. Todo campo es opcional y se normaliza al leerlo: sin colores de alarma el
motor queda «sin alarma» y la tabla muestra todos los puntos, y un valor que no es
número se muestra como «—». Desde el 2026-12-27 el informe es de una hoja por motor y
no lleva espectros (siguen en la vista del motor). Los puntos se agrupan según los datos (1-2 motor, 3-4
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
from app.reports.slides import MARGIN, H, Slides, W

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


def _trend(
    entry: VibEntry,
    number: int,
    parameter: str,
    label_parameter: bool,
    wide: bool = False,
) -> ChartSpec:
    history = entry.history or [entry.latest]
    categories = [fmt_date(item.get("report_date")) for item in history]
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
    if wide:
        # Gráfica grande con comentarios: valor escrito solo en los puntos en alarma
        # amarilla o peor, y leyenda de las direcciones.
        return ChartSpec(
            title=title,
            kind="line",
            categories=categories,
            series=series,
            y_title=y_title,
            title_size=15,
            label_masks=masks,
            text_size=11,
        )
    return ChartSpec(
        title=title, kind="line", categories=categories, series=series, y_title=y_title
    )


def _top_point(points: list[dict[str, Any]]) -> dict[str, Any]:
    scored = [(p, _num(_last(p.get("valores")))) for p in points]
    scored = [(p, v) for p, v in scored if v is not None]
    return max(scored, key=lambda item: item[1])[0] if scored else {}


def _alarm_rank(point: dict[str, Any]) -> tuple[int, float]:
    alarm = _last(point.get("alarmas"))
    return ALARM_RANK.get(alarm, 0), _num(_last(point.get("valores"))) or 0.0


def _compact_rows(entry: VibEntry, only_flagged: bool = False):
    """Filas de la tabla de lecturas por grupo de puntos. `only_flagged`: solo los puntos
    en alarma amarilla o peor (pedido del usuario el 2026-12-27)."""

    rows: list[list[str]] = []
    alarms: list[list[str | None]] = []
    group_rows: set[int] = set()
    for title, members in _groups(entry.points):
        shown = [
            p
            for p in entry.points
            if _in_group(p, members)
            and (not only_flagged or _alarm_rank(p)[0] >= ALARM_RANK["amarillo"])
        ]
        if not shown:
            continue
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
        for point in shown:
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


# --- Hojas ---------------------------------------------------------------------------
# Pedido del usuario el 2026-12-27 («un informe resumido»): una sola hoja por motor, con
# la tabla de los puntos en alarma amarilla o peor, las tendencias y el recuadro de
# comentarios. Al final, el resumen de la unidad: motores en alarma amarilla o peor y
# los demás.

# Ancho de la columna derecha: «Comentarios» y la alarma máxima.
SIDE_W = 3.6
_ROW_AIR = 0.1
DEMO_NOTE = "DATOS DE DEMOSTRACIÓN: valores sintéticos, no son mediciones reales"


def _subtitle(entry: VibEntry) -> str:
    return f"{entry.name.upper()} · INFORME DEL {fmt_date(entry.latest.get('report_date'))}"


def _note(entry: VibEntry) -> str:
    return DEMO_NOTE if entry.latest.get("source") == "demo" else ""


def _motor_sheet(deck: Slides, entry: VibEntry, comments: str = "own") -> None:
    """Una sola hoja por motor (pedido del usuario el 2026-12-27, «un informe resumido»):
    la tabla con solo los puntos en alarma amarilla o peor, debajo las tendencias de los
    puntos y, a la derecha, el recuadro «Comentarios» y la alarma máxima.

    `comments`: «own» deja el recuadro en blanco; «contractor» pone lo que dice el informe.
    """

    latest = entry.latest
    top = deck.sheet(
        entry.name.upper(), f"INFORME DEL {fmt_date(latest.get('report_date'))}", _note(entry)
    )
    left_w = W - 2 * MARGIN - SIDE_W - 0.3
    side_x = MARGIN + left_w + 0.3
    bottom = 6.75

    parameters = _parameters(entry.points)
    trends = []
    for _title, members in _groups(entry.points):
        for number in members:
            spec = _trend(entry, number, parameters[0] if parameters else "", False, wide=True)
            spec.title_size = 10
            spec.text_size = 8
            # Gráfica pequeña: fecha corta («12/26») y solo el último valor escrito, si está
            # en alarma amarilla o peor; los demás puntos llevan el color de su alarma.
            spec.categories = [
                f"{c[3:5]}/{c[8:10]}" if len(c) == 10 else c for c in spec.categories
            ]
            spec.label_masks = [
                [i == len(mask) - 1 and flag for i, flag in enumerate(mask)]
                for mask in (spec.label_masks or [])
                if mask is not None
            ]
            trends.append(spec)
    trends = trends[:4]

    # Tabla: solo los puntos en alarma amarilla o peor. Si el informe no trae alarmas, no
    # se puede elegir: se muestran todos y el título lo dice.
    y = top
    if entry.points:
        known = entry.alarm != "sin_dato"
        rows, alarms, group_rows = _compact_rows(entry, only_flagged=known)
        if known:
            # Solo lo señalado: el código del punto basta («3H»), sin filas de grupo.
            kept = [i for i in range(len(rows)) if i not in group_rows]
            rows, alarms, group_rows = [rows[i] for i in kept], [alarms[i] for i in kept], set()
        if not rows:
            rows = [["Ningún punto en alarma amarilla o peor.", "", "", "", ""]]
            alarms = [[None] * 5]
            group_rows = {0}
        labelled = []
        for index, row in enumerate(rows):
            code = alarms[index][3]
            labelled.append(
                [*row, "" if index in group_rows else ALARM_LABEL.get(code or "sin_dato")]
            )
        unit = next((_text(p.get("unidad")) for p in entry.points if p.get("unidad")), "")
        unit_text = f" ({unit})" if unit else ""
        used = deck.table_at(
            MARGIN,
            top,
            left_w,
            bottom - top - (3.6 if trends else 0.0),
            ["Punto", "Valor −2", "Valor −1", "Última", "% Últ./Prev.", "Alarma (software)"],
            labelled,
            [1.3, 1.2, 1.2, 1.2, 1.3, 1.6],
            fills=lambda r, c, _t: (
                alarms[r][c] if 1 <= c <= 3 else (alarms[r][3] if c == 5 else None)
            ),
            size=12,
            group_rows=group_rows,
            title=(
                f"Lecturas en alarma amarilla o peor{unit_text} · color = alarma del software"
                if known
                else f"Lecturas{unit_text} · el informe no trae las alarmas del software"
            ),
            padding=0.04,
            center={1, 2, 3, 4, 5},
            highlight={3},
            rules=True,
            strong={0},
        )
        y = top + used + 0.12

    # Tendencias de los puntos (hasta 4, en 2 × 2): relleno = alarma del software. Una
    # sola leyenda para todas, para dejarles más alto.
    if trends:
        x = MARGIN
        for _code, name, color in DIRECTIONS:
            deck._text(deck.slide, x, y - 0.04, 0.2, 0.22, "●", 11, color)
            deck._text(deck.slide, x + 0.2, y - 0.02, 1.0, 0.22, name, 9, GRAY)
            x += 1.15
        deck._text(
            deck.slide,
            x + 0.1,
            y - 0.02,
            MARGIN + left_w - x - 0.1,
            0.22,
            "Relleno del punto = alarma del software; con número, la última en amarilla o peor.",
            9,
            GRAY,
            italic=True,
        )
        y += 0.26
        for chart in trends:
            chart.legend = False
        rows_n = math.ceil(len(trends) / 2)
        gap = 0.2
        width = (left_w - gap) / 2
        height = (bottom - y - gap * (rows_n - 1)) / rows_n
        for index, chart in enumerate(trends):
            deck.chart_at(
                chart,
                MARGIN + (index % 2) * (width + gap),
                y + (index // 2) * (height + gap),
                width,
                height,
            )
    else:
        deck._text(
            deck.slide,
            MARGIN,
            y,
            left_w,
            0.3,
            "El informe no trae lecturas.",
            10,
            GRAY,
            italic=True,
        )

    # Derecha: «Observaciones y análisis» y, abajo, la alarma máxima.
    side_h = H - 1.4 - top
    if comments == "contractor":
        notes: list[tuple[str, bool]] = [
            ("Comentarios", False),
            ("El informe de vibraciones no trae análisis escrito.", True),
        ]
        context = entry.context or {}
        findings = [
            f
            for f in _list(context.get("hallazgos"))
            if isinstance(f, dict) and f.get("condicion") in ("OBSERVACION", "PRECAUCION", "SEVERO")
        ]
        if findings:
            notes.append(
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
        deck.text_at(side_x, top, SIDE_W, side_h, notes, largest=12, smallest=8.5, headings={0})
    else:
        deck.comment_box(side_x, top, SIDE_W, side_h, "Comentarios")
    alarm = entry.alarm
    deck.status_badge(
        ALARM_LABEL[alarm].upper(),
        alarm if alarm != "sin_dato" else None,
        "Alarma máxima (software)",
    )

    # La fuente, al pie de la hoja y en letra pequeña (pedido del usuario).
    deck._text(
        deck.slide,
        MARGIN,
        6.8,
        left_w,
        0.2,
        f"Fuente: {_text(latest.get('report_base'))}. Alarma asignada por el software de "
        "vibraciones.",
        7.5,
        GRAY,
        italic=True,
    )


def _unit_summary(deck: Slides, unit_name: str, everyone: list[VibEntry]) -> None:
    """Resumen final: motores en alarma amarilla o peor a la izquierda y los demás a la derecha."""

    top = deck.sheet("Resumen · condiciones globales", f"{unit_name} · alarma del software")
    outside: list[list[str]] = []
    outside_codes: list[str | None] = []
    inside: list[list[str]] = []
    inside_codes: list[str | None] = []
    for index, entry in enumerate(everyone, start=1):
        best = _top_point(entry.points)
        code = entry.alarm if entry.alarm != "sin_dato" else None
        row = [
            f"{index:02d}.",
            entry.name.upper(),
            ALARM_LABEL[entry.alarm].upper(),
            f"{_text(best.get('codigo')) or '—'} · {fmt_number(_num(_last(best.get('valores'))), 2)} "
            f"{_text(best.get('unidad'))}".strip(),
            fmt_date(entry.latest.get("report_date")),
        ]
        if ALARM_RANK.get(entry.alarm, 0) >= ALARM_RANK["amarillo"]:
            outside.append(row)
            outside_codes.append(code)
        else:
            inside.append(row)
            inside_codes.append(code)
    headers = ["No", "Motor", "Alarma máxima", "Punto más alto", "Informe"]
    widths = [0.5, 2.4, 1.2, 1.3, 1.1]
    if not outside:
        outside, outside_codes = [["", "Ningún motor.", "", "", ""]], [None]
    if not inside:
        inside, inside_codes = [["", "Ningún motor.", "", "", ""]], [None]
    gap = 0.35
    width = (W - 2 * MARGIN - gap) / 2
    height = 6.85 - top
    out_title = "En alarma amarilla o peor"
    in_title = "En alarma verde o sin alarma"
    font = min(
        deck.table_font(width, height, headers, outside, widths, 13, out_title, _ROW_AIR),
        deck.table_font(width, height, headers, inside, widths, 13, in_title, _ROW_AIR),
    )
    for left, rows, codes, title in (
        (MARGIN, outside, outside_codes, out_title),
        (MARGIN + width + gap, inside, inside_codes, in_title),
    ):

        def fills(r: int, c: int, _t: str, codes: list[str | None] = codes) -> str | None:
            return codes[r] if c == 2 else None

        deck.table_at(
            left,
            top + 0.05,
            width,
            height,
            headers,
            rows,
            widths,
            fills=fills,
            size=font,
            title=title,
            padding=_ROW_AIR,
            center={0, 2, 3, 4},
            rules=True,
            strong={1},
        )


def build(
    unit_name: str,
    entries: list[VibEntry],
    alarms: list[str],
    scope: str,
    sources: list[str],
    demo: bool,
    unit_entries: list[VibEntry] | None = None,
    comments: str = "own",
) -> bytes:
    """`entries`: motores del filtro (una sección cada uno). `unit_entries`: todos los de la unidad."""

    deck = Slides(f"Gemelo Digital · {unit_name} · Pruebas de vibraciones")
    included = ", ".join(ALARM_LABEL[a] for a in ALARM_ORDER if a in alarms)
    deck.cover_wide(
        ["Informe de vibraciones", "Motores de media tensión", unit_name],
        [
            "Central Termoguajira",
            f"Alcance: {scope}",
            f"Alarmas incluidas: {included}",
            f"Fuente: {'; '.join(sources)}",
        ],
        warning=DEMO_NOTE if demo else None,
    )

    top = deck.sheet("Cómo leer este informe", "Vibraciones")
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
                "Una hoja por motor: arriba, las lecturas en alarma amarilla o peor; debajo, las tendencias "
                "de cada punto (la última lectura de cada informe); a la derecha, un recuadro de comentarios "
                "y la alarma máxima. Los espectros siguen en la vista del motor de la app.",
                True,
            ),
        ],
        largest=15,
        smallest=10,
    )
    for index, code in enumerate(("verde", "amarillo", "naranja", "rojo")):
        deck._badge(
            deck.slide, 1.0 + index * 2.6, top + 2.9, 2.4, 0.45, ALARM_LABEL[code], code, 13
        )

    # Una hoja por motor; al final, el resumen de la unidad.
    for entry in entries:
        _motor_sheet(deck, entry, comments)
    _unit_summary(deck, unit_name, unit_entries or entries)
    deck.closing()
    return deck.save()
