"""Diapositivas horizontales 16:9 con posiciones fijas, al estilo del resumen de GECELCA.

Cada hoja tiene su maqueta fija (texto a la izquierda; tabla, imagen y gráfica a la
derecha; insignia de condición abajo). El texto se ajusta a su recuadro bajando el
tamaño de letra y, si aun así no cabe, se corta en una frase completa con «…»: nada
se sale de la hoja. Reutiliza los ayudantes de `pptx_kit` (marca, tablas, gráficas).
"""

from __future__ import annotations

import io
import re
from collections.abc import Callable, Sequence
from datetime import datetime

from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

from app.reports.pptx_kit import (
    BAND_H,
    BLACK,
    BLUE,
    DARK_BLUE,
    GRAY,
    GREEN,
    ISOTIPO,
    LIGHT_BLUE,
    LIGHT_GRAY,
    TEXT,
    WHITE,
    ChartSpec,
    Deck,
    _bullet,
    _merge_down,
    _set_run,
    text_height,
    tone,
)

W = 13.333
H = 7.5
MARGIN = 0.5
FOOTER_Y = H - 0.38


# Fin de frase: punto (o punto y coma) seguido de mayúscula; no corta siglas como «D.C.» o «I.P.».
_SENTENCE_END = re.compile(r"(?<!\b[A-ZÁÉÍÓÚÑ]\.)(?<=[.;])\s+(?=[A-ZÁÉÍÓÚÑ¿¡(«\"])")


def split_sentences(text: str) -> list[str]:
    return [part.strip() for part in _SENTENCE_END.split(text) if part.strip()]


def paragraphs_height(items: Sequence[tuple[str, bool]], width: float, size: float) -> float:
    """Alto estimado de varios párrafos en un cuadro: líneas, espacio tras cada párrafo y
    los márgenes del cuadro una sola vez (`text_height` los suma a cada párrafo)."""

    if not items:
        return 0.0
    margin = text_height("", 1.0, size, 1.25) - size * 1.25 / 72
    return margin + sum(
        text_height(t, width - (0.22 if b else 0.04), size, 1.25) - margin + size * 0.5 / 72
        for t, b in items
    )


def fit_paragraphs(
    paragraphs: Sequence[tuple[str, bool]],
    width: float,
    height: float,
    largest: float = 12,
    smallest: float = 8,
) -> tuple[list[tuple[str, bool]], float]:
    """Tamaño de letra con el que caben los párrafos; si ni el menor alcanza, recorta.

    `paragraphs` son (texto, es_viñeta). El recorte quita párrafos del final y corta
    el último en una frase completa, terminando en «…».
    """

    def total(items: Sequence[tuple[str, bool]], size: float) -> float:
        return paragraphs_height(items, width, size)

    size = largest
    while size >= smallest:
        if total(paragraphs, size) <= height:
            return list(paragraphs), size
        size -= 0.5
    size = smallest
    kept: list[tuple[str, bool]] = []
    for text, bullet in paragraphs:
        if total([*kept, (text, bullet)], size) <= height:
            kept.append((text, bullet))
            continue
        sentences = split_sentences(text)
        piece = ""
        for sentence in sentences:
            candidate = f"{piece} {sentence}".strip()
            if total([*kept, (candidate + " …", bullet)], size) > height:
                break
            piece = candidate
        if piece:
            kept.append((piece + " …", bullet))
        break
    return kept, size


