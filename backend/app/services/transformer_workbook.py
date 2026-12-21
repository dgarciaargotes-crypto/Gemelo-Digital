"""Lector de la hoja de vida de un transformador en Excel (.xlsx) (ADR-027).

Transcribe sin corregir: cada valor guarda su celda de origen; los textos
(«<0,02», diagnósticos, errores como «#DIV/0!») quedan como texto. Lee los
valores en caché de las fórmulas (los vínculos externos no se recalculan).

Estructura esperada (la de «Trafo aux U# cuba»):
- Hoja «Inicio»: título, criterios de aceptabilidad y «DATOS DEL TRANSFORMADOR».
- Una hoja por parámetro: «Fecha» en la columna A y el valor en la columna B.
- «Relación de Rogers» y «Relación de Dornenburg»: subencabezados con el cociente.
- Opcional: hoja «Notas actualización».
"""

from __future__ import annotations

import io
import re
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any

from openpyxl import load_workbook
from openpyxl.worksheet.worksheet import Worksheet

from app.core.errors import ApiError
from app.core.text import normalize_search
from app.services.transformer_catalog import BY_KEY, ratio_param, sheet_kind

OLE_MAGIC = b"\xd0\xcf\x11\xe0"
ZIP_MAGIC = b"PK\x03\x04"
_AUTHOR_PREFIX = re.compile(r"^[^\n:]{1,60}:\s*\n")
_UNIT_IN_TITLE = re.compile(r"UNIDAD\s*(\d)", re.IGNORECASE)
MAX_HEADER_ROW = 40


@dataclass
class ParsedValue:
    value: float | None
    text: str | None
    note: str | None
    source_ref: str


@dataclass
class ParsedSample:
    sample_date: str
    sequence: int
    values: dict[str, ParsedValue] = field(default_factory=dict)
    notes: list[str] = field(default_factory=list)


@dataclass
class ParsedWorkbook:
    title: str | None
    unit_number: str | None
    nameplate: list[dict[str, str]]
    criteria: list[dict[str, Any]]
    samples: list[ParsedSample]
    sheet_comments: dict[str, list[str]]
    notes: list[list[str]]
    warnings: list[str]


def _text(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime) and value.time() == datetime.min.time():
        value = value.date()
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    cleaned = re.sub(r"\s+", " ", str(value)).strip()
    return cleaned or None


def _comment(cell: Any) -> str | None:
    comment = getattr(cell, "comment", None)
    if comment is None or not comment.text:
        return None
    return _AUTHOR_PREFIX.sub("", comment.text).strip() or None


def _as_date(value: Any) -> str | None:
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return None


def _cell_value(value: Any) -> tuple[float | None, str | None] | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int | float):
        return float(value), None
    text = _text(value)
    return (None, text) if text else None


def _header_row(ws: Worksheet) -> int | None:
    for row in range(1, min(ws.max_row, MAX_HEADER_ROW) + 1):
        if normalize_search(_text(ws.cell(row, 1).value)) == "fecha":
            return row
    return None


def _inicio(ws: Worksheet) -> tuple[str | None, list[dict[str, str]], list[dict[str, Any]]]:
    title = None
    nameplate: list[dict[str, str]] = []
    criteria: list[dict[str, Any]] = []
    max_row = min(ws.max_row, 60)
    max_col = min(ws.max_column, 30)
    for row in range(1, max_row + 1):
        for col in range(1, max_col + 1):
            text = _text(ws.cell(row, col).value)
            if not text:
                continue
            key = normalize_search(text)
            if title is None and key.startswith("transformador"):
                title = text
            if key == "criterios de aceptabilidad":
                criteria.extend(_criteria_block(ws, row, col))
            if key == "datos del transformador" and col == 1:
                nameplate = _nameplate(ws, row + 1)
    return title, nameplate, criteria


def _criteria_block(ws: Worksheet, row: int, col: int) -> list[dict[str, Any]]:
    # Nombre del grupo: el texto más cercano a la izquierda en la misma fila.
    group_col, group = None, None
    for c in range(col - 1, 0, -1):
        text = _text(ws.cell(row, c).value)
        if text:
            group_col, group = c, text
            break
    if group_col is None:
        return []
    levels: list[tuple[int, str]] = []
    c = col
    while c <= ws.max_column:
        name = _text(ws.cell(row + 1, c).value)
        if not name:
            break
        levels.append((c, name))
        c += 1
    items = []
    r = row + 2
    while r <= ws.max_row:
        parameter = _text(ws.cell(r, group_col).value)
        if not parameter:
            break
        items.append(
            {
                "grupo": group,
                "parametro": parameter,
                "niveles": [
                    {"nombre": name, "rango": _text(ws.cell(r, lc).value)} for lc, name in levels
                ],
                "fuente": f"{ws.title}!{ws.cell(r, group_col).coordinate}",
            }
        )
        r += 1
    return items


def _nameplate(ws: Worksheet, start: int) -> list[dict[str, str]]:
    items = []
    for row in range(start, min(start + 15, ws.max_row) + 1):
        found = False
        for col in range(1, min(ws.max_column, 12), 2):
            label = _text(ws.cell(row, col).value)
            value = _text(ws.cell(row, col + 1).value)
            if label and value:
                items.append({"etiqueta": label, "valor": value})
                found = True
        if not found and items:
            break
    return items


