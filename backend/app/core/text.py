"""Normalización de texto para búsqueda y claves de identidad."""

from __future__ import annotations

import re
import unicodedata

_WHITESPACE = re.compile(r"\s+")


def strip_accents(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    return "".join(character for character in normalized if not unicodedata.combining(character))


def normalize_search(value: str | None) -> str:
    if not value:
        return ""
    return _WHITESPACE.sub(" ", strip_accents(value).strip().lower())


def normalize_key(value: str | None) -> str | None:
    """Clave de identidad comparable: sin tildes, espacios colapsados y en mayúsculas.

    Evita que «M-101 histórico» y «M-101 HISTORICO» se registren como
    identificadores distintos (alias ambiguos).
    """
    if value is None:
        return None
    cleaned = _WHITESPACE.sub(" ", strip_accents(value).strip()).upper()
    return cleaned or None


def clean_text(value: str | None, *, max_length: int | None = None) -> str | None:
    if value is None:
        return None
    cleaned = _WHITESPACE.sub(" ", value.strip())
    if not cleaned:
        return None
    if max_length is not None:
        cleaned = cleaned[:max_length]
    return cleaned
