"""Informe de la hoja de vida de un transformador auxiliar (PowerPoint 16:9, horizontal).

Resumen de todo lo registrado para las variables elegidas (todas en el «informe
completo»), en el periodo elegido. Orden pedido por el usuario el 2026-12-22:

- **Placa de datos** (solo en el informe completo).
- **Por grupo** (aceite, luego gases, luego Rogers y Dornenburg), en este orden:
  - **tendencias:** dos gráficas suaves por hoja, con su color propio (ADR-027 §7), el
    último valor, el mínimo y el máximo escritos, el criterio del libro debajo y un
    recuadro en blanco para escribir comentarios;
  - **tabla de resumen del grupo:** último valor (resaltado) y anterior con su fecha
    («01 ago 2025», el año en negrita), si sube o baja y el nivel del libro del último
    valor, en verde, naranja o rojo.
- **Resumen según el criterio del libro:** qué variables están fuera del primer nivel
  y cuáles dentro, clasificadas en «Análisis del aceite» y «Gases disueltos».

Niveles del libro (decisión del usuario del 2026-12-22, que modifica la regla 48 de
AGENTS): cada valor se ubica en el rango que declara la hoja «Inicio» del libro, sin
cambiar sus cifras, y se colorea por su gravedad: verde el primer nivel («Aceptable»,
«Satisfactorio»), rojo el último («Inaceptable», «Desc. excesiva») y naranja los
intermedios. El nombre del nivel va siempre escrito, con «según el libro». Si el valor
no cae en ningún rango (el libro deja huecos: «<100» y «101 - 700») o cae en dos, se
dice así, sin color, y no se elige nivel (regla 46). La misma regla usa la aplicación
(frontend/src/features/transformers/bookLevel.ts).
"""

from __future__ import annotations

import math
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Any

from pptx.dml.color import RGBColor

from app.reports.pptx_kit import ChartSpec, Runs, fmt_number
from app.reports.slides import MARGIN, Slides, W

# Color propio de cada variable: el mismo de la aplicación en tema claro
# (frontend/src/features/transformers/format.ts, PARAM_COLORS; ADR-027 §7).
_TONES = {
    "azul": "257DE0",
    "aqua": "00B894",
    "naranja": "F47230",
    "gris": "7F7F7F",
    "violeta": "6A4CE2",
    "magenta": "EE7FAC",
    "cafe": "9A6324",
    "marino": "002F6D",
    "verde": "008A17",
}
PARAM_TONES = {
    "rigidez": "azul",
    "agua": "aqua",
    "neutralizacion": "naranja",
    "gravedad": "gris",
    "tension_interfacial": "violeta",
    "agua_papel": "magenta",
    "indice_calidad": "cafe",
    "fp100": "marino",
    "fp25": "verde",
    "h2": "azul",
    "co": "naranja",
    "ch4": "aqua",
    "c2h4": "violeta",
    "c2h6": "magenta",
    "c2h2": "verde",
    "rogers_ch4_h2": "aqua",
    "rogers_c2h4_c2h6": "violeta",
    "rogers_c2h2_c2h4": "verde",
    "dorn_ch4_h2": "aqua",
    "dorn_c2h2_c2h4": "azul",
    "dorn_c2h6_c2h2": "verde",
    "dorn_c2h2_ch4": "violeta",
    "furan_2fal": "azul",
    "furan_5hmf": "naranja",
    "furan_2fol": "aqua",
    "furan_2acf": "violeta",
    "furan_5mef": "magenta",
    "furan_total": "cafe",
    "dp_chendong": "marino",
}

# Decimales con que se escribe cada variable (los que usa el libro).
DIGITS = {
    "rigidez": 1,
    "agua": 0,
    "neutralizacion": 3,
    "gravedad": 4,
    "tension_interfacial": 1,
    "agua_papel": 2,
    "indice_calidad": 0,
    "fp100": 2,
    "fp25": 3,
}
GROUP_DIGITS = {"gases": 1, "rogers": 2, "dornenburg": 2, "furanos": 0}

