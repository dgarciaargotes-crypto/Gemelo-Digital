# Validación de la Fase 2 — Hito 2A (Inventario de motores)

**Fecha de ejecución:** 2026-11-02.
**Entorno:** Windows 11 local · Python (.venv del backend) · Node/Vite 8 · Chromium (Playwright 1.64).
**Alcance:** solo el Hito 2A. Los hitos 2B (DATA_MOTOR) y 2C (documentos/PDF.js) están especificados, pero **no implementados**.

Todos los resultados de este documento proceden de ejecuciones reales en la fecha indicada. No se declara ninguna prueba que no se haya ejecutado.

## 1. Resumen

| Suite | Comando | Resultado |
|---|---|---|
| Backend (pytest) | `cd backend; .\.venv\Scripts\python.exe -m pytest` | **32 aprobadas / 0 fallidas** |
| Lint backend (ruff) | `ruff check app tests alembic` | Sin hallazgos |
| Frontend unitarias (Vitest) | `cd frontend; npm test` | **26 aprobadas / 0 fallidas** |
| Frontend E2E (Playwright + axe) | `npm run test:e2e` | **31 aprobadas / 0 fallidas** |
| Lint y tipos frontend | `npm run lint`, `tsc -b` | Sin hallazgos |
| Recorrido en navegador real (backend y base locales) | Script de QA (ver §4) | Correcto; 0 errores de consola |

## 2. Matriz de las 15 pruebas requeridas

| # | Requisito | Prueba automatizada | Resultado |
|---|---|---|---|
| 1 | Crear un motor | `test_assets.py::test_create_and_get_asset` | ✅ |
| 2 | Editar un motor | `test_assets.py::test_edit_uses_optimistic_version` | ✅ |
| 3 | Consultar motores | `test_assets.py::test_list_search_filters_sort_and_pagination` | ✅ |
| 4 | Filtrar por unidad | ídem (`unit=U2`); E2E/Vitest «filtra por unidad con las pestañas» | ✅ |
| 5 | Buscar por nombre | ídem (`q`); E2E «busca desde el buscador global y abre la ficha» | ✅ |
| 6 | Registrar más de 30 motores | `test_assets.py::test_inventory_supports_more_than_thirty_assets` (35) | ✅ |
| 7 | Importar los 23 motores de U1 | `test_imports.py::test_import_u1_seed_file_and_repeat_without_duplicates`, `test_seed_assets.py::test_seed_u1_creates_23_assets_without_invented_data` | ✅ |
| 8 | Repetir la importación sin duplicar | ídem (23 duplicados, 0 creados), `test_seed_assets.py::test_seed_u1_is_idempotent` | ✅ |
| 9 | Detectar posibles duplicados | `test_imports.py::test_detects_duplicates_in_file_and_database` (tag, serie, clave; base y archivo) | ✅ |
| 10 | Validar filas incorrectas | `test_imports.py::test_invalid_rows_are_reported_with_reasons`, `test_missing_columns_and_unsupported_format` | ✅ |
| 11 | Crear alias | `test_assets.py::test_aliases_are_separate_searchable_identifiers` | ✅ |
| 12 | Retirar un motor | `test_assets.py::test_plant_tag_is_unique_only_among_active_assets`, `test_retired_asset_cannot_be_deleted_physically` | ✅ |
| 13 | Registrar un reemplazo | `test_assets.py::test_replacement_preserves_separate_histories` | ✅ |
| 14 | Mantener separados los historiales | ídem (alias y auditoría no se transfieren al sucesor) | ✅ |
| 15 | Persistencia tras reiniciar el backend | `test_persistence.py::test_assets_persist_after_backend_restart` | ✅ |

Pruebas adicionales: corrección y exclusión de filas antes de confirmar; confirmación todo-o-nada con revalidación; plantillas CSV/XLSX; importación XLSX; lote cancelado; migración 0001→0003 y regreso.

## 3. Defectos encontrados y corregidos durante la validación

