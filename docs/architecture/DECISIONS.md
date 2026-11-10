# Registro de decisiones de arquitectura (índice)

**Última actualización:** 2026-11-08.

Las decisiones aprobadas por el usuario se registran aquí y, cuando requieren detalle, en archivos ADR independientes dentro de `docs/decisions/`.

| ADR | Tema | Estado | Fecha |
|---|---|---|---|
| ADR-005 | Adoptar GECELCA Brand Spec 1.0 | Aceptada | 2026-10-30 |
| ADR-006 | Identidad de activo en tres canales separados | Aceptada | 2026-11-02 |
| ADR-007 | Retiro lógico y unicidad parcial del tag de planta | Aceptada | 2026-11-02 |
| ADR-008 | Importación con previsualización y confirmación todo-o-nada | Aceptada | 2026-11-02 |
| ADR-009 | Semilla U1 explícita, idempotente y con estado nulo | Aceptada | 2026-11-02 |
| ADR-010 | Actor de demostración preparado para autorización futura | Aceptada | 2026-11-02 |
| ADR-011 | Claves de identidad normalizadas sin tildes | Aceptada | 2026-11-02 |
| ADR-012 | La confirmación de importación bloquea, no excluye en silencio | Aceptada | 2026-11-02 |
| ADR-013 | Estado del inventario en la URL y pruebas E2E sin backend real | Aceptada | 2026-11-02 |
| ADR-014 | Núcleo genérico de pruebas configurado por catálogo | Aceptada | 2026-11-08 |
| ADR-015 | Estados de revisión, correcciones y revisiones inmutables | Aceptada | 2026-11-08 |
| ADR-016 | Registro de magnitudes y unidades con conversiones exactas | Aceptada | 2026-11-08 |
| ADR-017 | Fechas en UTC con zona en las tablas de PRUEBA_MOTOR | Aceptada | 2026-11-08 |
| ADR-018 | Evidencias sobre la biblioteca documental, series de puntos y cálculos PI/DAR | Aceptada | 2026-11-08 |
| ADR-019 | Lector termográfico propio, borrador revisable y adaptador HIKMICRO no decodificante | Aceptada | 2026-11-08 |
| ADR-020 | Navegación centrada en unidad y motor, DATA_MOTOR recuperado y carga por arrastre | Aceptada | 2026-11-09 |

## ADR-006 — Identidad de activo

**Contexto:** los informes usan nombres, códigos y tags inconsistentes. `U1-SEED-###` es una clave temporal, no un tag oficial.

**Decisión:**
1. Cada activo recibe un UUID interno permanente.
2. `plant_tag` es opcional y solo se llena con un tag oficial verificado.
3. `import_key` es opcional y sirve para conciliación e idempotencia.
4. Los alias históricos viven en `asset_aliases`, separados de los dos anteriores.
5. La búsqueda global indexa los cuatro canales, pero la interfaz los muestra con etiquetas distintas.

**Consecuencias:** no se confunde una clave de importación con un tag; una prueba o documento futuro debe asociarse al UUID, no al nombre.

## ADR-007 — Retiro lógico y tag de posición

**Contexto:** un motor retirado puede ser reemplazado por otro que herede el tag de posición.

**Decisión:**
1. No se borra físicamente ningún activo.
2. El retiro exige motivo, versión y actor; establece `status = retired` y `retired_at`.
3. El tag oficial es único solo entre activos con `retired_at IS NULL`.
4. El reemplazo crea un activo nuevo y una relación predecesor → sucesor.
5. No se transfieren pruebas, documentos ni alias al sucesor.

**Consecuencias:** se conserva la historia; el sucesor puede reutilizar el tag de posición sin violar unicidad.

## ADR-008 — Importación controlada

**Contexto:** una carga masiva silenciosa puede crear duplicados o datos inventados.

**Decisión:**
1. El archivo se carga a un lote de previsualización; no crea activos todavía.
2. Se validan columnas, tipos, unidades, duplicados contra la base y duplicados internos.
3. Cada fila muestra errores y puede corregirse o excluirse.
4. La confirmación revalida todas las filas incluidas y es **todo-o-nada**.
5. Si una fila incluida es inválida o duplicada, no se crea ninguna.
6. El reporte final conserva conteos, IDs creados y advertencias.
7. La plantilla CSV/XLSX es descargable.

**Consecuencias:** la importación es auditable y repetible; el usuario debe resolver conflictos antes de confirmar.

## ADR-009 — Semilla U1

