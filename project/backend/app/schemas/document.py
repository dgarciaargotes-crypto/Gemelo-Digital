"""Esquemas de la biblioteca documental. Nunca exponen rutas ni claves de almacenamiento."""

from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class DocumentVersionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    version_number: int
    original_filename: str
    mime_type: str
    extension: str
    size_bytes: int
    sha256: str
    uploaded_by: str
    uploaded_at: datetime
    notes: str | None


class DocumentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    asset_id: str | None
    transformer_id: str | None = None
    category: str
    title: str
    document_date: date | None
    status: str
    created_by: str
    created_at: datetime
    updated_at: datetime
    current_version: DocumentVersionRead
    versions: list[DocumentVersionRead]


class DocumentRename(BaseModel):
    title: str = Field(min_length=1, max_length=300)


class DocumentList(BaseModel):
    items: list[DocumentRead]
    total: int


class DocumentUploadResult(BaseModel):
    document: DocumentRead
    warnings: list[str]
