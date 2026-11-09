"""Configuración centralizada de la aplicación."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_DATABASE_PATH = PROJECT_ROOT / "data" / "runtime" / "gemelo.db"
DEFAULT_DATABASE_URL = f"sqlite:///{DEFAULT_DATABASE_PATH.as_posix()}"
DEFAULT_STORAGE_ROOT = PROJECT_ROOT / "data" / "storage"


class Settings(BaseSettings):
    """Variables de entorno de la aplicación.

    Los valores por defecto son seguros para desarrollo local. No se incluyen
    credenciales ni secretos. El archivo `.env` de la raíz es opcional.
    """

    app_name: str = "Gemelo Digital Inteligente de Motores de Media Tensión - Termoguajira"
    app_version: str = "0.1.0"
    environment: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    database_url: str = DEFAULT_DATABASE_URL
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    import_max_bytes: int = 10 * 1024 * 1024
    import_max_rows: int = 5000
    storage_root: Path = DEFAULT_STORAGE_ROOT
    # Límite por archivo decidido por el usuario el 2026-11-03.
    document_max_bytes: int = 200 * 1024 * 1024

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
