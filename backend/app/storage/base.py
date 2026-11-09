"""Contrato de almacenamiento de originales.

No existe operación de borrado ni de sobrescritura: los originales son inmutables.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import BinaryIO, Protocol

CHUNK_SIZE = 1024 * 1024


@dataclass(frozen=True)
class StoredObject:
    key: str
    size_bytes: int
    sha256: str


class StorageError(Exception):
    """El almacenamiento no pudo completar la operación."""


class StorageProvider(Protocol):
    name: str

    def put(self, stream: BinaryIO, key: str) -> StoredObject: ...

    def get(self, key: str) -> BinaryIO: ...

    def exists(self, key: str) -> bool: ...


def storage_key_for(version_id: str) -> str:
    """Clave opaca derivada del UUID de la versión, nunca del nombre recibido."""
    return f"{version_id[:2]}/{version_id[2:4]}/{version_id}.bin"