GROUP_TITLES = {
    "fisicoquimico": "Análisis del aceite",
    "gases": "Gases disueltos",
    "rogers": "Relaciones de Rogers",
    "dornenburg": "Relaciones de Dornenburg",
    "furanos": "Análisis de furanos",
}

# Fila de criterios de la hoja «Inicio» de cada variable, por su nombre en el libro
# («Contenído de hidrógeno», «Factor de potencia a 100ºC»…). Igual que Criteria.tsx.
_CRITERIA_MATCH = {
    "rigidez": r"rigidez",
    "agua": r"contenido de agua",
    "neutralizacion": r"neutralizacion",
    "gravedad": r"gravedad",
    "tension_interfacial": r"tension",
    "agua_papel": r"papel",
    "indice_calidad": r"calidad",
    "fp100": r"100",
    "fp25": r"\b25",
    "h2": r"hidrogeno",
    "co": r"monoxido",
    "ch4": r"\bmetano",
    "c2h4": r"etileno",
    "c2h6": r"\betano",
    "c2h2": r"acetileno",
}

# Color de cada nivel del libro (pptx_kit.TONES, colores de estado de la app):
# primer nivel verde, último rojo, intermedios naranja (decisión del usuario).
MARK_FIRST = "verde"
MARK_MIDDLE = "naranja"
MARK_WORST = "rojo"


