# Modelo conceptual de datos — v0.5

El modelo debe soportar más de 30 motores y crecer sin cambiar estructura cada vez que se añade una prueba. Se propone un esquema relacional con extensiones para atributos y catálogos versionados. El SQL específico se diseñará en el primer hito de implementación.

## Entidades

### 1. Unit
- `id`, `code` (U1/U2), `name`, `description`.

### 2. Motor (Asset)
- `id` UUID/ID interno estable; `unit_id`; `plant_tag` nullable; `name`; `manufacturer`; `model`; `serial_number`; `location`; `status` (activo, retirado, en reparación, desconocido); fechas conocidas; `predecessor_asset_id`/`successor_asset_id`; notas; timestamps.
- Los valores desconocidos deben permanecer null y pueden acompañarse de `verification_status`/fuente.
- No borrar activos retirados ni reutilizar sus IDs.

### 3. AssetAlias
- `id`, `asset_id`, `alias_value`, `alias_type`, `source_document_id`, `confidence`, `verified_by`, `verified_at`.
- Un alias puede ser ambiguo hasta revisión; el sistema no asigna automáticamente una prueba si hay conflicto.

### 4. AssetAttributeDefinition / AssetAttributeValue
- Definición de campo nuevo: clave, nombre, tipo, unidad, validación, catálogo de activos aplicable y versión.
- Valor por motor: valor, unidad, fuente, fecha de verificación, estado y autor.
- Evita campos rígidos o cambios de esquema constantes para datos de fabricante que varíen por motor.

### 5. Document
- Dueño: `asset_id` (motor) o `transformer_id` (transformador auxiliar, desde el 2026-12-21, migración 0015); exactamente uno de los dos (`ck_documents_single_owner`).
- `id`, `asset_id` nullable si aún no se ha asignado, `category`, `original_filename`, `mime_type`, `extension`, `size_bytes`, `sha256`, `storage_provider`, `storage_key`, `uploaded_by`, `uploaded_at`, `document_date` nullable, `source`, `version`, `parent_document_id` para derivado y `processing_status`.
- Categorías: placa, datasheet, manual, plano, informe de prueba, termografía, vibración, orden/intervención, procedimiento, norma/referencia autorizada, otro.
- `storage_key` no debe contener credenciales ni public URLs.

### 6. DocumentExtraction
- `id`, `document_id`, `provider/parser`, versión de herramienta/modelo, fecha, estado, salida JSON validada, errores, hash del original procesado y métricas de confianza si la herramienta las produce.
- Mantener las extracciones previas para auditoría; una nueva extracción no sobrescribe la anterior.

> **Implementado en la Fase 3, Hito 3A (2026-11-08):** las secciones 7 a 9 están construidas con los nombres `test_types`, `test_parameter_definitions`, `test_executions` y `test_measurements`. El esquema vigente está en `docs/architecture/TEST_DATA_MODEL.md`.

### 7. TestType / TestParameterDefinition
- Tipo: código, nombre, categoría (online, offline, termografía, vibración, complementaria), descripción, estado y método/procedimiento asociado.
- Parámetro: código, nombre, tipo de dato, unidad canónica opcional, alias conocidos, fases/puntos posibles, reglas de normalización y requisitos de contexto.
- El esquema debe permitir agregar parámetros nuevos sin generar columnas nuevas por ensayo.

### 8. TestRun
- `id`, `asset_id`, `test_type_id`, fecha, hora, condición del motor, carga/velocidad/temperatura si existe, instrumento, serie/calibración si aplica, procedimiento/versión, responsable, notas y estado de revisión.
- Adjuntos muchos-a-muchos con `Document`, para permitir informe, gráfica e imagen.

### 9. TestResult / Measurement
- `id`, `test_run_id`, `parameter_definition_id` nullable cuando el parámetro aún no está catalogado, `raw_value`, `raw_unit`, `normalized_value`/`normalized_unit` opcionales, fase/punto/dirección/ROI, fecha de lectura, source locator (página, hoja/celda, figura, region), `origin_kind` (manual, parser, OCR, IA, radiometría, transcrito_informe), `review_status`, `reviewed_by`, `reviewed_at`, `notes`.
- Conservar valor/unidad originales. Normalizar solo mediante conversión aprobada y trazable.

### 10. ThermalImageAnalysis
- `id`, `document_id`, `camera_make`, `camera_model`, `format_class`, `decoder_name/version`, `radiometric_status`, `emissivity`, `reflected_apparent_temperature`, `ambient_temperature`, `distance`, `load_context`, `unit`, `min/max/mean` cuando sea válido, referencia a matriz/derivado privado, estado de validación.
- Los estadísticos por píxel deben indicar método y no existir si no hubo decodificación válida. Las cifras transcritas desde un informe deben diferenciarse de las extraídas de radiometría.

### 11. TechnicalStandard / TechnicalRule / RuleEvaluation
- Norma: organización, código, título, edición/año, URL o ubicación autorizada, licencia/estado de acceso, estado de vigencia confirmado y fecha de revisión.
- Regla: prueba/parámetro/máquina al que aplica, cláusula/tabla, condiciones, unidades, operador, límite, severidad, vigencia, autor y aprobador técnico.
- Evaluación: motor, mediciones de entrada, versión de regla, resultado, evidencia, incertidumbre, fecha y revisor.
- Una regla inactiva/pendiente no activa alertas automáticas.

