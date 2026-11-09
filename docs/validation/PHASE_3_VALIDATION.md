# Validación de la Fase 3 — PRUEBA_MOTOR

**Alcance de este informe:** Hito 3A (núcleo de pruebas) y Hito 3B (pruebas eléctricas). El Hito 3B está en la sección 7.
**Fecha de ejecución:** 2026-11-08.
**Entorno:** Windows 11 · Python 3.14.3 · Node 26.13.

Todos los resultados proceden de ejecuciones reales. Las pruebas usan datos sintéticos de **demostración** (códigos `DEMO_*`, motores «Motor DEMO …»). La base local no recibió datos de prueba.

## 0. Punto de partida: Fase 3 anterior deshecha

El 2026-11-08 el usuario decidió deshacer la Fase 3 anterior (estabilización, DATA_MOTOR y documentos con PDF.js) y rehacer la Fase 3 como PRUEBA_MOTOR (opción B).

| Acción | Resultado |
|---|---|
| Respaldo del trabajo anterior | Rama `respaldo/fase3-expediente`, commit `341a169` (102 archivos) |
| Código | `master` vuelve a la línea base `24f842c`; árbol limpio |
| Base local | Respaldo `data/runtime/gemelo.backup-fase3-expediente-0005.db`; restaurada desde `gemelo.backup-pre-0004.db` (mismos 23 motores y 25 eventos; 0 valores y 0 documentos perdidos) |
| Frontend | `public/pdfjs` eliminado; dependencias reinstaladas con `npm ci` (sin `pdfjs-dist`) |
| Comprobación de la línea base | pytest 32/32, Vitest 26/26, migración `0003` |

### Consecuencias para esta fase

- **Vuelven los defectos D1 a D6** de la auditoría del 2026-11-03, que estaban corregidos en la versión deshecha:
  - D1: un `PATCH` reactiva un motor retirado.
  - D2: un tag puede repetir el alias de otro motor.
  - D3: las fechas de la Fase 2 se desplazan hasta cinco horas.
  - D4: los alias rechazados siguen en la búsqueda.
  - D5: `%` y `_` funcionan como comodines en la búsqueda.
  - D6: las E2E no prueban el backend real.

  Las tablas nuevas de PRUEBA_MOTOR no sufren D3 (ADR-017), y su regla de motor retirado no depende de D1. Corregir los demás requiere una decisión del usuario.
- **No hay gestión documental ni ficha técnica extensible** (FR-02 y FR-03). Las evidencias de prueba (3B) y las termografías (3C) necesitan almacenar documentos originales, así que el Hito 3B deberá incluirla.

## 1. Resumen del Hito 3A

| Suite | Comando | Resultado |
|---|---|---|
| Backend completo | `python -m pytest` | **66 aprobadas / 0 fallidas** (32 de línea base + 34 nuevas) |
| Núcleo de pruebas | `tests/test_prueba_motor_core.py` | 33 aprobadas |
| Modelos frente a migraciones | `test_models_match_migrations` | Sin diferencias |
| Migración ida y vuelta `0003 ↔ 0004` | Script de QA | Correcta |
| Lint backend | `ruff check app tests alembic` | Sin hallazgos |
| Frontend unitarias | `npm test` | 26 aprobadas (sin cambios en el frontend) |
| Tipos frontend | `tsc -b` | Sin errores |
| Prueba HTTP real | uvicorn con base temporal | Flujo completo correcto (sección 3) |

## 2. Criterios de la sección 13 del prompt

