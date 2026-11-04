# Modelo de datos implementado — Fase 2A

**Estado:** esquema físico de la Fase 2A; migraciones `0002_assets` y `0003_normalize_keys`.
**Última actualización:** 2026-11-02.
**Implementación:** `backend/app/models/` y `backend/alembic/versions/0002_assets.py`, `0003_normalize_keys.py`.

> **Normalización de claves (0003, ADR-011).** `plant_tag_key`, `import_key` y `asset_aliases.normalized_value` se guardan sin tildes, con espacios colapsados y en mayúsculas (`app.core.text.normalize_key`). Así «M-101 histórico» y «M-101 HISTORICO» son el mismo identificador. La migración recalcula los registros existentes y **se detiene sin modificar nada** si el recálculo produjera una colisión entre activos distintos.
>
> **`import_rows.normalized_data`** guarda los valores decimales como texto exacto (por ejemplo `"0.89"`), no como float, para no perder precisión en la columna JSON.

Este documento describe lo que existe en la base. Las entidades de DATA_MOTOR, PRUEBA_MOTOR, documentos, tendencias e IA son propuestas conceptuales y **no están implementadas**.

## 1. Diagrama

```mermaid
erDiagram
    UNIT ||--o{ ASSET : contains
    ASSET ||--o{ ASSET_ALIAS : has
    ASSET ||--o| ASSET_REPLACEMENT : predecessor
    ASSET ||--o| ASSET_REPLACEMENT : successor
    ASSET ||--o{ AUDIT_EVENT : audited
    IMPORT_BATCH ||--o{ IMPORT_ROW : stages
    IMPORT_ROW }o--o| ASSET : creates
```

## 2. `units` (Fase 1)

| Columna | Tipo | Regla |
|---|---|---|
| `id` | Integer PK | Autoincremental |
| `code` | String(10) | Único, `U1`/`U2` |
| `name` | String(120) | Obligatorio |
| `description` | Text | Nulo permitido |

No impone límite de activos por unidad.

## 3. `assets`

| Columna | Tipo | Regla |
|---|---|---|
| `id` | String(36) PK | UUID generado por la aplicación; permanente |
| `unit_id` | Integer FK `units.id` | `ON DELETE RESTRICT` |
| `name` | String(200) | Obligatorio |
| `equipment_family` | String(160) | Nulo |
| `plant_tag` | String(120) | Tag oficial; nulo si no está verificado |
| `plant_tag_key` | String(120) | Normalizado en mayúsculas para unicidad |
| `import_key` | String(120) | Único global; referencia de importación, no tag |
| `manufacturer` | String(160) | Nulo |
| `model` | String(160) | Nulo |
| `serial_number` | String(160) | Nulo |
| `manufacturing_year` | Integer | `>= 1900` |
| `location` | String(200) | Nulo |
| `description` | Text | Nulo |
| `notes` | Text | Nulo |
| `rated_power_kw` | Numeric(12,3) | `> 0` si existe |
| `rated_voltage_v` | Numeric(12,3) | `> 0` si existe |
| `rated_current_a` | Numeric(12,3) | `> 0` si existe |
| `frequency_hz` | Numeric(8,3) | `> 0` si existe |
| `rated_speed_rpm` | Numeric(10,2) | `> 0` si existe |
| `power_factor` | Numeric(5,3) | `> 0` y `<= 1` si existe |
| `status` | String(30) | Nulo o valor del enum |
| `verification_status` | String(20) | Obligatorio; por defecto `pending` |
| `retired_at` | DateTime(timezone) | Marca de retiro lógico |
| `retirement_reason` | Text | Motivo del retiro |
| `search_text` | Text | Texto normalizado para búsqueda global |
| `row_version` | Integer | Control de concurrencia optimista; `> 0` |
| `created_at` | DateTime(timezone) | UTC |
| `updated_at` | DateTime(timezone) | UTC |

### Reglas de integridad

- `status` admite `in_service`, `out_of_service`, `maintenance`, `reserve`, `retired` o `NULL`.
- `verification_status` admite `pending`, `partial`, `verified`, `rejected`.
- No se puede crear un activo con estado `retired`; el retiro tiene una acción propia.
- El tag oficial es único **solo entre activos con `retired_at IS NULL`**. Un sucesor puede heredar el tag de posición cuando el predecesor fue retirado.
- `import_key` es único en toda la tabla, incluso para retirados, para que una reimportación no duplique.
- La combinación fabricante + modelo + número de serie se controla en servicio entre activos activos.
- No existe endpoint de borrado físico.

### Índices

- `ix_assets_unit_id`
- `ix_assets_unit_status (unit_id, status)`
- `ix_assets_updated_at`
- `uq_assets_active_plant_tag_key` (único parcial `retired_at IS NULL`)
- `uq_assets_import_key` (único)

## 4. `asset_aliases`

| Columna | Tipo | Regla |
|---|---|---|
| `id` | String(36) PK | UUID |
| `asset_id` | String(36) FK `assets.id` | `ON DELETE RESTRICT` |
| `value` | String(160) | Valor visible |
| `normalized_value` | String(160) | Normalizado para comparación |
| `alias_type` | String(40) | Por defecto `historical` |
| `source` | Text | Fuente documental o física |
| `notes` | Text | Nulo |
| `status` | String(20) | `pending`, `verified`, `rejected` |
| `verified_by` | String(120) | Actor que verifica |
| `verified_at` | DateTime(timezone) | Fecha de verificación |
| `created_at` | DateTime(timezone) | UTC |

