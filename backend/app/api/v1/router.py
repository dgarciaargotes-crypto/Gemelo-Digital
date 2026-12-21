"""Router de la versión 1 de la API."""

from fastapi import APIRouter

from app.api.v1.routes import (
    asset_imports,
    assets,
    assistant,
    attributes,
    documents,
    electrical_reports,
    generated_reports,
    normatives,
    prueba_catalog,
    prueba_evaluations,
    prueba_executions,
    transformers,
    units,
    vibration_reports,
)

router = APIRouter()
# Las rutas de importación se registran antes de /assets/{asset_id} para que
# /assets/imports no sea interpretada como un identificador de motor.
router.include_router(asset_imports.router)
router.include_router(assets.router)
router.include_router(attributes.router)
router.include_router(documents.router)
router.include_router(electrical_reports.router)
router.include_router(units.router)
router.include_router(prueba_catalog.router)
router.include_router(prueba_executions.router)
router.include_router(prueba_evaluations.router)
router.include_router(normatives.router)
router.include_router(assistant.router)
router.include_router(vibration_reports.router)
router.include_router(generated_reports.router)
router.include_router(transformers.router)
