"""FR-14: lectura del informe consolidado de pruebas eléctricas (plantilla GEW).

El informe llega como un único PDF por unidad (U1 con 23 motores, U2 con 17).
Cada motor ocupa un bloque de páginas generado desde la misma plantilla de
Excel, así que el texto conserva posiciones estables. Este módulo:

1. clasifica cada página (resumen 8.x, anexo 1 OFF-LINE, anexo 2 ON-LINE);
2. agrupa las páginas por motor;
3. extrae los datos de cada bloque por posición (etiqueta → valor a la derecha,
   tablas por columnas y series de gráficas por la etiqueta de cada punto);
4. extrae las imágenes de los espectros del analizador (MCEGold), que en el PDF
   son mapas de bits y no datos.

No usa IA: es determinista, gratuito y verificable con los dos informes reales.
El texto blanco (celdas ocultas de Excel) se descarta, porque el PDF lo trae
aunque no se vea. Los errores de origen se corrigen después en la aplicación
(modo edición con candado), sin tocar este extractor.
"""

from __future__ import annotations

import re
import statistics
import unicodedata
from contextvars import ContextVar
from dataclasses import dataclass, field
from typing import Any

import pymupdf

CONDITIONS = ("NORMAL", "OBSERVACION", "PRECAUCION", "SEVERO", "NO TEST", "NO APLICA", "N/A")
SUMMARY_KEYS = (
    "fp_tan_delta",
    "step_voltage",
    "indice_polarizacion",
    "resistencia_devanados",
    "inductancias",
    "circuito_potencia",
    "calidad_potencia",
    "estator",
    "rotor",
    "air_gap",
)
VENDORS = ("GSS COL", "GSS", "EMT", "GEW", "APPLUS")
WHITE = 0xFFFFFF


# --------------------------------------------------------------------- utilidades


def fold(text: str) -> str:
    """Mayúsculas sin tildes ni espacios repetidos, para comparar etiquetas."""

    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", text).strip().upper()


_NUM_RE = re.compile(r"^[-−]?(\d{1,3}(\.\d{3})+(,\d+)?|\d+([.,]\d+)?|,\d+)$")
_DOT_NUM_RE = re.compile(r"^-?(\d{1,3}([.,]\d{3})+(\.\d+)?|\d+([.,]\d+)?|\.\d+)$")

# Separador decimal del informe que se está leyendo. Los informes de GEW de 2026
# usan coma («2,68», «87.224,40»); el de 2025 usa punto («0.92», «116.303.10»,
# «0.057»). `parse_report` lo detecta antes de leer y lo fija aquí.
DECIMAL: ContextVar[str] = ContextVar("decimal_separator", default=",")


def detect_decimal(texts: list[str]) -> str:
    """«,» o «.» según cuál aparece más como separador decimal en el informe."""

    comma = sum(1 for t in texts if re.fullmatch(r"-?\d+,\d{1,2}", t))
    dot = sum(1 for t in texts if re.fullmatch(r"-?\d+\.\d{1,2}", t))
    return "." if dot > comma else ","


def parse_number(text: str | None) -> float | None:
    """Convierte un número del informe a float según su separador decimal."""

    if text is None:
        return None
    raw = text.strip().replace("−", "-").replace(" ", "")
    raw = re.sub(r"(nF|nf|pF|MΩ|%)$", "", raw).strip()
    if DECIMAL.get() == ".":
        if not _DOT_NUM_RE.match(raw):
            return None
        if raw.count(".") > 1:
            # «116.303.10»: puntos de miles y punto decimal al final.
            head, _, tail = raw.rpartition(".")
            raw = f"{head.replace('.', '')}.{tail}"
        elif "," in raw and re.match(r"^-?\d{1,3}(,\d{3})+(\.\d+)?$", raw):
            raw = raw.replace(",", "")
        else:
            raw = raw.replace(",", ".")
        if raw.startswith("."):
            raw = "0" + raw
        try:
            return float(raw)
        except ValueError:
            return None
    if not _NUM_RE.match(raw):
        return None
    if "," in raw:
        raw = raw.replace(".", "").replace(",", ".")
    elif re.match(r"^-?\d{1,3}(\.\d{3})+$", raw):
        raw = raw.replace(".", "")
    if raw.startswith("."):
        raw = "0" + raw
    try:
        return float(raw)
    except ValueError:
        return None


def is_number(text: str) -> bool:
    return parse_number(text) is not None


_DATE_RE = re.compile(r"(\d{1,2})/(\d{1,2})/(\d{2,4})")
# Rótulo de fecha de una gráfica, aunque venga mal digitado («20/068/2025»): se
# transcribe tal cual y su fecha queda vacía.
_LABEL_DATE_RE = re.compile(r"\d{1,2}/\d{1,3}/\d{2,4}")


def parse_date(text: str | None) -> str | None:
    """dd/mm/aaaa → aaaa-mm-dd. Devuelve None si no hay fecha completa."""

    if not text:
        return None
    match = _DATE_RE.search(text)
    if not match:
        return None
    day, month, year = (int(g) for g in match.groups())
    if year < 100:
        year += 2000
    if not (1 <= month <= 12 and 1 <= day <= 31):
        return None
    return f"{year:04d}-{month:02d}-{day:02d}"


@dataclass
class Span:
    x0: float
    y0: float
    x1: float
    y1: float
    text: str
    color: int
    vertical: bool = False

    @property
    def cx(self) -> float:
        return (self.x0 + self.x1) / 2

    @property
    def cy(self) -> float:
        return (self.y0 + self.y1) / 2

    @property
    def key(self) -> str:
        return fold(self.text)


def page_spans(page: pymupdf.Page) -> list[Span]:
    spans: list[Span] = []
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            vertical = abs(line.get("dir", (1, 0))[0]) < 0.5
            for s in line["spans"]:
                text = s["text"].strip()
                if not text or s["color"] == WHITE:
                    continue
                x0, y0, x1, y1 = s["bbox"]
                spans.append(Span(x0, y0, x1, y1, text, s["color"], vertical))
    spans.sort(key=lambda sp: (round(sp.y0, 1), sp.x0))
    # Algunas páginas dibujan cada texto dos veces en el mismo sitio (sombra de
    # Excel). Los duplicados descuadraban los grupos «Pico 1…4» de excentricidad.
    unique: list[Span] = []
    seen: set[tuple[str, int, int]] = set()
    for sp in spans:
        mark = (sp.text, round(sp.x0 * 2), round(sp.y0 * 2))
        if mark in seen:
            continue
        seen.add(mark)
        unique.append(sp)
    return unique


@dataclass
class Box:
    x0: float = 0
    y0: float = 0
    x1: float = 10_000
    y1: float = 10_000

    def has(self, sp: Span) -> bool:
        return self.x0 <= sp.cx <= self.x1 and self.y0 <= sp.cy <= self.y1


class Page:
    def __init__(self, number: int, page: pymupdf.Page):
        self.number = number
        self.page = page
        self.spans = page_spans(page)

    def find(self, pattern: str, box: Box | None = None, after_y: float = -1) -> Span | None:
        rx = re.compile(pattern)
        for sp in self.spans:
            if sp.cy <= after_y:
                continue
            if box and not box.has(sp):
                continue
            if rx.search(sp.key):
                return sp
        return None

    def find_all(self, pattern: str, box: Box | None = None) -> list[Span]:
        rx = re.compile(pattern)
        return [sp for sp in self.spans if rx.search(sp.key) and (box is None or box.has(sp))]

    def in_box(self, box: Box) -> list[Span]:
        return [sp for sp in self.spans if box.has(sp)]

    def right_of(
        self,
        label: Span | None,
        *,
        max_dx: float = 140,
        dy: float = 4.5,
        numeric: bool = False,
        x_min: float | None = None,
        x_max: float | None = None,
    ) -> Span | None:
        if label is None:
            return None
        best: Span | None = None
        for sp in self.spans:
            if sp is label or abs(sp.cy - label.cy) > dy:
                continue
            start = x_min if x_min is not None else label.x1 - 1
            if sp.x0 < start or sp.x0 > (x_max if x_max is not None else label.x1 + max_dx):
                continue
            if numeric and not is_number(sp.text):
                continue
            if best is None or sp.x0 < best.x0:
                best = sp
        return best

    def value(self, pattern: str, **kwargs: Any) -> str | None:
        sp = self.right_of(self.find(pattern), **kwargs)
        return sp.text if sp else None

    def condition_after(self, label: Span | None) -> str | None:
        """Condición escrita en la misma fila de un encabezado de anexo."""

        if label is None:
            return None
        for sp in self.spans:
            if abs(sp.cy - label.cy) <= 5 and sp.x0 > label.x1 and sp.key in CONDITIONS:
                return normalize_condition(sp.key)
        return None

    def text_block(self, box: Box) -> list[str]:
        """Párrafos de texto dentro de un recuadro (une líneas contiguas)."""

        lines = sorted(
            (sp for sp in self.in_box(box) if not sp.vertical), key=lambda s: (s.y0, s.x0)
        )
        paragraphs: list[str] = []
        last_y = None
        for sp in lines:
            if len(sp.text) < 3 and not paragraphs:
                continue
            if last_y is not None and sp.y0 - last_y < 13 and paragraphs:
                paragraphs[-1] = f"{paragraphs[-1]} {sp.text}".strip()
            else:
                paragraphs.append(sp.text)
            last_y = sp.y0
        return [re.sub(r"\s+", " ", p).strip() for p in paragraphs if len(p.strip()) > 2]


