"""Router de la versión 1 de la API."""

from fastapi import APIRouter

from app.api.v1.routes import (
    asset_imports,
    assets,
    attributes,
    documents,
    prueba_catalog,
    prueba_executions,
    units,
)

router = APIRouter()
# Las rutas de importación se registran antes de /assets/{asset_id} para que
# /assets/imports no sea interpretada como un identificador de motor.
router.include_router(asset_imports.router)
router.include_router(assets.router)
router.include_router(attributes.router)
router.include_router(documents.router)
router.include_router(units.router)
router.include_router(prueba_catalog.router)
router.include_router(prueba_executions.router)
