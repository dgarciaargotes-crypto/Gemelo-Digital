"""Herramientas para armar presentaciones con la identidad GECELCA.

`Deck` coloca bloques de arriba hacia abajo y abre una página nueva («continuación»)
cuando un bloque no cabe, así el contenido nunca se sale de la hoja. Las tablas
largas se parten por filas repitiendo el encabezado. Las gráficas son nativas de
PowerPoint: se pueden editar después.

Identidad (docs/UI_DESIGN_SYSTEM.md, AGENTS 23-25 y 45): Urbanist para el texto,
Arial en las gráficas, paleta GECELCA; amarillo #FFC20E y rojo #D62828 solo para
los avisos de precaución y severo. Solo se usa el isotipo «G» blanco entregado por
el usuario, sin modificarlo; los grafismos de olas no se dibujan porque no hay
recursos oficiales.
"""

from __future__ import annotations

import io
import math
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

from lxml import etree
from pptx import Presentation
from pptx.chart.data import CategoryChartData, XyChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import (
    XL_CHART_TYPE,
    XL_LABEL_POSITION,
    XL_LEGEND_POSITION,
    XL_MARKER_STYLE,
    XL_TICK_LABEL_POSITION,
)
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Emu, Inches, Pt

ISOTIPO = Path(__file__).parent / "assets" / "isotipo_G_blanco.png"

FONT = "Urbanist"
CHART_FONT = "Arial"

BLUE = RGBColor(0x00, 0x50, 0xB6)
GREEN = RGBColor(0x00, 0xA5, 0x4E)
DARK_BLUE = RGBColor(0x00, 0x2F, 0x6D)
LIGHT_BLUE = RGBColor(0x91, 0xD9, 0xEA)
GRAY = RGBColor(0x7F, 0x7F, 0x7F)
LIGHT_GRAY = RGBColor(0xD9, 0xD9, 0xD9)
BLACK = RGBColor(0x00, 0x00, 0x00)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
TEXT = RGBColor(0x0B, 0x1B, 0x2B)

# Estados (texto siempre escrito junto al color).
TONES: dict[str, tuple[RGBColor, RGBColor]] = {
    "NORMAL": (GREEN, BLACK),
    "OBSERVACION": (BLUE, WHITE),
    "PRECAUCION": (RGBColor(0xFF, 0xC2, 0x0E), BLACK),
    "SEVERO": (RGBColor(0xD6, 0x28, 0x28), WHITE),
    "verde": (GREEN, BLACK),
    "amarillo": (RGBColor(0xFF, 0xC2, 0x0E), BLACK),
    # Sin naranja en la paleta: mezcla del amarillo y el rojo de la marca (igual que la app).
    "naranja": (RGBColor(0xEB, 0x75, 0x1B), BLACK),
    "rojo": (RGBColor(0xD6, 0x28, 0x28), WHITE),
    # Valor fuera del criterio de aceptación que declara el informe: no es una condición,
    # por eso no lleva color de estado sino el rojo de valores críticos de la marca, en letra.
    "FUERA_CRITERIO": (WHITE, RGBColor(0xC0, 0x00, 0x00)),
}
NEUTRAL = (LIGHT_GRAY, TEXT)

SLIDE_W = 8.5
SLIDE_H = 11.0
MARGIN = 0.5
CONTENT_W = SLIDE_W - 2 * MARGIN
BAND_H = 0.55
BOTTOM = SLIDE_H - 0.6


class Runs(tuple):
    """Texto de celda en partes (texto, negrita), p. ej. una fecha con el año resaltado.

    `str()` devuelve el texto seguido, para estimar el alto de la celda.
    """

    def __new__(cls, *parts: tuple[str, bool]) -> Runs:
        return super().__new__(cls, parts)

    def __str__(self) -> str:
        return "".join(text for text, _ in self)


def tone(code: str | None) -> tuple[RGBColor, RGBColor]:
    return TONES.get(code or "", NEUTRAL)