| # | Requisito | Estado | Prueba |
|---|---|---|---|
| 1 | Crear una prueba | ✅ | `test_creates_draft_linked_to_the_right_asset` |
| 2 | Asociarla al motor correcto | ✅ | Ídem; `test_execution_cannot_be_moved_to_another_asset`, `test_unknown_asset_or_type_is_rejected` |
| 3 | Registrar parámetros | ✅ | `test_new_test_type_and_parameter_need_no_code_changes`, `test_catalog_rejects_inconsistent_definitions` |
| 4 | Varios parámetros en una prueba | ✅ | `test_registers_several_parameters_and_values_per_phase` |
| 5 | Valores por fase | ✅ | Ídem: U, V, W y dos tiempos de lectura |
| 6 | Varios puntos de vibración | ⏳ 3C | El núcleo ya admite punto y dirección (`uses_point`, `uses_direction`) |
| 7 | Adjuntar múltiples documentos | ⏳ 3B | Requiere la gestión documental |
| 8 | Registrar termografías | ⏳ 3C | |
| 9 | Leer metadatos compatibles | ⏳ 3C | Cámara declarada: HIKMICRO M30 |
| 10 | Imágenes sin metadatos térmicos | ⏳ 3C | |
| 11 | Rechazar datos incompatibles | ✅ | `test_rejects_incompatible_data` (8 casos), `test_measurement_conditions_validate_units` |
| 12 | Validar unidades | ✅ | `test_validates_units_against_the_parameter_quantity`, `test_keeps_original_text_and_unit_spelling` |
| 13 | Aprobar | ✅ | `test_approve_requires_reviewer_and_marks_self_review`, `test_self_review_also_matches_who_recorded_it` |
| 14 | Rechazar | ✅ | `test_reject_requires_reason_and_keeps_the_record` |
| 15 | Corregir conservando historial | ✅ | `test_correction_keeps_previous_value_reason_and_responsible`, `test_void_keeps_the_measurement`, `test_approved_test_is_corrected_through_a_revision` |
| 16 | Consultar cronológicamente | ✅ | `test_lists_chronologically_and_filters_by_type_date_status_and_person` |
| 17 | Filtrar por tipo y fecha | ✅ | Ídem: tipo, categoría, modalidad, estado, fechas, responsable, paginación |
| 18 | Todas las pruebas de un motor | ✅ | Ídem; `test_superseded_tests_can_be_hidden_but_never_disappear` |
| 19 | Relaciones tras reiniciar | ✅ | `test_tests_and_history_persist_after_backend_restart` |
| 20 | Integridad de evidencias | ⏳ 3B | |

Además se verificó lo siguiente:
- Una fecha sin zona se rechaza, y la hora de Bogotá se conserva como el mismo instante.
- Una fecha futura se rechaza.
- Un motor retirado solo admite pruebas anteriores a su retiro.
- Un tipo inactivo no admite pruebas nuevas, pero conserva las existentes.
- Una versión desactualizada recibe 409.
- Solo un borrador es editable y los estados siguen su orden.
- Una revisión rechazada deja vigente la aprobada.
- El rango informativo marca el valor pero no impide aprobarlo.
- Los campos que definen un parámetro no se editan, y no se quitan opciones con mediciones registradas.
- Un valor calculado no entra como dato digitado sin fuente.

## 3. Prueba HTTP real

Se usó uvicorn sobre una base temporal migrada con Alembic, con un motor y un tipo DEMO:

| Paso | Resultado |
|---|---|
| Registrar prueba a las 09:15 −05:00 | 201, borrador, guardada como 14:15 UTC |
| Medición «2.5 GΩ» | 201; normalizada a 2 500 000 000 Ω |
| Enviar y aprobar con revisor «Tecnico demo» (autor «Técnico DEMO») | 200; aprobada, `self_review = true`, oficial |
| Corregir una medición de la prueba aprobada | 409 `invalid_status` |
| Historial de auditoría | `created`, `measurements_added`, `submitted`, `approved` |

## 4. Base local

Migrada de `0003_normalize_keys` a `0004_test_core`, con respaldo previo `data/runtime/gemelo.backup-pre-0004-test-core.db`. Quedaron 23 motores, 25 eventos y 0 tipos de prueba, ejecuciones o mediciones.

## 5. Defectos encontrados durante el hito

| # | Defecto | Solución |
|---|---|---|
| F1 | `relationship(order_by=[...])` no acepta textos | Función que devuelve las columnas |
| F2 | La prueba de motor retirado usaba una hora calculada antes del retiro | La prueba toma la hora real después de retirar |
| F3 | `ruff format app` reformateó archivos de la línea base | Revertidos; solo se formatean archivos nuevos o modificados |
| F4 | `docs/architecture/DECISIONS.md` tenía un byte nulo y caracteres de control en ADR-011 a ADR-013 | Reparado; solo se restauraron los nombres afectados entre comillas invertidas |

## 6. Limitaciones del Hito 3A

1. Sin interfaz gráfica: el módulo se usa por API hasta 3B a 3D.
2. Catálogo vacío en la base local; el catálogo eléctrico se carga en 3B, con validación técnica pendiente.
3. Sin usuarios ni roles: la autoaprobación se marca pero no se impide.
4. La prohibición de transferir pruebas está en la API, no en un disparador SQL.
5. `audit_events` sigue con el tipo de fecha de la Fase 2; la API de pruebas la devuelve con zona UTC explícita.
6. Las E2E de navegador no cambian porque no hay pantallas nuevas.

---

## 7. Hito 3B — Pruebas eléctricas

**Fecha:** 2026-11-08. **Autorización:** «Autorizo todo» del usuario, que cubre el Hito 3B, recuperar la gestión documental del respaldo, corregir D1 a D6 y el commit del Hito 3A (`d2d3f62`).

### 7.1 Resumen

