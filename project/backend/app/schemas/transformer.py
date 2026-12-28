"""Esquemas de la hoja de vida de transformadores (ADR-027)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, Field


class TransformerParameterRead(BaseModel):
    key: str
    label: str
    unit: str | None
    group: str
    tab: str
    kind: str
    input: bool
    ratio: list[str] | None = None


class TransformerImportRead(BaseModel):
    id: str
    original_filename: str
    workbook_title: str | None
    sample_count: int
    warnings: list[str]
    sheet_comments: dict[str, list[str]]
    notes: list[list[str]]
    imported_by: str
    imported_at: datetime


class TransformerSummary(BaseModel):
    id: str
    code: str
    name: str
    unit_code: str
    nameplate: list[dict[str, Any]]
    sample_count: int
    first_date: str | None
    last_date: str | None


class TransformerList(BaseModel):
    items: list[TransformerSummary]
    total: int


class TransformerDetail(TransformerSummary):
    criteria: list[dict[str, Any]]
    parameters: list[TransformerParameterRead]
    active_import: TransformerImportRead | None


class SampleValueRead(BaseModel):
    parameter: str
    value: float | None
    text: str | None
    note: str | None
    source_ref: str | None


class SampleRead(BaseModel):
    id: str
    sample_date: str
    sequence: int
    source: str
    laboratory: str | None
    report_ref: str | None
    comment: str | None
    created_by: str
    created_at: datetime
    values: list[SampleValueRead]


class SampleList(BaseModel):
    items: list[SampleRead]
    total: int


class SampleValueInput(BaseModel):
    parameter: str = Field(max_length=40)
    value: float | None = None
    text: str | None = Field(default=None, max_length=300)
    note: str | None = Field(default=None, max_length=2000)


class SampleCreate(BaseModel):
    sample_date: date
    laboratory: str | None = Field(default=None, max_length=120)
    report_ref: str | None = Field(default=None, max_length=200)
    comment: str | None = Field(default=None, max_length=4000)
    values: list[SampleValueInput] = Field(default_factory=list, max_length=40)


class CommentRead(BaseModel):
    """Comentario de un tema de la hoja de vida.

    `source`: `app` (escrito en la aplicación, se puede eliminar), `excel` (nota
    de celda o área de comentarios del libro) o `muestra` (nota digitada con una
    prueba). Los dos últimos se muestran, pero no se eliminan desde aquí.
    """

    id: str
    topic: str
    comment_date: str | None
    body: str
    author: str
    source: str
    source_ref: str | None
    parameter: str | None
    deletable: bool
    created_at: datetime | None


class CommentList(BaseModel):
    items: list[CommentRead]
    total: int


class CommentCreate(BaseModel):
    topic: str = Field(min_length=1, max_length=80)
    comment_date: date
    body: str = Field(min_length=1, max_length=4000)
