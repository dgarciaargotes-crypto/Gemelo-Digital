"""Fixtures compartidas de las pruebas del backend."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import Settings  # noqa: E402
from app.database.base import Base  # noqa: E402
from app.database.seed import seed_attribute_catalog, seed_units  # noqa: E402
from app.main import create_app  # noqa: E402


@pytest.fixture
def app(tmp_path):
    settings = Settings(
        database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}",
        environment="test",
        cors_origins="http://localhost:5173",
        storage_root=tmp_path / "storage",
    )
    application = create_app(settings)
    Base.metadata.create_all(application.state.engine)
    with application.state.session_factory() as session:
        seed_units(session)
        seed_attribute_catalog(session)
    yield application
    application.state.engine.dispose()


@pytest.fixture
def client(app):
    with TestClient(app) as test_client:
        yield test_client
