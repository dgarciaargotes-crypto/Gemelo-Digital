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

    app_name: str = (
        "Central Termoguajira · Gemelo Digital para Motores de Media Tensión · "
        "Historial de Transformadores Auxiliares"
    )
    app_version: str = "0.1.0"
    environment: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    database_url: str = DEFAULT_DATABASE_URL
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    import_max_bytes: int = 10 * 1024 * 1024
    import_max_rows: int = 5000
    storage_root: Path = DEFAULT_STORAGE_ROOT
    # Límite por archivo: 1 GB, decidido por el usuario el 2026-11-16 (antes 200 MB).
    document_max_bytes: int = 1024 * 1024 * 1024

    # Asistente técnico con IA (ADR-025). Las claves solo viven en el backend
    # (`.env` o variables de entorno); nunca llegan al cliente.
    # ai_provider: openrouter (gratuito, por defecto) | mistral | anthropic | ollama | none
    ai_provider: str = "openrouter"
    openrouter_api_key: str | None = None
    openrouter_model: str = "openrouter/free"
    # deny: solo proveedores que no guardan ni entrenan con los datos (regla 17).
    openrouter_data_collection: str = "deny"
    # ai_context: auto (lo que convenga al proveedor) | completo | enfocado
    ai_context: str = "auto"
    ai_max_output_tokens: int = 16000
    ai_temperature: float = 0.3
    mistral_api_key: str | None = None
    mistral_model: str = "mistral-medium-latest"
    ai_model: str = "claude-opus-5-5"
    ai_effort: str = "high"
    anthropic_api_key: str | None = None
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "llama3.2:3b"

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
