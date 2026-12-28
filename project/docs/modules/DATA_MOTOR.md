# Módulo DATA_MOTOR — Ficha técnica ampliada (Hito 2B)

**Estado:** **implementado** el 2026-11-09, recuperado de la rama `respaldo/fase3-expediente` (ADR-020). Migración `0007_attributes`; catálogo de 19 atributos con `seed --attributes`. Se consulta en «Consultar documentación» del motor y en la vista «Datos en tabla» de cada documento (`docs/modules/NAVEGACION_Y_DOCUMENTACION.md`).
**Última actualización:** 2026-11-09.
**Depende de:** `ASSET_MANAGEMENT` (UUID interno y datos base, implementados en 2A).
**Inicio:** solo con autorización explícita, después de validar el Hito 2A.

## 1. Propósito

Ampliar la ficha de cada motor con datos de placa y características técnicas, con nulos explícitos, procedencia y estado de verificación por campo. Ningún valor ausente se completa con supuestos.

## 2. Categorías de la ficha

| Categoría | Campos |
|---|---|
| Identificación | ID, tag, nombre, unidad, ubicación, servicio, estado (los mismos de 2A, solo lectura en la ficha) |
| Fabricante | Fabricante, modelo, serie, año, tipo de motor, manual*, datasheet* |
| Parámetros eléctricos | Potencia nominal, tensión nominal, corriente nominal, frecuencia, número de fases, velocidad nominal, factor de potencia, eficiencia, clase de aislamiento, factor de servicio, conexión |
| Parámetros mecánicos | Carcasa, grado IP, tipo de montaje, rodamientos (LA/LOA), acoplamiento, dimensiones, peso, información mecánica adicional |

\* Manual y datasheet son documentos (Hito 2C); la ficha mostrará el vínculo cuando exista.

## 3. Diseño propuesto: atributos tipados por definición

No se usará una ficha rígida ni una única columna JSON sin validar. Se proponen tres tablas:

### 3.1 `attribute_definitions` — catálogo de atributos
| Columna | Uso |
|---|---|
| `id` | UUID |
| `key` | Identificador estable (`rated_efficiency_pct`, `insulation_class`…), único |
| `label` | Nombre visible |
| `category` | `manufacturer` · `electrical` · `mechanical` · `other` |
| `data_type` | `decimal` · `integer` · `text` · `enum` · `boolean` · `date` |
| `unit` | Unidad canónica (`kW`, `V`, `%`, `kg`…) o nulo |
| `allowed_values` | Lista para `enum` (por ejemplo clases de aislamiento A, B, F, H) |
| `min_value` / `max_value` | Rango de validación |
| `equipment_families` | Familias a las que aplica (vacío = todas) |
| `is_active`, `sort_order`, `created_at` | Administración |

### 3.2 `asset_attribute_values` — valor vigente por motor
| Columna | Uso |
|---|---|
| `id`, `asset_id`, `definition_id` | Único por `(asset_id, definition_id)` |
| `value_decimal` / `value_integer` / `value_text` / `value_boolean` / `value_date` | Una sola columna según `data_type` (CHECK) |
| `original_value`, `original_unit` | Lo leído en la fuente, si difiere de la unidad canónica |
| `source_type` | `nameplate` · `datasheet` · `manual` · `drawing` · `report` · `field_inspection` · `other` |
| `source_reference` | Documento (UUID de 2C cuando exista), página o descripción |
| `verification_status` | `pending` · `verified` · `rejected` |
| `recorded_by`, `recorded_at`, `verified_by`, `verified_at` | Trazabilidad |
| `row_version` | Control de concurrencia |

### 3.3 `asset_attribute_history`
Copia inmutable de cada cambio de valor (antes/después, actor, fecha y motivo). No se borra.

### 3.4 Migración de los campos base de 2A
Los seis campos técnicos de `assets` (potencia, tensión, corriente, frecuencia, velocidad y factor de potencia) se conservan durante 2B para no romper la API. Se decidirá con un ADR si pasan a `asset_attribute_values` con `source_type = legacy_inventory` y `verification_status = pending`.

### 3.5 Validación
El backend valida tipo, rango, enum y unidad contra la definición antes de guardar. Una conversión de unidades solo se aplica si está definida explícitamente; si no, se rechaza.

## 4. Interfaz prevista
- Pestaña «Ficha técnica» dentro de la ficha del motor, con secciones plegables por categoría.
- Cada valor muestra su unidad, fuente y estado de verificación. Los valores ausentes se muestran como «No registrado».
- Edición campo a campo con fuente obligatoria; la acción «Verificar» la realiza un usuario distinto cuando exista autenticación.
- Administración del catálogo de atributos, para crear atributos sin migraciones.

## 5. Reglas
1. Un valor desconocido permanece nulo.
2. Todo valor verificado tiene fuente y actor.
3. No se habilitan umbrales ni reglas de condición en 2B.
4. La identidad del activo sigue siendo el UUID; un sucesor no hereda la ficha del predecesor.

## 6. Pruebas previstas
- Crear una definición y asignar un valor válido; rechazar tipo, rango o enum inválido.
- Atributo nuevo sin migración de esquema.
- Historial de cambios por valor.
- Verificación y rechazo con actor y fecha.
- Un reemplazo no copia los atributos.
- Persistencia tras reinicio.

## 7. Criterios de aceptación
- Ficha por categorías con nulos explícitos.
- Procedencia y verificación visibles por campo.
- Atributos nuevos sin cambiar el esquema.
- Ningún valor afirmado sin fuente.
