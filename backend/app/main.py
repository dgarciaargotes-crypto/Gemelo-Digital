"""Punto de entrada de FastAPI."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import router as api_v1_router
from app.api.v1.routes import health
from app.core.config import Settings, get_settings
from app.core.exceptions import register_exception_handlers
from app.core.limits import UploadSizeLimitMiddleware
from app.database.session import build_engine, build_session_factory
from app.storage.local import LocalPrivateStorage


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    engine = build_engine(settings.database_url)
    session_factory = build_session_factory(engine)

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        try:
            yield
        finally:
            application.state.engine.dispose()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "API local del prototipo académico de gestión de condición de motores "
            "de media tensión de Termoguajira: inventario de motores, documentos "
            "originales inmutables y PRUEBA_MOTOR (catálogo, ejecuciones, mediciones, "
            "evidencias y revisión). Sin tendencias ni IA en esta fase."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
        openapi_tags=[
            {"name": "Sistema", "description": "Estado técnico del servicio."},
            {"name": "Unidades", "description": "Unidades registradas en la base local."},
            {
                "name": "Inventario de motores",
                "description": "Alta, consulta, edición, alias y ciclo de vida de motores.",
            },
            {
                "name": "Importación de inventario",
                "description": "Previsualización y confirmación transaccional de CSV o XLSX.",
            },
            {
                "name": "Documentos",
                "description": "Originales inmutables, versiones y descarga verificada.",
            },
        ],
    )

    application.state.settings = settings
    application.state.engine = engine
    application.state.session_factory = session_factory
    application.state.storage = LocalPrivateStorage(settings.storage_root)

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    application.add_middleware(UploadSizeLimitMiddleware, max_bytes=settings.document_max_bytes)

    register_exception_handlers(application)
    application.include_router(health.router)
    application.include_router(api_v1_router, prefix=settings.api_v1_prefix)

    return application


app = create_app()
