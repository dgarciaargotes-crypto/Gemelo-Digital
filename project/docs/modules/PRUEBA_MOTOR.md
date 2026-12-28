# Módulo PRUEBA_MOTOR

**Fase:** 3 — Sistema de registro, gestión e historial de pruebas predictivas.
**Requisitos:** FR-04 y la parte de pruebas de FR-05. **Criterios:** CA-05, CA-06 y CA-08.
**Estado:** Hitos 3A (núcleo), 3B (pruebas eléctricas) y 3C (vibraciones y termografía) implementados el 2026-11-08. Hito 3D autorizado por el usuario el 2026-11-09; sin empezar.

## 1. Propósito

Cada motor tiene un historial individual con todas las pruebas predictivas y preventivas de su vida útil: eléctricas ONLINE y OFFLINE, vibraciones, termografías y otras técnicas configurables. Cada prueba es una entidad propia, ligada de forma permanente a su motor, con sus mediciones, su procedencia y su estado de revisión.

## 2. Hitos

| Hito | Contenido | Estado |
|---|---|---|
| 3A — Núcleo | Catálogo de tipos y parámetros, ejecuciones, mediciones tipadas, unidades, estados, correcciones con historial, revisiones y API | ✅ Implementado |
| 3B — Pruebas eléctricas | Catálogo ONLINE y OFFLINE, formularios por fase, series de varios puntos, cálculo de PI y DAR, evidencias documentales, interfaz | ✅ Implementado (ver `ELECTRICAL_TESTS.md`) |
| 3C — Vibraciones y termografías | Puntos y direcciones, espectros desde CSV, imágenes, lectura de metadatos (HIKMICRO M30), borrador de extracción revisable, puntos sobre la imagen | ✅ Implementado (ver `VIBRATION_TESTS.md` y `THERMOGRAPHY_TESTS.md`) |
| 3D — Historial técnico | Vista cronológica, filtros, detalle, evaluaciones técnicas, referencias normativas, distinción visual de estados | Pendiente |

## 3. Conceptos

- **Tipo de prueba** (`test_types`): técnica de ensayo configurable. Tiene código, categoría (eléctrica, vibración, termografía, otra), modalidad (ONLINE, OFFLINE, no aplica), estado, validación técnica y versión de configuración.
- **Parámetro** (`test_parameter_definitions`): magnitud que se registra en un tipo. Declara tipo de dato, magnitud física, unidad por defecto, obligatoriedad, si admite varias lecturas y qué contexto acepta: fase o devanado, punto de medición, dirección y tiempo de lectura.
- **Ejecución** (`test_executions`): una prueba real sobre un motor. Incluye fecha y hora con zona, responsable, instrumento, serie, calibración, procedimiento, condiciones de operación, temperatura ambiente, humedad, carga y observaciones.
- **Medición** (`test_measurements`): un valor tipado con su unidad, contexto, origen y fuente.
- **Revisión**: versión corregida de una prueba aprobada o rechazada. La anterior se conserva.

## 4. Reglas de integridad (implementadas en 3A)

1. **No se transfieren pruebas.** El motor se fija al crear la prueba; ningún endpoint lo cambia.
2. **No se elimina nada.** No hay endpoints de borrado. Una medición se anula con motivo y sigue visible.
3. **Separación de conceptos.** El valor medido, el valor calculado (`value_kind`), el rango informativo (solo advierte) y la evaluación del ingeniero (Hito 3D) se guardan por separado. El sistema no clasifica ni calcula índices de salud. **Cambio del 2026-11-09 (ADR-022):** por decisión del usuario, las pruebas eléctricas sí se clasifican en normal, observación, precaución o severo mediante reglas con fuente y aprobador, y se calcula la condición global del motor. Se mantiene la separación de conceptos y la prohibición de índices numéricos de salud.
4. **Valor original intacto.** Se guardan el texto y la unidad tal como aparecen en la fuente; la unidad canónica y el valor normalizado son adicionales (ADR-016).
5. **Procedencia.** Cada medición indica su origen: digitada, transcrita de informe, extraída de metadatos, extraída por parser o calculada. Un dato transcrito exige la referencia del informe y admite su ubicación (página, tabla, hoja).
6. **Estados.** Borrador → pendiente de revisión → aprobada o rechazada; «sustituida» cuando una revisión aprobada la reemplaza (ADR-015).
7. **Sin cambios silenciosos.** Solo un borrador se edita. Cada corrección guarda valor anterior, valor nuevo, motivo, responsable y fecha. Una prueba aprobada se corrige mediante una revisión.
8. **Aprobación sin roles.** El nombre del revisor es obligatorio. Si coincide con el autor se marca como autorrevisión.
9. **Oficialidad.** Solo una prueba aprobada y no sustituida es oficial (`is_official`); las tendencias futuras usarán solo esas.
10. **Motor retirado.** Conserva su historial y admite pruebas ejecutadas antes de su retiro.
11. **Concurrencia.** Cada cambio exige la versión vigente (`row_version`).

## 5. API (Hito 3A)