| # | Defecto | Causa | Corrección |
|---|---|---|---|
| D1 | Alias con y sin tilde se aceptaban como distintos (prueba fallida heredada) | `normalize_key` no eliminaba tildes | Normalización sin tildes + migración `0003` (ADR-011) |
| D2 | Error 500 al importar cualquier fila con valores numéricos | Se guardaba `Decimal` en una columna JSON | Decimales como texto exacto en `normalized_data` |
| D3 | Importación parcial silenciosa si una fila se volvía duplicada al confirmar | La revalidación excluía la fila y se importaba el resto | `409 import_has_blocking_rows` sin crear nada (ADR-012) |
| D4 | El aviso «estado_verificacion es informativa» nunca aparecía | Se buscaba el encabezado original, no la clave canónica | Corregido y cubierto por prueba |
| D5 | Prueba de Fase 1 exigía que no existiera la tabla `assets` | Control obsoleto | Sustituido por una verificación de las tablas del inventario |
| D6 | Varias E2E consultaban el backend real del puerto 8000 | Fixture de simulación no automática | Fixture `auto: true` (ADR-013) |
| D7 | La base local seguía en la migración 0001 | No se había aplicado `0002` | `alembic upgrade head` (respaldo previo en `data/runtime/gemelo.backup-pre-0003.db`) |
| D8 | En la interfaz, «No registrado» y las claves se partían en varias líneas; el pie decía «Fase 1» | Estilos | `nowrap` y fase tomada de la configuración |

## 4. Recorrido en el navegador (datos reales locales)

Tras `alembic upgrade head` y `python -m app.database.seed --all` y luego `--assets-u1`:

- Semilla: **23 creados**; segunda ejecución: **0 creados, 23 omitidos**.
- `/inventario`: indicadores Total 23 · Unidad 1 23 · Unidad 2 0 · Sin estado registrado 23 · Retirados 0, calculados por `GET /assets/summary`.
- Búsqueda «circulacion» (sin tilde): 2 motores.
- Orden descendente con 10 filas por página, página 3: «Mostrando 21–23 de 23 motores».
- Ficha de «Motor ventilador de aire primario A – U1»: UUID, tag «No registrado», clave «U1-SEED-001 · No es un tag oficial» e historial «Cargado desde semilla preliminar U1».
- Formulario vacío: la validación local impide el envío y muestra errores por campo.
- Importación de un CSV de prueba con 5 filas: 1 válida, 3 con errores (unidad U9, potencia negativa, factor de potencia 1,5), 1 posible duplicado (U1-SEED-001). Después se **canceló**; el total siguió en 23.
- Móvil (390 px) en tema oscuro: sin desbordamiento horizontal de la página (0 px). La tabla se desplaza dentro de su contenedor.
- Consola: 0 errores. Las peticiones «abortadas» corresponden a cancelaciones normales de `AbortController` al navegar.

No se registraron motores ficticios en la base local; las operaciones de escritura se validaron sobre bases temporales en pytest.

## 5. Comparación con los criterios de aceptación

| Criterio | Estado | Evidencia |
|---|---|---|
| CA-01 Más de 30 motores sin límite | ✅ | Prueba 6; sin límites en el esquema ni en la interfaz (paginación hasta 100) |
| CA-02 Importación con previsualización de válidas, errores y duplicados | ✅ | Pruebas 7–10; recorrido §4 |
| CA-03 Alias y estado; reemplazo sin cambiar historial | ✅ (parcial: documentos en 2C) | Pruebas 11–14 |
| CA-13 23 posiciones U1 con clave temporal y tags pendientes | ✅ | `test_seed_assets.py`; ficha en el navegador |
| CA-14/15/16 Urbanist, temas y paleta | ✅ | Tokens existentes; E2E de temas; rojo no usado en estados |
| CA-19 Responsive sin desbordamiento | ✅ | E2E «la tabla no desborda la página en móvil»; recorrido §4 |
| CA-20 Sin contenido de «Medidas de Generación» | ✅ | Revisión de código |
| Accesibilidad AA | ✅ | axe sin violaciones en `/inventario` (estado vacío simulado) y en el resto de rutas |

## 6. Riesgos y pendientes

1. **Datos U1 preliminares:** tags oficiales, placas, tensión MT y estado operativo siguen sin verificar; se muestran como «No registrado» o «Verificación pendiente».
2. **U2 sin listado:** no se crearon motores.
3. **Sin autenticación:** las escrituras se registran con el actor `demo-local` (ADR-010). Todavía no hay roles que impidan una edición.
4. **Logos y grafismos oficiales** no suministrados; se mantiene el marcador de posición neutro.
5. **axe sobre la tabla con datos:** el análisis automatizado de accesibilidad se ejecutó con el inventario vacío. La tabla con datos se revisó visualmente, pero no con axe.
6. **Faltan `docs/SECURITY.md` y `docs/RISK_REGISTER.md`**, aunque `AGENTS.md` los cita. Deben crearse.
7. Aún no existe una acción de interfaz para marcar un motor como «verificado»; se prevé con DATA_MOTOR (2B).
8. El buscador global de la barra superior se oculta por debajo de 1200 px; en esos anchos se usa el buscador del inventario.
