# Plantilla de importación de motores (CSV / XLSX)

**Estado:** implementado en el Hito 2A.
**Última actualización:** 2026-11-02.
**Código:** `backend/app/services/asset_imports.py` (`TEMPLATE_COLUMNS`, `HEADER_ALIASES`).

## 1. Cómo obtener la plantilla

- En la aplicación: **Inventario → Importar motores → Descargar plantilla Excel / CSV**.
- Por API: `GET /api/v1/assets/imports/template?format=xlsx` o `?format=csv`.

El XLSX trae dos hojas: **Motores** (encabezados) e **Instrucciones** (descripción de cada columna). El CSV usa `;` como separador y UTF-8 con BOM para que Excel muestre bien las tildes.

## 2. Columnas

| Columna | Obligatoria | Formato | Notas |
|---|---|---|---|
| `clave_importacion_temporal` | No | Texto ≤ 120 | Evita duplicar al repetir la importación. **No es un tag oficial.** Se compara sin tildes ni mayúsculas. |
| `unidad` | **Sí** | `U1`, `U2` (unidades registradas) | Una unidad no registrada es un error de fila. |
| `nombre_motor` | **Sí** | Texto 2–200 | |
| `familia_equipo` | No | Texto ≤ 160 | |
| `tag_oficial_planta` | No | Texto ≤ 120 | Solo si está verificado. Único entre motores no retirados. |
| `fabricante` | No | Texto ≤ 160 | |
| `modelo` | No | Texto ≤ 160 | |
| `numero_serie` | No | Texto ≤ 160 | Fabricante + modelo + serie no pueden repetirse entre motores activos. |
| `anio_fabricacion` | No | Entero 1900–año actual | |
| `tension_nominal_v` | No | Número > 0 | Voltios. |
| `potencia_kw` | No | Número > 0 | Kilovatios. No convierta HP sin dejar constancia. |
| `corriente_nominal_a` | No | Número > 0 | Amperios. |
| `frecuencia_hz` | No | Número > 0 y ≤ 1000 | |
| `velocidad_nominal_rpm` | No | Número > 0 | |
| `factor_potencia` | No | Número > 0 y ≤ 1 | |
| `ubicacion` | No | Texto ≤ 200 | |
| `estado` | No | `EN SERVICIO`, `FUERA DE SERVICIO`, `MANTENIMIENTO`, `RESERVA` o vacío | Vacío = «No registrado». `RETIRADO` no se acepta: use la acción de retiro. |
| `descripcion` | No | Texto ≤ 4000 | |
| `observaciones` | No | Texto ≤ 4000 | |
| `estado_verificacion` | No | Informativo | Se ignora: todo motor importado queda con verificación **pendiente**. |

Se aceptan también algunos encabezados alternativos (`nombre`, `tag`, `serial`, `potencia`, `notas`…). Los encabezados se comparan sin tildes ni mayúsculas. Las columnas no reconocidas se ignoran y se informa de ellas como advertencia.

## 3. Formatos numéricos

- Punto o coma decimal: `0.89` y `0,89` son equivalentes.
- Separadores de miles: `1.250,5` y `1,250.5` se interpretan como 1250,5.
- No incluya unidades dentro de la celda (`4160 V` es un error): la unidad la define la columna.

## 4. Flujo

1. **Seleccionar archivo** (.csv o .xlsx, máximo 10 MB y 5000 filas). Se procesa la hoja activa del XLSX.
2. **Analizar:** se validan columnas obligatorias, tipos, rangos, unidades y duplicados contra la base de datos y dentro del archivo. Nada se guarda todavía.
3. **Revisar y corregir:** cada fila muestra su resultado (válida, con errores o posible duplicado) y el motivo. Las filas se pueden corregir (la corrección no modifica el archivo original) o excluir.
4. **Confirmar:** se revalida todo el lote y se crean los motores en **una sola transacción**. Si alguna fila incluida dejó de ser válida, no se crea ninguno (ADR-012).
5. **Informe final:** registros importados, omitidos, duplicados y con errores, con el motivo de cada fila no importada.

Cada lote guarda el nombre original, el tamaño y el hash SHA-256 del archivo. **El archivo no se almacena en el servidor.** Si se vuelve a cargar un archivo ya confirmado, se advierte.

## 5. Errores frecuentes

| Mensaje | Causa | Solución |
|---|---|---|
| Faltan columnas obligatorias | No hay `unidad` o `nombre_motor` | Use la plantilla oficial. |
| La unidad U9 no está registrada | Código de unidad inexistente | Corrija la unidad. |
| El valor debe ser mayor que cero | Valor técnico ≤ 0 | Revise el dato o déjelo vacío. |
| Coincide con clave de importación… | La clave ya existe | Es un registro ya importado: excluya la fila. |
| Coincide con tag oficial de planta… | Otro motor activo usa ese tag | Verifique la identidad del motor antes de importarlo. |
| Formato no soportado | Archivo distinto de .csv/.xlsx | Guarde como CSV UTF-8 o XLSX. |

## 6. Reglas de contenido

- No invente tags, series, fabricantes ni datos de placa: deje la celda vacía.
- Unidad 2: importe solo el listado suministrado oficialmente.
- La semilla preliminar de U1 (`data/seeds/unidad_1_motores.csv`) usa esta misma estructura y se carga con `python -m app.database.seed --assets-u1`.