Reglas:
- Único por `(asset_id, normalized_value)`.
- No puede coincidir con un tag, clave de importación o alias de **otro** activo no retirado.
- Tampoco puede duplicar el tag o `import_key` del mismo activo.
- Se puede verificar o rechazar; no se borra el registro.
- El alias participa en la búsqueda global del activo.

## 5. `asset_replacements`

| Columna | Tipo | Regla |
|---|---|---|
| `id` | String(36) PK | UUID |
| `predecessor_asset_id` | String(36) FK | Único; activo retirado |
| `successor_asset_id` | String(36) FK | Único; activo nuevo |
| `replaced_at` | DateTime(timezone) | Fecha del reemplazo |
| `reason` | Text | Nulo |
| `created_by` | String(120) | Actor |
| `created_at` | DateTime(timezone) | UTC |

Reglas:
- El predecesor debe estar retirado.
- Solo puede existir un reemplazo por predecesor.
- Un activo no puede ser predecesor y sucesor de sí mismo.
- El sucesor se crea como activo nuevo. **No hereda pruebas, documentos ni alias**; solo puede heredar el tag de posición.
- Ambas fichas conservan historias de auditoría separadas.

## 6. `audit_events`

| Columna | Tipo | Regla |
|---|---|---|
| `id` | Integer PK | Autoincremental |
| `entity_type` | String(40) | `asset`, `import_batch` |
| `entity_id` | String(36) | UUID del recurso |
| `action` | String(60) | Acción registrada |
| `actor` | String(120) | Identificador del actor |
| `occurred_at` | DateTime(timezone) | UTC |
| `changes` | JSON | Cambios o metadatos; nunca secretos |

Acciones usadas: `asset_created`, `asset_updated`, `asset_retired`, `asset_replacement_registered`, `asset_created_as_replacement`, `asset_seeded`, `asset_imported`, `alias_created`, `alias_status_changed`, `import_previewed`, `import_row_updated`, `import_cancelled`, `import_confirmed`.

## 7. `import_batches`

| Columna | Tipo | Regla |
|---|---|---|
| `id` | String(36) PK | UUID |
| `original_filename` | String(255) | Nombre saneado; sin ruta |
| `file_sha256` | String(64) | Hash del archivo cargado |
| `size_bytes` | Integer | Tamaño |
| `content_type` | String(120) | MIME declarado |
| `status` | String(20) | `preview_ready`, `confirmed`, `cancelled`, `failed` |
| `total_rows`, `valid_rows`, `invalid_rows`, `duplicate_rows`, `imported_rows`, `excluded_rows` | Integer | Conteos reales |
| `warnings` | JSON | Advertencias visibles |
| `summary` | JSON | Columnas, IDs creados, error de confirmación |
| `created_by` | String(120) | Actor |
| `created_at`, `confirmed_at` | DateTime(timezone) | UTC |

El archivo no se almacena en disco; solo se conservan hash y metadatos.

## 8. `import_rows`

| Columna | Tipo | Regla |
|---|---|---|
| `id` | String(36) PK | UUID |
| `batch_id` | String(36) FK | `ON DELETE RESTRICT` |
| `row_number` | Integer | Número de fila del archivo |
| `sheet_name` | String(120) | Hoja XLSX, si aplica |
| `raw_data` | JSON | Datos de la fila (con correcciones de previsualización) |
| `normalized_data` | JSON | Valores normalizados y clave de importación |
| `status` | String(20) | `valid`, `invalid`, `duplicate`, `excluded`, `imported` |
| `include` | Boolean | Selección explícita |
| `errors` | JSON | Lista de errores por campo |
| `duplicate_kind` | String(40) | `*_db` o `*_file` |
| `duplicate_asset_id` | String(36) | Activo existente que causa el duplicado |
| `asset_id` | String(36) | Activo creado al confirmar |
| `created_at` | DateTime(timezone) | UTC |

## 9. Enumeraciones

```text
AssetStatus:          in_service | out_of_service | maintenance | reserve | retired
VerificationStatus:   pending | partial | verified | rejected
AliasStatus:          pending | verified | rejected
ImportBatchStatus:    preview_ready | confirmed | cancelled | failed
ImportRowStatus:      valid | invalid | duplicate | excluded | imported
```

`status = NULL` se presenta en la interfaz como **“No registrado”**. No significa “en servicio”.

## 10. Semilla U1

- Fuente: `data/seeds/unidad_1_motores.csv`.
- Exactamente 23 filas.
- `U1-SEED-###` se guarda solo en `import_key`.
- `plant_tag`, fabricante, modelo, serie, tensión, potencia, ubicación y estado quedan `NULL`.
- `verification_status = pending`.
- El comando es explícito e idempotente: `python -m app.database.seed --assets-u1`.
- La segunda ejecución omite las 23 claves existentes y no crea duplicados.
- U2 no recibe datos de inventario en esta fase.

## 11. Entidades futuras (no implementadas)

Las propuestas de `docs/DATA_MODEL.md` para documentos, extracciones, pruebas, mediciones, termografía, reglas, hallazgos e intervenciones siguen siendo conceptuales. No deben crearse tablas ni endpoints de 2B/2C sin un hito aprobado.

El diseño propuesto para los hitos 2B y 2C está en `docs/modules/DATA_MOTOR.md` §3 (atributos tipados por definición con procedencia y verificación) y `docs/modules/DOCUMENT_MANAGEMENT.md` §3 (documento lógico + versiones inmutables + `StorageProvider`).
