"""Recalcular claves de identidad sin tildes.

Revision ID: 0003_normalize_keys
Revises: 0002_assets
Create Date: 2026-11-02

`normalize_key` pasa a eliminar tildes. Esta migración recalcula
`assets.plant_tag_key`, `assets.import_key` y `asset_aliases.normalized_value`
para los registros existentes. Si el recálculo generara una colisión entre
activos distintos, la migración se detiene sin modificar nada: no se fusionan
identidades automáticamente.
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_normalize_keys"
down_revision: str | None = "0002_assets"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_WHITESPACE = re.compile(r"\s+")


def _key(value: str | None) -> str | None:
    # Copia congelada de app.core.text.normalize_key: una migración no debe
    # depender de código de aplicación que pueda cambiar después.
    if value is None:
        return None
    decomposed = unicodedata.normalize("NFKD", value)
    plain = "".join(c for c in decomposed if not unicodedata.combining(c))
    cleaned = _WHITESPACE.sub(" ", plain.strip()).upper()
    return cleaned or None


def upgrade() -> None:
    bind = op.get_bind()
    assets = bind.execute(
        sa.text("SELECT id, plant_tag, import_key, retired_at FROM assets")
    ).all()

    active_tags: dict[str, str] = {}
    import_keys: dict[str, str] = {}
    asset_updates: list[dict[str, str | None]] = []
    for asset_id, plant_tag, import_key, retired_at in assets:
        tag_key = _key(plant_tag)
        new_import_key = _key(import_key)
        if tag_key and retired_at is None:
            if tag_key in active_tags:
                raise RuntimeError(
                    f"Colisión de tag normalizado «{tag_key}» entre {active_tags[tag_key]} "
                    f"y {asset_id}. Resuélvala manualmente antes de migrar."
                )
            active_tags[tag_key] = asset_id
        if new_import_key:
            if new_import_key in import_keys:
                raise RuntimeError(
                    f"Colisión de clave de importación «{new_import_key}» entre "
                    f"{import_keys[new_import_key]} y {asset_id}."
                )
            import_keys[new_import_key] = asset_id
        asset_updates.append(
            {"id": asset_id, "tag_key": tag_key, "import_key": new_import_key}
        )

    aliases = bind.execute(
        sa.text("SELECT id, asset_id, value FROM asset_aliases")
    ).all()
    seen_aliases: set[tuple[str, str]] = set()
    alias_updates: list[dict[str, str | None]] = []
    for alias_id, asset_id, value in aliases:
        normalized = _key(value) or value
        if (asset_id, normalized) in seen_aliases:
            raise RuntimeError(
                f"El activo {asset_id} tiene alias que colisionan al normalizar «{normalized}»."
            )
        seen_aliases.add((asset_id, normalized))
        alias_updates.append({"id": alias_id, "normalized": normalized})

    for row in asset_updates:
        bind.execute(
            sa.text(
                "UPDATE assets SET plant_tag_key = :tag_key, import_key = :import_key "
                "WHERE id = :id"
            ),
            row,
        )
    for row in alias_updates:
        bind.execute(
            sa.text("UPDATE asset_aliases SET normalized_value = :normalized WHERE id = :id"),
            row,
        )


def downgrade() -> None:
    # La normalización sin tildes es compatible hacia atrás: las claves sin
    # tildes siguen siendo valores válidos para la revisión 0002.
    pass
