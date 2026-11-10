# Modelo de datos de PRUEBA_MOTOR

**Migraciones:** `0004_test_core` (3A), `0005_documents_evidence` (3B) y `0006_thermal` (3C), 2026-11-08. **Decisiones:** ADR-014 a ADR-019.
Las fechas usan `UTCDateTime`: se guardan en UTC y se devuelven con zona.

## 1. Diagrama

```mermaid
erDiagram
    ASSET ||--o{ TEST_EXECUTION : "tiene (RESTRICT, no se transfiere)"
    TEST_TYPE ||--o{ TEST_PARAMETER_DEFINITION : define
    TEST_TYPE ||--o{ TEST_EXECUTION : clasifica
    TEST_EXECUTION ||--o{ TEST_MEASUREMENT : contiene
    TEST_PARAMETER_DEFINITION ||--o{ TEST_MEASUREMENT : tipifica
    TEST_EXECUTION |o--o| TEST_EXECUTION : "sustituye (supersedes_id)"
    TEST_MEASUREMENT ||--o{ TEST_MEASUREMENT_INPUT : "calculado desde"
    TEST_MEASUREMENT ||--o{ TEST_MEASUREMENT_HISTORY : registra
    TEST_EXECUTION ||--o{ TEST_EVIDENCE : respalda
    DOCUMENT_VERSION ||--o{ TEST_EVIDENCE : "versión citada"
    DOCUMENT_VERSION |o--o{ TEST_MEASUREMENT : "fuente"
    TEST_EXECUTION ||--o{ TEST_SERIES : contiene
    TEST_SERIES ||--o{ TEST_SERIES_POINT : puntos
    ASSET ||--o{ DOCUMENT : biblioteca
    DOCUMENT ||--o{ DOCUMENT_VERSION : versiones
```

## 2. `test_types`

| Columna | Tipo | Regla |
|---|---|---|
| `id` | UUID (String 36) | PK |
| `code` | String(40) | Único; mayúsculas, números, `_ - .` |
| `name`, `description` | Texto | |
| `category` | `electrical`, `vibration`, `thermography`, `other` | No editable |
| `modality` | `online`, `offline`, `not_applicable` | Cambiarla incrementa `config_version` |
| `status` | `active`, `inactive` | Un tipo inactivo no admite pruebas nuevas |
| `validation_status` | `pending`, `validated` | Validación técnica por la planta |
| `config_version` | Entero > 0 | Sube con cada cambio de parámetros o modalidad |
| `row_version`, `created_by`, `created_at`, `updated_at` | | |

## 3. `test_parameter_definitions`

| Columna | Regla |
|---|---|
| `test_type_id` | FK `RESTRICT`; único con `code` |
| `code`, `name`, `description` | `code` no editable |
| `data_type` | `decimal`, `integer`, `text`, `enum`, `boolean`, `date`; no editable |
| `quantity` | Obligatoria si y solo si el tipo es numérico (restricción SQL); no editable |
| `default_unit` | Unidad canónica de la magnitud |
| `enum_options` | Lista JSON de opciones; no se quitan opciones en uso |
| `value_kind` | `measured` o `calculated`; no editable |
| `is_required`, `allows_multiple` | Obligatoriedad al enviar; varias lecturas con el mismo contexto |
| `uses_phase`, `uses_point`, `uses_direction`, `uses_elapsed_time` | Contexto admitido |
| `informative_min`, `informative_max` | Rango informativo en `default_unit`; solo advierte |
| `technical_reference`, `display_order`, `status` | |

## 4. `test_executions`

| Grupo | Columnas |
|---|---|
| Identidad | `id`, `asset_id` (FK `RESTRICT`), `test_type_id` (FK `RESTRICT`), `test_type_config_version` |
| Ejecución | `executed_at` (con zona), `modality` (copiada del tipo) |
| Revisión | `status`, `revision_group_id`, `revision_number`, `supersedes_id` (FK a sí misma, único), `revision_reason` |
| Responsables | `responsible_name` (obligatorio), `responsible_role`, `recorded_by_name` |
| Instrumento | `instrument_name`, `instrument_model`, `instrument_serial`, `instrument_calibration_date`, `procedure` |
| Condiciones | `operating_condition`, `ambient_temperature_value` + `ambient_temperature_unit` (°C, K o °F), `relative_humidity_pct` (0–100), `load_value` + `load_unit` (%, corriente o potencia), `observations` |
| Decisión | `submitted_at`, `reviewed_at`, `reviewer_name`, `review_note`, `self_review` |
| Control | `created_by`, `row_version`, `created_at`, `updated_at` |

Restricciones: valor y unidad van en pareja; `(revision_group_id, revision_number)` es único.

## 5. `test_measurements`