| Suite | Resultado |
|---|---|
| Backend (`pytest`) | **137 aprobadas / 0 fallidas**: 66 de 3A, 8 de estabilización y 42 de documentos recuperadas, y 21 nuevas de pruebas eléctricas |
| Modelos frente a migraciones (`0005`) e ida y vuelta | Sin diferencias; correcto |
| `ruff check` | Sin hallazgos |
| Vitest | **30 aprobadas** (4 nuevas) |
| E2E con API simulada | **31 aprobadas** |
| E2E contra backend real (`npm run test:e2e:real`) | **11 aprobadas**: 6 de inventario y documentos, 5 de PRUEBA_MOTOR, con axe sin violaciones |
| ESLint, `tsc -b`, Prettier | Sin hallazgos |
| `npm audit --omit=dev` | 0 vulnerabilidades |
| Revisión visual | Página de prueba en claro, oscuro y móvil de 390 px, sin desbordamiento horizontal |

### 7.2 Criterios de la sección 13 cubiertos en 3B

| # | Requisito | Prueba |
|---|---|---|
| 5 | Valores por fase | `test_pi_is_calculated_with_formula_and_original_values`; E2E «registra un PI…» |
| 7 | Adjuntar múltiples documentos | `test_uploads_several_evidences_into_the_asset_library`, `test_links_existing_document_without_duplicating_it` |
| 11 | Rechazar datos incompatibles | `test_rejects_disallowed_evidence_files` (415), `test_evidence_must_belong_to_the_same_asset`, `test_series_validates_units_points_and_parameter_kind` |
| 12 | Validar unidades | Series con ejes validados; PD en pC o mV |
| 13 y 14 | Aprobar y rechazar | E2E con autorrevisión marcada y con revisor distinto |
| 15 | Corregir conservando historial | `test_calculation_protects_its_inputs`, `test_revision_keeps_evidence_and_series`; E2E «una corrección conserva el valor anterior…» |
| 19 | Relaciones tras reiniciar | `test_electrical_records_persist_after_restart` (evidencias, series y hash) |
| 20 | Integridad de evidencias | `test_evidence_integrity_is_verified`: correcto, original alterado (`hash_mismatch`) y ausente (`missing`) |

Los puntos 6, 8, 9 y 10 (vibraciones y termografía) corresponden al Hito 3C.

### 7.3 Otras comprobaciones

- Catálogo: 11 tipos, todos «pendiente», sin rangos ni límites, con carga idempotente.
- PI con unidades mixtas: 3,1 GΩ / 1500 MΩ = 2,066667, con la fórmula y los valores originales.
- PI con datos incompletos: no se calcula. PI con otros tiempos: se rechaza.
- DAR: sin tiempos o con tiempos invertidos se rechaza; 1000/800 = 1,25.
- Un cálculo vigente bloquea la corrección de sus entradas. Al anularlo, la entrada se corrige y el valor se recalcula.
- Resistencia corregida separada de la medida, y Tip-Up transcrito.
- Serie MCSA de 2000 puntos.
- Una revisión copia las evidencias (misma versión) y las series (identificadores nuevos).
- Evidencia en una prueba aprobada: 409.
- Fecha 23:30 −05:00 mostrada como el 10 de enero en hora de Colombia.
- D1 a D5: `tests/test_stabilization.py` (8 pruebas). D6: suite `tests/real`.

### 7.4 Base local

- Respaldo previo: `data/runtime/gemelo.backup-pre-0005-evidence.db`.
- Migrada a `0005_documents_evidence`, con el catálogo cargado mediante `python -m app.database.seed --test-catalog`.
- Resultado: 23 motores, 11 tipos de prueba, 51 parámetros, 0 validados, y 0 ejecuciones y documentos.

### 7.5 Defectos encontrados durante el hito

| # | Defecto | Solución |
|---|---|---|
| F5 | La E2E de corrección enviaba una medición antes de que terminara la anterior: el backend respondió 409 por versión, que es el comportamiento correcto | La prueba espera la confirmación de cada medición |
| F6 | El historial mostraba «Datos 0» en pruebas que solo tienen series | `series_count` en el resumen; la interfaz suma mediciones y series |
| F7 | Pie, menú, inicio y configuración seguían diciendo «Fase 2 · Hito 2A» o «documentos pendientes» | Textos actualizados |
| F8 | `tsconfig.json` ya incumplía Prettier en la línea base | Formateado |

### 7.6 Limitaciones

1. Validación técnica pendiente de todo el catálogo eléctrico. No hay procedimientos reales de planta.
2. Sin usuarios ni roles: la autorrevisión se marca pero no se impide.
3. La corrección por temperatura y el Tip-Up no se calculan; se registran transcritos.
4. La gráfica representa una sola serie; las tendencias entre pruebas son de la Fase 4.
5. DATA_MOTOR extensible (FR-02) sigue sin implementar.
6. La búsqueda del visor PDF resalta el fragmento completo de texto, no solo el término (heredado del respaldo).