def normalize_condition(text: str | None) -> str | None:
    if not text:
        return None
    key = fold(text)
    if key in ("N/A", "NO APLICA"):
        return "NO APLICA"
    if key.startswith("NO TEST"):
        return "NO TEST"
    for cond in ("NORMAL", "OBSERVACION", "PRECAUCION", "SEVERO"):
        if key.startswith(cond):
            return cond
    return None


# -------------------------------------------------------------- nombres de motor


_FAMILIES = (
    ("PULVERIZADOR", "pulverizador"),
    ("AIRE PRIMARIO", "aire_primario"),
    ("SELLO", "aire_sello"),
    ("TIRO FORZADO", "tiro_forzado"),
    ("TIRO INDUCIDO", "tiro_inducido"),
    ("ALIMENTACION", "alimentacion"),
    ("CONDENSADO", "condensado"),
    ("CIRCULACION", "circulacion"),
)


def motor_key(name: str) -> str | None:
    """Clave estable para casar el nombre del informe con el inventario.

    `MOTOR BOMBA AGUA DE ALIMENTACION A - U1` y `Motor bomba de agua de
    alimentación A – U1` producen la misma clave `alimentacion:A:U1`.
    """

    key = fold(name).replace("–", "-").replace("—", "-")
    family = next((code for word, code in _FAMILIES if word in key), None)
    match = re.search(r"\b([A-E])\s*-\s*(U[12])\b", key)
    if not family or not match:
        return None
    return f"{family}:{match.group(1)}:{match.group(2)}"


# ------------------------------------------------------------ series de gráficas

_CAT_RE = re.compile(r"(\d{1,2}/\d{1,2}/\d{2,4}|(19|20)\d{2}|ANO|FEB|DIC|NOV|SIN DATO|^FECHA \d+$)")


def _vendor_of(text: str) -> str | None:
    key = fold(text)
    for vendor in VENDORS:
        if re.search(rf"\b{vendor}\b", key):
            return vendor
    return None


def _label_date(text: str) -> str:
    """Texto de fecha limpio para mostrar en el eje (sin empresa)."""

    clean = re.sub(r"\b(GSS COL|GSS|EMT|GEW|APPLUS)\b", "", text, flags=re.I)
    clean = re.sub(r"Δ\(dB\)|Desibelios \(dB\)|[-–]\s*$", "", clean).strip(" -–.")
    return re.sub(r"\s+", " ", clean)


@dataclass
class Category:
    x: float
    y: float
    label: str
    vendor: str | None = None
    values: list[tuple[float, float]] = field(default_factory=list)  # (x, valor)


_ONE_CAT_RE = re.compile(
    r"(XX|\d{1,2})/\d{1,2}/\d{2,4}"
    r"|\.?(?:A[NÑ]O\s+)?(?:FEB|DIC|NOV)\.?\s*(?:A[NÑ]O\s+)?(?:19|20)\d{2}\.?"
    r"|A[NÑ]O\s+(?:19|20)\d{2}|(?:19|20)\d{2}\.|SIN DATO|FECHA \d+",
    re.I,
)


def _split_fused(sp: Span) -> list[Span]:
    """Divide un span con varias fechas pegadas («AÑO FEB 2020AÑO DIC 2020»)."""

    if sp.vertical:
        return [sp]
    matches = list(_ONE_CAT_RE.finditer(sp.text))
    if len(matches) < 2:
        return [sp]
    width = (sp.x1 - sp.x0) / max(len(sp.text), 1)
    parts = []
    for m in matches:
        x0 = sp.x0 + m.start() * width
        x1 = sp.x0 + m.end() * width
        parts.append(Span(x0, sp.y0, x1, sp.y1, m.group(0).strip(), sp.color, sp.vertical))
    return parts


def _categories(pg: Page, box: Box, *, pattern: re.Pattern[str] = _CAT_RE) -> list[Category]:
    spans = [
        part
        for sp in pg.in_box(box)
        if pattern.search(sp.key) and not is_number(sp.text)
        for part in _split_fused(sp)
    ]
    if not spans:
        return []
    # Fila (o columna, si el texto está girado) con más etiquetas de fecha.
    groups: list[list[Span]] = []
    for sp in sorted(spans, key=lambda s: s.cy):
        for group in groups:
            if abs(group[0].cy - sp.cy) <= (14 if sp.vertical else 4):
                group.append(sp)
                break
        else:
            groups.append([sp])
    row = max(groups, key=len)
    if len(row) < 1:
        return []
    row_y = statistics.mean(sp.cy for sp in row)
    cats: list[Category] = []
    for sp in sorted(row, key=lambda s: s.cx):
        if any(abs(c.x - sp.cx) < 4 for c in cats):
            target = next(c for c in cats if abs(c.x - sp.cx) < 4)
            target.label = f"{target.label} {sp.text}"
            continue
        cats.append(Category(sp.cx, row_y, sp.text))
    # Complementos debajo/encima: «AÑO FEB» + «2020», y la empresa (GSS/EMT/GEW).
    for sp in pg.in_box(box):
        if sp in row:
            continue
        # Un año suelto debajo de la etiqueta («AÑO FEB» / «2020») es parte de ella,
        # aunque sea numérico; los demás números son valores de la gráfica.
        year_below = bool(re.fullmatch(r"(19|20)\d{2}\.?", sp.text.strip())) and sp.cy > row_y
        if is_number(sp.text) and not year_below:
            continue
        if abs(sp.cy - row_y) > 16:
            continue
        nearest = min(cats, key=lambda c: abs(c.x - sp.cx))
        if abs(nearest.x - sp.cx) > 9:
            continue
        vendor = _vendor_of(sp.text)
        if vendor and not nearest.vendor:
            nearest.vendor = vendor
        elif re.fullmatch(r"(19|20)\d{2}\.?", sp.text.strip()) and not re.search(
            r"(19|20)\d{2}", nearest.label
        ):
            nearest.label = f"{nearest.label} {sp.text}"
    for cat in cats:
        cat.vendor = cat.vendor or _vendor_of(cat.label)
    return cats


def _axis_ticks(pg: Page, box: Box) -> set[int]:
    """Marcas del eje Y: números alineados a la derecha en una misma columna.

    Se excluyen de los valores de la gráfica. Sin esto, una gráfica con un solo
    punto (las demás casillas «Fecha 2…8» vacías) tomaba 4000 / 3000 / 2000 del
    eje como si fueran mediciones.
    """

    numbers = [sp for sp in pg.in_box(box) if not sp.vertical and is_number(sp.text)]
    ticks: set[int] = set()
    for sp in numbers:
        column = [o for o in numbers if abs(o.x1 - sp.x1) < 2.5]
        if len(column) < 3:
            continue
        ys = sorted(o.cy for o in column)
        gaps = [b - a for a, b in zip(ys, ys[1:], strict=False)]
        if gaps and max(gaps) - min(gaps) < 3 and min(gaps) > 5:
            ticks.update(id(o) for o in column)
    return ticks


def _assign_values(
    pg: Page, box: Box, cats: list[Category], *, exclude_y: float | None = None
) -> None:
    if not cats:
        return
    xs = [c.x for c in cats]
    spacing = (
        statistics.median([b - a for a, b in zip(xs, xs[1:], strict=False)]) if len(xs) > 1 else 40
    )
    lo, hi = xs[0] - spacing * 0.62, xs[-1] + spacing * 0.62
    ticks = _axis_ticks(pg, box)
    for sp in pg.in_box(box):
        value = parse_number(sp.text)
        if value is None or not (lo <= sp.cx <= hi) or id(sp) in ticks:
            continue
        if exclude_y is not None and sp.cy > exclude_y - 4:
            continue
        nearest = min(cats, key=lambda c: abs(c.x - sp.cx))
        nearest.values.append((sp.cx, value))


def _is_real_category(cat: Category) -> bool:
    """Casilla con rótulo. Las de relleno («Fecha 8») cuentan solo si traen valor:
    a veces el contratista deja ahí la medición actual sin escribir su fecha."""

    if not re.search(r"\d", cat.label):
        return False
    if not re.fullmatch(r"FECHA \d+", fold(cat.label)):
        return True
    # Excel pinta «0,00» en las casillas vacías: solo cuenta si hay un valor real.
    return any(value != 0 for _, value in cat.values)


def chart_series(pg: Page, box: Box) -> list[dict[str, Any]]:
    """Serie de un valor por fecha (barras o línea con etiqueta de dato)."""

    cats = _categories(pg, box)
    _assign_values(pg, box, cats, exclude_y=cats[0].y if cats else None)
    points = []
    for cat in cats:
        if not _is_real_category(cat) or not cat.values:
            continue
        # Si quedaron dos números (etiqueta y valor del eje) se conserva el más cercano.
        value = min(cat.values, key=lambda v: abs(v[0] - cat.x))[1]
        points.append(
            {
                "fecha": parse_date(cat.label),
                "etiqueta": _label_date(cat.label),
                "empresa": cat.vendor,
                "valor": value,
            }
        )
    return points


def _delta_number(text: str) -> float | None:
    """Los «∆ % 0.115» de las gráficas usan punto decimal, no de miles."""

    raw = text.strip().replace(",", ".")
    try:
        return float(raw)
    except ValueError:
        return None


