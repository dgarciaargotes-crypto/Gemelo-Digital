# ADR-008 — Importación con previsualización y confirmación todo-o-nada

- **Estado:** Aceptada por el usuario
- **Fecha:** 2026-11-02
- **Relacionada con:** Fase 2A, FR-01

## Contexto

Una importación silenciosa puede crear duplicados, filas incompletas o datos no verificados. El usuario debe poder revisar antes de escribir en el inventario.

## Decisión

1. Cargar el archivo crea un lote en `preview_ready`; no crea activos.
2. Validar columnas, tipos, unidades, duplicados contra la base y duplicados internos.
3. Mostrar errores por fila y permitir corregir o excluir.
4. Revalidar al confirmar.
5. Si una fila incluida es inválida o duplicada, revertir toda la confirmación.
6. Guardar reporte final, advertencias y IDs creados.
7. Ofrecer plantilla CSV/XLSX descargable.
8. No almacenar el archivo original en disco; guardar hash y metadatos.

## Consecuencias

- La operación es auditable y repetible.
- El usuario debe resolver conflictos antes de confirmar.
- Un archivo ya confirmado no se reimporta sin detección de duplicados.
