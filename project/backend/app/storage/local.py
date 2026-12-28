"""Almacenamiento privado en disco para la demostración local."""

from __future__ import annotations

import hashlib
import os
import re
import uuid
from pathlib import Path
from typing import BinaryIO

from app.storage.base import CHUNK_SIZE, StorageError, StoredObject

KEY_PATTERN = re.compile(r"^[0-9a-f]{2}/[0-9a-f]{2}/[0-9a-f-]{36}\.bin$")


class LocalPrivateStorage:
    name = "local"

    def __init__(self, root: Path) -> None:
        self.root = Path(root).resolve()

    def _path(self, key: str) -> Path:
        if not KEY_PATTERN.fullmatch(key):
            raise StorageError("Clave de almacenamiento no válida.")
        path = (self.root / key).resolve()
        if not path.is_relative_to(self.root):
            raise StorageError("Clave de almacenamiento fuera del directorio privado.")
        return path

    def put(self, stream: BinaryIO, key: str) -> StoredObject:
        target = self._path(key)
        if target.exists():
            raise StorageError("Un original no se puede sobrescribir.")
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = target.with_name(f".{uuid.uuid4().hex}.tmp")
        digest = hashlib.sha256()
        size = 0
        try:
            with temporary.open("xb") as output:
                while chunk := stream.read(CHUNK_SIZE):
                    digest.update(chunk)
                    size += len(chunk)
                    output.write(chunk)
                output.flush()
                os.fsync(output.fileno())
            os.replace(temporary, target)
        finally:
            temporary.unlink(missing_ok=True)
        return StoredObject(key=key, size_bytes=size, sha256=digest.hexdigest())

    def get(self, key: str) -> BinaryIO:
        path = self._path(key)
        if not path.is_file():
            raise StorageError("El original no está en el almacenamiento.")
        return path.open("rb")

    def exists(self, key: str) -> bool:
        return self._path(key).is_file()
