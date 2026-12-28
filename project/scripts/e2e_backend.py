"""Backend para las E2E reales: base y almacenamiento temporales, nunca los del usuario."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1] / "backend"
PORT = 8766


def main() -> None:
    workspace = Path(tempfile.mkdtemp(prefix="gemelo-e2e-"))
    os.environ["DATABASE_URL"] = f"sqlite:///{(workspace / 'e2e.db').as_posix()}"
    os.environ["STORAGE_ROOT"] = str(workspace / "storage")
    os.environ["ENVIRONMENT"] = "test"
    sys.path.insert(0, str(BACKEND))
    os.chdir(BACKEND)

    import uvicorn
    from alembic import command
    from alembic.config import Config

    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "alembic"))
    config.set_main_option("sqlalchemy.url", os.environ["DATABASE_URL"])
    command.upgrade(config, "head")

    from app.database.seed import main as seed

    seed(["--all"])
    uvicorn.run("app.main:app", host="127.0.0.1", port=PORT, log_level="warning")


if __name__ == "__main__":
    main()