def chart_grouped(pg: Page, box: Box, size: int) -> list[dict[str, Any]]:
    """Serie con `size` valores por fecha (fases L1-L2-L3 o picos 1-4)."""

    cats = _categories(pg, box)
    if not cats:
        return []
    xs = [c.x for c in cats]
    spacing = (
        statistics.median([b - a for a, b in zip(xs, xs[1:], strict=False)]) if len(xs) > 1 else 60
    )
    values: list[tuple[float, float]] = []
    ticks = _axis_ticks(pg, box)
    for sp in pg.in_box(box):
        value = parse_number(sp.text)
        if value is None or sp.cy > cats[0].y - 4 or id(sp) in ticks:
            continue
        if not (xs[0] - spacing * 0.6 <= sp.cx <= xs[-1] + spacing * 0.6):
            continue
        values.append((sp.cx, value))
    deltas = []
    for sp in pg.in_box(box):
        if sp.key.startswith("∆ %") or sp.key.startswith("Δ %"):
            deltas.append((sp.cx, _delta_number(sp.text.split("%")[-1])))
    groups: list[dict[str, Any]] = []
    for cat in cats:
        mine = sorted(
            (v for v in values if min(cats, key=lambda c: abs(c.x - v[0])) is cat),
            key=lambda v: v[0],
        )
        if not _is_real_category(cat) or not mine:
            continue
        delta = None
        if deltas:
            near = min(deltas, key=lambda d: abs(d[0] - cat.x))
            if abs(near[0] - cat.x) < spacing * 0.6:
                delta = near[1]
        groups.append(
            {
                "fecha": parse_date(cat.label),
                "etiqueta": _label_date(cat.label),
                "empresa": cat.vendor,
                "valores": [v for _, v in mine[:size]],
                "desbalance": delta,
            }
        )
    return groups


def chart_peaks(pg: Page, box: Box) -> list[dict[str, Any]]:
    """Histórico de excentricidad: 4 picos por fecha, con etiquetas «Pico n»."""

    picos = sorted(pg.find_all(r"^PICO [1-4]$", box), key=lambda s: s.cx)
    if not picos:
        return []
    dates = sorted(
        (
            sp
            for sp in pg.in_box(box)
            if _LABEL_DATE_RE.search(sp.text) or re.match(r"^FECHA \d", sp.key)
        ),
        key=lambda s: s.cx,
    )
    spacing = (
        statistics.median([b.cx - a.cx for a, b in zip(picos, picos[1:], strict=False)])
        if len(picos) > 1
        else 20
    )
    values = [
        (sp.cx, parse_number(sp.text))
        for sp in pg.in_box(box)
        if is_number(sp.text)
        and picos[0].cx - spacing * 0.6 <= sp.cx <= picos[-1].cx + spacing * 0.6
        and abs(sp.cy - picos[0].cy) > 4
    ]
    slot_values: dict[int, float] = {}
    for x, v in values:
        idx = min(range(len(picos)), key=lambda i: abs(picos[i].cx - x))
        if idx not in slot_values or abs(picos[idx].cx - x) < 3:
            slot_values.setdefault(idx, v)
    out = []
    for g in range(0, len(picos), 4):
        group = picos[g : g + 4]
        if len(group) < 4:
            break
        center = statistics.mean(p.cx for p in group)
        date_sp = min(dates, key=lambda d: abs(d.cx - center)) if dates else None
        label = date_sp.text if date_sp and abs(date_sp.cx - center) < 60 else ""
        peaks = [slot_values.get(g + i) for i in range(4)]
        if not re.search(r"\d", label) or all(p is None for p in peaks):
            continue
        out.append(
            {
                "fecha": parse_date(label),
                "etiqueta": _label_date(label),
                "empresa": _vendor_of(label),
                "valores": peaks,
            }
        )
    return out


def chart_fpp(pg: Page, box: Box) -> list[dict[str, Any]]:
    """Histórico de FPP Δ(dB): las fechas van en la cabecera «Δ(dB) fecha - empresa»."""

    heads = [
        sp
        for sp in pg.in_box(box)
        if _LABEL_DATE_RE.search(sp.text) or re.match(r"^FECHA \d", sp.key)
    ]
    heads.sort(key=lambda s: s.cx)
    if not heads:
        return []
    spacing = (
        statistics.median([b.cx - a.cx for a, b in zip(heads, heads[1:], strict=False)])
        if len(heads) > 1
        else 50
    )
    values = [
        (sp.cx, parse_number(sp.text))
        for sp in pg.in_box(box)
        if is_number(sp.text)
        and heads[0].cx - spacing * 0.65 <= sp.cx <= heads[-1].cx + spacing * 0.65
    ]
    # Las marcas del eje (0,0 … -100,0) quedan a la izquierda y ya se excluyeron.
    out = []
    used: set[int] = set()
    for head in heads:
        if not _LABEL_DATE_RE.search(head.text):
            continue
        candidates = [
            (i, v)
            for i, v in enumerate(values)
            if i not in used and abs(v[0] - head.cx) < spacing * 0.6
        ]
        if not candidates:
            continue
        i, (_, value) = min(candidates, key=lambda c: abs(c[1][0] - head.cx))
        used.add(i)
        out.append(
            {
                "fecha": parse_date(head.text),
                "etiqueta": _label_date(head.text),
                "empresa": _vendor_of(head.text),
                "valor": value,
            }
        )
    return out


# ----------------------------------------------------------------- tipos de página


def classify(pg: Page) -> tuple[str, str | None]:
    """(tipo, nombre de motor si la página lo trae)."""

    for sp in pg.spans[:12]:
        key = sp.key
        match = re.match(r"^(8\.\d+)\.?\s+RESULTADOS\s+(MOTOR .+)$", key)
        if match and sp.y0 < 60:
            return "resumen_motor", match.group(2)
        if sp.y0 < 60 and re.match(r"^A[NO]EXO 1\.?$", key):
            return ("anexo1_b" if pg.find(r"^ANEXO 1\.3") else "anexo1_a"), _annex_motor(pg)
        if sp.y0 < 60 and re.match(r"^A[NO]EXO 2\.?$", key):
            return "anexo2_a", _annex_motor(pg)
        if sp.y0 < 60 and re.match(r"^A[NO]EXO 1\.3", key):
            return "anexo1_b", None
        if sp.y0 < 60 and re.match(r"^A[NO]EXO 2\.3", key):
            return "anexo2_b", None
    if pg.find(r"^8\. RESUMEN GENERAL"):
        return "resumen_general", None
    if pg.find(r"^7\.1\. LISTADO DE MOTORES"):
        return "listado", None
    return "otra", None


def _annex_motor(pg: Page) -> str | None:
    for sp in pg.spans:
        if sp.y0 < 60 and sp.key.startswith("MOTOR ") and motor_key(sp.key):
            return sp.key
    return None


# --------------------------------------------------------------- resumen general


def parse_listado(pg: Page) -> dict[str, dict[str, Any]]:
    """7.1: motor → ensayos ejecutados (SI/NO) y condición global."""

    out: dict[str, dict[str, Any]] = {}
    head_on = pg.find(r"^ON-LINE$")
    head_off = pg.find(r"^OFF-LINE$")
    for sp in pg.spans:
        key = motor_key(sp.key)
        if not key or not sp.key.startswith("MOTOR"):
            continue
        row = [o for o in pg.spans if abs(o.cy - sp.cy) < 4 and o.x0 > sp.x1]
        flags = sorted((o for o in row if o.key in ("SI", "NO")), key=lambda o: o.x0)
        cond = next((normalize_condition(o.key) for o in row if normalize_condition(o.key)), None)
        info: dict[str, Any] = {"condicion_global": cond}
        for o in flags:
            nearest = min(
                (h for h in (head_on, head_off) if h), key=lambda h: abs(h.cx - o.cx), default=None
            )
            if nearest is not None:
                info["online" if nearest is head_on else "offline"] = o.key == "SI"
        out[key] = info
    return out


# Encabezados (texto vertical) de las 10 columnas de condición de la sección 8.
_SUMMARY_HEADERS = (
    ("fp_tan_delta", r"^FACTOR DE POTENCIA"),
    ("step_voltage", r"^STEP VOLTAGE"),
    ("indice_polarizacion", r"^INDICE DE$|^POLARIZACION \(IP\)"),
    ("resistencia_devanados", r"^RESISTENCIA DE$|^DEVAN"),
    ("inductancias", r"^MEDIAS DE$|^INDUCTANCIAS$"),
    ("circuito_potencia", r"^CIRCUITO DE POTENCIA"),
    ("calidad_potencia", r"^CALIDAD DE POTENCIA"),
    ("estator", r"^ESTATOR$"),
    ("rotor", r"^EVALUACION$|^DEL ROTOR$"),
    ("air_gap", r"^AIR GAP$|^\(EXCENTRICIDAD\)$"),
)


def _summary_columns(pg: Page) -> dict[str, float]:
    """Centro x de cada columna de condición, leído de su encabezado vertical."""

    columns: dict[str, float] = {}
    vertical = [sp for sp in pg.spans if sp.vertical]
    for key, pattern in _SUMMARY_HEADERS:
        rx = re.compile(pattern)
        hits = [sp.cx for sp in vertical if rx.search(sp.key)]
        if hits:
            columns[key] = statistics.mean(hits)
    return columns


