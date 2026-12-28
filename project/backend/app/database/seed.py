"""Semillas explícitas e idempotentes de unidades y del inventario preliminar U1.

La semilla de motores NO se ejecuta automáticamente al arrancar la API. Se
invoca con `python -m app.database.seed --assets-u1`.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import PROJECT_ROOT, get_settings
from app.core.errors import ApiError
from app.core.text import normalize_key
from app.database.attribute_catalog import ATTRIBUTE_CATALOG
from app.database.normative_seed import seed_normative_catalog
from app.database.session import build_engine, build_session_factory
from app.database.test_catalog_seed import seed_electrical_catalog
from app.models.asset import Asset
from app.models.attribute import AttributeDefinition
from app.models.unit import Unit
from app.schemas.asset import AssetCreate
from app.services import asset_imports, audit
from app.services import assets as assets_service
from app.services.vibration_reports import seed_vibration_demo

UNIT_SEEDS: tuple[dict[str, str | None], ...] = (
    {
        "code": "U1",
        "name": "Unidad 1",
        "description": "Unidad generadora 1 de la Central Termoguajira.",
    },
    {
        "code": "U2",
        "name": "Unidad 2",
        "description": "Unidad generadora 2 de la Central Termoguajira.",
    },
)

U1_SEED_PATH = PROJECT_ROOT / "data" / "seeds" / "unidad_1_motores.csv"
U1_EXPECTED_ROWS = 23
U2_SEED_PATH = PROJECT_ROOT / "data" / "seeds" / "unidad_2_motores.csv"
U2_EXPECTED_ROWS = 19


@dataclass
class SeedResult:
    created: int = 0
    skipped: int = 0
    total: int = 0


def seed_units(session: Session) -> int:
    """Crea las unidades que falten y devuelve cuántas se insertaron."""

    created = 0
    for data in UNIT_SEEDS:
        exists = session.scalar(select(Unit).where(Unit.code == data["code"]))
        if exists is None:
            session.add(Unit(**data))
            created += 1
    session.commit()
    # Cada unidad tiene su transformador auxiliar (ADR-027).
    from app.services.transformers import seed_transformers

    seed_transformers(session)
    return created


def _payload_from_normalized(values: dict) -> AssetCreate:
    payload = dict(values)
    if payload.get("status") is not None:
        payload["status"] = payload["status"]
    return AssetCreate(**payload)


def seed_u2_assets(session: Session, csv_path: Path | None = None) -> SeedResult:
    """Carga los 19 motores preliminares de U2 (mismas reglas que U1)."""

    return seed_u1_assets(
        session, csv_path or U2_SEED_PATH, expected_rows=U2_EXPECTED_ROWS, label="U2"
    )


def seed_u1_assets(
    session: Session,
    csv_path: Path | None = None,
    *,
    expected_rows: int = U1_EXPECTED_ROWS,
    label: str = "U1",
) -> SeedResult:
    """Carga el listado preliminar de U1 sin duplicar registros.

    La clave `U1-SEED-###` se guarda únicamente como `import_key`; nunca como
    tag oficial ni alias. Los campos técnicos no suministrados permanecen nulos
    y la verificación queda pendiente.
    """

    path = csv_path or U1_SEED_PATH
    if not path.exists():
        raise ApiError(
            404,
            "seed_file_not_found",
            f"No se encontró la semilla de {label} en {path.name}.",
        )

    parsed = asset_imports.parse_tabular_file(path.read_bytes(), path.name)
    if len(parsed.rows) != expected_rows:
        raise ApiError(
            422,
            "unexpected_seed_size",
            f"La semilla preliminar de {label} debe contener exactamente "
            f"{expected_rows} motores; el archivo contiene {len(parsed.rows)}. "
            "Actualice el número esperado solo con un listado validado.",
        )

    units = {unit.code.upper(): unit for unit in session.scalars(select(Unit)).all()}
    for code in ("U1", "U2"):
        if code not in units:
            raise ApiError(
                409,
                "units_not_seeded",
                "Ejecute primero la semilla de unidades antes de cargar motores.",
            )

    existing_keys = {
        row[0]
        for row in session.execute(
            select(Asset.import_key).where(Asset.import_key.is_not(None))
        ).all()
    }

    result = SeedResult(total=len(parsed.rows))
    plans: list[tuple[AssetCreate, str]] = []
    seen_keys: set[str] = set()
    validation_errors: list[dict] = []

    for raw in parsed.rows:
        normalized = asset_imports._normalize_row(raw, units)
        if normalized.errors:
            validation_errors.append(
                {"row_number": raw.get("_row_number"), "errors": normalized.errors}
            )
            continue
        import_key = normalize_key(normalized.import_key)
        if import_key is None:
            validation_errors.append(
                {
                    "row_number": raw.get("_row_number"),
                    "errors": [
                        {
                            "field": "clave_importacion_temporal",
                            "code": "required",
                            "message": "La semilla de U1 requiere clave de importación.",
                        }
                    ],
                }
            )
            continue
        if import_key in existing_keys:
            result.skipped += 1
            continue
        if import_key in seen_keys:
            validation_errors.append(
                {
                    "row_number": raw.get("_row_number"),
                    "errors": [
                        {
                            "field": "clave_importacion_temporal",
                            "code": "duplicate",
                            "message": "La clave está repetida dentro de la semilla.",
                        }
                    ],
                }
            )
            continue
        seen_keys.add(import_key)
        plans.append((_payload_from_normalized(normalized.values), import_key))

    if validation_errors:
        raise ApiError(
            422,
            "invalid_seed_rows",
            "La semilla de U1 contiene filas inválidas; no se insertó ningún registro.",
            validation_errors,
        )

    if not plans:
        return result

    try:
        for payload, import_key in plans:
            asset = assets_service._apply_create(  # noqa: SLF001 - una sola transacción
                session, payload, import_key=import_key
            )
            audit.record(
                session,
                entity_type="asset",
                entity_id=asset.id,
                action="asset_seeded",
                actor=f"seed-{label.lower()}",
                changes={"import_key": import_key, "source": path.name},
            )
            result.created += 1
        session.commit()
    except Exception:
        session.rollback()
        raise

    return result


def seed_attribute_catalog(session: Session) -> int:
    """Crea las definiciones de DATA_MOTOR que falten. No modifica las existentes."""
    existing = set(session.scalars(select(AttributeDefinition.key)).all())
    created = 0
    for order, item in enumerate(ATTRIBUTE_CATALOG, start=1):
        if item["key"] in existing:
            continue
        session.add(AttributeDefinition(**item, sort_order=order * 10, created_by="seed-catalog"))
        created += 1
    session.commit()
    return created


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Semillas locales del Gemelo Digital.")
    parser.add_argument("--units", action="store_true", help="Crear las unidades U1 y U2.")
    parser.add_argument(
        "--assets-u1",
        action="store_true",
        help="Cargar los 23 motores preliminares de U1 de forma idempotente.",
    )
    parser.add_argument(
        "--assets-u2",
        action="store_true",
        help="Cargar los 19 motores preliminares de U2 de forma idempotente.",
    )
    parser.add_argument(
        "--attributes",
        action="store_true",
        help="Cargar el catálogo de atributos de DATA_MOTOR (sin valores).",
    )
    parser.add_argument(
        "--test-catalog",
        action="store_true",
        help="Cargar el catálogo inicial de PRUEBA_MOTOR: eléctrico, vibraciones y termografía.",
    )
    parser.add_argument(
        "--normative",
        action="store_true",
        help="Cargar referencias normativas y clasificaciones de evaluación (sin límites).",
    )
    parser.add_argument(
        "--vibration-demo",
        action="store_true",
        help="Cargar o recargar datos SINTÉTICOS de vibraciones (bomba de circulación A, U1).",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Ejecutar las semillas de unidades, motores U1 y catálogo de pruebas.",
    )
    args = parser.parse_args(argv)

    only_catalog = (
        args.test_catalog or args.attributes or args.normative or args.vibration_demo
    ) and not (args.units or args.assets_u1 or args.assets_u2 or args.all)
    run_units = not only_catalog and (
        args.units or args.all or not (args.assets_u1 and not args.units)
    )
    run_assets = args.assets_u1 or args.all
    run_assets_u2 = args.assets_u2 or args.all
    run_catalog = args.test_catalog or args.all
    run_attributes = args.attributes or args.all
    run_normative = args.normative or args.all

    settings = get_settings()
    engine = build_engine(settings.database_url)
    session_factory = build_session_factory(engine)
    try:
        with session_factory() as session:
            if run_units:
                created = seed_units(session)
                print(f"Semilla de unidades completada. Nuevas unidades: {created}.")
            if run_assets:
                result = seed_u1_assets(session)
                print(
                    "Semilla preliminar U1 completada. "
                    f"Total: {result.total}; creados: {result.created}; "
                    f"omitidos por clave existente: {result.skipped}."
                )
            if run_assets_u2:
                result = seed_u2_assets(session)
                print(
                    "Semilla preliminar U2 completada. "
                    f"Total: {result.total}; creados: {result.created}; "
                    f"omitidos por clave existente: {result.skipped}."
                )
            if run_attributes:
                created = seed_attribute_catalog(session)
                print(f"Catálogo de atributos de DATA_MOTOR. Nuevas definiciones: {created}.")
            if run_catalog:
                summary = seed_electrical_catalog(session)
                print(
                    "Catálogo de PRUEBA_MOTOR. "
                    f"Creados: {', '.join(summary.created) or 'ninguno'}; "
                    f"ya existentes: {', '.join(summary.skipped) or 'ninguno'}."
                )
            if run_normative:
                normative = seed_normative_catalog(session)
                print(
                    "Referencias normativas y clasificaciones. "
                    f"Referencias nuevas: {normative.references_created}; "
                    f"clasificaciones nuevas: {normative.classifications_created}; "
                    f"referencias anotadas: {normative.references_annotated}."
                )
            if args.vibration_demo:
                demo = seed_vibration_demo(session)
                print(
                    "Datos DEMO de vibraciones (sintéticos). "
                    f"Informes creados: {demo.reports}; reemplazados: {demo.removed}."
                )
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