**Contexto:** existe un listado preliminar de 23 motores de U1 sin datos de placa verificados.

**Decisión:**
1. La semilla se ejecuta con un comando explícito, no al arrancar la API.
2. Es idempotente por `import_key`.
3. `status` queda `NULL` y se muestra como “No registrado”.
4. Los campos técnicos no suministrados quedan `NULL`.
5. `verification_status` queda `pending`.
6. `U1-SEED-###` no se guarda como tag ni alias.
7. U2 permanece vacía.

**Consecuencias:** la demo no afirma tensión MT, estado operativo ni existencia física verificada.

## ADR-010 — Actor de demostración

**Contexto:** la autenticación corporativa no está aprobada ni disponible.

**Decisión:** los endpoints de escritura reciben un `Actor` por dependencia (`demo-local`, no autenticado). Los servicios registran ese identificador en auditoría. La futura integración con Entra ID/OIDC sustituye solo la dependencia.

**Consecuencias:** no se simula una autenticación inexistente; el diseño queda listo para roles sin reescribir el dominio.

## ADR-011 — Claves de identidad sin tildes

**Contexto:** `normalize_key` solo pasaba a mayúsculas. «M-101 histórico» y «M-101 HISTORICO» se aceptaban como alias distintos del mismo motor y podían crear identificadores ambiguos entre motores. La prueba `test_aliases_are_separate_searchable_identifiers` fallaba por esta causa.

**Decisión:** `normalize_key` elimina tildes (NFKD), colapsa espacios y pasa a mayúsculas. La migración `0003_normalize_keys` recalcula `plant_tag_key`, `import_key` y `asset_aliases.normalized_value`; si el recálculo provoca una colisión entre activos distintos, se detiene sin escribir y exige resolución manual. Los valores visibles (`plant_tag`, `value`) no cambian.

**Consecuencias:** la detección de duplicados y de alias ambiguos es insensible a tildes; no se fusionan identidades automáticamente.

## ADR-012 — Confirmación de importación que bloquea

**Contexto:** al confirmar, el lote se revalida contra la base. Antes, una fila aprobada en la previsualización que se volvía duplicada (porque otro usuario registró el mismo tag entretanto) se excluía automáticamente y el resto se importaba: una importación parcial silenciosa. Además, cualquier fila con valores numéricos provocaba un error 500, porque se intentaba guardar Decimal en una columna JSON.

**Decisión:** si alguna fila que el usuario dejó incluida deja de ser válida al confirmar, la confirmación responde 409 import_has_blocking_rows, guarda el estado revalidado del lote para mostrarlo y no crea ningún activo. Los decimales se guardan como texto exacto en `normalized_data`.

**Consecuencias:** el usuario siempre ve y decide sobre los cambios antes de crear registros.

## ADR-013 — Estado del inventario en la URL y E2E deterministas

**Decisión:**
1. Búsqueda, filtros, unidad, orden y página del inventario viven en los parámetros de la URL (/inventario?q=…&unit=U1&sort_by=name…). Así una vista se puede compartir, recargar o abrir desde el buscador global de la barra superior.
2. La fixture `api` de Playwright es automática: ninguna prueba E2E depende de un backend en ejecución. Antes, varias pruebas consultaban sin advertirlo el backend real del puerto 8000 a través del proxy de `vite preview`.

**Consecuencias:** las pruebas son reproducibles y la navegación es similar a la de OneDrive/SharePoint (URL = vista). No se añadió ninguna dependencia nueva.

## ADR-014 a ADR-017 — PRUEBA_MOTOR (Fase 3, Hito 3A)

Detalle en `docs/decisions/ADR-014-nucleo-generico-de-pruebas.md`, `ADR-015-estados-y-revisiones.md`, `ADR-016-registro-de-unidades.md` y `ADR-017-fechas-utc-en-pruebas.md`.

## ADR-018 a ADR-022

Archivos propios en `docs/decisions/`: ADR-018 (evidencias, series y cálculos), ADR-019 (lector térmico y borrador), ADR-020 (navegación por unidad y motor), **ADR-021 (informes consolidados con IA; propuesta, sin implementar)** y **ADR-022 (condición calculada por reglas; aceptada en su principio, sin implementar)**.

**Nota de numeración:** la Fase 3 anterior (expediente técnico), deshecha por decisión del usuario el 2026-11-08, usó también los números ADR-014 a ADR-017 para otras decisiones. Esos archivos solo existen en la rama `respaldo/fase3-expediente` y no están vigentes.