class Slides(Deck):
    """Presentación horizontal 16:9; cada método dibuja en coordenadas fijas (pulgadas)."""

    def __init__(self, footer: str) -> None:
        super().__init__(footer)
        self.prs.slide_width = Inches(W)
        self.prs.slide_height = Inches(H)

    # --- hojas ---------------------------------------------------------------

    def _band_wide(self, slide) -> None:
        self._rect(slide, 0, 0, W, BAND_H, BLUE)
        box = slide.shapes.add_textbox(Inches(MARGIN), Inches(0.08), Inches(7), Inches(0.4))
        frame = box.text_frame
        frame.vertical_anchor = MSO_ANCHOR.MIDDLE
        paragraph = frame.paragraphs[0]
        for text, bold in (("Energía que ", False), ("Sostiene", True), (" lo que Somos", False)):
            run = paragraph.add_run()
            run.text = text
            _set_run(run, 14, WHITE, bold=bold)
        if ISOTIPO.exists():
            slide.shapes.add_picture(
                str(ISOTIPO), Inches(W - MARGIN - 0.42), Inches(0.065), height=Inches(0.42)
            )

    def cover_wide(
        self, lines: Sequence[str], details: Sequence[str] = (), warning: str | None = None
    ):
        slide = self._blank()
        self._rect(slide, 0, 0, W, H, BLUE)
        if ISOTIPO.exists():
            slide.shapes.add_picture(str(ISOTIPO), Inches(0.9), Inches(0.8), height=Inches(1.2))
        top = 2.6
        sizes = [44, 26, 40, 40]
        for index, line in enumerate(lines):
            size = sizes[min(index, len(sizes) - 1)]
            self._text(slide, 0.9, top, 11, size / 60, line, size, WHITE, bold=True)
            top += size / 55 + 0.05
        top += 0.25
        for line in details:
            self._text(slide, 0.95, top, 11, 0.32, line, 13, LIGHT_BLUE)
            top += 0.32
        if warning:
            self._badge(slide, 0.95, top + 0.15, 7.5, 0.45, warning, "amarillo", 12)
        self.slide = None

    def closing(self) -> None:
        slide = self._blank()
        self._rect(slide, 0, 0, W, H, BLUE)
        if ISOTIPO.exists():
            slide.shapes.add_picture(
                str(ISOTIPO), Inches(W / 2 - 0.9), Inches(2.2), height=Inches(1.8)
            )
        box = slide.shapes.add_textbox(Inches(0), Inches(4.3), Inches(W), Inches(0.6))
        paragraph = box.text_frame.paragraphs[0]
        paragraph.alignment = PP_ALIGN.CENTER
        for text, bold in (("Energía que ", False), ("Sostiene", True), (" lo que Somos", False)):
            run = paragraph.add_run()
            run.text = text
            _set_run(run, 24, WHITE, bold=bold)
        self.slide = None

    def sheet(self, title: str, subtitle: str = "", note: str = "") -> float:
        """Hoja con banda, título centrado y subtítulo (p. ej. el motor). Devuelve la y libre."""

        slide = self._blank()
        self._band_wide(slide)
        self.slide = slide
        self._text(
            slide,
            MARGIN,
            0.68,
            W - 2 * MARGIN,
            0.55,
            title,
            26,
            TEXT,
            bold=True,
            align=PP_ALIGN.CENTER,
        )
        y = 1.22
        if subtitle:
            self._text(
                slide,
                MARGIN,
                y,
                W - 2 * MARGIN,
                0.4,
                subtitle,
                18,
                TEXT,
                bold=True,
                align=PP_ALIGN.CENTER,
            )
            y += 0.42
        if note:
            self._text(
                slide,
                MARGIN,
                y,
                W - 2 * MARGIN,
                0.28,
                note,
                10,
                DARK_BLUE,
                bold=True,
                align=PP_ALIGN.CENTER,
            )
            y += 0.3
        return y + 0.12

    # --- bloques en posición fija ---------------------------------------------

    def text_at(
        self,
        left: float,
        top: float,
        width: float,
        height: float,
        paragraphs: Sequence[tuple[str, bool]],
        largest: float = 12,
        smallest: float = 8,
        color: RGBColor = TEXT,
        headings: set[int] | None = None,
    ) -> float:
        """Párrafos (texto, viñeta) ajustados al recuadro; `headings` van en negrita azul.

        Devuelve la altura estimada que ocupan, para colocar debajo lo siguiente.
        """

        kept, size = fit_paragraphs(paragraphs, width, height, largest, smallest)
        used = paragraphs_height(kept, width, size)
        box = self.slide.shapes.add_textbox(
            Inches(left), Inches(top), Inches(width), Inches(height)
        )
        frame = box.text_frame
        frame.word_wrap = True
        frame.margin_left = frame.margin_right = Inches(0.02)
        frame.margin_top = frame.margin_bottom = Inches(0.02)
        headings = headings or set()
        for index, (text, bullet) in enumerate(kept):
            paragraph = frame.paragraphs[0] if index == 0 else frame.add_paragraph()
            paragraph.alignment = PP_ALIGN.LEFT if bullet else PP_ALIGN.JUSTIFY
            paragraph.space_after = Pt(size * 0.5)
            if bullet:
                _bullet(paragraph)
            run = paragraph.add_run()
            run.text = text
            heading = index in headings
            _set_run(run, size, DARK_BLUE if heading else color, bold=heading)
        return min(used, height)

    def table_at(
        self,
        left: float,
        top: float,
        width: float,
        max_height: float,
        headers: Sequence[str],
        rows: Sequence[Sequence[str]],
        widths: Sequence[float],
        fills: Callable[[int, int, str], str | None] | None = None,
        size: float = 8.5,
        merge_key: Callable[[int, int], str | None] | None = None,
        group_rows: set[int] | None = None,
        align_right: set[int] | None = None,
        title: str | None = None,
        padding: float = 0.06,
        center: set[int] | None = None,
        highlight: set[int] | None = None,
        rules: bool = False,
        strong: set[int] | None = None,
    ) -> float:
        """Tabla en una sola pieza; baja la letra hasta que cabe en `max_height`. Devuelve su alto.

        `padding`: aire de cada fila (pulgadas) sobre el alto de sus líneas. `center`:
        columnas centradas. `highlight`: columnas resaltadas en azul claro (los datos más
        importantes). `rules`: línea horizontal bajo cada fila. `strong`: columnas en
        negrita azul oscuro (p. ej. el nombre de la variable).
        """

        center = center or set()
        strong = strong or set()
        highlight = highlight or set()

        scale = width / sum(widths)
        widths = [w * scale for w in widths]
        group_rows = group_rows or set()
        align_right = align_right or set()
        title_h = 0.28 if title else 0.0
        font, heights = _table_layout(
            width, max_height - title_h, headers, rows, widths, size, group_rows, padding
        )
        if title:
            self._rect(self.slide, left, top, width, title_h, LIGHT_GRAY)
            self._text(
                self.slide,
                left + 0.06,
                top + 0.02,
                width - 0.1,
                title_h - 0.02,
                title,
                font + 0.5,
                DARK_BLUE,
                bold=True,
                anchor=MSO_ANCHOR.MIDDLE,
            )
        shape = self.slide.shapes.add_table(
            len(rows) + 1,
            len(headers),
            Inches(left),
            Inches(top + title_h),
            Inches(width),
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
            self._cell(
                table.cell(0, c), text, font, DARK_BLUE, WHITE, bold=True, align=PP_ALIGN.CENTER
            )
        for r, cells in enumerate(rows, start=1):
            if r - 1 in group_rows:
                first = table.cell(r, 0)
                first.merge(table.cell(r, len(headers) - 1))
                self._cell(first, cells[0], font, LIGHT_GRAY, DARK_BLUE, bold=True)
                continue
            for c, text in enumerate(cells):
                code = fills(r - 1, c, text) if fills else None
                if code:
                    fill, ink = tone(code)
                    self._cell(
                        table.cell(r, c), text, font, fill, ink, bold=True, align=PP_ALIGN.CENTER
                    )
                else:
                    self._cell(
                        table.cell(r, c),
                        text,
                        font,
                        LIGHT_BLUE if c in highlight else WHITE,
                        BLACK if c in highlight else DARK_BLUE if c in strong else TEXT,
                        bold=c in strong,
                        align=PP_ALIGN.CENTER
                        if c in center
                        else PP_ALIGN.RIGHT
                        if c in align_right
                        else PP_ALIGN.LEFT,
                    )
        if rules:
            for r in range(1, len(rows) + 1):
                for c in range(len(headers)):
                    _bottom_rule(table.cell(r, c))
        if merge_key:
            for c in range(len(headers)):
                start = 0
                while start < len(rows):
                    key = merge_key(start, c)
                    end = start
                    while (
                        key is not None
                        and end + 1 < len(rows)
                        and end + 1 not in group_rows
                        and merge_key(end + 1, c) == key
                    ):
                        end += 1
                    if end > start:
                        _merge_down(table, start + 1, end + 1, c)
                    start = end + 1
        return sum(heights) + title_h

    @staticmethod
    def table_font(
        width: float,
        max_height: float,
        headers: Sequence[str],
        rows: Sequence[Sequence[str]],
        widths: Sequence[float],
        size: float = 8.5,
        title: str | None = None,
        padding: float = 0.06,
        group_rows: set[int] | None = None,
    ) -> float:
        """Letra con que `table_at` dibujaría la tabla; para igualar dos tablas de una hoja."""

        scale = width / sum(widths)
        return _table_layout(
            width,
            max_height - (0.28 if title else 0.0),
            headers,
            rows,
            [w * scale for w in widths],
            size,
            group_rows or set(),
            padding,
        )[0]

    def chart_at(
        self, spec: ChartSpec, left: float, top: float, width: float, height: float
    ) -> None:
        self._chart(spec, left, top, width, height)

    def comment_box(
        self, left: float, top: float, width: float, height: float, title: str = "Comentarios"
    ) -> None:
        """Recuadro en blanco con su título, para escribir en PowerPoint al revisar el informe."""

        shape = self.slide.shapes.add_shape(
            MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(height)
        )
        shape.adjustments[0] = 0.04
        shape.fill.solid()
        shape.fill.fore_color.rgb = WHITE
        shape.line.color.rgb = GRAY
        shape.line.width = Pt(0.75)
        shape.shadow.inherit = False
        frame = shape.text_frame
        frame.word_wrap = True
        frame.vertical_anchor = MSO_ANCHOR.TOP
        frame.margin_left = frame.margin_right = Inches(0.12)
        frame.margin_top = Inches(0.08)
        heading = frame.paragraphs[0]
        heading.alignment = PP_ALIGN.LEFT
        run = heading.add_run()
        run.text = title
        _set_run(run, 12, DARK_BLUE, bold=True)
        # Párrafo vacío donde se escribe (con la letra del texto, no la del título).
        line = frame.add_paragraph()
        line.alignment = PP_ALIGN.LEFT
        line._p.get_or_add_endParaRPr().set("sz", "1200")

    def image_at(
        self,
        content: bytes,
        left: float,
        top: float,
        width: float,
        height: float,
        caption: str = "",
    ) -> None:
        """Imagen del informe original, ajustada al recuadro sin deformarla, con su fuente."""

        caption_h = 0.22 if caption else 0.0
        picture = self.slide.shapes.add_picture(io.BytesIO(content), Inches(left), Inches(top))
        ratio = picture.width / picture.height
        box_w, box_h = width, height - caption_h
        if box_w / box_h > ratio:
            new_h, new_w = box_h, box_h * ratio
        else:
            new_w, new_h = box_w, box_w / ratio
        picture.width, picture.height = Inches(new_w), Inches(new_h)
        picture.left = Inches(left + (width - new_w) / 2)
        picture.top = Inches(top)
        picture.line.color.rgb = LIGHT_GRAY
        if caption:
            self._text(
                self.slide,
                left,
                top + new_h + 0.02,
                width,
                caption_h,
                caption,
                8,
                GRAY,
                italic=True,
                align=PP_ALIGN.CENTER,
            )

    def status_badge(self, label: str, code: str | None, caption: str) -> None:
        """Insignia grande de condición abajo a la derecha, como en el resumen de GECELCA."""

        self._text(
            self.slide,
            W - MARGIN - 3.0,
            H - 1.25,
            3.0,
            0.25,
            caption,
            8.5,
            GRAY,
            align=PP_ALIGN.CENTER,
        )
        self._badge(self.slide, W - MARGIN - 3.0, H - 0.98, 3.0, 0.55, label, code, 20)

    # --- cierre ----------------------------------------------------------------

    def save(self) -> bytes:
        slides = list(self.prs.slides)
        total = len(slides)
        stamp = datetime.now().strftime("%d/%m/%Y")
        for number, slide in enumerate(slides, start=1):
            if number in (1, total) and _is_full_blue(slide):
                continue
            self._text(
                slide, MARGIN, FOOTER_Y, 7, 0.25, f"{self.footer} · Generado el {stamp}", 8, GRAY
            )
            self._text(
                slide,
                W - MARGIN - 4.4,
                FOOTER_Y,
                0.9,
                0.25,
                f"{number}/{total}",
                8,
                GRAY,
                align=PP_ALIGN.LEFT,
            )
        buffer = io.BytesIO()
        self.prs.save(buffer)
        return buffer.getvalue()


def _bottom_rule(cell, color: str = "7F7F7F", width_pt: float = 0.75) -> None:
    """Línea horizontal bajo la celda (separa las filas de la tabla)."""

    props = cell._tc.get_or_add_tcPr()
    for old in props.findall(qn("a:lnB")):
        props.remove(old)
    line = props.makeelement(qn("a:lnB"), {"w": str(int(width_pt * 12700)), "cmpd": "sng"})
    fill = line.makeelement(qn("a:solidFill"), {})
    fill.append(fill.makeelement(qn("a:srgbClr"), {"val": color}))
    line.append(fill)
    # Las líneas van antes del relleno de la celda (orden del esquema de DrawingML).
    position = sum(1 for child in props if child.tag in {qn("a:lnL"), qn("a:lnR"), qn("a:lnT")})
    props.insert(position, line)


def _table_layout(
    width: float,
    max_height: float,
    headers: Sequence[str],
    rows: Sequence[Sequence[str]],
    widths: Sequence[float],
    size: float,
    group_rows: set[int],
    padding: float,
) -> tuple[float, list[float]]:
    """Letra y alto de cada fila (encabezado primero) para que la tabla quepa en `max_height`."""

    def lines(text: str, cell_w: float, font: float) -> int:
        per_line = max(6, int((cell_w - 0.1) * 72 / (font * 0.56)))
        return sum(max(1, -(-len(part) // per_line)) for part in str(text).split("\n"))

    def row_h(cells: Sequence[str], font: float, group: bool = False) -> float:
        # Alto real de una fila: líneas × interlineado + márgenes de la celda.
        count = (
            lines(cells[0], width, font)
            if group
            else max(lines(c, w, font) for c, w in zip(cells, widths, strict=False))
        )
        return count * font * 1.2 / 72 + padding

    font = size
    while True:
        heights = [row_h(headers, font)] + [
            row_h(r, font, i in group_rows) for i, r in enumerate(rows)
        ]
        if sum(heights) <= max_height or font <= 6:
            return font, heights
        font -= 0.5


def _is_full_blue(slide) -> bool:
    shapes = list(slide.shapes)
    return bool(shapes) and shapes[0].width == Inches(W) and shapes[0].height == Inches(H)


__all__ = ["Slides", "fit_paragraphs", "W", "H", "MARGIN", "GREEN"]