def fmt_number(value: object, digits: int = 2) -> str:
    """Número con coma decimal y punto de miles, como en los informes de planta."""

    if value is None or isinstance(value, bool) or not isinstance(value, int | float):
        return "—" if value is None else str(value)
    if not math.isfinite(value):
        return "—"
    text = f"{value:,.{digits}f}"
    return text.replace(",", "\0").replace(".", ",").replace("\0", ".")


def fmt_date(value: str | None) -> str:
    if not value or len(value) < 10 or value[4] != "-":
        return value or "—"
    return f"{value[8:10]}/{value[5:7]}/{value[0:4]}"


def text_height(
    text: str, width_in: float, size_pt: float, spacing: float = 1.2, char_em: float = 0.56
) -> float:
    """Alto estimado (pulgadas) de un texto con ajuste de línea; conservador."""

    chars_per_line = max(8, int(width_in * 72 / (size_pt * char_em)))
    lines = 0
    for paragraph in text.split("\n"):
        lines += max(1, math.ceil(len(paragraph) / chars_per_line))
    return lines * size_pt * spacing / 72 + 0.08


def _set_run(
    run,
    size: float,
    color: RGBColor = TEXT,
    bold: bool = False,
    italic: bool = False,
    font: str = FONT,
) -> None:
    run.font.name = font
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = color


def _bullet(paragraph, char: str = "•", indent_in: float = 0.18) -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    p_pr.set("marL", str(int(Inches(indent_in))))
    p_pr.set("indent", str(-int(Inches(indent_in))))
    for tag in ("a:buNone", "a:buChar", "a:buFont"):
        for old in p_pr.findall(qn(tag)):
            p_pr.remove(old)
    font = etree.SubElement(p_pr, qn("a:buFont"))
    font.set("typeface", "Arial")
    bullet = etree.SubElement(p_pr, qn("a:buChar"))
    bullet.set("char", char)


def _label_values(
    series, values: list, mask: list[bool] | None, number_format: str, size: float = 7
) -> None:
    """Escribe el valor sobre los puntos de una serie de líneas.

    Sin máscara rotula todos los puntos con el número vivo de la gráfica (se actualiza si
    se editan los datos en PowerPoint); con máscara, solo los puntos marcados.
    """

    if mask is None:
        labels = series.data_labels
        labels.show_value = True
        labels.number_format = number_format
        labels.number_format_is_linked = False
        labels.position = XL_LABEL_POSITION.ABOVE
        labels.font.size = Pt(size)
        labels.font.name = CHART_FONT
        labels.font.color.rgb = TEXT
        return
    digits = len(number_format.split(".")[1]) if "." in number_format else 0
    for point, flagged in enumerate(mask):
        if not flagged or point >= len(values) or values[point] is None:
            continue
        label = series.points[point].data_label
        label.has_text_frame = True
        label.text_frame.text = fmt_number(values[point], digits)
        label.position = XL_LABEL_POSITION.ABOVE
        _set_run(label.text_frame.paragraphs[0].runs[0], size, TEXT, bold=True, font=CHART_FONT)


def _merge_down(table, first: int, last: int, column: int) -> None:
    """Combina celdas en vertical mostrando solo el texto de la primera.

    Al combinar, PowerPoint junta el texto de todas las celdas; por eso se vacían las
    absorbidas antes y se quitan después los párrafos vacíos que queden en la primera.
    """

    origin = table.cell(first, column)
    for row in range(first + 1, last + 1):
        spanned = table.cell(row, column).text_frame._txBody
        for paragraph in spanned.findall(qn("a:p"))[1:]:
            spanned.remove(paragraph)
        for run in spanned.findall(qn("a:p"))[0].findall(qn("a:r")):
            run.getparent().remove(run)
    origin.merge(table.cell(last, column))
    body = origin.text_frame._txBody
    for paragraph in body.findall(qn("a:p"))[1:]:
        if not paragraph.findall(qn("a:r")):
            body.remove(paragraph)