| Grupo | Columnas |
|---|---|
| Relación | `execution_id`, `parameter_definition_id` (FK `RESTRICT`), `value_kind` |
| Valor tipado | `value_numeric` (Numeric 30,12), `value_text`, `value_boolean`, `value_date` |
| Original | `raw_value` (texto de la fuente), `raw_unit` |
| Unidad | `unit` (canónica), `normalized_value`, `normalized_unit` (solo con factor exacto) |
| Contexto | `phase`, `measurement_point`, `direction` (`horizontal`, `vertical`, `axial`), `elapsed_seconds`, `measured_at` |
| Procedencia | `origin` (`manual_entry`, `transcribed_report`, `extracted_metadata`, `extracted_parser`, `calculated`), `source_reference`, `source_locator`, `formula` |
| Estado | `status` (`active`, `voided`), `void_reason`, `out_of_informative_range`, `notes`, `sequence`, `row_version` |

Restricción SQL: un valor con `origin = calculated` debe tener `value_kind = calculated` y fórmula.
Unicidad en el servicio: sin `allows_multiple`, no hay dos lecturas activas del mismo parámetro con la misma fase, punto, dirección y tiempo.

## 6. `test_measurement_inputs`

Enlaza un valor calculado con cada medición usada (`role`, por ejemplo `ir_1min`). Único por `(calculated_measurement_id, role)`. Una medición usada por un cálculo activo no puede anularse.

## 7. `test_measurement_history`

Una fila por alta (`created`), copia en revisión (`copied`), corrección (`corrected`) o anulación (`voided`). Guarda `previous_values` y `new_values` (solo los campos que cambiaron), `reason`, `responsible_name`, `actor` y `changed_at`. Los eventos de la ejecución van en `audit_events` con `entity_type = test_execution`, y los del catálogo con `entity_type = test_type`.

## 8. Hito 3B (`0005_documents_evidence`)

- **`documents` y `document_versions`:** biblioteca del motor, recuperada del respaldo. Las versiones son inmutables, con SHA-256, clave opaca y borrado `RESTRICT`. Se añaden las categorías `test_report`, `test_data`, `thermogram` y `chart`.
- **`test_parameter_definitions`:** nuevas columnas `series_x_quantity`, `series_x_label` y `series_x_default_unit`. Una serie solo admite valores decimales (restricción SQL).
- **`test_measurements.source_document_version_id`:** FK `RESTRICT` a la versión exacta de la fuente.
- **`test_evidence`:**
  - columnas `execution_id`, `document_id`, `document_version_id`, `role` (`report`, `data`, `photo`, `thermogram`, `chart`, `other`), `description`, `status` (`active` o `voided`), `void_reason`, `created_by` y `created_at`;
  - el servicio exige que el documento sea del mismo motor y esté activo, y que no esté citado dos veces.
- **`test_series`:**
  - columnas `execution_id`, `parameter_definition_id`, `label`, `phase`, `measurement_point`, `direction`, `x_unit`, `y_unit` y `point_count`;
  - procedencia (`origin`, referencia, ubicación y versión de documento), `status` y `void_reason`.
- **`test_series_points`:** `series_id`, `position` (única por serie), `x_value`, `y_value`, el texto original `x_raw` y `y_raw`, y `elapsed_seconds` opcional.

## 9. Hito 3C (`0006_thermal`)

- **`thermal_image_analyses`:** una por evidencia (`evidence_id` único). Guarda:
  - versión exacta del archivo, estado de extracción (`common_image`, `radiometric_detected_not_decoded`, `radiometric_decoded`, `unknown_format`) y formato;
  - fabricante, modelo, serie y hora local de captura, sin zona porque EXIF no la guarda;
  - tamaño visible y de la matriz térmica, lector y versión, notas y metadatos crudos (JSON);
  - título, punto inspeccionado y descripción.
- **`thermal_extraction_items`:** borrador revisable con `field`, `label`, `value`, `unit`, `target` (`parameter:CODE`, `execution:instrument_*` o `info`), `source_locator`, `confidence`, `note`, `status` (`pending`, `accepted`, `rejected`), `measurement_id` y los datos de revisión.
- **`thermal_image_points`:** `label`, `x_ratio` e `y_ratio` (restricción 0 a 1), descripción y estado. Son una capa de la vista, no se escriben en el archivo.
- Una revisión copia los análisis, el borrador y los puntos activos sobre las evidencias copiadas.

## 10. Previsto en hitos siguientes

| Entidad | Hito | Propósito |
|---|---|---|
| `test_evaluations`, `evaluation_classifications` | 3D | Evaluación técnica con clasificación configurable |
| `normative_references` | 3D | Organismo, código, edición, alcance, cláusula, fuente y estado |