def _plain(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", text.lower())
    return "".join(c for c in decomposed if unicodedata.category(c) != "Mn")


def criterion_for(key: str, criteria: list[dict[str, Any]]) -> dict[str, Any] | None:
    pattern = _CRITERIA_MATCH.get(key)
    if not pattern:
        return None
    for item in criteria:
        if re.search(pattern, _plain(str(item.get("parametro", "")))):
            return item
    return None


# --- Rangos del libro ----------------------------------------------------------------


@dataclass(frozen=True)
class Range:
    low: float | None
    low_closed: bool
    high: float | None
    high_closed: bool

    def contains(self, value: float) -> bool:
        if self.low is not None and (
            value < self.low or (value == self.low and not self.low_closed)
        ):
            return False
        return not (
            self.high is not None
            and (value > self.high or (value == self.high and not self.high_closed))
        )


def _number(text: str) -> float | None:
    try:
        return float(text.strip().replace(",", "."))
    except ValueError:
        return None


def parse_range(text: str | None) -> Range | None:
    """Rango tal como lo escribe el libro: «>=30», «[ 25 , 30 )», «101 - 700», «<0,84».

    La coma y el punto son separador decimal (el libro mezcla «0.05» y «0,10»); los
    extremos de un intervalo se separan con « , » (con espacios). Un texto que no se
    entiende devuelve None y el informe lo dice en vez de suponer.
    """

    if not text:
        return None
    raw = text.strip()
    interval = re.fullmatch(r"([\[(])\s*(.+?)\s+,\s+(.+?)\s*([\])])", raw)
    if interval:
        low, high = _number(interval.group(2)), _number(interval.group(3))
        if low is None or high is None:
            return None
        return Range(low, interval.group(1) == "[", high, interval.group(4) == "]")
    op = re.fullmatch(r"(>=|<=|<|>)\s*(.+)", raw)
    if op:
        value = _number(op.group(2))
        if value is None:
            return None
        sign = op.group(1)
        if sign.startswith(">"):
            return Range(value, sign == ">=", None, False)
        return Range(None, False, value, sign == "<=")
    span = re.fullmatch(r"(.+?)\s+-\s+(.+)", raw)
    if span:
        low, high = _number(span.group(1)), _number(span.group(2))
        if low is None or high is None:
            return None
        return Range(low, True, high, True)
    return None


_OPS = {">=": "≥", "<=": "≤", "<": "<", ">": ">"}

# El libro abrevia dos niveles de los gases; se escriben completos a pedido del usuario
# (2026-12-22). Los datos conservan el texto del libro. Igual que bookLevel.ts.
_LEVEL_NAMES = {
    "alta desc.": "Alta descomposición",
    "desc. excesiva": "Descomposición excesiva",
}


def level_name(name: str) -> str:
    return _LEVEL_NAMES.get(_plain(name).strip(), name)


def readable_range(text: str) -> str:
    """Lectura sencilla, sin cambiar las cifras: «>=30» → «≥ 30», «[ 25 , 30 )» → «≥ 25 y < 30»."""

    raw = re.sub(r"(\d)\.(\d)", r"\1,\2", text.strip())
    interval = re.fullmatch(r"([\[(])\s*(.+?)\s+,\s+(.+?)\s*([\])])", raw)
    if interval:
        open_, low, high, close = interval.groups()
        return f"{'≥' if open_ == '[' else '>'} {low} y {'≤' if close == ']' else '<'} {high}"
    op = re.fullmatch(r"(>=|<=|<|>)\s*(.+)", raw)
    if op:
        return f"{_OPS[op.group(1)]} {op.group(2)}"
    span = re.fullmatch(r"(.+?)\s*-\s*(.+)", raw)
    if span:
        return f"{span.group(1)}–{span.group(2)}"
    return raw


@dataclass(frozen=True)
class BookLevel:
    """Nivel del libro en que cae un valor, o por qué no se puede decir."""

    text: str
    mark: str | None = None
    # Índice del nivel (0 = el primero, «Aceptable» o «Satisfactorio»); None si no aplica.
    index: int | None = None


def book_level(criterion: dict[str, Any] | None, value: float) -> BookLevel:
    if criterion is None:
        return BookLevel("Sin criterio en el libro")
    levels = [n for n in criterion.get("niveles", []) if n.get("rango")]
    if not levels:
        return BookLevel("El libro no declara rango")
    every = criterion.get("niveles", [])
    hits: list[tuple[int, dict[str, Any]]] = []
    for level in levels:
        parsed = parse_range(level["rango"])
        if parsed is None:
            return BookLevel(f"No se entiende el rango del libro «{level['rango']}»")
        if parsed.contains(value):
            hits.append((every.index(level), level))
    if not hits:
        return BookLevel("No cae en ningún rango del libro")
    if len(hits) > 1:
        names = " y ".join(level_name(level["nombre"]) for _, level in hits)
        return BookLevel(f"Cae en dos rangos del libro ({names})")
    index, level = hits[0]
    worst = max(every.index(lv) for lv in levels)
    mark = MARK_FIRST if index == 0 else (MARK_WORST if index == worst else MARK_MIDDLE)
    return BookLevel(
        f"{level_name(level['nombre'])} ({readable_range(level['rango'])})", mark, index
    )


def criterion_text(criterion: dict[str, Any] | None) -> str:
    if criterion is None:
        return "El libro no trae criterio para esta variable."
    parts = [
        f"{level_name(level['nombre'])} {readable_range(level['rango'])}"
        for level in criterion.get("niveles", [])
        if level.get("rango")
    ]
    return "Criterio del libro: " + (" · ".join(parts) if parts else "sin rangos declarados.")


# --- Datos del informe -----------------------------------------------------------------


@dataclass
class Variable:
    key: str
    label: str
    unit: str | None
    group: str
    # (fecha aaaa-mm-dd, orden del día, valor) del periodo, en orden.
    points: list[tuple[str, int, float]]
    criterion: dict[str, Any] | None = None

    @property
    def digits(self) -> int:
        return DIGITS.get(self.key, GROUP_DIGITS.get(self.group, 2))

    @property
    def color(self) -> RGBColor:
        return RGBColor.from_string(_TONES[PARAM_TONES.get(self.key, "azul")])

    def fmt(self, value: float, unit: bool = True) -> str:
        text = fmt_number(value, self.digits)
        # «a 15 °C» (gravedad específica) es una condición, no una unidad.
        return f"{text} {self.unit}" if unit and self.unit and self.unit[0] != "a" else text

    @property
    def title(self) -> str:
        return f"{self.label} ({self.unit})" if self.unit else self.label


@dataclass
class TransformerReport:
    name: str
    unit_name: str
    period: str
    scope: str
    full: bool
    nameplate: list[dict[str, Any]]
    variables: list[Variable]
    sample_count: int = 0
    sources: list[str] = field(default_factory=list)


MONTHS = ("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")


def _change(previous: float | None, last: float) -> str:
    if previous is None:
        return "—"
    if math.isclose(previous, last, rel_tol=1e-9, abs_tol=1e-12):
        return "Igual"
    word = "Sube" if last > previous else "Baja"
    if previous == 0:
        return word
    pct = abs((last - previous) / previous * 100)
    return f"{word} {fmt_number(pct, 0 if pct >= 10 else 1)} %"


def _month(date: str) -> str:
    return MONTHS[int(date[5:7]) - 1]


def _date(date: str, sequence: int = 0) -> Runs:
    """«01 ago 2025» con el año en negrita (pedido del usuario: el año es lo que más importa)."""

    if len(date) < 10 or date[4] != "-":
        return Runs((date or "—", False))
    repeat = f" ({sequence + 1}.ª)" if sequence else ""
    return Runs((f"{date[8:10]} {_month(date)} ", False), (date[:4], True), (repeat, False))


def _when(point: tuple[str, int, float]) -> Runs:
    return _date(point[0], point[1])


def _plain_when(point: tuple[str, int, float]) -> str:
    return str(_when(point))


def _times_out(var: Variable) -> int:
    """Muestras del periodo fuera del primer nivel del libro."""

    return sum(
        1 for point in var.points if book_level(var.criterion, point[2]).index not in (None, 0)
    )


# --- Hojas -------------------------------------------------------------------------------


# Aire de cada fila de las tablas (pulgadas), para leerlas con comodidad.
_ROW_AIR = 0.14


def _nameplate(deck: Slides, data: TransformerReport) -> None:
    plate = [
        (str(item.get("etiqueta", "")), str(item.get("valor", "")))
        for item in data.nameplate
        if item.get("valor") not in (None, "")
    ]
    if not plate:
        return
    top = deck.sheet("Placa de datos", f"{data.name} · {data.unit_name}")
    width = 7.5
    deck.table_at(
        (W - width) / 2,
        top + 0.2,
        width,
        6.7 - top,
        ["Dato", "Valor"],
        plate,
        [3.0, 4.5],
        size=14,
        title="Transcrita de la hoja «Inicio» del libro",
        padding=_ROW_AIR,
        center={1},
        rules=True,
        strong={0},
    )


# Grupos en el orden del informe: cada uno con sus gráficas y luego su tabla de resumen.
_TABLE_PAGES = (
    ("Análisis del aceite", ("fisicoquimico",)),
    ("Gases disueltos", ("gases",)),
    ("Relaciones de Rogers", ("rogers",)),
    ("Relaciones de Dornenburg", ("dornenburg",)),
    ("Análisis de furanos", ("furanos",)),
)


def _group_rows(
    variables: list[Variable], with_level: bool
) -> tuple[list[list[Any]], dict[int, str]]:
    rows: list[list[Any]] = []
    marks: dict[int, str] = {}
    for var in variables:
        last = var.points[-1]
        previous = var.points[-2] if len(var.points) > 1 else None
        row: list[Any] = [
            var.title,
            Runs((var.fmt(last[2], unit=False), True)),
            _when(last),
            var.fmt(previous[2], unit=False) if previous else "—",
            _when(previous) if previous else "—",
            _change(previous[2] if previous else None, last[2]),
        ]
        if with_level:
            level = book_level(var.criterion, last[2])
            if level.mark:
                marks[len(rows)] = level.mark
            row.append(level.text)
        rows.append(row)
    return rows, marks


def _group_tables(
    deck: Slides,
    data: TransformerReport,
    pages: tuple[tuple[str, tuple[str, ...]], ...] = _TABLE_PAGES,
) -> None:
    """Tablas por grupo: último valor, anterior, cambio y nivel del libro."""

    by_group: dict[str, list[Variable]] = {}
    for var in data.variables:
        by_group.setdefault(var.group, []).append(var)
    for page_title, groups in pages:
        present = [g for g in groups if any(var.points for var in by_group.get(g, []))]
        if not present:
            continue
        top = deck.sheet(
            GROUP_TITLES[present[0]] if len(present) == 1 else page_title,
            f"{data.name} · {data.period}",
        )
        tables = []
        for group in present:
            shown = [var for var in by_group[group] if var.points]
            with_level = any(var.criterion is not None for var in shown)
            rows, marks = _group_rows(shown, with_level)
            headers = [
                "Variable",
                "Último valor",
                "Fecha",
                "Valor anterior",
                "Fecha",
                "Cambio",
            ]
            widths = [3.0, 1.3, 1.5, 1.3, 1.5, 1.2]
            if with_level:
                headers.append("Nivel según el libro")
                widths.append(2.9)
            title = GROUP_TITLES[group] if len(present) > 1 else None
            tables.append((group, with_level, rows, marks, headers, widths, title))
        # Alto de cada tabla según sus filas; la misma letra en todas: la de la que menos cabe.
        free = 6.25 - top - 0.1 - 0.3 * (len(tables) - 1)
        weight = sum(len(t[2]) + 2 for t in tables)
        spaces = [free * (len(t[2]) + 2) / weight for t in tables]
        font = min(
            deck.table_font(W - 2 * MARGIN, space, t[4], t[2], t[5], 13, t[6], _ROW_AIR)
            for t, space in zip(tables, spaces, strict=True)
        )
        y = top + 0.1
        notes: list[tuple[str, bool]] = []
        for (group, _with_level, rows, marks, headers, widths, title), space in zip(
            tables, spaces, strict=True
        ):

            def fills(
                row: int, column: int, _text: str, marks: dict[int, str] = marks
            ) -> str | None:
                return marks.get(row) if column == 6 else None

            used = deck.table_at(
                MARGIN,
                y,
                W - 2 * MARGIN,
                space,
                headers,
                rows,
                widths,
                fills=fills,
                size=font,
                title=title,
                padding=_ROW_AIR,
                center={1, 2, 3, 4, 5},
                highlight={1, 2},
                rules=True,
                strong={0},
            )
            y += used + 0.3
            empty = [var.label for var in by_group[group] if not var.points]
            if empty:
                notes.append((f"Sin datos en el periodo: {', '.join(empty)}.", False))
        # Al pie de la hoja: PowerPoint puede agrandar una fila y la nota no la tapa.
        deck.text_at(MARGIN, 6.35, W - 2 * MARGIN, 0.6, notes, 11, 8.5)


def _classified(
    by_group: dict[str, list[list[Any]]], marks: dict[str, list[str]], width: int
) -> tuple[list[list[Any]], set[int], dict[int, str]]:
    """Filas con una fila de título por grupo («Análisis del aceite», «Gases disueltos»)."""

    rows: list[list[Any]] = []
    group_rows: set[int] = set()
    fills: dict[int, str] = {}
    for group, items in by_group.items():
        group_rows.add(len(rows))
        rows.append([GROUP_TITLES.get(group, group)] + [""] * (width - 1))
        for item, mark in zip(items, marks[group], strict=True):
            fills[len(rows)] = mark
            rows.append(item)
    return rows, group_rows, fills


def _summary(deck: Slides, data: TransformerReport) -> None:
    """Resumen final: qué está en el primer nivel del libro y qué no, por grupo (pedido del
    usuario: «clasificadas en análisis de aceite y gases»)."""

    outside: dict[str, list[list[Any]]] = {}
    outside_marks: dict[str, list[str]] = {}
    inside: dict[str, list[list[Any]]] = {}
    inside_marks: dict[str, list[str]] = {}
    without: dict[str, list[str]] = {}
    for var in data.variables:
        if not var.points:
            continue
        last = var.points[-1]
        level = book_level(var.criterion, last[2])
        value = Runs((var.fmt(last[2], unit=False), True))
        if level.index == 0:
            inside.setdefault(var.group, []).append([var.title, value, _when(last), level.text])
            inside_marks.setdefault(var.group, []).append(MARK_FIRST)
        elif level.index is not None:
            outside.setdefault(var.group, []).append(
                [
                    var.title,
                    value,
                    _when(last),
                    level.text,
                    f"{_times_out(var)} de {len(var.points)}",
                ]
            )
            outside_marks.setdefault(var.group, []).append(level.mark or "")
        else:
            # Rogers y Dornenburg repiten nombres (CH₄/H₂): se nombra la relación.
            name = GROUP_TITLES[var.group] if var.group in ("rogers", "dornenburg") else var.label
            names = without.setdefault(level.text, [])
            if name not in names:
                names.append(name)
    if not inside and not outside:
        return
    top = deck.sheet("Resumen según el criterio del libro", f"{data.name} · {data.period}")
    gap = 0.35
    left_w = 5.4
    right_w = W - 2 * MARGIN - left_w - gap
    unresolved = [
        f"{reason}: {', '.join(names)}"
        for reason, names in without.items()
        if reason.startswith(("No cae", "Cae en dos", "No se entiende"))
    ]
    height = (6.25 if unresolved else 6.7) - top
    out_rows, out_groups, out_fills = _classified(outside, outside_marks, 5)
    in_rows, in_groups, in_fills = _classified(inside, inside_marks, 4)
    if not out_rows:
        out_rows = [["Ninguna variable.", "", "", "", ""]]
    out_headers = ["Variable", "Último valor", "Fecha", "Nivel según el libro", "Veces fuera"]
    out_widths = [2.0, 0.9, 1.2, 1.6, 0.85]
    in_headers = ["Variable", "Último valor", "Fecha", "Nivel según el libro"]
    in_widths = [2.6, 0.95, 1.2, 2.0]
    out_title = "Fuera del primer nivel del libro"
    in_title = "En el primer nivel del libro"
    # La misma letra en las dos tablas: la de la que menos cabe.
    font = min(
        deck.table_font(
            left_w, height, out_headers, out_rows, out_widths, 13, out_title, _ROW_AIR, out_groups
        ),
        deck.table_font(
            right_w,
            height,
            in_headers,
            in_rows or [["", "", "", ""]],
            in_widths,
            13,
            in_title,
            _ROW_AIR,
            in_groups,
        ),
    )
    deck.table_at(
        MARGIN,
        top + 0.1,
        left_w,
        height,
        out_headers,
        out_rows,
        out_widths,
        fills=lambda row, column, _t: out_fills.get(row) if column == 3 else None,
        size=font,
        group_rows=out_groups,
        title=out_title,
        padding=_ROW_AIR,
        center={1, 2, 4},
        highlight={1, 2},
        rules=True,
        strong={0},
    )
    if in_rows:
        deck.table_at(
            MARGIN + left_w + gap,
            top + 0.1,
            right_w,
            height,
            in_headers,
            in_rows,
            in_widths,
            fills=lambda row, column, _t: in_fills.get(row) if column == 3 else None,
            size=font,
            group_rows=in_groups,
            title=in_title,
            padding=_ROW_AIR,
            center={1, 2},
            highlight={1, 2},
            rules=True,
            strong={0},
        )
    # Resumen limpio (pedido del usuario): sin notas. Solo se avisa si un valor cae en un
    # hueco o en dos rangos del libro, porque no queda en ninguna de las dos tablas.
    if unresolved:
        deck.text_at(MARGIN, 6.35, W - 2 * MARGIN, 0.6, [(" · ".join(unresolved), False)], 12, 9)


def _trends(deck: Slides, data: TransformerReport, groups: tuple[str, ...]) -> None:
    """Gráficas de los grupos dados, dos por hoja, cada una con su recuadro de comentarios."""

    by_group: dict[str, list[Variable]] = {}
    for var in data.variables:
        if var.points and var.group in groups:
            by_group.setdefault(var.group, []).append(var)
    for group, variables in by_group.items():
        pages = [variables[i : i + 2] for i in range(0, len(variables), 2)]
        title = f"{GROUP_TITLES.get(group, group)} · tendencias"
        for page_number, chunk in enumerate(pages, start=1):
            suffix = f" ({page_number} de {len(pages)})" if len(pages) > 1 else ""
            top = deck.sheet(f"{title}{suffix}", f"{data.name} · {data.period}")
            row_h = (6.95 - top) / 2
            box_w = 3.7
            chart_w = W - 2 * MARGIN - box_w - 0.3
            for index, var in enumerate(chunk):
                row_top = top + index * row_h
                _trend_cell(deck, var, MARGIN, row_top, chart_w, row_h - 0.1)
                deck.comment_box(W - MARGIN - box_w, row_top + 0.05, box_w, row_h - 0.2)


def _trend_cell(
    deck: Slides, var: Variable, left: float, top: float, width: float, height: float
) -> None:
    values = [p[2] for p in var.points]
    low, high = values.index(min(values)), values.index(max(values))
    mask = [i in (low, high, len(values) - 1) for i in range(len(values))]
    number_format = "0" if var.digits == 0 else "0." + "0" * var.digits
    step, axis_digits = _nice_step(min(values), max(values))
    caption_h = 0.48
    deck.chart_at(
        ChartSpec(
            title=var.title,
            kind="line",
            # Mes en letras y año: «ago 2025».
            categories=[f"{_month(p[0])} {p[0][:4]}" for p in var.points],
            series=[(var.label, values, var.color, None)],
            y_title=var.unit or "",
            number_format=number_format,
            legend=False,
            title_size=11,
            label_masks=[mask],
            tick_skip=math.ceil(len(values) / 10),
            y_major=step,
            axis_format="0" if axis_digits == 0 else "0." + "0" * axis_digits,
        ),
        left,
        top,
        width,
        height - caption_h,
    )
    last = var.points[-1]
    level = book_level(var.criterion, last[2])
    lines = [
        (
            f"Último: {var.fmt(last[2])} ({_plain_when(last)}) · "
            + (f"{level.text} según el libro" if level.index is not None else level.text),
            False,
        ),
    ]
    if var.criterion is not None:
        lines.append((criterion_text(var.criterion), False))
    deck.text_at(
        left + 0.1, top + height - caption_h, width - 0.2, caption_h - 0.02, lines, 10, 7.5
    )


def _nice_step(low: float, high: float) -> tuple[float | None, int]:
    """Paso «redondo» del eje para unas cuatro divisiones, y sus decimales."""

    span = high - low if high > low else abs(high) or 1.0
    raw = span / 4
    power = 10 ** math.floor(math.log10(raw))
    for factor in (1, 2, 2.5, 5, 10):
        if factor * power >= raw:
            step = factor * power
            break
    digits = max(0, -math.floor(math.log10(step)) + (1 if factor == 2.5 else 0))
    return step, digits


def build(data: TransformerReport) -> bytes:
    deck = Slides(f"Informe del aceite · {data.name}")
    details = [
        data.period,
        data.scope,
        f"{data.sample_count} {'muestra' if data.sample_count == 1 else 'muestras'} en el periodo",
    ]
    details += data.sources
    deck.cover_wide(
        [
            "Informe del aceite" if data.full else "Informe del aceite (variables elegidas)",
            data.name,
            data.unit_name,
        ],
        details,
    )
    # Orden pedido por el usuario: por grupo, primero las gráficas con espacio para
    # comentarios y luego su tabla de resumen (aceite, después gases, después las
    # relaciones). Al final, lo que está o no en el primer nivel del libro.
    if data.full:
        _nameplate(deck, data)
    for page in _TABLE_PAGES:
        _trends(deck, data, page[1])
        _group_tables(deck, data, (page,))
    _summary(deck, data)
    deck.closing()
    return deck.save()


__all__ = [
    "BookLevel",
    "TransformerReport",
    "Variable",
    "book_level",
    "build",
    "criterion_for",
    "level_name",
    "parse_range",
    "readable_range",
]