def _sheet_comments(ws: Worksheet, header: int) -> list[str]:
    texts: list[str] = []
    for row in ws.iter_rows(min_row=header, max_row=min(ws.max_row, 400)):
        for cell in row:
            if normalize_search(_text(cell.value)) != "comentarios":
                continue
            for r in range(cell.row + 1, min(cell.row + 30, ws.max_row) + 1):
                for c in range(cell.column, min(cell.column + 12, ws.max_column) + 1):
                    text = _text(ws.cell(r, c).value)
                    if text and not isinstance(ws.cell(r, c).value, int | float):
                        texts.append(text)
    return texts


def parse_workbook(content: bytes) -> ParsedWorkbook:
    if content.startswith(OLE_MAGIC):
        raise ApiError(
            415,
            "workbook_xls",
            "El archivo es de Excel 97-2003 (.xls). Ábralo en Excel y guárdelo como libro "
            "de Excel (.xlsx) para importarlo.",
        )
    if not content.startswith(ZIP_MAGIC):
        raise ApiError(415, "not_a_workbook", "El archivo debe ser un libro de Excel (.xlsx).")
    try:
        wb = load_workbook(io.BytesIO(content), data_only=True)
    except Exception as exc:  # openpyxl lanza varios tipos según el daño del archivo
        raise ApiError(
            422, "workbook_unreadable", "No fue posible leer el libro de Excel."
        ) from exc

    title, nameplate, criteria = None, [], []
    samples: dict[tuple[str, int], ParsedSample] = {}
    sheet_comments: dict[str, list[str]] = {}
    notes: list[list[str]] = []
    warnings: list[str] = []
    ignored: list[str] = []

    for ws in wb.worksheets:
        name = ws.title.strip()
        key = normalize_search(name)
        if key == "inicio":
            title, nameplate, criteria = _inicio(ws)
            continue
        if key.startswith("notas"):
            for row in ws.iter_rows(min_row=1, max_row=min(ws.max_row, 200), max_col=2):
                cells = [_text(c.value) for c in row]
                if any(cells):
                    notes.append([c or "" for c in cells])
            continue
        kind = sheet_kind(name)
        if kind is None:
            ignored.append(name)
            continue
        header = _header_row(ws)
        if header is None:
            warnings.append(f"Hoja «{name}»: no se encontró el encabezado «Fecha»; se omitió.")
            continue
        columns: list[tuple[int, str]]
        first = header + 1
        if kind[0] == "single":
            columns = [(2, kind[1])]
        else:
            columns = []
            for col in range(2, min(ws.max_column, 12) + 1):
                sub = _text(ws.cell(header + 1, col).value)
                param = ratio_param(kind[1], sub) if sub else None
                if param:
                    columns.append((col, param))
            first = header + 2
            if not columns:
                warnings.append(f"Hoja «{name}»: no se reconocieron las columnas de relaciones.")
                continue
        seen: dict[str, int] = {}
        for row in range(first, ws.max_row + 1):
            date_cell = ws.cell(row, 1)
            sample_date = _as_date(date_cell.value)
            if sample_date is None:
                continue
            sequence = seen.get(sample_date, 0)
            seen[sample_date] = sequence + 1
            sample = samples.setdefault(
                (sample_date, sequence), ParsedSample(sample_date=sample_date, sequence=sequence)
            )
            date_note = _comment(date_cell)
            if date_note and date_note not in sample.notes:
                sample.notes.append(date_note)
            for col, param in columns:
                cell = ws.cell(row, col)
                parsed = _cell_value(cell.value)
                if parsed is None:
                    continue
                if param in sample.values:
                    warnings.append(
                        f"{name}!{cell.coordinate}: el parámetro ya tenía valor para "
                        f"{sample_date}; se conserva el primero."
                    )
                    continue
                sample.values[param] = ParsedValue(
                    value=parsed[0],
                    text=parsed[1],
                    note=_comment(cell),
                    source_ref=f"{name}!{cell.coordinate}",
                )
                if parsed[1] and parsed[1].startswith("#"):
                    warnings.append(f"{name}!{cell.coordinate}: la celda muestra {parsed[1]}.")
        comments = _sheet_comments(ws, header)
        if comments:
            # Se agrupan por la pestaña de la aplicación, no por el nombre literal de la hoja.
            tab = BY_KEY[columns[0][1]].tab
            sheet_comments.setdefault(tab, []).extend(comments)

    if ignored:
        warnings.append("Hojas sin parámetros de la hoja de vida (omitidas): " + ", ".join(ignored))
    unit_match = _UNIT_IN_TITLE.search(title or "")
    ordered = sorted(
        (s for s in samples.values() if s.values), key=lambda s: (s.sample_date, s.sequence)
    )
    return ParsedWorkbook(
        title=title,
        unit_number=unit_match.group(1) if unit_match else None,
        nameplate=nameplate,
        criteria=criteria,
        samples=ordered,
        sheet_comments=sheet_comments,
        notes=notes,
        warnings=warnings,
    )
