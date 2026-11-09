"""Prueba de la migración inicial de Alembic."""

from __future__ import annotations

from pathlib import Path

from alembic import command
from alembic.config import Config
from app.core.config import PROJECT_ROOT
from sqlalchemy import create_engine, inspect

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def test_alembic_upgrade_and_downgrade(tmp_path):
    database_path = tmp_path / "migration.db"
    database_url = f"sqlite:///{database_path.as_posix()}"

    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))
    config.set_main_option("sqlalchemy.url", database_url)

    command.upgrade(config, "head")
    engine = create_engine(database_url)
    try:
        tables = set(inspect(engine).get_table_names())
        assert {"units", "assets", "asset_aliases", "import_batches"} <= tables
        assert {
            "test_types",
            "test_parameter_definitions",
            "test_executions",
            "test_measurements",
            "test_measurement_inputs",
            "test_measurement_history",
        } <= tables
    finally:
        engine.dispose()

    command.downgrade(config, "base")
    engine = create_engine(database_url)
    try:
        assert "units" not in inspect(engine).get_table_names()
    finally:
        engine.dispose()


def test_default_database_path_is_outside_frontend():
    assert "frontend" not in str(PROJECT_ROOT)


def test_models_match_migrations(tmp_path):
    """Los modelos y las migraciones describen exactamente el mismo esquema."""

    import app.models  # noqa: F401
    from alembic.autogenerate import compare_metadata
    from alembic.migration import MigrationContext
    from app.database.base import Base

    database_url = f"sqlite:///{(tmp_path / 'drift.db').as_posix()}"
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))
    config.set_main_option("sqlalchemy.url", database_url)
    command.upgrade(config, "head")
    engine = create_engine(database_url)
    try:
        with engine.connect() as connection:
            context = MigrationContext.configure(connection, opts={"compare_type": True})
            assert compare_metadata(context, Base.metadata) == []
    finally:
        engine.dispose()
