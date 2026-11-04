# Módulo ASSET_MANAGEMENT — Inventario de motores (Fase 2A)

**Estado:** implementado (backend e interfaz) y validado el 2026-11-02. Ver `docs/validation/PHASE_2_VALIDATION.md`. Pendiente de aprobación del usuario.
**Última actualización:** 2026-11-02.
**Alcance:** Hito 2A. No incluye DATA_MOTOR, PRUEBA_MOTOR, documentos, tendencias ni IA.

## 1. Objetivo

Mantener un inventario único y trazable de los motores de U1 y U2, con identidad separada, búsqueda, filtros, ciclo de vida, reemplazo e importación controlada. No se inventan datos técnicos ni se fijan límites de cantidad.

## 2. Historias cubiertas

- Crear un motor con datos conocidos y campos desconocidos nulos.
- Consultar, buscar y filtrar el inventario.
- Editar con control de versión.
- Gestionar alias históricos y verificarlos.
- Retirar un motor sin borrarlo.
- Registrar un sucesor sin transferir historial.
- Importar CSV/XLSX con previsualización, errores, duplicados y confirmación.
- Cargar la semilla preliminar de U1 de forma idempotente.
- Auditar las operaciones importantes.

## 3. Identidad

| Canal | Uso | Regla |
|---|---|---|
| `id` UUID | Identidad permanente | Generado por el sistema; nunca se reutiliza |
| `plant_tag` | Tag oficial de planta | Opcional; único entre activos no retirados |
| `import_key` | Conciliación de importación | Opcional; único global; `U1-SEED-###` solo aquí |
| `asset_aliases` | Nombres/códigos históricos | Separado; puede quedar pendiente o verificarse |

La interfaz debe rotular cada canal con su nombre. No debe presentar `U1-SEED-###` como tag oficial.

## 4. Estados

### Estado operativo (`status`)
- `in_service` — En servicio
- `out_of_service` — Fuera de servicio
- `maintenance` — En mantenimiento
- `reserve` — Reserva
- `retired` — Retirado
- `NULL` — **No registrado** (no asumir “en servicio”)

### Verificación (`verification_status`)
- `pending` — Pendiente
- `partial` — Parcial
- `verified` — Verificada
- `rejected` — Rechazada

Toda alta, importación y semilla queda en `pending` hasta revisión explícita. No existe aún una acción de UI para marcar `verified`; se incorporará con DATA_MOTOR.

## 5. Campos base

Obligatorios: unidad y nombre.
Opcionales: familia, tag, fabricante, modelo, serie, año, ubicación, descripción, notas, potencia, tensión, corriente, frecuencia, velocidad y factor de potencia.

Los campos opcionales desconocidos permanecen `NULL`. El backend valida rangos y rechaza valores negativos o inconsistentes. No se completan valores “por defecto” de placa.

## 6. Reglas de negocio

1. La unidad debe existir (`U1` o `U2`).
2. El nombre debe tener al menos 2 caracteres.
3. Un activo nuevo no puede crearse como retirado.
4. El tag oficial no puede repetirse entre activos activos.
5. Fabricante + modelo + serie no pueden repetirse entre activos activos.
6. `import_key` no puede repetirse en toda la tabla.
7. La edición exige `version`; una versión desactualizada devuelve `409 version_conflict`.
8. El retiro exige `version` y motivo; es idempotente en el sentido de que un segundo retiro devuelve `409 already_retired`.
9. El reemplazo exige que el predecesor esté retirado y no tenga otro reemplazo.
10. El sucesor es un activo nuevo; no hereda pruebas, documentos ni alias.
11. No hay endpoint de borrado físico.
12. Toda escritura registra auditoría en la misma transacción.

## 7. API

Prefijo: `/api/v1`.

| Método | Ruta | Propósito |
|---|---|---|
| GET | `/assets` | Listar, buscar, filtrar, ordenar y paginar |
| POST | `/assets` | Crear motor |
| GET | `/assets/summary` | Totales por unidad y estado |
| GET | `/assets/{id}` | Ficha con alias y relación de reemplazo |
| PATCH | `/assets/{id}` | Editar con versión |
| POST | `/assets/{id}/retire` | Retiro lógico |
| POST | `/assets/{id}/replacement` | Crear sucesor y relación |
| GET | `/assets/{id}/audit` | Eventos de auditoría |
| POST | `/assets/{id}/aliases` | Crear alias |
| PATCH | `/assets/{id}/aliases/{alias_id}` | Verificar/rechazar alias |
| POST | `/assets/imports` | Subir y previsualizar CSV/XLSX |
| GET | `/assets/imports/template` | Descargar plantilla CSV/XLSX |
| GET | `/assets/imports/{batch_id}` | Consultar lote |
| PATCH | `/assets/imports/{batch_id}/rows/{row_id}` | Corregir o excluir fila |
| POST | `/assets/imports/{batch_id}/confirm` | Confirmar todo-o-nada |
| POST | `/assets/imports/{batch_id}/cancel` | Cancelar lote |

### Parámetros de listado