def parse_resumen_general(pg: Page) -> dict[str, dict[str, Any]]:
    """Sección 8: condición por ensayo (10 columnas) y condición global.

    Cada celda se asigna a la columna cuyo encabezado le queda más cerca. Antes
    se tomaban por orden a partir de un x fijo y, si la tabla se corría unos
    puntos (informe de 2025), todas las condiciones quedaban desplazadas.
    """

    out: dict[str, dict[str, Any]] = {}
    columns = _summary_columns(pg)
    index_spans = [sp for sp in pg.spans if re.match(r"^8\.\d+\.?$", sp.key) and sp.x0 < 60]
    for idx in index_spans:
        name_parts = [
            sp
            for sp in pg.spans
            if 55 < sp.x0 < 140 and abs(sp.cy - idx.cy) < 12 and not sp.key.startswith("PAG")
        ]
        name = " ".join(sp.text for sp in sorted(name_parts, key=lambda s: (s.y0, s.x0)))
        key = motor_key(name)
        if not key:
            continue
        cells = sorted(
            (
                sp
                for sp in pg.spans
                if sp.cx > 135
                and not sp.vertical
                and abs(sp.cy - idx.cy) < 9
                and normalize_condition(sp.key)
            ),
            key=lambda s: s.cx,
        )
        conditions: dict[str, str | None] = {}
        if len(columns) == len(SUMMARY_KEYS):
            spacing = statistics.median(
                b - a
                for a, b in zip(
                    sorted(columns.values()), sorted(columns.values())[1:], strict=False
                )
            )
            for sp in cells:
                column = min(columns, key=lambda c: abs(columns[c] - sp.cx))
                if abs(columns[column] - sp.cx) <= spacing * 0.55 and column not in conditions:
                    conditions[column] = normalize_condition(sp.key)
            conditions = {k: conditions.get(k) for k in SUMMARY_KEYS}
        else:
            # Página sin encabezados legibles: se toman por orden (10 celdas).
            values = [normalize_condition(sp.key) for sp in cells][: len(SUMMARY_KEYS)]
            conditions = dict(zip(SUMMARY_KEYS, values, strict=False))
        global_label = pg.find(r"^CONDICION GLOBAL DEL MOTOR$", after_y=idx.cy)
        global_value = None
        if global_label and global_label.cy - idx.cy < 50:
            sp = pg.right_of(global_label, max_dx=600, dy=4)
            global_value = normalize_condition(sp.key) if sp else None
        out[key] = {
            "seccion": idx.key.rstrip("."),
            "pagina": pg.number,
            "condiciones": conditions,
            "condicion_global": global_value,
        }
    return out


# -------------------------------------------------------------- página de resumen

_PLATE_LABELS = {
    "fabricante": r"^FABRICANTE:$",
    "serial": r"^SERIAL:$",
    "tension_v": r"^TENSION V:$",
    "potencia": r"^POTENCIA \((KW|HP)\):$",
    "corriente_a": r"^CORRIENTE \(A\):$",
    "rpm": r"^R\.P\.M:$",
    "factor_potencia": r"^FACTOR DE POTENCIA:$",
    "eficiencia": r"^EFICIENCIA:$",
    "factor_servicio": r"^FACTOR DE SERVICIO:$",
    "clase_aislamiento": r"^CLASE AISLAMIENTO:$",
    "frame": r"^FRAME:$",
    "polos": r"^NO POLOS:$",
    "frecuencia_hz": r"^FRECUENCIA \(HZ\):$",
    "id_celda": r"^ID CELDA:$",
}

_OFFLINE_LABELS = {
    "fp_2kv": r"^FACTOR DE POTENCIA / TANGENTE DELTA",
    "tip_up": r"TIP-UP\" POR FASES",
    "capacitancia_pf": r"^CAPACITANCIA POR FASES",
    "ir_1min_mohm": r"^R\. AISLAMIENTO",
    "indice_polarizacion": r"^INDICE DE POLARIZACION",
    "ctg_nf": r"^CAPACITANCIA A TIERRA",
    "desbalance_inductivo_pct": r"^DESBALANCE INDUCTIVO",
    "desbalance_resistivo_pct": r"^DESBALANCE RESISTIVO",
}

_ONLINE_LABELS = {
    "desbalance_tension_pct": r"^% DESBALANCE DE TENSION",
    "desbalance_corriente_pct": r"^% DESBALANCE DE CORRIENTE",
    "thd_tension_pct": r"^VOLTAJE THD",
    "thd_corriente_pct": r"^CURRENT THD",
    "cos_phi": r"^COS",
    "hvf_pct": r"^HVF",
    "desbalance_impedancia_pct": r"^DESBALANCE IMPEDANCIA",
    "fpp_db": r"^FP AMPLITUDE",
    "pico_1_db": r"^PICO 1 ",
    "pico_2_db": r"^PICO 2 ",
    "pico_3_db": r"^PICO 3 ",
    "pico_4_db": r"^PICO 4 ",
}


def _table_value(pg: Page, label: Span | None, x_min: float, x_max: float) -> float | None:
    if label is None:
        return None
    best = None
    for sp in pg.spans:
        if not (x_min <= sp.x0 <= x_max) or abs(sp.cy - label.cy) > 7:
            continue
        value = parse_number(sp.text)
        if value is None:
            continue
        if best is None or abs(sp.cy - label.cy) < abs(best[0] - label.cy):
            best = (sp.cy, value)
    return best[1] if best else None


def parse_resumen_motor(pg: Page) -> dict[str, Any]:
    header = pg.spans[0]
    data: dict[str, Any] = {}
    data["proceso"] = pg.value(r"^PROCESO:")
    data["fecha_offline"] = parse_date(pg.value(r"^FECHA DE PRUEBAS OFF-LINE"))
    data["fecha_online"] = parse_date(pg.value(r"^FECHA DE PRUEBAS ON-LINE"))
    data["nivel_tension_v"] = parse_number(pg.value(r"^NIVEL DE TENSION DEL MOTOR"))
    placa: dict[str, Any] = {}
    for key, pattern in _PLATE_LABELS.items():
        label = pg.find(pattern)
        sp = pg.right_of(label, max_dx=75, dy=5)
        text = sp.text if sp and not sp.key.endswith(":") else None
        if text in ("-", "S/D", "S/P"):
            text = None if text == "-" else text
        placa[key] = text
        if key == "potencia" and label is not None:
            placa["potencia_unidad"] = "HP" if "(HP)" in label.key else "kW"
    for numeric in ("tension_v", "corriente_a", "rpm", "polos", "frecuencia_hz"):
        number = parse_number(placa.get(numeric))
        placa[numeric] = number if number is not None else placa.get(numeric)
    potencia = parse_number(placa.get("potencia"))
    placa["potencia"] = potencia if potencia is not None else placa.get("potencia")
    data["placa"] = placa

    head_off = pg.find(r"MODO OFF-LINE$")
    head_on = pg.find(r"MODO ON-LINE$")
    split_x = head_on.x0 - 20 if head_on else 300
    offline = {}
    for key, pattern in _OFFLINE_LABELS.items():
        label = pg.find(pattern, Box(0, head_off.cy if head_off else 0, split_x, 10_000))
        offline[key] = _table_value(pg, label, split_x - 110, split_x - 25)
    ctg = pg.find(_OFFLINE_LABELS["ctg_nf"])
    if ctg:
        sp = pg.right_of(ctg, max_dx=150, dy=4, x_max=split_x - 25)
        offline["ctg_nf"] = parse_number(sp.text.split()[0]) if sp else None
    online = {}
    for key, pattern in _ONLINE_LABELS.items():
        label = pg.find(pattern, Box(split_x, head_on.cy if head_on else 0, 10_000, 10_000))
        online[key] = _table_value(pg, label, split_x + 160, split_x + 245)
    data["resultados_offline"] = offline
    data["resultados_online"] = online

    concl = pg.find(r"\.3\. CONCLUSIONES - MODO OFF-LINE")
    recom = pg.find(r"\.5\. RECOMENDACIONES GENERALES")
    page_end = pg.find(r"^PAGINA \d+") or Span(0, 780, 0, 780, "", 0)
    if concl and recom:
        data["conclusiones_offline"] = pg.text_block(
            Box(0, concl.y1 + 2, split_x - 8, recom.y0 - 2)
        )
        data["conclusiones_online"] = pg.text_block(
            Box(split_x - 8, concl.y1 + 2, 10_000, recom.y0 - 2)
        )
    if recom:
        data["recomendaciones"] = pg.text_block(Box(0, recom.y1 + 2, 10_000, page_end.y0 - 2))
    data["titulo"] = header.text
    return data


# ------------------------------------------------------------------- anexo 1 (A)


def _env(pg: Page, box: Box) -> dict[str, float | None]:
    def grab(pattern: str) -> float | None:
        label = pg.find(pattern, box)
        if not label:
            return None
        sp = pg.right_of(label, max_dx=80, dy=3, x_min=label.x1 + 6)
        if sp and sp.text == ":":
            sp = pg.right_of(sp, max_dx=40, dy=3)
        return parse_number(sp.text.replace("°C", "").strip()) if sp else None

    return {
        "temperatura_ambiente_c": grab(r"^T\. AMB"),
        "temperatura_devanado_c": grab(r"^T\. DEV"),
        "humedad_relativa_pct": grab(r"^% RH"),
    }


