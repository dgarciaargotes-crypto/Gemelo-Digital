# ADR-017 — Fechas en UTC con zona en las tablas de PRUEBA_MOTOR

- **Estado:** Aceptada por el usuario (2026-11-08)
- **Fecha:** 2026-11-08
- **Relacionada con:** Fase 3, Hito 3A

## Contexto

SQLite descarta la zona horaria. Las tablas de la Fase 2 devuelven fechas sin zona y el navegador las interpreta como hora local, lo que puede desplazar la hora hasta cinco horas en Colombia. Este defecto (D3) se detectó en la auditoría del 2026-11-03 y sigue presente en la línea base. La fecha de ejecución de una prueba no puede desplazarse.

## Decisión

1. Las columnas de fecha y hora de las tablas nuevas usan `UTCDateTime` (`backend/app/database/types.py`): rechaza fechas sin zona, guarda en UTC y devuelve siempre con zona.
2. La API exige zona horaria en `executed_at` y `measured_at`; «2026-11-01T09:15:00-05:00» se guarda como 14:15 UTC.
3. Los eventos de `audit_events` de una prueba se devuelven con zona UTC explícita.
4. Actualización del 2026-11-08 (Hito 3B): el usuario autorizó corregir D3 también en las tablas de la Fase 2. `assets`, `asset_aliases`, `asset_replacements`, `audit_events` e `import_batches` usan ahora `UTCDateTime`. El tipo no cambia el esquema, así que no hay migración, y los valores existentes, guardados en UTC, se leen como UTC.

## Consecuencias

- Las fechas de las pruebas se muestran correctas en cualquier zona.
- Convive con las tablas anteriores sin migrarlas.
