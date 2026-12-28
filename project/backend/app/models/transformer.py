"""Transformadores auxiliares y su hoja de vida de aceite (ADR-027).

Un transformador tiene muestras de aceite (`TransformerSample`), cada una con su
fecha de toma y los valores medidos (`TransformerValue`), uno por parámetro de
la hoja de vida (rigidez dieléctrica, gases disueltos, relaciones de Rogers y
Dornenburg, etc.; catálogo en `app/services/transformer_catalog.py`).

Las muestras llegan de dos orígenes:
- `excel`: leídas de la hoja de vida en Excel (`TransformerImport`), con la
  celda de origen de cada valor. Una nueva importación reemplaza las muestras
  de la anterior; las muestras manuales se conservan.
- `manual`: digitadas en la aplicación, dato por dato (decisión del usuario del
  2026-12-20). Las relaciones de gases se calculan con los gases digitados.

Los comentarios escritos en la aplicación (`TransformerComment`) van por tema
(la hoja del libro: «Rigidez dieléctrica», «Relación de Rogers»…), con la fecha
que digita el usuario. Los comentarios que trae el Excel no se copian aquí: se
leen de las notas de celda y del área de comentarios de cada hoja.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.database.types import UTCDateTime

SAMPLE_SOURCES = ("excel", "manual")


def utc_now() -> datetime:
    return datetime.now(UTC)


def new_uuid() -> str:
    return str(uuid.uuid4())


class Transformer(Base):
    __tablename__ = "transformers"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    unit_id: Mapped[int] = mapped_column(
        ForeignKey("units.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    # Datos de placa transcritos de la hoja «Inicio»: [{"etiqueta": …, "valor": …}].
    nameplate: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    # Criterios de aceptabilidad tal como los registra la hoja de vida (sin norma citada):
    # [{"grupo": …, "parametro": …, "niveles": [{"nombre": …, "rango": …}]}].
    criteria: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)

    samples: Mapped[list[TransformerSample]] = relationship(
        back_populates="transformer", order_by="TransformerSample.sample_date"
    )


class TransformerImport(Base):
    __tablename__ = "transformer_imports"
    __table_args__ = (
        UniqueConstraint("transformer_id", "sha256", name="uq_transformer_import_file"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    transformer_id: Mapped[str] = mapped_column(
        ForeignKey("transformers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_key: Mapped[str] = mapped_column(String(80), nullable=False)
    workbook_title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    sample_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    warnings: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    # Textos escritos en el área de comentarios de cada hoja: {"Rigidez dieléctrica": [...]}.
    sheet_comments: Mapped[dict[str, list[str]]] = mapped_column(JSON, nullable=False, default=dict)
    # Hoja «Notas actualización», si existe: [[etiqueta, texto], ...].
    notes: Mapped[list[list[str]]] = mapped_column(JSON, nullable=False, default=list)
    # Vigente: la última importación; las anteriores quedan como registro.
    active: Mapped[bool] = mapped_column(nullable=False, default=True)
    imported_by: Mapped[str] = mapped_column(String(80), nullable=False)
    imported_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)


class TransformerSample(Base):
    __tablename__ = "transformer_samples"
    __table_args__ = (
        CheckConstraint("source IN ('excel', 'manual')", name="source"),
        CheckConstraint("length(sample_date) = 10", name="sample_date_iso"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    transformer_id: Mapped[str] = mapped_column(
        ForeignKey("transformers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    # Fecha de toma de la muestra (aaaa-mm-dd), tal como la registra la fuente.
    sample_date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    # Orden entre muestras del mismo día (la hoja de vida repite fechas: 2003-06-11 ×2).
    sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    source: Mapped[str] = mapped_column(String(10), nullable=False)
    import_id: Mapped[str | None] = mapped_column(
        ForeignKey("transformer_imports.id", ondelete="SET NULL"), nullable=True, index=True
    )
    laboratory: Mapped[str | None] = mapped_column(String(120), nullable=True)
    report_ref: Mapped[str | None] = mapped_column(String(200), nullable=True)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[str] = mapped_column(String(80), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)

    transformer: Mapped[Transformer] = relationship(back_populates="samples")
    values: Mapped[list[TransformerValue]] = relationship(
        back_populates="sample", cascade="all, delete-orphan"
    )


class TransformerValue(Base):
    __tablename__ = "transformer_values"
    __table_args__ = (UniqueConstraint("sample_id", "parameter", name="uq_transformer_value"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    sample_id: Mapped[str] = mapped_column(
        ForeignKey("transformer_samples.id", ondelete="CASCADE"), nullable=False, index=True
    )
    parameter: Mapped[str] = mapped_column(String(40), nullable=False)
    value: Mapped[float | None] = mapped_column(Float, nullable=True)
    # Resultado escrito tal cual cuando no es un número («<0,02», diagnóstico, «#DIV/0!»).
    text: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # Nota o comentario de la celda.
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Origen: «Hoja!Celda» para Excel; «calculado: …» para relaciones calculadas.
    source_ref: Mapped[str | None] = mapped_column(String(200), nullable=True)

    sample: Mapped[TransformerSample] = relationship(back_populates="values")


class TransformerComment(Base):
    """Comentario escrito en la aplicación sobre un tema de la hoja de vida."""

    __tablename__ = "transformer_comments"
    __table_args__ = (CheckConstraint("length(comment_date) = 10", name="comment_date_iso"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    transformer_id: Mapped[str] = mapped_column(
        ForeignKey("transformers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    # Hoja del libro a la que se refiere («Rigidez dieléctrica», «Relación de Rogers»…).
    topic: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    # Fecha que digita el usuario (aaaa-mm-dd).
    comment_date: Mapped[str] = mapped_column(String(10), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    author: Mapped[str] = mapped_column(String(80), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