def parse_anexo1_a(pg: Page) -> dict[str, Any]:
    a11 = pg.find(r"^ANEXO 1\.1")
    a12 = pg.find(r"^ANEXO 1\.2")
    out: dict[str, Any] = {"condicion": pg.condition_after(a11)}
    out["condicion_tendencia"] = pg.condition_after(a12)
    out["fecha"] = parse_date(pg.value(r"^FECHA DE PRUEBAS OFF-LINE", max_dx=200))
    top = a11.cy if a11 else 0
    analysis = pg.find(r"^ANALSIS RESULTADOS FACTOR") or pg.find(r"^ANALISIS RESULTADOS FACTOR")
    out["ambiente"] = _env(pg, Box(0, top, 300, top + 45))
    header = pg.find(r"^ENG$")
    cols = {}
    for name, pattern in (
        ("kv", r"^TEST \(KV\)"),
        ("ma", r"^MA$"),
        ("w", r"^WASTT$|^WATT"),
        ("cap_pf", r"^CAP \(PF\)"),
        ("pf_pct", r"^% PF$"),
        ("tip_up", r"^TIP-UP$"),
    ):
        sp = pg.find(
            pattern,
            Box(0, (header.cy - 5) if header else 0, 10_000, (header.cy + 5) if header else 200),
        )
        if sp:
            cols[name] = sp.cx
    rows = []
    tip_up = None
    if header and analysis and cols:
        table = [
            sp for sp in pg.in_box(Box(0, header.cy + 5, 10_000, analysis.y0)) if is_number(sp.text)
        ]
        by_row: dict[int, dict[str, float]] = {}
        for sp in table:
            col = min(cols, key=lambda c: abs(cols[c] - sp.cx))
            if abs(cols[col] - sp.cx) > 40:
                continue
            if col == "tip_up":
                tip_up = parse_number(sp.text)
                continue
            by_row.setdefault(round(sp.cy / 4), {})[col] = parse_number(sp.text)
        for _, values in sorted(by_row.items()):
            if values.get("kv") is not None:
                rows.append({k: values.get(k) for k in ("kv", "ma", "w", "cap_pf", "pf_pct")})
        rows.sort(key=lambda r: r["kv"] or 0)
    out["filas"] = rows
    out["tip_up"] = tip_up
    if analysis and a12:
        out["analisis"] = [
            p
            for p in pg.text_block(Box(0, analysis.y1 + 1, 10_000, a12.y0 - 2))
            if not p.startswith("Norma")
        ]
    trend_text = pg.find(r"^ANALSIS DE TENDENCIA - FACTOR") or pg.find(
        r"^ANALISIS DE TENDENCIA - FACTOR"
    )
    g2 = pg.find(r"^GRAFICA 2\.?$")
    g3 = pg.find(r"^GRAFICA 3$") or pg.find(r"^GRAFICA 3")
    g4 = pg.find(r"^GRAFICA 4\.")
    if a12 and g2:
        out["historico_fp_2kv"] = chart_series(pg, Box(300, a12.y1, 10_000, g2.y0))
    bottom = trend_text.y0 if trend_text else 760
    if g2:
        out["historico_tip_up"] = chart_series(
            pg, Box(0, g2.y1 + 18, 300, (g3.y0 if g3 else bottom))
        )
        out["historico_capacitancia_pf"] = chart_series(
            pg, Box(300, g2.y1 + 18, 10_000, (g4.y0 if g4 else bottom))
        )
    if trend_text:
        out["analisis_tendencia"] = [
            p
            for p in pg.text_block(Box(0, trend_text.y0 - 1, 10_000, 770))
            if not p.upper().startswith("ANAL") and not p.startswith("Página")
        ]
    return out


# ------------------------------------------------------------------- anexo 1 (B)


def parse_anexo1_b(pg: Page) -> dict[str, Any]:
    out: dict[str, Any] = {}
    a13 = pg.find(r"^ANEXO 1\.3")
    a14 = pg.find(r"^ANEXO 1\.4\.? RESISTENCIA")
    a141 = pg.find(r"^ANEXO 1\.4\.1")
    a15 = pg.find(r"MEDIAS DE RESISTENCIA DE DEVANDOS")
    a16 = pg.find(r"MEDIAS DE INDUCTANCIAS")
    sv_an = pg.find(r"ENSAYO DE \(STEP VOLTAGE\)")
    ip_an = pg.find(r"ENSAYO DE RESISTENCIA DE AISLAMIENTO E INDICE")

    # 1.3 Step voltage
    step: dict[str, Any] = {"condicion": pg.condition_after(a13)}
    if a13 and sv_an:
        step["ambiente"] = _env(pg, Box(0, a13.cy, 300, a13.cy + 40))
        rows = []
        for sp in pg.in_box(Box(0, a13.cy + 40, 70, sv_an.y0)):
            if not re.fullmatch(r"[1-5]", sp.text):
                continue
            nums = sorted(
                (
                    o
                    for o in pg.spans
                    if abs(o.cy - sp.cy) < 3 and 70 < o.x0 < 260 and is_number(o.text)
                ),
                key=lambda o: o.x0,
            )
            if len(nums) >= 3:
                rows.append(
                    {
                        "minuto": int(sp.text),
                        "tension_v": parse_number(nums[0].text),
                        "resistencia_mohm": parse_number(nums[1].text),
                        "corriente_fuga_ua": parse_number(nums[2].text),
                    }
                )
        step["filas"] = sorted(rows, key=lambda r: r["minuto"])
        step["analisis"] = [
            p
            for p in pg.text_block(
                Box(0, sv_an.y1 + 1, 10_000, (a14.y0 - 2) if a14 else sv_an.y1 + 60)
            )
            if not p.startswith("Norma")
        ]
    out["step_voltage"] = step

    # 1.4 IR / IP
    ir: dict[str, Any] = {"condicion": pg.condition_after(a14)}
    if a14 and ip_an:
        ir["ambiente"] = _env(pg, Box(0, a14.cy, 300, a14.cy + 40))
        fc = pg.find(r"^FC$", Box(0, a14.cy, 300, a14.cy + 30))
        if fc:
            sp = pg.right_of(fc, max_dx=80, dy=3, numeric=True)
            ir["factor_correccion"] = parse_number(sp.text) if sp else None
        rows = []
        labels = [
            sp
            for sp in pg.in_box(Box(0, a14.cy + 30, 70, ip_an.y0))
            if re.fullmatch(r"(15|30) SEG|\d{1,2}", sp.key)
        ]
        for sp in sorted(labels, key=lambda s: s.cy):
            nums = sorted(
                (
                    o
                    for o in pg.spans
                    if abs(o.cy - sp.cy) < 5 and 60 < o.x0 < 190 and is_number(o.text)
                ),
                key=lambda o: o.x0,
            )
            if len(nums) >= 2:
                seconds = int(sp.key.split()[0]) if "SEG" in sp.key else int(sp.key) * 60
                rows.append(
                    {
                        "tiempo_s": seconds,
                        "medido_mohm": parse_number(nums[0].text),
                        "corregido_40c_mohm": parse_number(nums[1].text),
                    }
                )
        dedup = {r["tiempo_s"]: r for r in rows}
        ir["filas"] = [dedup[k] for k in sorted(dedup)]
        dar = pg.find(r"^DAR\s*/\s*PI")
        if dar:
            nums = sorted(
                (
                    o
                    for o in pg.spans
                    if abs(o.cy - dar.cy) < 4 and o.x0 > dar.x1 and o.x0 < 200 and is_number(o.text)
                ),
                key=lambda o: o.x0,
            )
            ir["dar"] = parse_number(nums[0].text) if nums else None
            ir["indice_polarizacion"] = parse_number(nums[1].text) if len(nums) > 1 else None
        test_v = pg.find(r"D\.C\.\) TEST")
        if test_v:
            sp = pg.right_of(test_v, max_dx=120, dy=4, numeric=True)
            ir["tension_ensayo_v"] = parse_number(sp.text) if sp else None
        g71 = pg.find(r"^GRAFICA 7\.1")
        if g71:
            ir["historico_ip"] = chart_series(pg, Box(g71.x0 - 25, g71.y1, 10_000, ip_an.y0 - 2))
        ir["analisis"] = [
            p
            for p in pg.text_block(
                Box(0, ip_an.y1 + 1, 10_000, (a141.y0 - 2) if a141 else ip_an.y1 + 60)
            )
            if not p.startswith("Norma")
        ]
    out["resistencia_aislamiento"] = ir

    # 1.4.1 CTG
    ctg: dict[str, Any] = {"condicion": pg.condition_after(a141)}
    label = pg.find(r"^VALOR - PF PH 1 TO GROUND")
    if label:
        sp = pg.right_of(label, max_dx=400, dy=4)
        ctg["valor_nf"] = parse_number(sp.text.split()[0]) if sp else None
    out["capacitancia_tierra"] = ctg

    # 1.5 y 1.6
    split = a16.x0 - 8 if a16 else 320
    norma = pg.find(r"^NORMA APLICABLE IEEE STD 115")
    bottom = norma.y0 if norma else 760
    res: dict[str, Any] = {"condicion": pg.condition_after(a15)}
    ind: dict[str, Any] = {"condicion": pg.condition_after(a16)}
    tdev = pg.find(r"^T\. DEV - °C$", after_y=a15.cy if a15 else 0)
    if tdev:
        row = sorted(
            (o for o in pg.spans if 0 < o.cy - tdev.cy < 20 and o.x1 < split and is_number(o.text)),
            key=lambda o: o.x0,
        )
        if row:
            res["temperatura_devanado_c"] = parse_number(row[0].text)
            vals = [parse_number(o.text) for o in row[1:7]]
            fases = []
            for i, fase in enumerate(("L1-L2", "L2-L3", "L3-L1")):
                medido = vals[2 * i] if len(vals) > 2 * i else None
                a20 = vals[2 * i + 1] if len(vals) > 2 * i + 1 else None
                fases.append({"fase": fase, "medido_mohm": medido, "a20c_mohm": a20})
            res["fases"] = fases
    mh = pg.find(r"^MH$", Box(split, (a16.cy if a16 else 0), 10_000, bottom))
    if mh:
        vals = sorted(
            (o for o in pg.spans if abs(o.cy - mh.cy) < 4 and o.x0 > mh.x1 and is_number(o.text)),
            key=lambda o: o.x0,
        )
        ind["fases"] = [
            {"fase": fase, "valor_mh": parse_number(o.text)}
            for fase, o in zip(("L1-L2", "L2-L3", "L3-L1"), vals, strict=False)
        ]
    deltas = [
        sp for sp in pg.find_all(r"^∆ %$|^Δ %$") if a15 and sp.cy > a15.cy and sp.cy < (a15.cy + 80)
    ]
    for d in deltas:
        sp = pg.right_of(d, max_dx=250, dy=4, numeric=True)
        if sp is None:
            continue
        if d.x0 < split:
            res["desbalance_pct"] = parse_number(sp.text)
        else:
            ind["desbalance_pct"] = parse_number(sp.text)
    # Los títulos «Grafica 8/9» a veces salen partidos; el límite inferior fiable
    # es la línea «Norma aplicable IEEE Std 115».
    top_charts = max((d.cy for d in deltas), default=(a15.cy + 60 if a15 else 0)) + 6
    res["historico"] = chart_grouped(pg, Box(0, top_charts, split, bottom - 2), 3)
    ind["historico"] = chart_grouped(pg, Box(split, top_charts, 10_000, bottom - 2), 3)
    if norma:
        res["analisis"] = pg.text_block(Box(0, norma.y1 + 1, split, 770))
        ind["analisis"] = pg.text_block(Box(split, norma.y1 + 1, 10_000, 770))
    out["resistencia_devanados"] = res
    out["inductancias"] = ind
    return out