def _tick_skip(axis, every: int) -> None:
    """Rótulo cada `every` categorías (c:tickLblSkip, en su lugar del esquema)."""

    element = axis._element
    for old in element.findall(qn("c:tickLblSkip")):
        element.remove(old)
    skip = etree.SubElement(element, qn("c:tickLblSkip"))
    skip.set("val", str(every))
    following = element.find(qn("c:tickMarkSkip"))
    if following is None:
        following = element.find(qn("c:noMultiLvlLbl"))
    if following is not None:
        following.addprevious(skip)


@dataclass
class ChartSpec:
    """Gráfica de líneas por categorías (tendencias) o de dispersión (espectros)."""

    title: str
    kind: str  # "line" | "xy"
    categories: list[str] = field(default_factory=list)
    # line: (nombre, valores, color, rellenos_por_punto|None); xy: (nombre, [(x, y)], color, None)
    series: list[tuple[str, list, RGBColor, list[RGBColor | None] | None]] = field(
        default_factory=list
    )
    # Líneas de referencia: line → (nombre, valor y); xy → (nombre, valor x).
    references: list[tuple[str, float]] = field(default_factory=list)
    y_title: str = ""
    x_title: str = ""
    x_max: float | None = None
    number_format: str = "0.00"
    legend: bool = True
    title_size: float = 9
    # Valor escrito sobre cada punto (solo «line»). None: todos los puntos de las series de
    # datos; si no, una máscara por serie con los puntos que se rotulan (None = ninguno).
    label_masks: list[list[bool] | None] | None = None
    data_labels: bool = True
    # Rótulo del eje de categorías cada n categorías (muchas fechas); None: automático.
    tick_skip: int | None = None
    # Paso del eje de valores y su formato; None: automático y `number_format`.
    y_major: float | None = None
    axis_format: str | None = None
    # Letra de ejes, leyenda y valores (pt); más grande en las gráficas de hoja completa.
    text_size: float = 7