`q`, `unit`, `status` (incluye `unregistered`), `verification_status`, `manufacturer`, `location`, `equipment_family`, `has_plant_tag`, `page`, `page_size` (máx. 100), `sort_by`, `sort_dir`.

La búsqueda `q` normaliza mayúsculas y acentos y consulta UUID, nombre, familia, tag, clave de importación, fabricante, modelo, serie, ubicación, descripción y alias.

## 8. Semilla U1

Comando:

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.database.seed --assets-u1
```

Resultado esperado:
- 23 activos de U1 creados en la primera ejecución.
- `U1-SEED-001` … `U1-SEED-023` en `import_key`.
- `status = NULL`, `verification_status = pending`.
- Sin tag, fabricante, modelo, serie, tensión, potencia ni ubicación.
- Segunda ejecución: 0 creados, 23 omitidos.
- U2 sin activos.

La semilla no se ejecuta al arrancar la API.

## 9. Importación

Ver `docs/development/IMPORT_TEMPLATE.md`.

Resumen:
1. Subir CSV/XLSX.
2. El backend valida columnas y filas.
3. Se muestran válidas, inválidas y duplicadas.
4. El usuario corrige o excluye.
5. Confirmar revalida y crea todo en una transacción.
6. Si algo falla, no se crea ningún activo.

## 10. Interfaz implementada

Rutas:
- `/inventario` — indicadores reales (total, por unidad, sin estado y retirados), búsqueda, pestañas por unidad (generadas desde `/assets/summary`, por lo que una unidad nueva aparece sin cambiar código), filtros, orden, paginación (10/20/50/100). El estado se guarda en la URL (ADR-013).
- `/inventario/nuevo` (`?unidad=U1` preselecciona la unidad) — alta con secciones Identificación, Fabricante, Información técnica inicial y Estado.
- `/inventario/:assetId` — ficha: identidad (UUID, tag, clave de importación etiquetada), fabricante, datos técnicos, alias (agregar, verificar, rechazar), ciclo de vida (predecesor/sucesor), historial de auditoría y diálogo de retiro con motivo.
- `/inventario/:assetId/editar` — edición; solo se envían los campos modificados, junto con `version`.
- `/inventario/:assetId/reemplazo` — alta del sucesor de un motor retirado.
- `/inventario/importar` — asistente de 3 pasos: archivo → revisión y corrección → informe final. El lote se conserva en `?lote=<id>` si se recarga la página.
- `/unidades/u1`, `/unidades/u2` — inventario de la unidad embebido.
- Buscador global de la barra superior → `/inventario?q=…`.

Código: `frontend/src/features/assets/` (cliente API, tipos, etiquetas, `AssetInventory`, `AssetForm`, `formModel`) y `frontend/src/pages/inventory/`.

Requisitos UI:
- Tabla responsive con cabecera accesible.
- Filtros combinables y limpiables.
- Etiquetas “No registrado” y “U1-SEED” visibles sin ambigüedad.
- Confirmaciones explícitas para retiro y reemplazo.
- Mensajes de error del backend visibles, no silenciosos.
- Sin límites artificiales de cantidad.

## 11. Criterios de aceptación y pruebas

| Criterio | Prueba |
|---|---|
| Crear, consultar y editar | `test_assets.py::test_create_and_get_asset`, `test_edit_uses_optimistic_version` |
| Búsqueda, filtros, orden y paginación | `test_assets.py::test_list_search_filters_sort_and_pagination` |
| Más de 30 activos | `test_assets.py::test_inventory_supports_more_than_thirty_assets` |
| Tag único entre activos | `test_assets.py::test_plant_tag_is_unique_only_among_active_assets` |
| Alias separados y buscables | `test_assets.py::test_aliases_are_separate_searchable_identifiers` |
| Retiro y reemplazo con historias separadas | `test_assets.py::test_replacement_preserves_separate_histories` |
| Sin borrado físico | `test_assets.py::test_retired_asset_cannot_be_deleted_physically` |
| Semilla 23 e idempotencia | `test_seed_assets.py` |
| Importación válida, inválida y duplicada | `test_imports.py` |
| Confirmación atómica y bloqueo por revalidación (ADR-012) | `test_imports.py::test_confirm_revalidates_and_is_all_or_nothing` |
| Persistencia tras reinicio | `test_persistence.py` |
| Interfaz: indicadores, «No registrado», pestañas, ficha, validación del formulario | `frontend/tests/unit/inventory.test.tsx` |
| Interfaz: buscador global, tabla y responsive | `frontend/tests/e2e/inventory.spec.ts` |

Resultados de la ejecución: `docs/validation/PHASE_2_VALIDATION.md`.

## 12. Fuera de alcance

- Datos de placa ampliados, eficiencia, aislamiento, IP, montaje y criticidad → 2B.
- Documentos, PDF.js y adjuntos → 2C.
- Pruebas, mediciones y tendencias → 2C/en adelante.
- Edición masiva, borrado físico, integración CMMS, SharePoint, IA y autenticación corporativa.
- Inventario de U2: no hay datos suministrados; no se inventan.