# ------------------------------------------------------------------- anexo 2 (A)


def parse_anexo2_a(pg: Page) -> dict[str, Any]:
    a21 = pg.find(r"^A[NO]EXO 2\.1\. EVALUACION DEL ROTOR")
    a22 = pg.find(r"^A[NO]EXO 2\.2\. A[NO]ALISIS EXCENTRICIDAD")
    a211 = pg.find(r"^A[NO]EXO 2\.1\.1")
    a221 = pg.find(r"^A[NO]EXO 2\.2\.1")
    split = a22.x0 - 8 if a22 else 300
    rotor: dict[str, Any] = {"condicion": pg.condition_after(a21)}
    exc: dict[str, Any] = {"condicion": pg.condition_after(a22)}
    head_rotor = pg.find(r"^FECHA DE PRUEBA$")
    if head_rotor:
        row = sorted(
            (o for o in pg.spans if 3 < o.cy - head_rotor.cy < 30 and o.x1 < split),
            key=lambda o: o.x0,
        )
        if row:
            rotor["fecha"] = parse_date(row[0].text)
            nums = [parse_number(o.text) for o in row[1:] if is_number(o.text)]
            for key, value in zip(("rpm", "carga_fla_pct", "fpp_db"), nums, strict=False):
                rotor[key] = value
    head_exc = pg.find(r"^FECHA$", Box(split, 0, 10_000, 10_000))
    if head_exc:
        row = sorted(
            (o for o in pg.spans if 3 < o.cy - head_exc.cy < 30 and o.x0 > split),
            key=lambda o: o.x0,
        )
        if row:
            exc["fecha"] = parse_date(row[0].text)
            nums = [parse_number(o.text) for o in row[1:] if is_number(o.text)]
            exc["picos_db"] = nums[:4]
            exc["rpm"] = nums[4] if len(nums) > 4 else None
            exc["fexc_hz"] = nums[5] if len(nums) > 5 else None
    diag = pg.find_all(r"^DIAGNOSTICO:?$")
    nota = pg.find_all(r"^NOTA TEORICA DE CONDICION$")
    if diag and a211:
        rotor["diagnostico"] = pg.text_block(Box(0, diag[0].y1, split, a211.y0 - 1))
        exc["diagnostico"] = pg.text_block(Box(split, diag[0].y1, 10_000, a211.y0 - 1))
    legend = pg.find(r"^NIVELES DE PRECAUCION \(45 DB\)") or pg.find(r"NIVELES DE PRECAUCION")
    comp_exc = pg.find(r"^COMPARATICO HISTORICO$", Box(split, 0, 10_000, 10_000))
    if a211:
        bottom = legend.y0 if legend else a211.y1 + 230
        rotor["historico_fpp_db"] = chart_fpp(pg, Box(0, a211.y1, split, bottom))
    if a221:
        bottom = comp_exc.y0 if comp_exc else a221.y1 + 230
        exc["historico_picos_db"] = chart_peaks(pg, Box(split, a221.y1, 10_000, bottom + 2))
    if nota and legend:
        ends = min(n.y0 for n in nota)
        rotor["analisis_tendencia"] = pg.text_block(Box(0, legend.y1 + 8, split, ends - 1))
        exc["analisis_tendencia"] = pg.text_block(Box(split, legend.y1 + 8, 10_000, ends - 1))
    return {"rotor": rotor, "excentricidad": exc}


# ------------------------------------------------------------------- anexo 2 (B)


def _inline_number(pg: Page, pattern: str) -> float | None:
    label = pg.find(pattern)
    if label is None:
        return None
    trailing = re.search(r"(-?\d[\d.,]*)\s*$", label.text)
    if trailing and ":" in label.text and label.text.rstrip().endswith(trailing.group(1)):
        return parse_number(trailing.group(1))
    sp = pg.right_of(label, max_dx=80, dy=4, numeric=True)
    if sp:
        return parse_number(sp.text)
    # Plantilla con los valores en una fila suelta: se toma la fila numérica más cercana arriba.
    return None


def parse_anexo2_b(pg: Page) -> dict[str, Any]:
    a23 = pg.find(r"^A[NO]EXO 2\.3")
    a241 = pg.find(r"^A[NO]EXO 2\.4\.1")
    a242 = pg.find(r"^A[NO]EXO 2\.4\.2")
    a243 = pg.find(r"^A[NO]EXO 2\.4\.3")
    demod: dict[str, Any] = {"condicion": pg.condition_after(a23)}
    rpm = pg.find(r"^RPM CALCULADA")
    fla = pg.find(r"^% CARGA \(FLA\)")
    if rpm:
        sp = pg.right_of(rpm, max_dx=180, dy=10, numeric=True)
        demod["rpm"] = parse_number(sp.text) if sp else None
    if fla:
        sp = pg.right_of(fla, max_dx=180, dy=10, numeric=True)
        demod["carga_fla_pct"] = parse_number(sp.text) if sp else None
    diag = pg.find(r"^DIAGNOSTICO DEMODULACION")
    if diag:
        demod["diagnostico"] = pg.text_block(Box(diag.x0 - 2, diag.y1, 10_000, diag.y1 + 50))

    potencia: dict[str, Any] = {
        "condicion_circuito": pg.condition_after(a241),
        "condicion_estator": pg.condition_after(a242),
        "condicion_calidad": pg.condition_after(a243),
    }
    blocks = (
        ("tension", r"^A[NO]ALISIS % DESBAL\w* DE VOLTAJE", a241),
        ("corriente", r"^A[NO]ALISIS % DESBAL\w* DE CORRIENTE", None),
        ("impedancia", r"^A[NO]ALISIS % DESBAL\w* DE IMPED", a242),
    )
    heads = {name: pg.find(pattern) for name, pattern, _ in blocks}
    order = [heads["tension"], heads["corriente"], a242, heads["impedancia"], a243]
    for name in ("tension", "corriente", "impedancia"):
        head = heads[name]
        if head is None:
            continue
        nxt = min(
            (h.y0 for h in order if h is not None and h.y0 > head.y0 + 5), default=head.y0 + 160
        )
        box = Box(head.x0 - 4, head.y0 - 2, 10_000, nxt - 2)
        label = pg.find(r"^% DESBAL", box)
        value = None
        if label:
            sp = pg.right_of(label, max_dx=120, dy=4, numeric=True)
            value = parse_number(sp.text) if sp else None
        potencia[f"desbalance_{name}_pct"] = value
        axis = pg.find(r"^% DESB\. \(", Box(head.x0, head.y0 - 30, 10_000, nxt))
        chart_box = Box((axis.x1 + 4) if axis else head.x0 + 120, head.y0 - 12, 10_000, nxt - 2)
        potencia[f"historico_{name}"] = chart_series(pg, chart_box)
    potencia["thd_tension_pct"] = _inline_number(pg, r"^THD DE VOLTAJE")
    potencia["thd_corriente_pct"] = _inline_number(pg, r"^THD DE CORRIENTES")
    potencia["cos_phi"] = _inline_number(pg, r"^COS")
    potencia["hvf_pct"] = _inline_number(pg, r"^HVF")
    if a243 and any(potencia[k] is None for k in ("thd_tension_pct", "thd_corriente_pct")):
        # Algunas páginas imprimen los cuatro valores en una fila aparte.
        nums = sorted(
            (
                sp
                for sp in pg.spans
                if is_number(sp.text)
                and sp.cy > a243.cy
                and sp.x0 > a243.x0 - 5
                and sp.cy < a243.cy + 60
            ),
            key=lambda s: (round(s.cy), s.x0),
        )
        if len(nums) >= 4:
            values = [parse_number(n.text) for n in nums[:4]]
            for key, value in zip(
                ("thd_tension_pct", "thd_corriente_pct", "cos_phi", "hvf_pct"), values, strict=False
            ):
                if potencia.get(key) is None:
                    potencia[key] = value
    return {"demodulacion": demod, "potencia": potencia}


# ------------------------------------------------------------------- imágenes


def page_images(doc: pymupdf.Document, page_index: int, kind: str) -> list[dict[str, Any]]:
    """Espectros y tablas del analizador que vienen como mapa de bits."""

    page = doc[page_index]
    infos = [
        i
        for i in page.get_image_info(xrefs=True)
        if i.get("xref") and i["width"] >= 300 and i["height"] >= 150
    ]
    infos.sort(key=lambda i: (round(i["bbox"][1] / 40), i["bbox"][0]))
    names: list[tuple[str, str]]
    if kind == "anexo2_a":
        names = [
            ("espectro_rotor", "Espectro de evaluación del rotor"),
            ("espectro_excentricidad", "Espectro de excentricidad"),
        ]
    elif kind == "anexo2_b":
        names = [
            ("espectro_demodulacion", "Espectro de demodulación de corriente"),
            ("tabla_potencia", "Lecturas de tensión, corriente y potencia"),
            ("fasores", "Diagrama fasorial"),
            ("forma_onda", "Forma de onda de tensión y corriente"),
        ]
    else:
        return []
    out = []
    for info, (key, title) in zip(infos, names, strict=False):
        pix = pymupdf.Pixmap(doc, info["xref"])
        if pix.n - pix.alpha >= 4:
            pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
        out.append(
            {
                "clave": key,
                "titulo": title,
                "pagina": page_index + 1,
                "png": pix.tobytes("png"),
                "ancho": pix.width,
                "alto": pix.height,
            }
        )
    return out


