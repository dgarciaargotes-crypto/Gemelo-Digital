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

---

## Hitos 2B y 2D — DATA_MOTOR, navegación por unidad y motor y carga por arrastre (2026-11-09)

**Origen:** requisitos 1 a 6 del usuario del 2026-11-09 (FR-12, FR-13, CA-21 a CA-26). **Decisión:** ADR-020.

### Resultados

| Suite | Resultado |
|---|---|
| Backend (`pytest`) | **171 aprobadas / 0 fallidas**: 15 de DATA_MOTOR recuperadas, 1 de cita documental entre atributo y documento, 1 nueva de usos de un documento en pruebas |
| Modelos frente a migraciones (`0007_attributes`) e ida y vuelta | Sin diferencias; correcto |
| Vitest | **33 aprobadas**: 4 de navegación actualizadas y 3 nuevas de arrastrar y soltar |
| E2E con API simulada | **29 aprobadas**. Se retiraron 2 pruebas del catálogo de unidades del inicio anterior, que dejó de existir |
| E2E contra backend real | **17 aprobadas**: 4 nuevas de navegación, con axe sin violaciones |
| ESLint, `tsc -b`, Prettier, `npm audit` | Sin hallazgos; 0 vulnerabilidades |
| Revisión visual con la base real | Inicio, U1 (23 motores en 3 columnas), menú del motor, documentación y pruebas, sin errores de consola. Móvil de 390 px sin desbordamiento |

### Criterios

| Criterio | Evidencia |
|---|---|
| CA-21: U1 y U2 en grande con cantidad real | Prueba unitaria «inicia con la selección de unidad…»; E2E real «la unidad muestra sus motores…» (23 motores) |
| CA-22: cuadrícula de 3 columnas, solo el nombre | E2E real: `grid-template-columns` con 3 columnas y 23 enlaces; prueba unitaria con 4 recuadros que solo contienen el nombre |
| CA-23: menú del motor | Prueba unitaria y E2E real: «Consultar documentación» y «Consultar pruebas realizadas» |
| CA-24: datos de placa, tablas y alternancia | E2E real: tabla de placa; dato «Grado IP = IP55» que cita «datasheet-demo» y aparece en «Datos en tabla» de ese documento con su ubicación; pestañas «Documento original» y «Datos en tabla» |
| CA-25: pruebas por categoría | E2E real: tres categorías con conteo; la termográfica solo ofrece «Inspección termográfica» |
| CA-26: arrastrar y soltar | E2E real: un PDF soltado se clasifica como «Placa» por su nombre, se carga y se abre con PDF.js; pruebas unitarias de soltado, zona deshabilitada y archivo único |

### Defectos encontrados

| # | Defecto | Solución |
|---|---|---|
| N1 | El `aria-label` de los recuadros U1 y U2 no contenía el texto visible (axe: `label-content-name-mismatch`) | El nombre accesible sale del contenido, con separadores ocultos |
| N2 | La ficha técnica no ofrecía como fuente un documento cargado después de abrir la página | La lista de documentos se recarga al abrir el editor |
| N3 | «Cerrar» del diálogo de carga coincidía con la X del diálogo | Renombrado a «Listo» |
| N4 | La biblioteca con la zona de arrastre quedaba al final de la página, después de 19 atributos | Orden: datos de placa, biblioteca y ficha técnica |
| N5 | Chromium se cerró una vez al arrancar la suite real (0xC0000409) | Fallo del entorno; la suite pasó completa al repetirla |

### Base local

- Respaldo previo: `data/runtime/gemelo.backup-pre-0007-attributes.db`.
- Migrada a `0007_attributes`, con 19 definiciones de atributos sin valores.
- Se mantienen los 23 motores y 13 tipos de prueba, sin documentos.
