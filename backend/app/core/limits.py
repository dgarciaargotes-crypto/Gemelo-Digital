"""Límite temprano de tamaño para cargas de documentos."""

from __future__ import annotations

import json
import re

from starlette.types import ASGIApp, Message, Receive, Scope, Send

# Margen para los límites y campos del formulario multipart.
MULTIPART_OVERHEAD = 1024 * 1024
UPLOAD_PATH = re.compile(r"/(documents|versions)/?$")


def format_limit(max_bytes: int) -> str:
    """«1 GB», «200 MB»: el límite como lo lee una persona."""
    gigabyte = 1024 * 1024 * 1024
    if max_bytes >= gigabyte and max_bytes % gigabyte == 0:
        return f"{max_bytes // gigabyte} GB"
    return f"{max_bytes // (1024 * 1024)} MB"


class UploadSizeLimitMiddleware:
    """Rechaza por `Content-Length` antes de que el cuerpo se escriba en un temporal.

    Es solo una barrera temprana: el servicio vuelve a medir los bytes reales.
    """

    def __init__(self, app: ASGIApp, *, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if (
            scope["type"] != "http"
            or scope["method"] != "POST"
            or not UPLOAD_PATH.search(scope["path"])
        ):
            await self.app(scope, receive, send)
            return
        headers = dict(scope["headers"])
        length = headers.get(b"content-length", b"")
        if length.isdigit() and int(length) > self.max_bytes + MULTIPART_OVERHEAD:
            await self._reject(send)
            return
        await self.app(scope, receive, send)

    async def _reject(self, send: Send) -> None:
        body = json.dumps(
            {
                "error": {
                    "code": "file_too_large",
                    "message": f"El archivo supera el límite de {format_limit(self.max_bytes)}.",
                    "details": None,
                }
            },
            ensure_ascii=False,
        ).encode()
        start: Message = {
            "type": "http.response.start",
            "status": 413,
            "headers": [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode()),
            ],
        }
        await send(start)
        await send({"type": "http.response.body", "body": body})