### 12. ConditionAssessment / Finding
- motor, fecha, hallazgo, severidad si está aprobada, texto de explicación, datos fuente, regla/modelo/versión, incertidumbre, estado de revisión y responsable.
- Diferenciar clasificación determinista, criterio normativo e inferencia generativa.

### 13. Intervention / WorkProposal
- intervención: fechas, tipo, síntoma, causa (confirmada/no confirmada), acción, resultado, documento/orden de origen y notas.
- propuesta: motor, evidencia, motivo, acción sugerida, prioridad sugerida, estado, revisor y aprobación.
- La propuesta no es una orden corporativa ejecutada.

### 14. User / Role / AuditEvent
- usuario/rol; evento de alta/cambio/carga/descarga sensible/revisión/aprobación/rechazo/reemplazo y metadatos necesarios sin secretos.

## Relación de entidades simplificada

```mermaid
erDiagram
    UNIT ||--o{ ASSET : contains
    ASSET ||--o{ ASSET_ALIAS : has
    ASSET ||--o{ DOCUMENT : owns
    ASSET ||--o{ TEST_RUN : receives
    TEST_TYPE ||--o{ TEST_RUN : classifies
    TEST_RUN ||--o{ MEASUREMENT : produces
    DOCUMENT ||--o{ DOCUMENT_EXTRACTION : yields
    DOCUMENT ||--o{ THERMAL_IMAGE_ANALYSIS : may_have
    TEST_RUN }o--o{ DOCUMENT : evidence
    ASSET ||--o{ INTERVENTION : history
    ASSET ||--o{ CONDITION_ASSESSMENT : assessed_by
    TECHNICAL_RULE ||--o{ RULE_EVALUATION : applied_as
```

## Informes eléctricos consolidados (FR-14, migración 0009)
- `electrical_reports`: un PDF por unidad (SHA-256 único por unidad, ruta del original, páginas, fecha, actor).
- `electrical_report_motors`: un resultado por motor del informe (`asset_id` o sin asignar, páginas de origen, `data` JSON editable, `original_data` JSON inmutable, `row_version`).
- `electrical_report_edits`: auditoría de cada corrección (ruta, antes, después, motivo, actor, fecha).
Los resultados se consultan por activo y no pasan por `TEST_RUN`; los espectros se guardan como derivados PNG del informe.

## Transformadores auxiliares (ADR-027, migración 0013)

- `transformers`: uno por unidad (`TX-AUX-U1`, `TX-AUX-U2`). Guarda la placa y los criterios transcritos (JSON).
- `transformer_imports`: libro original con SHA-256 y clave de almacenamiento, avisos, comentarios por hoja y notas. Solo una importación activa por transformador.
- `transformer_samples`: una muestra de aceite por fecha. Su origen es `excel`, con referencia a la importación, o `manual`.
- `transformer_values`: un valor por parámetro de la lista cerrada (`transformer_catalog.py`), con número, texto informado, nota y origen (`Hoja!Celda` o `calculado: …`).
- `transformer_comments` (migración 0014): comentarios escritos en la aplicación, por tema (hoja del libro), con fecha digitada (`comment_date`, aaaa-mm-dd), texto y autor. Se pueden eliminar (queda en la auditoría). Al importar un libro, sus notas de celda (`transformer_values.note`) y el área de comentarios de cada hoja (`transformer_imports.sheet_comments`) se copian aquí a nombre de quien importa, sin repetir los iguales.

## Reglas de integridad
1. El ID interno del motor es único y no se reutiliza.
2. Una unidad no impone máximo de activos.
3. No asignar documentos a un activo si la identidad no se resuelve con seguridad.
4. Reemplazar no transfiere resultados; se conserva relación entre activos.
5. Archivo original inmutable; los derivados apuntan a padre y no eliminan el original.
6. Las mediciones mantienen valor/unidad original, origen y estado de revisión.
7. Solo resultados aprobados y comparables participan en tendencias oficiales.
8. Cada regla contiene fuente/edición/alcance/aprobador.
9. Una evaluación guarda la versión exacta de la regla usada.
10. Datos desconocidos siguen siendo desconocidos; no se imputan silenciosamente.


## Preferencias de interfaz (nueva entidad lógica `UserPreference`)
- `user_id` o identificador de sesión demo.
- `theme`: `system`, `light` o `dark`.
- `font_family`: valor fijo de marca `urbanist` (Arial se reserva para visualizaciones/gráficas, no como preferencia general).
- `updated_at`.
En el MVP puede persistirse en almacenamiento local del navegador; la capa de preferencias debe permitir trasladarlo a un perfil de usuario. No guardar contraseñas ni secretos en preferencias.

## Semillas de inventario
El CSV `data/seeds/unidad_1_motores.csv` contiene 23 posiciones de U1. La clave `U1-SEED-###` es un identificador temporal de importación, separado del UUID persistente de `Asset` y del `plant_tag`. No confirmar automáticamente los campos técnicos que el CSV deja vacíos. La importación debe ser idempotente mediante la clave temporal, para evitar duplicados al repetir la carga.