| Método y ruta | Uso |
|---|---|
| `GET /api/v1/test-types` | Listar el catálogo; filtros `category`, `modality`, `status` |
| `POST /api/v1/test-types` | Crear un tipo con sus parámetros |
| `GET`, `PATCH /api/v1/test-types/{id}` | Consultar o editar nombre, modalidad, descripción, estado y validación |
| `POST /api/v1/test-types/{id}/parameters` | Agregar un parámetro |
| `PATCH /api/v1/test-parameters/{id}` | Editar un parámetro, sin cambiar código, tipo de dato ni magnitud |
| `GET /api/v1/measurement-units` | Magnitudes y unidades admitidas |
| `GET /api/v1/assets/{id}/test-executions` | Historial del motor; filtros por categoría, modalidad, tipo, estado (varios), rango de fechas y responsable; orden ascendente o descendente; paginación |
| `POST /api/v1/assets/{id}/test-executions` | Registrar una prueba en borrador |
| `GET`, `PATCH /api/v1/test-executions/{id}` | Detalle con mediciones y revisiones; editar los datos de un borrador |
| `POST /api/v1/test-executions/{id}/measurements` | Registrar una o varias mediciones |
| `PATCH /api/v1/test-measurements/{id}` | Corregir con motivo y responsable |
| `POST /api/v1/test-measurements/{id}/void` | Anular con motivo |
| `POST /api/v1/test-executions/{id}/submit` | Enviar a revisión |
| `POST /api/v1/test-executions/{id}/return-to-draft` | Devolver a borrador con motivo |
| `POST /api/v1/test-executions/{id}/approve` | Aprobar con nombre del revisor |
| `POST /api/v1/test-executions/{id}/reject` | Rechazar con revisor y motivo |
| `POST /api/v1/test-executions/{id}/revisions` | Crear una revisión de una prueba aprobada o rechazada |
| `GET /api/v1/test-executions/{id}/history` | Eventos de auditoría y cambios de mediciones |
| `POST /api/v1/test-executions/{id}/evidence` | Citar un documento del mismo motor (versión exacta) — 3B |
| `POST /api/v1/test-executions/{id}/evidence/upload` | Cargar un original a la biblioteca del motor y citarlo — 3B |
| `POST /api/v1/test-evidence/{id}/void` | Retirar una evidencia de un borrador con motivo — 3B |
| `GET /api/v1/test-executions/{id}/evidence/verify` | Recalcular el SHA-256 de cada original citado — 3B |
| `POST /api/v1/test-executions/{id}/series` | Registrar una serie de puntos — 3B |
| `GET /api/v1/test-series/{id}`, `POST …/void` | Consultar una serie con sus puntos; anularla — 3B |
| `POST /api/v1/test-executions/{id}/calculations` | Calcular PI o DAR desde lecturas registradas — 3B |

| `POST /api/v1/test-executions/{id}/thermal-images` | Leer metadatos de una imagen citada (borrador) — 3C |
| `POST /api/v1/thermal-items/{id}/accept`, `…/reject` | Aceptar o rechazar un valor propuesto — 3C |
| `POST /api/v1/thermal-images/{id}/points`, `POST /api/v1/thermal-points/{id}/void` | Marcar o retirar puntos T1…Tn sobre la vista — 3C |
| `POST /api/v1/test-executions/{id}/series/from-csv` | Importar un espectro desde un CSV citado — 3C |

Un termograma cargado con `role = thermogram` se lee automáticamente al cargarlo.

### Interfaz (3B)

- Pestaña **PRUEBA_MOTOR** en la ficha del motor (`/inventario/{id}?tab=pruebas`): lista cronológica con filtros de categoría, modalidad, estado y orden, y registro de pruebas nuevas.
- Página de la prueba (`/inventario/{id}/pruebas/{prueba}`) con estos paneles:
  - datos generales;
  - mediciones por parámetro, con corrección y anulación;
  - cálculo de PI o DAR;
  - series con gráfica;
  - evidencias con verificación de integridad;
  - revisión;
  - trazabilidad.
- **Configuración → Catálogo de pruebas** (`/configuracion/pruebas`): crear tipos y parámetros, y marcar la validación técnica o el estado.
- Los estados se distinguen por nombre y color: borrador y rechazada en gris, pendiente en azul, aprobada en verde. Nunca se usa el rojo `#C00000`, reservado a pérdidas y valores críticos. La autorrevisión se muestra como etiqueta.

## 6. Limitaciones conocidas

- Las evaluaciones técnicas, las referencias normativas y las subsecciones del historial llegan en 3D.
- La importación de informes consolidados con IA (FR-14) está especificada en `ELECTRICAL_REPORT_IMPORT.md`. Al diseñar 3D deben quedar separadas la condición **calculada por regla**, la **declarada por un informe** y la evaluación **del ingeniero**.
- Termografía: ninguna imagen se decodifica a temperaturas por píxel (ADR-019).
- El catálogo eléctrico está cargado con validación técnica pendiente.
- Sin usuarios ni roles: la autoaprobación se marca pero no se impide.
- La prohibición de transferir pruebas se aplica en la API, no con un disparador SQL.

## 7. Documentos relacionados

- Modelo de datos: `docs/architecture/TEST_DATA_MODEL.md`.
- Decisiones: ADR-014 a ADR-017.
- Validación: `docs/validation/PHASE_3_VALIDATION.md`.
- Pendientes en hitos posteriores: `ELECTRICAL_TESTS.md` (3B), `VIBRATION_TESTS.md` y `THERMOGRAPHY_TESTS.md` (3C), `NORMATIVE_REFERENCE_MODEL.md` (3D).