# ------------------------------------------------------------------- informe


@dataclass
class MotorBlock:
    key: str
    nombre: str
    paginas: list[int] = field(default_factory=list)
    datos: dict[str, Any] = field(default_factory=dict)
    imagenes: list[dict[str, Any]] = field(default_factory=list)
    # Primera página de cada tipo (resumen, anexos), para citar la fuente.
    fuentes: dict[str, int] = field(default_factory=dict)


@dataclass
class ParsedReport:
    unidad: str | None
    titulo: str | None
    fecha_informe: str | None
    total_paginas: int
    listado: dict[str, dict[str, Any]]
    motores: list[MotorBlock]
    avisos: list[str]


def _empty_motor(nombre: str) -> dict[str, Any]:
    return {
        "nombre_informe": nombre,
        "seccion": None,
        "proceso": None,
        "fecha_offline": None,
        "fecha_online": None,
        "nivel_tension_v": None,
        "placa": {},
        "condicion_global": None,
        "condiciones": {},
        "ejecutados": {"offline": False, "online": False},
        "resultados_offline": {},
        "resultados_online": {},
        "conclusiones_offline": [],
        "conclusiones_online": [],
        "recomendaciones": [],
        "anexos": {},
    }


# ----------------------------------------------------------------- conciliación
#
# El mismo dato aparece varias veces en el informe: en el resumen del motor, en
# la tabla del resumen general (sección 8), en la tabla de su anexo y como último
# punto de su gráfica histórica. En los informes reales esas copias no siempre
# coinciden (la plantilla de Excel del contratista arrastra valores de campañas
# anteriores). Regla (decisión del usuario del 2026-11-16, «rectificar la
# transcripción»): se muestra el valor de la fuente de MEDICIÓN y cada
# contradicción queda registrada con sus dos valores y sus páginas.
#
#   OFF-LINE  → la tabla del anexo 1 (factor de potencia, aislamiento, CTG,
#               devanados, inductancias).
#   ON-LINE   → desbalances de tensión, corriente e impedancia: el punto actual
#               de la gráfica del anexo 2.4 (coincide con la tabla del analizador,
#               que en el PDF es una imagen); THD, cos φ y HVF: el anexo 2.4.3;
#               FPP y picos: las tablas de los anexos 2.1 y 2.2.
#   Condición → se TRANSCRIBE la de la sección 8 (por ensayo y global; decisión
#               del usuario del 2026-12-11). Si el encabezado de un anexo o el
#               listado 7.1 dicen otra cosa, queda como contradicción con los dos
#               valores. Si la sección 8 no la trae, se usa la del anexo.
#   Fechas    → las del encabezado de los anexos.
#
# No se corrige ningún número: solo se elige entre lo que el informe ya dice.

_SOURCE_NAMES = {
    "listado": "Listado de motores (7.1)",
    "resumen_motor": "Resumen del motor",
    "resumen_general": "Resumen general (sección 8)",
    "anexo1_a": "Anexo 1.1",
    "anexo1_b": "Anexo 1.3 a 1.6",
    "anexo2_a": "Anexo 2.1 y 2.2",
    "anexo2_b": "Anexo 2.3 y 2.4",
}

_OFFLINE_FIELDS = (
    ("fp_2kv", "Factor de potencia @2 kV (%)", "anexo1_a", "Anexo 1.1"),
    ("tip_up", "Tip-Up (%)", "anexo1_a", "Anexo 1.1"),
    ("capacitancia_pf", "Capacitancia @2 kV (pF)", "anexo1_a", "Anexo 1.1"),
    ("ir_1min_mohm", "Resistencia de aislamiento 1 min (MΩ)", "anexo1_b", "Anexo 1.4"),
    ("indice_polarizacion", "Índice de polarización", "anexo1_b", "Anexo 1.4"),
    ("ctg_nf", "Capacitancia a tierra (nF)", "anexo1_b", "Anexo 1.4.1"),
    ("desbalance_resistivo_pct", "Desbalance resistivo (%)", "anexo1_b", "Anexo 1.5"),
    ("desbalance_inductivo_pct", "Desbalance inductivo (%)", "anexo1_b", "Anexo 1.6"),
)

_ONLINE_FIELDS = (
    ("desbalance_tension_pct", "Desbalance de tensión (%)", "Anexo 2.4.1"),
    ("desbalance_corriente_pct", "Desbalance de corriente (%)", "Anexo 2.4.1"),
    ("desbalance_impedancia_pct", "Desbalance de impedancia (%)", "Anexo 2.4.2"),
    ("thd_tension_pct", "THD de tensión (%)", "Anexo 2.4.3"),
    ("thd_corriente_pct", "THD de corriente (%)", "Anexo 2.4.3"),
    ("cos_phi", "Cos φ", "Anexo 2.4.3"),
    ("hvf_pct", "HVF (%)", "Anexo 2.4.3"),
    ("fpp_db", "FPP Δ(dB)", "Anexo 2.1"),
    ("pico_1_db", "Pico 1 (dB)", "Anexo 2.2"),
    ("pico_2_db", "Pico 2 (dB)", "Anexo 2.2"),
    ("pico_3_db", "Pico 3 (dB)", "Anexo 2.2"),
    ("pico_4_db", "Pico 4 (dB)", "Anexo 2.2"),
)

_CONDITION_FIELDS = (
    (
        "fp_tan_delta",
        "Condición · Factor de potencia",
        ("factor_potencia", "condicion"),
        "Anexo 1.1",
    ),
    ("step_voltage", "Condición · Step Voltage", ("step_voltage", "condicion"), "Anexo 1.3"),
    (
        "indice_polarizacion",
        "Condición · Índice de polarización",
        ("resistencia_aislamiento", "condicion"),
        "Anexo 1.4",
    ),
    (
        "resistencia_devanados",
        "Condición · Resistencia de devanados",
        ("resistencia_devanados", "condicion"),
        "Anexo 1.5",
    ),
    ("inductancias", "Condición · Inductancias", ("inductancias", "condicion"), "Anexo 1.6"),
    (
        "circuito_potencia",
        "Condición · Circuito de potencia",
        ("potencia", "condicion_circuito"),
        "Anexo 2.4.1",
    ),
    ("estator", "Condición · Estator", ("potencia", "condicion_estator"), "Anexo 2.4.2"),
    (
        "calidad_potencia",
        "Condición · Calidad de potencia",
        ("potencia", "condicion_calidad"),
        "Anexo 2.4.3",
    ),
    ("rotor", "Condición · Evaluación del rotor", ("rotor", "condicion"), "Anexo 2.1"),
    ("air_gap", "Condición · Air gap (excentricidad)", ("excentricidad", "condicion"), "Anexo 2.2"),
)


def _same(a: Any, b: Any) -> bool:
    """Iguales salvo el redondeo con que el resumen muestra el valor del anexo."""

    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        if abs(a - b) <= max(0.006, 0.0006 * max(abs(a), abs(b))):
            return True
        # El resumen a veces muestra el valor sin decimales («19» frente a 19,46).
        return float(b).is_integer() and round(a) == b
    return a == b


def _cite(fuentes: dict[str, int], kind: str, label: str | None = None) -> str:
    name = label or _SOURCE_NAMES.get(kind, kind)
    page = fuentes.get(kind)
    return f"{name} · pág. {page}" if page else name


def _current_point(series: list[dict[str, Any]] | None) -> float | None:
    """Valor de la campaña actual: el último punto de la gráfica (el de más a la derecha)."""

    for point in reversed(series or []):
        if point.get("valor") is not None:
            return point["valor"]
    return None