class Deck:
    def __init__(self, footer: str) -> None:
        self.prs = Presentation()
        self.prs.slide_width = Inches(SLIDE_W)
        self.prs.slide_height = Inches(SLIDE_H)
        self.footer = footer
        self.slide = None
        self.y = 0.0
        self.page_title = ""
        self.page_subtitle = ""
        self.page_badge: tuple[str, str | None] | None = None

    # --- páginas ---------------------------------------------------------------

    def _blank(self):
        return self.prs.slides.add_slide(self.prs.slide_layouts[6])

    def _rect(self, slide, left, top, width, height, color: RGBColor):
        shape = slide.shapes.add_shape(
            MSO_SHAPE.RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(height)
        )
        shape.fill.solid()
        shape.fill.fore_color.rgb = color
        shape.line.fill.background()
        shape.shadow.inherit = False
        return shape

    def _text(
        self,
        slide,
        left,
        top,
        width,
        height,
        text,
        size,
        color=TEXT,
        bold=False,
        italic=False,
        align=PP_ALIGN.LEFT,
        anchor=MSO_ANCHOR.TOP,
        font=FONT,
    ):
        box = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
        frame = box.text_frame
        frame.word_wrap = True
        frame.vertical_anchor = anchor
        frame.margin_left = frame.margin_right = Inches(0.02)
        frame.margin_top = frame.margin_bottom = Inches(0.02)
        for index, line in enumerate(text.split("\n")):
            paragraph = frame.paragraphs[0] if index == 0 else frame.add_paragraph()
            paragraph.alignment = align
            _set_run(paragraph.add_run(), size, color, bold, italic, font)
            paragraph.runs[0].text = line
        return box

    def _badge(self, slide, left, top, width, height, label: str, code: str | None, size=10):
        fill, ink = tone(code)
        shape = slide.shapes.add_shape(
            MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(height)
        )
        shape.fill.solid()
        shape.fill.fore_color.rgb = fill
        shape.line.color.rgb = BLACK if code in ("PRECAUCION", "amarillo") else fill
        shape.line.width = Pt(1.25)
        shape.shadow.inherit = False
        frame = shape.text_frame
        frame.margin_left = frame.margin_right = Inches(0.04)
        frame.vertical_anchor = MSO_ANCHOR.MIDDLE
        paragraph = frame.paragraphs[0]
        paragraph.alignment = PP_ALIGN.CENTER
        run = paragraph.add_run()
        run.text = label
        _set_run(run, size, ink, bold=True)
        return shape

    def _band(self, slide) -> None:
        self._rect(slide, 0, 0, SLIDE_W, BAND_H, BLUE)
        box = slide.shapes.add_textbox(Inches(MARGIN), Inches(0.08), Inches(5.5), Inches(0.4))
        frame = box.text_frame
        frame.vertical_anchor = MSO_ANCHOR.MIDDLE
        paragraph = frame.paragraphs[0]
        for text, bold in (("Energía que ", False), ("Sostiene", True), (" lo que Somos", False)):
            run = paragraph.add_run()
            run.text = text
            _set_run(run, 12, WHITE, bold=bold)
        if ISOTIPO.exists():
            slide.shapes.add_picture(
                str(ISOTIPO), Inches(SLIDE_W - MARGIN - 0.4), Inches(0.075), height=Inches(0.4)
            )

    def cover(
        self, eyebrow: str, lines: Sequence[str], details: Sequence[str], warning: str | None = None
    ):
        slide = self._blank()
        self._rect(slide, 0, 0, SLIDE_W, SLIDE_H, BLUE)
        if ISOTIPO.exists():
            slide.shapes.add_picture(
                str(ISOTIPO), Inches(MARGIN + 0.1), Inches(0.9), height=Inches(1.1)
            )
        self._text(slide, MARGIN + 0.1, 2.3, CONTENT_W, 0.4, eyebrow, 14, LIGHT_BLUE, bold=True)
        top = 2.8
        for index, line in enumerate(lines):
            size = 34 if index == 0 else 22
            self._text(slide, MARGIN + 0.1, top, CONTENT_W, 0.7, line, size, WHITE, bold=True)
            top += 0.62 if index == 0 else 0.45
        top += 0.4
        self._rect(slide, MARGIN + 0.1, top, 1.2, 0.06, GREEN)
        top += 0.3
        for line in details:
            height = text_height(line, CONTENT_W - 0.2, 12)
            self._text(slide, MARGIN + 0.1, top, CONTENT_W - 0.2, height, line, 12, WHITE)
            top += height + 0.04
        if warning:
            self._badge(
                slide, MARGIN + 0.1, top + 0.2, CONTENT_W - 0.2, 0.5, warning, "amarillo", 11
            )
        box = slide.shapes.add_textbox(
            Inches(MARGIN + 0.1), Inches(SLIDE_H - 1.0), Inches(6), Inches(0.4)
        )
        paragraph = box.text_frame.paragraphs[0]
        for text, bold in (("Energía que ", False), ("Sostiene", True), (" lo que Somos", False)):
            run = paragraph.add_run()
            run.text = text
            _set_run(run, 14, WHITE, bold=bold)
        self.slide = None

    def page(
        self,
        title: str,
        subtitle: str = "",
        badge: tuple[str, str | None] | None = None,
        continuation: bool = False,
    ) -> None:
        slide = self._blank()
        self._band(slide)
        self.slide = slide
        self.page_title, self.page_subtitle, self.page_badge = title, subtitle, badge
        badge_w = 2.2 if badge else 0
        heading = title + (" (continuación)" if continuation else "")
        title_h = text_height(heading, CONTENT_W - badge_w - 0.1, 17, char_em=0.72)
        self._text(
            slide,
            MARGIN,
            0.75,
            CONTENT_W - badge_w - 0.1,
            title_h,
            heading,
            17,
            DARK_BLUE,
            bold=True,
        )
        if badge:
            self._badge(
                slide, SLIDE_W - MARGIN - badge_w, 0.78, badge_w, 0.36, badge[0], badge[1], 10
            )
        self.y = 0.75 + max(title_h, 0.4)
        if subtitle:
            self._text(slide, MARGIN, self.y, CONTENT_W, 0.3, subtitle, 11, GRAY, bold=True)
            self.y += 0.32
        self._rect(slide, MARGIN, self.y + 0.02, CONTENT_W, 0.02, LIGHT_GRAY)
        self.y += 0.14

    def ensure(self, height: float) -> None:
        if self.slide is None or self.y + height > BOTTOM:
            self.page(
                self.page_title,
                self.page_subtitle,
                self.page_badge,
                continuation=self.slide is not None,
            )

    # --- bloques ---------------------------------------------------------------

    def heading(
        self, text: str, badge: tuple[str, str | None] | None = None, keep: float = 0.8
    ) -> None:
        badge_w = 2.3 if badge else 0
        self.ensure(0.38 + keep)
        self._rect(self.slide, MARGIN, self.y + 0.05, 0.06, 0.26, BLUE)
        self._text(
            self.slide,
            MARGIN + 0.14,
            self.y + 0.02,
            CONTENT_W - 2,
            0.32,
            text.upper(),
            12,
            DARK_BLUE,
            bold=True,
        )
        if badge:
            self._badge(
                self.slide,
                SLIDE_W - MARGIN - badge_w,
                self.y + 0.03,
                badge_w,
                0.28,
                badge[0],
                badge[1],
                9,
            )
        self.y += 0.4

    def paragraph(
        self,
        text: str,
        size: float = 9.5,
        color: RGBColor = TEXT,
        italic: bool = False,
        bold: bool = False,
        keep: float = 0.0,
    ) -> None:
        """Párrafo; `keep` reserva espacio para el bloque que sigue (subtítulos sin huérfanos)."""

        height = text_height(text, CONTENT_W, size)
        self.ensure(height + keep)
        self._text(self.slide, MARGIN, self.y, CONTENT_W, height, text, size, color, bold, italic)
        self.y += height + 0.05

    def bullets(self, items: Sequence[str], size: float = 9.5, color: RGBColor = TEXT) -> None:
        for item in items:
            height = text_height(item, CONTENT_W - 0.2, size)
            self.ensure(height)
            box = self.slide.shapes.add_textbox(
                Inches(MARGIN), Inches(self.y), Inches(CONTENT_W), Inches(height)
            )
            frame = box.text_frame
            frame.word_wrap = True
            frame.margin_left = frame.margin_right = Inches(0.02)
            frame.margin_top = frame.margin_bottom = Inches(0.01)
            paragraph = frame.paragraphs[0]
            _bullet(paragraph)
            run = paragraph.add_run()
            run.text = item
            _set_run(run, size, color)
            self.y += height + 0.02
        self.y += 0.04

    def badges(self, items: Sequence[tuple[str, str | None]], width: float = 1.5) -> None:
        self.ensure(0.4)
        left = MARGIN
        for label, code in items:
            if left + width > SLIDE_W - MARGIN:
                self.y += 0.38
                self.ensure(0.4)
                left = MARGIN
            self._badge(self.slide, left, self.y, width - 0.08, 0.3, label, code, 9)
            left += width
        self.y += 0.42

    def table(
        self,
        headers: Sequence[str],
        rows: Sequence[Sequence[str]],
        widths: Sequence[float],
        fills: Callable[[int, int, str], str | None] | None = None,
        size: float = 8.5,
        group_rows: set[int] | None = None,
        align_right: set[int] | None = None,
        merge_key: Callable[[int, int], str | None] | None = None,
    ) -> None:
        """Tabla que se parte por filas entre páginas, repitiendo el encabezado.

        `fills(fila, columna, texto)` devuelve el código de estado que colorea la celda.
        `group_rows` son filas de subtítulo que ocupan toda la fila.
        `merge_key(fila, columna)`: filas seguidas con la misma clave combinan esa celda
        (p. ej. la condición que la contratista declara para un grupo de ensayos).
        """

        scale = CONTENT_W / sum(widths)
        widths = [w * scale for w in widths]
        group_rows = group_rows or set()
        align_right = align_right or set()

        def row_height(cells: Sequence[str], header: bool = False, group: bool = False) -> float:
            if group:
                return max(0.26, text_height(str(cells[0]), CONTENT_W - 0.12, size, 1.3) + 0.06)
            heights = [
                text_height(str(c), w - 0.12, size, 1.3)
                for c, w in zip(cells, widths, strict=False)
            ]
            minimum = 0.3 if header else 0.26
            return max(minimum, max(heights) + 0.06)

        header_h = row_height(headers, True)
        index = 0
        while index < len(rows):
            self.ensure(header_h + row_height(rows[index], group=index in group_rows))
            available = BOTTOM - self.y - header_h
            chunk: list[int] = []
            used = 0.0
            while index < len(rows):
                h = row_height(rows[index], group=index in group_rows)
                if chunk and used + h > available:
                    break
                chunk.append(index)
                used += h
                index += 1
            heights = [header_h] + [row_height(rows[i], group=i in group_rows) for i in chunk]
            shape = self.slide.shapes.add_table(
                len(chunk) + 1,
                len(headers),
                Inches(MARGIN),
                Inches(self.y),
                Inches(CONTENT_W),
                Inches(sum(heights)),
            )
            table = shape.table
            table.first_row = True
            table.horz_banding = False
            for c, w in enumerate(widths):
                table.columns[c].width = Inches(w)
            for r, h in enumerate(heights):
                table.rows[r].height = Inches(h)
            for c, text in enumerate(headers):
                self._cell(table.cell(0, c), text, size, DARK_BLUE, WHITE, bold=True)
            for r, source in enumerate(chunk, start=1):
                cells = rows[source]
                if source in group_rows:
                    first = table.cell(r, 0)
                    first.merge(table.cell(r, len(headers) - 1))
                    self._cell(first, cells[0], size, LIGHT_GRAY, DARK_BLUE, bold=True)
                    continue
                base = WHITE
                for c, text in enumerate(cells):
                    code = fills(source, c, text) if fills else None
                    if code:
                        fill, ink = tone(code)
                        self._cell(
                            table.cell(r, c),
                            text,
                            size,
                            fill,
                            ink,
                            bold=True,
                            align=PP_ALIGN.CENTER,
                        )
                    else:
                        self._cell(
                            table.cell(r, c),
                            text,
                            size,
                            base,
                            TEXT,
                            align=PP_ALIGN.RIGHT if c in align_right else PP_ALIGN.LEFT,
                        )
            if merge_key:
                for c in range(len(headers)):
                    start = 0
                    while start < len(chunk):
                        key = merge_key(chunk[start], c)
                        end = start
                        while (
                            key is not None
                            and end + 1 < len(chunk)
                            and chunk[end + 1] not in group_rows
                            and merge_key(chunk[end + 1], c) == key
                        ):
                            end += 1
                        if end > start:
                            _merge_down(table, start + 1, end + 1, c)
                        start = end + 1
            self.y += sum(heights) + 0.12

    def _cell(
        self,
        cell,
        text: str | Runs,
        size: float,
        fill: RGBColor,
        ink: RGBColor,
        bold: bool = False,
        align=PP_ALIGN.LEFT,
    ) -> None:
        cell.fill.solid()
        cell.fill.fore_color.rgb = fill
        cell.margin_left = cell.margin_right = Inches(0.05)
        cell.margin_top = cell.margin_bottom = Inches(0.02)
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        frame = cell.text_frame
        frame.word_wrap = True
        paragraph = frame.paragraphs[0]
        paragraph.alignment = align
        for run in list(paragraph.runs):
            run._r.getparent().remove(run._r)
        parts = text if isinstance(text, Runs) else ((text, False),)
        for part, strong in parts:
            run = paragraph.add_run()
            run.text = part
            _set_run(run, size, ink, bold=bold or strong)
        # Una celda vacía toma la altura de la marca de fin de párrafo (18 pt por defecto).
        paragraph._p.get_or_add_endParaRPr().set("sz", str(int(size * 100)))

    def charts(self, specs: Sequence[ChartSpec], per_row: int = 2, height: float = 2.5) -> None:
        width = (CONTENT_W - 0.15 * (per_row - 1)) / per_row
        for start in range(0, len(specs), per_row):
            self.ensure(height)
            for offset, spec in enumerate(specs[start : start + per_row]):
                left = MARGIN + offset * (width + 0.15)
                self._chart(spec, left, self.y, width, height)
            self.y += height + 0.15

    def _chart(self, spec: ChartSpec, left: float, top: float, width: float, height: float) -> None:
        if spec.kind == "line":
            data = CategoryChartData()
            data.categories = spec.categories
            for name, values, _color, _markers in spec.series:
                data.add_series(name, values)
            for name, value in spec.references:
                data.add_series(name, [value] * len(spec.categories))
            chart_type = XL_CHART_TYPE.LINE_MARKERS
        else:
            data = XyChartData()
            for name, points, _color, _markers in spec.series:
                series = data.add_series(name)
                for x, y in points:
                    series.add_data_point(x, y)
            top_y = max((y for _, pts, _, _ in spec.series for _, y in pts), default=1.0) or 1.0
            for offset, (name, x) in enumerate(spec.references):
                series = data.add_series(name)
                series.add_data_point(x, 0)
                # Sin leyenda, alturas escalonadas para que los rótulos no se monten.
                rise = 1.05 if spec.legend else 1.05 - 0.13 * (offset % 4)
                series.add_data_point(x, top_y * rise)
            chart_type = XL_CHART_TYPE.XY_SCATTER_LINES_NO_MARKERS

        graphic = self.slide.shapes.add_chart(
            chart_type, Inches(left), Inches(top), Inches(width), Inches(height), data
        )
        chart = graphic.chart
        chart.font.name = CHART_FONT
        chart.font.size = Pt(spec.text_size)
        chart.has_title = True
        chart.chart_title.text_frame.text = spec.title
        title_run = chart.chart_title.text_frame.paragraphs[0].runs[0]
        _set_run(title_run, spec.title_size, DARK_BLUE, bold=True, font=CHART_FONT)
        chart.has_legend = spec.legend
        if spec.legend:
            chart.legend.position = XL_LEGEND_POSITION.BOTTOM
            chart.legend.include_in_layout = False
            chart.legend.font.size = Pt(spec.text_size)
        value_axis = chart.value_axis
        value_axis.has_major_gridlines = True
        value_axis.major_gridlines.format.line.color.rgb = LIGHT_GRAY
        value_axis.tick_labels.font.size = Pt(spec.text_size)
        value_axis.tick_labels.number_format = spec.axis_format or spec.number_format
        if spec.y_major:
            value_axis.major_unit = spec.y_major
        value_axis.tick_labels.number_format_is_linked = False
        if spec.y_title:
            value_axis.has_title = True
            value_axis.axis_title.text_frame.text = spec.y_title
            _set_run(
                value_axis.axis_title.text_frame.paragraphs[0].runs[0],
                spec.text_size,
                GRAY,
                font=CHART_FONT,
            )
        category_axis = chart.category_axis
        category_axis.tick_labels.font.size = Pt(spec.text_size)
        # Con valores negativos (dB) las etiquetas quedarían arriba: siempre al pie.
        category_axis.tick_label_position = XL_TICK_LABEL_POSITION.LOW
        if spec.kind == "line" and spec.tick_skip and spec.tick_skip > 1:
            _tick_skip(category_axis, spec.tick_skip)
        if spec.kind == "xy" and spec.x_max:
            category_axis.minimum_scale = 0
            category_axis.maximum_scale = spec.x_max
        if spec.x_title:
            category_axis.has_title = True
            category_axis.axis_title.text_frame.text = spec.x_title
            _set_run(
                category_axis.axis_title.text_frame.paragraphs[0].runs[0],
                spec.text_size,
                GRAY,
                font=CHART_FONT,
            )

        plot = chart.plots[0]
        for index, (_name, values, color, markers) in enumerate(spec.series):
            series = plot.series[index]
            # Curva suave que pasa exactamente por cada medición: no cambia ni oculta valores.
            series.smooth = True
            series.format.line.color.rgb = color
            if spec.kind == "line" and spec.data_labels:
                mask = (
                    None
                    if spec.label_masks is None
                    else (spec.label_masks[index] if index < len(spec.label_masks) else [])
                )
                _label_values(series, values, mask, spec.number_format, spec.text_size)
            series.format.line.width = Pt(
                (1.5 if spec.text_size <= 7 else 2.25) if spec.kind == "line" else 1.0
            )
            if spec.kind == "line":
                series.marker.style = XL_MARKER_STYLE.CIRCLE
                series.marker.size = 6 if spec.text_size <= 7 else 9
                series.marker.format.fill.solid()
                series.marker.format.fill.fore_color.rgb = color
                series.marker.format.line.color.rgb = color
                for point, fill in enumerate(markers or []):
                    if fill is None:
                        continue
                    marker = series.points[point].marker
                    marker.style = XL_MARKER_STYLE.CIRCLE
                    marker.size = 7 if spec.text_size <= 7 else 10
                    marker.format.fill.solid()
                    marker.format.fill.fore_color.rgb = fill
                    marker.format.line.color.rgb = color
        for offset in range(len(spec.references)):
            series = plot.series[len(spec.series) + offset]
            series.smooth = False
            series.format.line.color.rgb = GRAY if spec.kind == "xy" else RGBColor(0xC0, 0x00, 0x00)
            series.format.line.width = Pt(1)
            series.format.line.dash_style = MSO_LINE_DASH_STYLE.DASH
            if spec.kind == "line":
                series.marker.style = XL_MARKER_STYLE.NONE
            elif not spec.legend:
                # Sin leyenda, cada línea de referencia lleva su nombre en el extremo superior.
                label = series.points[1].data_label
                label.has_text_frame = True
                label.text_frame.text = spec.references[offset][0]
                label.position = XL_LABEL_POSITION.RIGHT
                _set_run(
                    label.text_frame.paragraphs[0].runs[0], spec.text_size, GRAY, font=CHART_FONT
                )

    # --- cierre ----------------------------------------------------------------

    def save(self) -> bytes:
        slides = list(self.prs.slides)
        total = len(slides)
        stamp = datetime.now().strftime("%d/%m/%Y")
        for number, slide in enumerate(slides, start=1):
            if number == 1:
                continue
            self._text(
                slide,
                MARGIN,
                SLIDE_H - 0.45,
                5.5,
                0.25,
                f"{self.footer} · Generado el {stamp}",
                7.5,
                GRAY,
            )
            self._text(
                slide,
                SLIDE_W - MARGIN - 1.5,
                SLIDE_H - 0.45,
                1.5,
                0.25,
                f"Página {number} de {total}",
                7.5,
                GRAY,
                align=PP_ALIGN.RIGHT,
            )
        buffer = io.BytesIO()
        self.prs.save(buffer)
        return buffer.getvalue()


def emu(inches: float) -> Emu:
    return Emu(int(Inches(inches)))
