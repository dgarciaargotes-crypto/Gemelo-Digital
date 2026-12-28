# ADR-007 — Retiro lógico y unicidad parcial del tag de planta

- **Estado:** Aceptada por el usuario
- **Fecha:** 2026-11-02
- **Relacionada con:** Fase 2A, FR-01

## Contexto

Un motor puede retirarse y ser sustituido por otro que ocupe la misma posición. Borrar el activo perdería historia; mantener el tag bloqueado impediría registrar al sucesor.

## Decisión

1. No hay borrado físico.
2. El retiro exige motivo, versión y actor; marca `status = retired` y `retired_at`.
3. El tag oficial es único solo entre activos con `retired_at IS NULL`.
4. El reemplazo crea un activo nuevo y una relación predecesor → sucesor.
5. No se transfieren pruebas, documentos ni alias al sucesor.

## Consecuencias

- El sucesor puede heredar el tag de posición.
- Las dos fichas mantienen historias de auditoría separadas.
- Un activo retirado sigue siendo consultable.