def reconcile(
    datos: dict[str, Any], fuentes: dict[str, int], listado_global: str | None = None
) -> None:
    """Elige la fuente de medición de cada dato y registra las contradicciones.

    Las condiciones se transcriben de la sección 8; las demás fuentes del informe
    que digan otra cosa quedan como contradicción (`listado_global`: la condición
    del listado 7.1).
    """

    anexos = datos.get("anexos", {})
    discrepancias: list[dict[str, Any]] = []

    def settle(
        group: str,
        key: str,
        title: str,
        measured: Any,
        measured_source: str,
        others: list[tuple[Any, str]],
    ) -> None:
        target = datos.setdefault(group, {}) if group else datos
        shown = target.get(key)
        summary_source = (
            _cite(fuentes, "resumen_general")
            if group == "condiciones"
            else _cite(fuentes, "resumen_motor")
        )
        candidates = [(shown, summary_source), *others]
        if measured is None:
            return
        target[key] = measured
        differing = [
            {"valor": value, "fuente": source}
            for value, source in candidates
            if value is not None and not _same(measured, value)
        ]
        if differing:
            discrepancias.append(
                {
                    "campo": f"{group}.{key}" if group else key,
                    "titulo": title,
                    "valor": measured,
                    "fuente": measured_source,
                    "otros": differing,
                }
            )

    ejecutados = datos.get("ejecutados", {})
    fp = anexos.get("factor_potencia", {})
    if ejecutados.get("offline"):
        row_2kv = next((r for r in fp.get("filas") or [] if r.get("kv") == 2.0), {})
        ra = anexos.get("resistencia_aislamiento", {})
        row_60 = next((r for r in ra.get("filas") or [] if r.get("tiempo_s") == 60), {})
        measured = {
            "fp_2kv": row_2kv.get("pf_pct"),
            "tip_up": fp.get("tip_up"),
            "capacitancia_pf": row_2kv.get("cap_pf"),
            "ir_1min_mohm": row_60.get("corregido_40c_mohm"),
            "indice_polarizacion": ra.get("indice_polarizacion"),
            "ctg_nf": anexos.get("capacitancia_tierra", {}).get("valor_nf"),
            "desbalance_resistivo_pct": anexos.get("resistencia_devanados", {}).get(
                "desbalance_pct"
            ),
            "desbalance_inductivo_pct": anexos.get("inductancias", {}).get("desbalance_pct"),
        }
        for key, title, kind, label in _OFFLINE_FIELDS:
            settle(
                "resultados_offline",
                key,
                title,
                measured[key],
                _cite(fuentes, kind, label),
                [],
            )

    if ejecutados.get("online"):
        pot = anexos.get("potencia", {})
        rotor = anexos.get("rotor", {})
        exc = anexos.get("excentricidad", {})
        page = fuentes.get("anexo2_b")
        for key, title, label in _ONLINE_FIELDS:
            cite = f"{label} · pág. {page}" if page else label
            others: list[tuple[Any, str]] = []
            if key.startswith("desbalance_"):
                name = key.removeprefix("desbalance_").removesuffix("_pct")
                text_value = pot.get(key)
                chart_value = _current_point(pot.get(f"historico_{name}"))
                measured = chart_value if chart_value is not None else text_value
                source = f"{label} (gráfica, punto actual)" + (f" · pág. {page}" if page else "")
                if chart_value is not None:
                    others.append((text_value, f"{label} (texto) · pág. {page}" if page else label))
                settle("resultados_online", key, title, measured, source, others)
            elif key == "fpp_db":
                settle(
                    "resultados_online",
                    key,
                    title,
                    rotor.get("fpp_db"),
                    _cite(fuentes, "anexo2_a", "Anexo 2.1 (tabla)"),
                    [],
                )
            elif key.startswith("pico_"):
                index = int(key.split("_")[1]) - 1
                peaks = exc.get("picos_db") or []
                settle(
                    "resultados_online",
                    key,
                    title,
                    peaks[index] if index < len(peaks) else None,
                    _cite(fuentes, "anexo2_a", "Anexo 2.2 (tabla)"),
                    [],
                )
            else:
                settle("resultados_online", key, title, pot.get(key), cite, [])

    # Condición por ensayo: se transcribe la de la sección 8; el encabezado del anexo,
    # si dice otra cosa, queda como contradicción.
    conditions = datos.setdefault("condiciones", {})
    for key, title, (section, field_name), label in _CONDITION_FIELDS:
        value = anexos.get(section, {}).get(field_name)
        kind = (
            "anexo1_a"
            if section == "factor_potencia"
            else "anexo1_b"
            if section
            in ("step_voltage", "resistencia_aislamiento", "resistencia_devanados", "inductancias")
            else "anexo2_a"
            if section in ("rotor", "excentricidad")
            else "anexo2_b"
        )
        if value is None:
            continue
        declared = conditions.get(key)
        if declared is None:
            conditions[key] = value
            continue
        if not _same(declared, value):
            discrepancias.append(
                {
                    "campo": f"condiciones.{key}",
                    "titulo": title,
                    "valor": declared,
                    "fuente": _cite(fuentes, "resumen_general"),
                    "otros": [{"valor": value, "fuente": _cite(fuentes, kind, label)}],
                }
            )

    # Fechas: las del encabezado de los anexos.
    settle(
        "",
        "fecha_offline",
        "Fecha de pruebas OFF-LINE",
        fp.get("fecha") if ejecutados.get("offline") else None,
        _cite(fuentes, "anexo1_a", "Anexo 1"),
        [],
    )
    settle(
        "",
        "fecha_online",
        "Fecha de pruebas ON-LINE",
        anexos.get("rotor", {}).get("fecha") if ejecutados.get("online") else None,
        _cite(fuentes, "anexo2_a", "Anexo 2.1"),
        [],
    )

    # La condición global se transcribe de la sección 8. Si el listado 7.1 declara
    # otra, es una contradicción del informe y se registra con las dos.
    declared = datos.get("condicion_global")
    if declared is None and listado_global:
        datos["condicion_global"] = listado_global
    elif listado_global and declared and not _same(declared, listado_global):
        discrepancias.append(
            {
                "campo": "condicion_global",
                "titulo": "Condición global del motor",
                "valor": declared,
                "fuente": _cite(fuentes, "resumen_general"),
                "otros": [{"valor": listado_global, "fuente": _cite(fuentes, "listado")}],
            }
        )
    datos["discrepancias"] = discrepancias


def parse_report(pdf_bytes: bytes) -> ParsedReport:
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    pages = [Page(i + 1, doc[i]) for i in range(doc.page_count)]
    token = DECIMAL.set(detect_decimal([sp.text for pg in pages for sp in pg.spans]))
    try:
        return _parse_pages(doc, pages)
    finally:
        DECIMAL.reset(token)


def _parse_pages(doc: pymupdf.Document, pages: list[Page]) -> ParsedReport:
    avisos: list[str] = []
    listado: dict[str, dict[str, Any]] = {}
    listado_pagina: int | None = None
    resumen: dict[str, dict[str, Any]] = {}
    blocks: dict[str, MotorBlock] = {}
    current: MotorBlock | None = None

    unidad = None
    titulo = None
    fecha_informe = None
    if pages:
        first = pages[0]
        title = first.find(r"INF-OGE")
        titulo = title.text if title else None
        dates = [parse_date(sp.text) for sp in first.spans if sp.key.startswith("FECHA:")]
        fecha_informe = next((d for d in reversed(dates) if d), None)
        for sp in first.spans:
            match = re.search(r"\bU([12])\b", sp.key)
            if match and ("INF-OGE" in sp.key or "UNIDAD" in sp.key or "GENERACION" in sp.key):
                unidad = f"U{match.group(1)}"
                break

    for pg in pages:
        kind, name = classify(pg)
        if kind == "listado":
            listado.update(parse_listado(pg))
            listado_pagina = listado_pagina or pg.number
            continue
        if kind == "resumen_general":
            resumen.update(parse_resumen_general(pg))
            continue
        if kind == "otra":
            continue
        key = motor_key(name) if name else None
        if key:
            if key not in blocks:
                blocks[key] = MotorBlock(key, name.title() if name else key)
                blocks[key].datos = _empty_motor(name or key)
            current = blocks[key]
        if current is None:
            avisos.append(f"Página {pg.number}: anexo sin motor identificable; se omitió.")
            continue
        current.paginas.append(pg.number)
        current.fuentes.setdefault(kind, pg.number)
        try:
            if kind == "resumen_motor":
                info = parse_resumen_motor(pg)
                current.datos.update({k: v for k, v in info.items() if k != "titulo"})
            elif kind == "anexo1_a":
                current.datos["anexos"]["factor_potencia"] = parse_anexo1_a(pg)
            elif kind == "anexo1_b":
                current.datos["anexos"].update(parse_anexo1_b(pg))
            elif kind == "anexo2_a":
                current.datos["anexos"].update(parse_anexo2_a(pg))
                current.imagenes.extend(page_images(doc, pg.number - 1, kind))
            elif kind == "anexo2_b":
                current.datos["anexos"].update(parse_anexo2_b(pg))
                current.imagenes.extend(page_images(doc, pg.number - 1, kind))
        except Exception as exc:  # noqa: BLE001 - un error de página no aborta el informe
            avisos.append(f"Página {pg.number} ({kind}): no se pudo leer por completo ({exc}).")

    # Motores que solo aparecen en el listado o en el resumen general (sin páginas).
    for key in {**listado, **resumen}:
        if key not in blocks:
            name = key
            blocks[key] = MotorBlock(key, name)
            blocks[key].datos = _empty_motor(name)

    for key, block in blocks.items():
        datos = block.datos
        summary = resumen.get(key, {})
        datos["seccion"] = summary.get("seccion")
        datos["condiciones"] = summary.get("condiciones", {})
        datos["condicion_global"] = summary.get("condicion_global")
        flags = listado.get(key, {})
        anexos = datos.get("anexos", {})
        datos["ejecutados"] = {
            "offline": bool(
                flags.get("offline", "factor_potencia" in anexos or "step_voltage" in anexos)
            ),
            "online": bool(flags.get("online", "rotor" in anexos)),
        }
        listado_global = listado.get(key, {}).get("condicion_global")
        if (datos["condicion_global"] or listado_global) == "NO TEST" or not block.paginas:
            datos["ejecutados"] = {"offline": False, "online": False}
        fuentes = dict(block.fuentes)
        if summary.get("pagina"):
            fuentes["resumen_general"] = summary["pagina"]
        if listado_pagina:
            fuentes["listado"] = listado_pagina
        reconcile(datos, fuentes, listado_global)
        if not block.paginas:
            avisos.append(
                f"{block.nombre}: figura en el informe sin páginas de resultados (No Test)."
            )

    # Mismo orden que el listado 7.1 del informe; los que no figuran en él, al final
    # en el orden de sus páginas.
    rank = {key: index for index, key in enumerate(listado)}
    ordered = sorted(
        blocks.values(), key=lambda b: (rank.get(b.key, len(rank)), b.paginas[:1] or [10**6])
    )

    if unidad is None and blocks:
        unidad = next(iter(blocks)).split(":")[-1]
    return ParsedReport(
        unidad=unidad,
        titulo=titulo,
        fecha_informe=fecha_informe,
        total_paginas=doc.page_count,
        listado=listado,
        motores=ordered,
        avisos=avisos,
    )
