# ADR-006 — Identidad de activo en tres canales separados

- **Estado:** Aceptada por el usuario
- **Fecha:** 2026-11-02
- **Relacionada con:** Fase 2A, FR-01

## Contexto

Los documentos históricos identifican motores por nombres, códigos internos, tags de planta y claves de importación que no son equivalentes. El listado preliminar de U1 trae `U1-SEED-###`, una clave temporal que no debe convertirse en tag oficial.

## Decisión

1. UUID interno permanente e inmutable por activo.
2. `plant_tag` opcional, solo con tag oficial verificado; único entre activos no retirados.
3. `import_key` opcional, único global, para conciliación e idempotencia.
4. `asset_aliases` para alias históricos, con estado de verificación.
5. La búsqueda global consulta los cuatro canales, pero la UI los rotula de forma distinta.

## Consecuencias

- `U1-SEED-###` nunca se muestra como tag de planta.
- Las pruebas y documentos futuros se asociarán al UUID.
- Los alias ambiguos requieren revisión y no se asignan automáticamente.
