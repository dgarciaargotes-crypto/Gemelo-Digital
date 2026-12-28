# ADR-015 — Estados de revisión, correcciones y revisiones inmutables

- **Estado:** Aceptada por el usuario (2026-11-08)
- **Fecha:** 2026-11-08
- **Relacionada con:** Fase 3, Hito 3A; FR-04; CA-05, CA-08

## Contexto

Una prueba aprobada no debe modificarse en silencio, ninguna prueba histórica se elimina y solo las pruebas aprobadas alimentarán tendencias oficiales. Todavía no existen usuarios ni roles.

## Decisión

1. Estados: `draft` → `pending_review` → `approved` o `rejected`; `superseded` para una versión reemplazada. Una prueba en `pending_review` puede volver a `draft` con motivo.
2. Solo un borrador admite cambios. Enviar a revisión exige al menos una medición y todos los parámetros obligatorios activos.
3. Corregir una medición exige motivo y responsable, y guarda en `test_measurement_history` los campos anteriores y nuevos, el actor y la fecha. Las mediciones no se borran: se anulan con motivo.
4. Una prueba aprobada o rechazada se corrige creando una **revisión**: una ejecución nueva del mismo grupo (`revision_group_id`, `revision_number + 1`, `supersedes_id`) con copia de las mediciones activas. La original no cambia y sigue vigente hasta que se aprueba la revisión; entonces pasa a `superseded`. Si la revisión se rechaza, la original sigue siendo la oficial.
5. Solo puede existir una revisión por versión (`supersedes_id` único).
6. **Aprobación sin roles (decisión del usuario del 2026-11-08):** aprobar y rechazar exigen el nombre del revisor. Si coincide con el responsable o con quien registró la prueba (comparación sin tildes, mayúsculas ni espacios extra), se marca `self_review = true`, queda en la auditoría y la interfaz lo mostrará.
7. Una prueba no cambia de motor: el esquema de edición no incluye `asset_id` y las claves foráneas usan `RESTRICT`.
8. Un motor retirado admite pruebas ejecutadas antes de su retiro, para completar su historial, y rechaza las posteriores.
9. Todas las mutaciones exigen la `row_version` vigente (concurrencia optimista).
10. `is_official` es verdadero solo en `approved`. Las tendencias (Fase 4) usarán únicamente esas ejecuciones.

## Consecuencias

- Toda corrección es visible y reconstruible.
- La autoaprobación no se bloquea mientras no haya roles: queda marcada. Cuando exista identidad corporativa se podrá impedir.
- La garantía de no transferir pruebas está en la API; la base no tiene un disparador que lo impida a nivel SQL.
