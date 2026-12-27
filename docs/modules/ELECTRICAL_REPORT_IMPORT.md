# Informes consolidados de pruebas eléctricas: importación, interpretación con IA y distribución por motor

**Requisito:** FR-14, definido por el usuario el 2026-11-09 y precisado ese mismo día con seis decisiones (§1.8).
**Estado:** **implementado el 2026-11-16 con extractor determinista** (ver «Cambio de dirección» abajo). Donde el resto del documento habla de IA, borrador o aprobación previa, rige ese apartado y ADR-023.
**Decisiones:** ADR-021 (informe de unidad, contrato y extracción) y ADR-022 (condición calculada por reglas).
**Contrato de salida:** `docs/contracts/informe-pruebas-motor-v1.0.ejemplo-u1.json` (esquema `gecelca.informe-pruebas-motor/1.0`).
**Guía visual:** `docs/reference/informe_motor_u1.guia-visual.html`, entregada por el usuario.
**Hitos previstos:** 5A, 5B y 5C (ver `docs/ROADMAP.md`).

Este documento es el punto de entrada para cualquier agente que vaya a trabajar en el módulo. Contiene el requisito, las decisiones del usuario, el análisis del contrato, cómo encaja con lo construido, lo que falta y lo que sigue abierto.

## Cambio de dirección del 2026-11-16 (implementado)

El usuario cambió el rumbo de FR-14 y autorizó su implementación. Este apartado prevalece sobre el resto del documento; ADR-023 lo registra.

- **Sin captura manual.** Ningún dato de documentación del motor ni de pruebas eléctricas se escribe a mano: viene de los informes. «Nueva prueba» eléctrica se retiró de la página del motor; los registros manuales antiguos se consultan en «Todas las pruebas».
- **Carga.** En la página de la unidad (U1/U2), el botón «Subir informe de pruebas eléctricas» sube el PDF consolidado (U1: 23 motores; U2: 17). La aplicación lo divide por motor y asigna a cada uno sus ensayos con tablas y gráficas, con el diseño de la aplicación.
- **Extractor determinista, sin IA (D-15).** PyMuPDF lee el texto por posición en la plantilla fija de Excel de GEW y descarta texto blanco u oculto. Parte el PDF por las páginas «8.N. RESULTADOS MOTOR …» y los «ANEXO 1/ANEXO 2» siguientes; empareja cada bloque con el inventario por clave normalizada `familia:letra:unidad` (p. ej. `alimentacion:A:U1`; solo coincidencia única, si no queda sin asignar).
- **Qué extrae.** Placa, fechas, proceso; condición por ensayo y global (tabla resumen del §8 y lista 7.1); tablas OFF-LINE/ON-LINE; conclusiones y recomendaciones; Anexo 1: 1.1 FP/tip-up e histórico (FP@2kV, tip-up, capacitancia), 1.3 tensión escalonada, 1.4 IR/IP (15 s–10 min), DAR, PI, FC, histórico de IP, 1.4.1 CTG, 1.5 resistencia de devanados (medida/@20 °C, Δ%, histórico por fase), 1.6 inductancias; Anexo 2: 2.1 rotor (fecha, rpm, %FLA, Fpp dB, histórico), 2.2 excentricidad (4 picos, rpm, FExc), 2.3 demodulación, 2.4 potencia (desbalance V/I/Z, THD, cos φ, HVF). Los espectros del analizador (MCEGold) son mapas de bits: se guardan como derivados PNG y se muestran con zoom.
- **Verificado** con los dos informes reales: U1 (114 páginas) 23/23 motores asignados; U2 (51 páginas) 17/17 (tres «No Test» sin páginas: pulverizador C, alimentación C y circulación C de U2). Los históricos son de mejor esfuerzo; el resto se corrige con el candado.
- **Datos dinámicos y edición.** Las gráficas se dibujan desde los datos (SVG), con «Ampliar», selección de rango, interruptores de valores y líneas de criterio, estadísticas (mín/máx/prom/último/cambio) y tabla de datos. El **candado** habilita editar todo (valores, condiciones, textos, puntos, puntos de comparación); las gráficas se redibujan en vivo. Guardar registra cada cambio (ruta, antes, después, motivo, actor, fecha). «Restaurar datos del informe» vuelve al original extraído (`original_data` inmutable).
- **Sin borrador previo.** Se **reemplaza** la regla de borrador y aprobación (P-1, AGENTS 8/38): los resultados son visibles en el motor al subir el informe, rotulados con informe y páginas; la insignia «dato corregido» marca los editados; toda corrección queda auditada y es reversible.
- **Original.** Se guarda una vez por unidad (SHA-256, sin dividir); cada resultado cita sus páginas; el mismo archivo no se sube dos veces en una unidad (409); un informe se puede eliminar.
- **Condición.** Se **muestra la declarada por la contratista**. El criterio calculado por normas (ADR-022) sigue bloqueado por D-11.
- **Alcance:** solo pruebas eléctricas. Colores: solo la paleta GECELCA.
- **Código:** `backend/app/services/electrical_report_parser.py`, `backend/app/services/electrical_reports.py`, `backend/app/models/electrical_report.py`, migración `0009_electrical_reports` (`electrical_reports`, `electrical_report_motors`, `electrical_report_edits`), rutas en `backend/app/api/v1/routes/electrical_reports.py`, pruebas en `backend/tests/test_electrical_reports.py`; frontend en `frontend/src/features/electricalReports/`.
- **API:** `POST|GET /api/v1/units/{unit_code}/electrical-reports`; `GET|DELETE /api/v1/electrical-reports/{id}`; `GET …/{id}/file`; `GET /api/v1/assets/{asset_id}/electrical-report-results`; `GET|PATCH /api/v1/electrical-report-results/{id}` (cuerpo `{data,row_version,reason}`, bloqueo optimista 409); `POST …/{id}/restore`; `GET …/{id}/edits`; `GET …/{id}/images/{clave}`.
- **IA:** opcional y futura, como adaptador `AIProvider` para informes que no sigan la plantilla; la regla 17 y D-7 siguen abiertas para ese uso.

## Rectificación del extractor, nombre, eliminación y orden por fecha de prueba (2026-11-16, implementado)

El usuario encontró errores de transcripción al subir el informe de U1 de 2025 (por ejemplo, el pulverizador de carbón A) y pidió: rectificar la lectura, poder eliminar un informe subido por error, nombrar cada informe («Informe año 2026») de forma automática y editable, y mostrar siempre el resultado de la **prueba más reciente por fecha de prueba**, no por fecha de carga. ADR-024 lo registra.

**Errores del extractor corregidos** (verificados con una auditoría de coherencia sobre los tres informes reales, U1-2025, U1-2026 y U2-2026, comparando cada dato con sus otras copias dentro del mismo PDF):

| # | Error | Causa | Corrección |
|---|---|---|---|
| 1 | Condición por ensayo corrida una columna en 2025 (p. ej. Step Voltage «Observación» e IP «Normal», al revés) | La primera celda de la tabla de la sección 8 quedaba a la izquierda del límite fijo `x > 150` | Cada celda se asigna a la columna de su encabezado vertical |
| 2 | Capacitancia del Anexo 1.1 vacía; desbalance inductivo 0,057 leído como 57; corrientes de fuga ×1000 | El informe de 2025 usa **punto decimal** («0.92», «116.303.10», «0.057»); los de 2026, coma | El separador decimal se detecta por informe antes de leer |
| 3 | Faltaban puntos en las gráficas (Tip-Up, capacitancia, IP, devanados) | Etiquetas en dos renglones («AÑO FEB» / «2020»): el año, por ser número, se descartaba | El año suelto debajo de la etiqueta se une a ella |
| 4 | Históricos de resistencia e inductancia con 4000 / 3000 / 2000 | Con un solo punto real, el rango tomaba las marcas del eje | Las marcas del eje se reconocen y excluyen; las casillas «Fecha n» cuentan para medir el ancho |
| 5 | Picos de excentricidad desordenados o vacíos | El PDF dibuja cada texto dos veces | Se descartan los textos repetidos en la misma posición |
| 6 | Grupos de picos o puntos de FPP perdidos | Fechas mal digitadas en el PDF («20/068/2025») | Se transcriben como rótulo, sin fecha interpretada |
| 7 | Se perdía la medición actual de algunas gráficas | El contratista la dejó en la casilla «Fecha 8» sin escribir la fecha | Las casillas de relleno cuentan si traen un valor distinto de cero |

**Conciliación de fuentes.** El mismo dato aparece en el resumen del motor, en la tabla del resumen general (sección 8), en la tabla de su anexo y como último punto de su gráfica, y en los informes reales esas copias no siempre coinciden: la plantilla del contratista arrastra valores de campañas anteriores (por ejemplo, en casi todos los motores la tabla ON-LINE del resumen repite el primer valor histórico; en U2 el texto «% Desbalance» del anexo repite la campaña anterior mientras la tabla del analizador y la gráfica traen la actual; en 2026 la fecha OFF-LINE del encabezado es la de 2025). Regla: **se muestra la fuente de medición y cada contradicción queda registrada con sus dos valores y sus páginas** (`data.discrepancias`), visible en el motor en el recuadro «El informe se contradice en N datos».

- OFF-LINE: la tabla del anexo 1 (FP @2 kV, tip-up, capacitancia, IR 1 min corregido, IP, CTG, desbalances).
- ON-LINE: desbalances de tensión, corriente e impedancia, el **punto actual de la gráfica** del anexo 2.4 (coincide con la tabla del analizador, que en el PDF es una imagen); THD, cos φ y HVF, el anexo 2.4.3; FPP y picos, las tablas de los anexos 2.1 y 2.2.
- **Condiciones (cambio del 2026-12-11, decisión del usuario):** se **transcriben de la sección 8**, tanto la de cada ensayo como la global. Antes, la del encabezado de cada anexo reemplazaba a la de la sección 8. Por eso algunos ensayos se veían en Normal cuando la sección 8 los declaraba en Observación (aire de sello A: IP; tiro inducido A y B: Step Voltage).
  - Si el encabezado del anexo dice otra cosa, queda como contradicción con las dos condiciones.
  - La condición global se compara con la del **listado 7.1**. En U1 2026 no coinciden en dos motores, y quedan las dos registradas: pulverizador C (sección 8 Observación, listado Normal) y bomba de circulación B (sección 8 Normal, listado Precaución).
  - Ya no se compara la condición global con «la peor condición entre los ensayos»: es un cálculo, no algo que diga el informe.
  - Si la sección 8 no trae una condición, se usa la del anexo o la del listado.
- Fechas: las del encabezado de los anexos.
- Las gráficas se transcriben tal como están (también cuando no coinciden con su tabla). No se corrige ningún número: solo se elige entre lo que el informe ya dice. El redondeo del resumen («19» frente a 19,46) no es contradicción.

Resultado con los tres informes: 63 motores, todos asignados; 282 contradicciones del PDF señaladas (U1-2025: 93; U1-2026: 110; U2-2026: 79). Versión del extractor: `plantilla-gew/3` (2026-12-11: condiciones transcritas de la sección 8 y motores en el orden del listado 7.1).

**Orden de los motores (2026-12-11, decisión del usuario).** Los motores se guardan en el orden del **listado 7.1** del informe (`position`); los que no figuran en él van al final, en el orden de sus páginas. Ese mismo orden se usa en la página de la unidad (según el informe más reciente de cada motor; los que no están en ningún informe van al final, por nombre) y en los informes generados en PowerPoint.

**Nombre del informe.** Al cargar se propone «Informe año AAAA» con el año de la prueba más reciente del informe («(2)» si ya existe en la unidad). Se cambia en el mismo diálogo de carga, apenas termina la lectura, o después en la lista de informes de la unidad. El nombre es solo visible; el PDF no cambia.

**Orden por fecha de prueba.** Cada informe guarda `test_date` (la prueba más reciente de sus motores). La lista de la unidad se ordena por esa fecha; la página del motor abre el resultado de **su** prueba más reciente (marcado «Más reciente»); y el recuadro de cada motor en la unidad muestra la condición de su prueba más reciente. Un informe de 2025 subido después de uno de 2026 no reemplaza nada; un motor sin prueba en la última campaña (No Test) muestra su prueba anterior.

**Lista de informes de la unidad** (al final de la página U1/U2): nombre editable, fecha de pruebas, motores, páginas, fecha de carga, contradicciones señaladas, «Ver PDF», «Volver a leer» (relee el PDF guardado con el extractor actual; conserva las correcciones hechas con el candado y lo avisa) y «Eliminar» (con confirmación). Eliminar quita de la aplicación el informe y los resultados de sus motores; queda en la auditoría. Por la regla de originales inmutables, el almacenamiento no borra archivos: el PDF queda guardado sin referencia.

**Migración** `0010_report_name_test_date` (columnas `name` y `test_date`, completadas para los informes ya cargados). **API nueva:** `PATCH /api/v1/electrical-reports/{id}` (`{name}`), `POST /api/v1/electrical-reports/{id}/reprocess`; `POST …/units/{unit}/electrical-reports` acepta `name` opcional. Respaldo de la base antes de migrar: `data/runtime/gemelo.backup-pre-0010-informes.db`.

## 1. Qué pidió el usuario

### 1.1. Carga de informes por unidad

Los informes de pruebas eléctricas se emiten **consolidados por unidad**: un solo PDF contiene los resultados de muchos motores. La aplicación debe permitir cargar un único informe general de la Unidad 1 o de la Unidad 2. El usuario debe poder:

- seleccionar la unidad del informe;
- arrastrar y soltar el PDF, o adjuntarlo desde el explorador de archivos;
- registrar la fecha de las pruebas y los datos generales del informe cuando no se identifiquen automáticamente;
- ver el documento original dentro de la aplicación.

El original se conserva íntegro como respaldo y fuente de trazabilidad.

### 1.2. Procesamiento con IA mediante la API de Claude

Cargado el informe, el sistema usa la API de Claude para analizarlo. La IA debe:

1. leer el informe completo: tablas, resultados, observaciones y especificaciones;
2. identificar los motores mencionados;
3. asociar cada conjunto de resultados con su motor, por nombre, identificación, código o referencias;
4. diferenciar resultados ONLINE y OFFLINE;
5. extraer parámetros, valores, unidades, observaciones y conclusiones;
6. organizar la información según el JSON de referencia;
7. generar un registro de resultados por cada motor identificado;
8. relacionar cada registro con el informe original y su ubicación en el documento.

El usuario no divide el informe a mano: la distribución la hace la IA.

### 1.3. Distribución por motor

Los resultados se guardan en el historial de pruebas eléctricas de cada motor. Un informe de la Unidad 1 alimenta hasta 23 motores; uno de la Unidad 2, hasta 19. Cada motor tiene su propio historial aunque los resultados vengan de un único informe.

### 1.4. Visualización dentro de cada motor

En **Pruebas → Pruebas eléctricas** se presentan dos categorías: **ONLINE** y **OFFLINE**. Cada una muestra el historial del motor en tablas estructuradas que respetan la composición del JSON de referencia.

- Solo se muestran los datos técnicos necesarios para entender y evaluar los resultados.
- Datos generales del motor, cuando existan: nombre o identificación, tensión, potencia, velocidad (RPM), frecuencia y, si es relevante, corriente nominal.
- Resultados: parámetros evaluados, valores, unidades, observaciones y conclusiones técnicas del informe.
- Desde el registro de cada motor se puede abrir el informe original en PDF.

### 1.5. Trazabilidad y validación

Se mantiene la relación entre informe original, unidad, motor, modo (ONLINE u OFFLINE), fecha, información extraída por la IA, página o sección de origen y estado de revisión y aprobación.

- Lo extraído por IA pasa por validación antes de ser un registro técnico aprobado.
- Si la IA no identifica el motor con suficiente certeza, o no puede asociar un resultado, lo **marca para revisión manual**. No lo asigna arbitrariamente.
- La IA no inventa valores, unidades, especificaciones ni conclusiones que el documento no respalde.

### 1.6. Decisiones de diseño del usuario

1. **El JSON es el contrato de salida.** Claude entrega los datos con esa estructura; no crea una organización distinta por informe.
2. **Un informe, múltiples registros.** El documento se carga una vez y sus resultados se reparten entre los motores.
3. **Historial independiente.** Cada campaña nueva se agrega al historial del motor sin sobrescribir las anteriores.

### 1.7. Inventario de referencia

La IA identifica los motores contra el inventario registrado en la aplicación: 23 motores en la Unidad 1 y 19 en la Unidad 2, 42 en total. Ver `docs/UNIT1_MOTOR_INVENTORY.md` y `docs/UNIT2_MOTOR_INVENTORY.md`.

### 1.8. Precisiones del usuario (2026-11-09, segunda entrega)

| # | Decisión | Dónde se desarrolla |
|---|---|---|
| P-1 | La distribución automática crea un **borrador modificable**: una previsualización de los datos transcritos. El usuario los corrige si hace falta y **decide si los aprueba o no** | §5 |
| P-2 | La **condición global se calcula** en la aplicación, de acuerdo con las normas y la documentación de referencia que entregó | §6 y ADR-022 |
| P-3 | La discrepancia de la gráfica 2 del ejemplo (1,04 %) era un error: el valor es **1,05 %** | §2.5; corregido en el contrato |
| P-4 | Solo se usan los **colores de la paleta GECELCA** | §7 |
| P-5 | La Unidad 2 incluye las bombas de **circulación A y B** | `docs/UNIT2_MOTOR_INVENTORY.md` |
| P-6 | Las pruebas eléctricas consideran **solo los parámetros que están en el JSON** | §3 |
| P-7 | La información se visualiza siguiendo la **guía HTML** entregada, con las indicaciones anteriores | §7 |
| P-8 | La condición se puede evaluar con **dos criterios, que se activan por separado: el de las normativas y el de la contratista** | §6.5 |

## 2. El contrato: `gecelca.informe-pruebas-motor/1.0`

El archivo de referencia describe **la sección de un motor** dentro del informe consolidado de la Unidad 1: sección 8.1, «Motor Pulverizador de Carbón A - U1», páginas 11 a 13 del PDF `INF-PRUEBAS_ON-OFF-LINE_DE_MOTORES_MT_U1-TGUAJIRA-2026.pdf`. Un informe consolidado completo produce **un objeto con esta estructura por cada motor**.

La copia del repositorio tiene dos cambios respecto al archivo recibido, ambos pedidos por el usuario: el valor de la gráfica 2 (P-3) y los colores del tema (P-4).

### 2.1. Estructura

| Clave | Contenido |
|---|---|
| `schema` | Identificador y versión del contrato |
| `document` | Título, sección, cliente, formato de página, páginas del PDF que ocupa la sección y archivos fuente |
| `theme` | Marca, tipografías, colores, colores por estado y reglas de gráficas. **Es presentación: lo aporta la aplicación, no la IA** |
| `pages[]` | Una entrada por página del PDF, con `number`, `id` y `components[]` |

### 2.2. Componentes

| `type` | Uso | Datos que contiene |
|---|---|---|
| `title_bar` | Título de la sección | Texto |
| `info_grid` | Datos generales | Cliente, proceso, lugar, ID del equipo, fechas OFF-LINE y ON-LINE, nivel de tensión |
| `panel_row` → `nameplate` | Datos de placa | Fabricante, serial, tensión, potencia, corriente, RPM, clase de aislamiento, frame, polos, frecuencia, factor de servicio. «S/D» significa sin dato |
| `panel_row` → `connection_diagram` | Punto de conexión | Puntos de medición y su fecha por modo |
| `panel_row` → `global_condition` | Condición global | Nivel activo, texto de cada nivel y regla de cálculo |
| `test_modes` | Resumen por modo | Modos `OFF-LINE` y `ON-LINE`; cada uno con zonas de falla y filas `test`, `result`, `status` |
| `text_panels` | Texto | Conclusiones por modo y recomendaciones generales |
| `annex_header`, `annex_section` | Anexos de resultados | `id`, título, `status` e hijos |
| `env_conditions` | Condiciones de prueba | Temperatura ambiente y del devanado, humedad, factor de corrección, configuración |
| `data_table` | Tabla de medidas | Columnas con `key` y `label`, filas, celdas combinadas |
| `phase_table` | Medidas por fase | Unidad, fases, valor medido, valor corregido, desbalance |
| `chart`, `chart_grid` | Gráficas | Ejes, series, líneas de referencia e históricos |
| `analysis`, `analysis_list`, `key_value_analysis` | Análisis del contratista | Norma citada, equipo empleado y párrafos |
| `split` | Disposición | Agrupa hijos en columnas |

### 2.3. Vocabularios

- **Modo:** `OFF-LINE`, `ON-LINE`.
- **Estado por ensayo y condición global:** `NORMAL`, `OBSERVACION`, `PRECAUCION`, `SEVERO`, `NO APLICA`, `NO TEST`.
- **Zonas de falla OFF-LINE:** aislamiento, devanados.
- **Zonas de falla ON-LINE:** circuito de potencia, calidad de potencia, estator, evaluación del rotor, air gap (excentricidad).

Significado de cada nivel, según el contrato:

| Nivel | Texto del contrato |
|---|---|
| `NORMAL` | Motores en condiciones normales (no requieren intervención) |
| `OBSERVACION` | Motores en estado de observación (aumentar frecuencias de pruebas) |
| `PRECAUCION` | Motores en condiciones de precaución (requieren intervención planeada) |
| `SEVERO` | Motores en condiciones severas (requieren intervención prioritaria) |
| `NO TEST` | Motores no intervenidos |

### 2.4. Particularidades que el extractor y el revisor deben conocer

1. **Los valores son texto con formato de origen:** coma decimal y punto de miles («116.571,60», «1,05»). El contrato los conserva así. La conversión a número la hace el backend con reglas deterministas, no la IA.
2. **Las fechas usan día/mes/año** («6/10/2026» es el 6 de octubre de 2026). Algunas fechas históricas son imprecisas: «2018», «FEB 2020», «DIC 2020».
3. **La fila «DAR / PI» contiene dos magnitudes distintas:** el DAR en la columna «Medido» (1,03) y el IP en la columna «Corregidos» (1,02).
4. **El resumen usa valores corregidos:** la resistencia de aislamiento al minuto del resumen (85,7 MΩ) es la corregida a 40 °C; la medida fue 160,0 MΩ. Los dos valores se guardan por separado, con el factor de corrección declarado (0,54).
5. **Los errores de escritura de la fuente se conservan** («ANALSIS», «Wastt», «Cofiguracion»). Los textos del informe no se reescriben automáticamente; el usuario puede corregirlos en la previsualización.
6. **Las gráficas traen históricos de 2010 a 2026**, con la organización que hizo cada campaña (GSS, EMT, T.Remel, GEW). Son valores citados por el informe de 2026, no campañas cargadas en la aplicación. Ver la decisión abierta D-4.
7. **Las normas citadas por el informe son IEEE** (Std 286, 43, 115 y 62.2).
8. **El nombre del motor no coincide carácter a carácter con el inventario:** el informe dice «MOTOR PULVERIZADOR DE CARBON A - U1» y el inventario «Motor pulverizador de carbón A – U1». La coincidencia usa la clave normalizada existente (`normalize_key`) y la tabla de alias.

### 2.5. Discrepancias internas del informe de ejemplo

| Discrepancia | Estado |
|---|---|
| La gráfica 2 mostraba 1,04 % como factor de potencia a 2 kV de 2026; la tabla del anexo 1.1 indica 1,05 % a 2 kV | **Resuelta por el usuario (P-3):** 1,05 %. Corregido en el contrato, con nota de origen |
| La gráfica 4 muestra 116.571,60 pF como capacitancia a 2 kV, que es el valor de 1 kV; a 2 kV la tabla indica 116.608,60 pF | Abierta (D-12). El contrato conserva el valor del PDF con su nota |
| La gráfica 6 rotula el eje en mA y la tabla está en µA | Abierta (D-12) |
| Las fechas históricas no coinciden entre gráficas: 16/09/2010 y 15/09/2010; 5/11/2015 y 29/07/2015; 24/06/2023 y 25/06/2023 | Abierta (D-12) |

**Regla general que se desprende de P-1 y P-3:** la IA no corrige discrepancias por su cuenta. Las **señala** en la previsualización, junto a los dos valores en conflicto, y **el usuario decide** cuál queda. La corrección guarda el valor transcrito, el valor corregido, quién lo cambió y cuándo.

## 3. Parámetros de las pruebas eléctricas (P-6)

Las pruebas eléctricas consideran **únicamente** los parámetros del contrato. Esta lista es cerrada: no se añaden parámetros que el JSON no contenga.

En la aplicación (pestaña de resumen del informe de cada motor), las tablas «Modo OFF-LINE» y «Modo ON-LINE» muestran estos criterios en su propia columna, «Criterio de aceptación · según el informe» (pedido del usuario del 2026-12-21), entre «Resultado» y «Condición». Son los que **declara el informe de la contratista**, no normas aprobadas: la aplicación no los usa para calificar (reglas 40 y 43). Donde el informe no declara criterio, la celda dice «El informe no lo declara».

### 3.1. Modo OFF-LINE

| Zona | Ensayo (resumen) | Detalle en anexo | Criterio que declara el informe |
|---|---|---|---|
| Aislamiento | Designación de fases y configuración de prueba | — | — |
| Aislamiento | Factor de potencia / tangente delta (%) | 1.1: por escalón de 1, 2, 3 y 4 kV, con mA, W, capacitancia (pF) y % FP. Valor evaluativo a 2 kV | Máx. 1,5 % |
| Aislamiento | Tip-Up (%) | 1.1: % FP a 4 kV menos % FP a 1 kV | Máx. 1,0 % |
| Aislamiento | Capacitancia por fases (pF) | 1.1: por escalón. Diferencia entre escalones | Diferencia ≤ 3,0 % (texto del análisis) |
| Aislamiento | Resistencia de aislamiento a 1 min (MΩ), fases contra tierra | 1.4: lecturas de 15 s a 10 min, medidas y corregidas a 40 °C; tensión de prueba; factor de corrección | Mín. 100 MΩ (texto del análisis) |
| Aislamiento | Índice de polarización (IP) y DAR | 1.4 | IP ≥ 2,0. El DAR no declara criterio |
| Aislamiento | Step voltage, fases contra tierra | 1.3: por minuto y escalón de 1 a 5 kV, con aislamiento (MΩ) y corriente de fuga (µA) | Cualitativo: comportamiento de la tendencia |
| Aislamiento | Capacitancia a tierra (CTG) | 1.4.1 | Cualitativo |
| Devanados | Desbalance inductivo (%) | 1.6: inductancia entre fases (mH) | Máx. 7 % |
| Devanados | Desbalance resistivo (%) | 1.5: resistencia entre fases (mΩ), medida y a 20 °C; temperatura del devanado | Máx. 3 % |
| Devanados | Rotor Influence Check (RIC) | — | — |

Condiciones de prueba de los anexos: temperatura ambiente, temperatura del devanado, humedad relativa, factor de corrección y configuración.

### 3.2. Modo ON-LINE

| Zona | Ensayo | Criterio que declara el informe |
|---|---|---|
| Circuito de potencia | Desbalance de tensión (%) | Máx. 5 % |
| Circuito de potencia | Desbalance de corriente (%) | Máx. 7 % |
| Calidad de potencia | THD de tensión fase-fase (%) | Máx. 5 % |
| Calidad de potencia | THD de corriente (%) | Máx. 7 % |
| Calidad de potencia | Cos φ, factor de potencia (%) | — |
| Calidad de potencia | HVF (%) | — |
| Estator | Desbalance de impedancia (%) | Máx. 7 % |
| Evaluación del rotor | Amplitud Fp (dB) | ≥ 54 dB |
| Air gap (excentricidad) | Picos 1 a 4 (dB) | Ideal < 15 dB; máx. 20 dB |

El ejemplo no trae valores ON-LINE: el motor estaba desenergizado. La estructura sí está definida.

### 3.3. Efecto sobre el catálogo actual

El catálogo del Hito 3B tiene 11 tipos eléctricos. Con P-6 queda así:

| Tipo actual | Destino |
|---|---|
| `IR`, `PI`, `DAR`, `STEP_VOLTAGE`, `WINDING_RESISTANCE`, `IMPEDANCE_INDUCTANCE`, `TAN_DELTA_CAPACITANCE` | Se conservan y se ajustan a los parámetros del contrato (corriente de fuga, mA y W por escalón, valor corregido a 40 °C, desbalances) |
| `MCSA`, `ECCENTRICITY` | Se ajustan a amplitud Fp y picos 1 a 4, que son los parámetros del contrato |
| `PD_OFFLINE`, `PD_ONLINE` (descargas parciales) | **No están en el JSON.** Se desactivan para registros nuevos. No se borran: el catálogo no elimina tipos y no hay pruebas registradas con ellos en la base del usuario |
| Nuevos | Capacitancia a tierra (CTG), RIC, circuito de potencia, calidad de potencia y desbalance de impedancia |

Los parámetros que el catálogo tiene y el JSON no (por ejemplo, patrón PRPD) dejan de ofrecerse en pruebas eléctricas. Vibraciones y termografía no cambian.

## 4. Cómo encaja con lo construido

| Necesidad de FR-14 | Lo que existe (Fases 2 y 3) | Lo que falta |
|---|---|---|
| Guardar el PDF original, con hash y versiones | `documents` y `document_versions`, almacenamiento privado y SHA-256 (FR-03) | Un documento **de unidad**: hoy cada documento pertenece a un motor |
| Arrastrar y soltar | `DropZone` (FR-13) | Zona de carga en la pantalla de la unidad |
| Ver el PDF | Visor PDF.js con páginas y búsqueda | Abrir el visor en la página de origen de un resultado |
| Registro por motor | `test_executions`, una por motor, tipo y fecha | Crear varias ejecuciones desde un mismo informe |
| ONLINE y OFFLINE | Cada tipo del catálogo tiene modalidad | Vista separada ONLINE y OFFLINE en Pruebas eléctricas |
| Valores, unidades y fuente | `test_measurements` con valor y unidad originales, `origin` y `source_document_version_id` | Origen «extraído por IA» y ubicación (página, anexo, tabla, fila) |
| Tablas por escalón o por tiempo | `test_series` y `test_series_points` | Series con varias magnitudes por punto |
| Evidencia | `test_evidence` cita una versión de un documento **del mismo motor** | Citar un informe de la unidad del motor (cambia la regla 29 de AGENTS) |
| Borrador editable | Patrón de `thermal_extraction_items` (ADR-019): ítems que se aceptan o rechazan | Lote de importación, secciones extraídas y edición campo a campo con historial |
| Aprobación | Estados, revisor obligatorio, `self_review` y revisiones (ADR-015) | Aprobar o rechazar desde la previsualización |
| Identificar el motor | `normalize_key`, `asset_aliases` | Motor candidato y cola de revisión manual |
| Proveedor de IA | Interfaz `AIProvider` prevista en `spec.md` §8 | Todo: no existe adaptador ni configuración |
| Condición por ensayo y global | Evaluaciones técnicas y referencias normativas previstas en el Hito 3D | Reglas versionadas, cálculo y condición reportada por el informe (ADR-022) |
| Presentación | Sistema visual GECELCA, gráficas SVG con Arial | Componentes del contrato según la guía visual |

## 5. Borrador modificable y aprobación (P-1)

> **Reemplazado el 2026-11-16** (ADR-023): no hay borrador ni aprobación previa. Los resultados son visibles al subir el informe, con su origen, y las correcciones con candado quedan auditadas y son reversibles. El flujo de abajo se conserva como referencia histórica.

```text
Unidad ─► Cargar informe consolidado (PDF) ─► documento de unidad (original intacto)
                                                   │
                                                   ▼
                              Lote de importación (estado, modelo, fecha, costo)
                                                   │  AIProvider (Claude o simulado)
                                                   ▼
                       Secciones extraídas: una por motor, con el contrato 1.0
                                                   │  validación de esquema
                                                   ▼
             Emparejamiento con el inventario ──► única: motor propuesto
                                              └─► dudosa o nula: el usuario elige el motor
                                                   │
                                                   ▼
   PREVISUALIZACIÓN EDITABLE: PDF y datos transcritos lado a lado, con las
   discrepancias y dudas señaladas. El usuario corrige campos y cambia el motor.
                                                   │
                              ┌────────────────────┴────────────────────┐
                              ▼                                         ▼
                 Aprueba la sección                          No la aprueba
     Registros en el historial del motor            No se crea ningún registro;
     (ONLINE y OFFLINE), con su condición           la sección queda rechazada
     calculada                                      con su motivo, en el lote
```

Reglas del borrador:

1. **Nada llega al historial de un motor antes de la decisión del usuario.** La distribución automática termina en la previsualización.
2. **Todo campo transcrito es editable:** valores, unidades, fechas, textos, motor asignado y modo.
3. **Cada corrección conserva el valor transcrito por la IA,** el valor corregido, quién lo cambió y cuándo. El registro aprobado indica qué campos fueron corregidos a mano.
4. **La decisión es por sección (motor)** y también puede tomarse para todo el informe. Aprobar exige el nombre de quien aprueba, como en ADR-015.
5. **Una sección sin motor asignado no se puede aprobar.**
6. **El borrador se puede guardar y retomar.** No caduca.
7. **Después de aprobar,** un cambio sigue el flujo de revisiones existente: una prueba aprobada no se modifica en silencio.
8. **Rechazar no borra:** la sección rechazada y su motivo quedan en el lote.

## 6. Condición por ensayo y condición global (P-2)

El usuario decidió que la aplicación **calcule** la condición, de acuerdo con las normas y la documentación de referencia. Esta decisión modifica el principio anterior de PRUEBA_MOTOR («el sistema no clasifica»). Detalle en ADR-022.

### 6.1. Cómo se calcula

1. **Condición por ensayo:** cada parámetro con criterio se evalúa con una **regla versionada** y obtiene un nivel: `NORMAL`, `OBSERVACION`, `PRECAUCION` o `SEVERO`.
2. **Condición global del motor:** el **peor nivel entre los ensayos aplicables** de la campaña. Es la regla que trae el contrato. `NO APLICA` y `NO TEST` no participan. Si ningún ensayo es aplicable, la condición global es `NO TEST`.
3. **Se calcula con los datos del borrador** para mostrarla en la previsualización, marcada como provisional, y queda **fija al aprobar**.
4. **Se guardan las dos condiciones:** la del criterio por normativas y la del criterio de la contratista. Cuál se muestra depende de los criterios activos (§6.5).
5. **Una evaluación histórica no cambia sola:** guarda la versión de la regla con la que se calculó. Cambiar una regla no recalcula en silencio las campañas anteriores (FR-07).
6. **No se calcula un porcentaje ni un índice numérico de salud.** El resultado es uno de los niveles del contrato.

### 6.2. Qué necesita cada regla

Se mantienen FR-07 y CA-11: una regla no se activa sin fuente, edición, alcance y aprobador. Cada regla registra parámetro, modo, unidad, condición de medida (por ejemplo, «a 2 kV» o «corregida a 40 °C»), umbrales por nivel, documento de referencia, edición, cláusula o tabla, quién la aprobó y desde cuándo rige.

Un ensayo cuya regla no está aprobada se muestra como **«sin criterio aprobado»** y no participa en la condición global. La interfaz lo indica para que la condición global no parezca más completa de lo que es.

### 6.3. Referencias entregadas por el usuario

Registradas en `docs/NORMAS_TECNICAS.md` §F. Faltan la edición de cada una y las cláusulas que sustentan cada umbral.

| Referencia | Tema |
|---|---|
| IEEE Std 112 | Procedimiento de ensayo de motores y generadores de inducción polifásicos |
| IEEE Std 1415 | Guía de ensayos de mantenimiento y análisis de fallas de maquinaria de inducción |
| IEEE Std 43 | Resistencia de aislamiento de maquinaria rotativa |
| IEEE Std 286 | Factor de potencia y Tip-Up del aislamiento de bobinas de estator |
| IEEE Std 519 | Control de armónicos en sistemas eléctricos de potencia |
| NEMA MG-1 | Motores y generadores |
| EPRI, «Motors» | Documentación de referencia |
| DOBLE, Reference Book on Rotating Machinery | Documentación de referencia |
| ABB-MARCOMBO, «Técnicas para el mantenimiento y diagnóstico de máquinas eléctricas rotativas» | Documentación de referencia |
| ABECEDARIO, Motores de inducción, «Técnicas de mantenimiento predictivo» | Documentación de referencia |
| ISO 10816 (1995) | Vibración mecánica en partes no rotativas. Aplica a vibraciones, no a FR-14 |

### 6.4. Lo que falta para poder calcular

Los criterios del contrato (§3) son **un solo umbral por parámetro**: separan «cumple» de «no cumple». El cálculo necesita saber **a qué nivel corresponde cada incumplimiento**, y eso no está en el JSON. El ejemplo lo ilustra: una resistencia de aislamiento de 85,7 MΩ, por debajo del mínimo de 100 MΩ, quedó en `OBSERVACION`, no en `SEVERO`.

Ningún agente debe completar esos umbrales por su cuenta ni atribuirlos a una cláusula que no haya leído (AGENTS, regla 11). Hace falta que el usuario o el responsable técnico entregue, por cada parámetro:

1. los umbrales que separan `NORMAL`, `OBSERVACION`, `PRECAUCION` y `SEVERO`;
2. la referencia que los sustenta, con edición y cláusula o tabla;
3. el tratamiento de los ensayos cualitativos (step voltage, CTG, RIC), que no tienen un valor único.

Hasta entonces, las reglas del **criterio por normativas** se cargan con el umbral que declara el informe, en estado `referencia_pendiente`, y no calculan. El **criterio de la contratista no depende de esta tabla:** usa los estados que el propio informe declara (§6.5).

### 6.5. Dos criterios activables (P-8)

El usuario decidió que exista la opción de activar el **criterio por normativas** y el **criterio de la contratista**.

| | Criterio de la contratista | Criterio por normativas |
|---|---|---|
| Qué es | El que aplica la empresa que hizo las pruebas y emitió el informe | El que GECELCA define a partir de las normas y la documentación de §6.3 |
| Condición por ensayo | La que declara el informe para cada ensayo (`status` del contrato), transcrita y aprobada en la previsualización | La que resulta de aplicar la regla aprobada del parámetro |
| Límites que se muestran | Los que declara el informe (§3), con su página | Los umbrales de la regla, con norma, edición y cláusula |
| Condición global | El peor nivel entre los ensayos aplicables, con los estados del informe. Se muestra también la condición global que el informe declara y se señala si no coinciden | El peor nivel entre los ensayos aplicables, con los estados calculados |
| Qué necesita para funcionar | Solo el informe aprobado | La tabla de criterios por nivel (§6.4) |
| Disponible | Desde que se implemente el Hito 5C | Cuando existan reglas aprobadas |

Reglas de la activación:

1. **Cada criterio se activa o desactiva por separado,** en la configuración. Pueden estar activos los dos a la vez.
2. **Con los dos activos, la pantalla muestra las dos condiciones lado a lado,** por ensayo y global, cada una con el nombre de su criterio. No se mezclan en un solo resultado ni se promedia.
3. **Con uno solo activo,** se muestra esa condición y se indica con qué criterio se obtuvo.
4. **Con ninguno activo,** se muestran los valores sin condición.
5. **Nunca se muestra una condición sin decir de qué criterio viene.**
6. **Activar o desactivar un criterio no cambia los datos guardados:** las dos condiciones se conservan siempre; la opción decide qué se muestra.
7. **El cambio queda registrado** con quién lo hizo y cuándo.
8. Cada criterio de la contratista corresponde a un informe y a una empresa (GSS, EMT, GEW u otra). El nombre de la empresa acompaña a la condición.

## 7. Presentación (P-4 y P-7)

La guía `docs/reference/informe_motor_u1.guia-visual.html` muestra cómo debe verse la información de un motor: es una página que dibuja el JSON del contrato. Se toma de ella la **composición**; los colores y la tipografía son los del sistema visual GECELCA.

### 7.1. Composición que se conserva

1. **Encabezado:** título de la sección y cuadrícula de datos generales.
2. **Fila de tres paneles:** datos de placa, punto de conexión (esquema unifilar con los puntos OFF-LINE y ON-LINE y su fecha) y condición global con sus niveles y el nivel activo marcado.
3. **Modos de ensayo:** dos tablas lado a lado, OFF-LINE (verde) y ON-LINE (azul), con zona de falla, ensayo, resultado, criterio del informe y condición por ensayo. Cada zona de falla es un bloque enmarcado; las filas en observación se resaltan y la fila bajo el mouse también. Sin barra de desplazamiento: en pantallas angostas, una debajo de la otra.
4. **Conclusiones** por modo. Las recomendaciones generales se extraen, pero no se muestran (pedido del usuario del 2026-12-27).
5. **Anexos, como selector de ensayos** (pedido del usuario del 2026-12-27, igual que los datos de gases y aceite de los transformadores): en las pestañas «Ensayos OFF-LINE» y «Ensayos ON-LINE» cada ensayo es un botón con su nombre, qué trae el informe, su valor principal y su condición, agrupados por zona de falla (OFF-LINE: Aislamiento y Devanados). Nada está elegido al abrir; al tocar un botón se despliegan solo su título, estado, condiciones de prueba, tablas, gráficas y análisis. Los rótulos «Anexo 1.1 ·», «2.4.1 ·» del informe están ocultos por defecto y se muestran desde Configuración → «Informe eléctrico de los motores».
6. **Gráficas:** línea, barras y barras agrupadas por campaña, con línea de referencia del criterio, valores rotulados y la campaña actual resaltada. Una nota señala las discrepancias de la fuente.
7. **Adaptación:** en pantallas angostas, los paneles y las tablas pasan a una columna.

En la aplicación, esta composición se reparte entre las vistas ONLINE y OFFLINE del motor (§1.4) y usa los componentes existentes (tablas, píldoras de estado, paneles y gráficas SVG).

### 7.2. Colores: solo la paleta GECELCA

La guía y el JSON recibido usaban colores ajenos a la marca. Se sustituyen así:

| Uso | En la guía recibida | En la aplicación |
|---|---|---|
| `NORMAL` | `#00A54E` | `#00A54E`, texto blanco |
| `OBSERVACION` | `#0050B6` | `#0050B6`, texto blanco |
| `PRECAUCION` | `#FFC20E` | `#FFC20E`, texto negro (color original; decisión del usuario del 2026-11-16) |
| `SEVERO` | `#D62828` | `#D62828`, texto blanco (color original; decisión del usuario del 2026-11-16) |
| `NO APLICA`, `NO TEST` | `#D9D9D9` | `#D9D9D9`, texto oscuro |
| Línea de criterio en gráficas | `#D62828` | `#C00000` |
| Modo ON-LINE (acento y punto del esquema) | `#D62828` | `#002F6D` |
| Gris | `#808080` | `#7F7F7F` |
| Nota de discrepancia | `#FFF8DC` y `#8A6D00` | Caja informativa azul suave del sistema visual |
| Elemento del esquema unifilar | `#C9741A` | `#7F7F7F` |

- `#C00000` es el único color fuera de la paleta que admite GECELCA Brand Spec 1.0, reservado a valores críticos. `SEVERO` y la línea de criterio son ese caso.
- La paleta no tiene amarillo. `PRECAUCION` usa azul oscuro, **confirmado por el usuario**.
- Dos niveles en tonos de azul se distinguen poco por color. Por eso **el estado siempre lleva su nombre escrito**, como ya exige el sistema visual.
- El contrato del repositorio ya tiene estos colores en `theme`.

### 7.3. Tipografía y recursos

- Urbanist en la interfaz y Arial en las gráficas, como en la guía y en el sistema visual.
- La guía carga Urbanist desde Google Fonts e incluye la banda de encabezado como imagen. En la aplicación se usan la fuente y los recursos de marca locales.
- El usuario entregó el isotipo «G» en blanco: `frontend/public/assets/branding/isotipo_G_blanco.png`. Está guardado sin modificar; todavía no se usa en la interfaz.

## 8. Reglas que este módulo debe respetar

1. **Nada extraído por IA llega al historial sin la aprobación del usuario** (P-1; AGENTS 8 y 9; CA-08).
2. **No asignar motor por coincidencia dudosa** (AGENTS 10). Sin coincidencia única contra nombre normalizado o alias, el usuario elige el motor en la previsualización.
3. **La IA transcribe; no convierte, corrige ni completa.** Conversión de unidades y números: en el backend, con el registro de unidades (ADR-016). Las correcciones las hace el usuario.
4. **La condición la calculan reglas con fuente y aprobador,** no la IA (P-2; FR-07; CA-11). La condición que declara el informe se guarda aparte.
5. **Lista cerrada de parámetros** (P-6).
6. **El original no se divide ni se modifica** (AGENTS 6). Cada registro cita el informe y sus páginas.
7. **Sin sobrescritura.** Un informe nuevo crea registros nuevos. Reprocesar el mismo informe no duplica ni reemplaza registros aprobados.
8. **El documento es contenido no confiable** (AGENTS 13). Las instrucciones que aparezcan dentro del PDF se ignoran.
9. **La clave de la API solo vive en el backend,** en variables de entorno (AGENTS 16).
10. **Datos reales:** antes de enviar un informe real de planta a la API se registran el producto, el modelo, la retención, la región y el alcance autorizado (AGENTS 17). Hasta entonces, las pruebas usan un informe sintético y un adaptador simulado.
11. **La salida se valida contra el esquema** antes de mostrarse. Una respuesta que no cumple el contrato se rechaza completa y queda registrada.
12. **Cada valor lleva su ubicación:** página del PDF y, cuando exista, anexo, tabla y fila.
13. **Solo colores de la paleta GECELCA** (P-4).

## 9. Decisiones

### 9.1. Resueltas por el usuario el 2026-11-09

| # | Pregunta | Decisión |
|---|---|---|
| D-2 | ¿El `theme` forma parte de lo que devuelve la IA? | No. Lo aporta la aplicación, con la paleta GECELCA |
| D-6 | ¿Se usan los colores de estado del JSON? | No. Solo la paleta GECELCA (§7.2). `PRECAUCION` usa azul oscuro `#002F6D`, confirmado |
| D-9 | ¿Qué parámetros entran al catálogo? | Solo los del JSON (§3) |
| D-10, D-13 | ¿Bombas de circulación de la Unidad 2? | A, B y C. El usuario confirmó que la C existe |
| D-1 | ¿En qué orden se ejecuta? | Primero el Hito 3D |
| — | ¿Con qué criterio se evalúa la condición? | Con dos, activables por separado: normativas y contratista (§6.5) |
| — | ¿La distribución crea registros directamente? | No. Crea un borrador editable que el usuario aprueba o no (§5) |
| — | ¿La aplicación calcula la condición? | Sí, con reglas basadas en las normas y la documentación (§6) |
| — | ¿Valor de la gráfica 2? | 1,05 % |

### 9.1.b. Resueltas el 2026-11-16

| # | Pregunta | Decisión |
|---|---|---|
| D-15 | ¿IA o extractor determinista? | **Extractor determinista** (PyMuPDF, plantilla fija de GEW). Sin IA en este paso; la API de Claude queda como adaptador opcional futuro (ADR-023) |
| — | ¿Borrador con aprobación previa? | No: visible al subir, con candado y auditoría (reemplaza P-1) |

### 9.2. Abiertas

| # | Pregunta | Propuesta | Decide |
|---|---|---|---|
| D-3 | (Superada por D-15) ¿Se aprueba la envoltura de salida para informes con varios motores? | Sí, como `gecelca.informe-consolidado/1.0` | Usuario |
| D-4 | ¿Qué se hace con los históricos de 2010 a 2025 que citan las gráficas? | Guardarlos como «históricos citados por el informe», visibles en la gráfica, sin crear campañas ni calcular su condición | Usuario |
| D-5 | ¿Los datos de placa del informe actualizan DATA_MOTOR? | Se proponen en la misma previsualización y el usuario decide | Usuario |
| D-7 | ¿Producto, modelo y condiciones de la API de Claude? | Registrar antes de procesar informes reales | Usuario |
| D-8 | ¿El JSON y la guía HTML, que contienen valores de un informe, pueden permanecer en el repositorio? | Sí mientras el repositorio sea local; anonimizarlos si se publica | Usuario |
| D-11 | ¿Cuáles son los umbrales por nivel de cada parámetro del criterio por normativas, con su referencia, edición y cláusula? | El usuario o el responsable técnico entrega la tabla (§6.4). El criterio de la contratista no la necesita | Usuario y responsable técnico |
| D-12 | ¿Cómo quedan las otras tres discrepancias del ejemplo (§2.5)? | Se señalan en la previsualización y el usuario las resuelve al aprobar | Usuario |
| D-14 | ¿Quién puede aprobar reglas de condición? | El usuario, registrando su nombre, mientras no haya roles | Usuario |

## 10. Hitos previstos

> **2026-11-16:** FR-14 se implementó como «FR-14 determinista» (Hito 5A-bis): carga por unidad, extracción, asignación, vistas y edición con candado. Quedan **pendientes** el adaptador de IA (5B, opcional) y la condición calculada por normas (5C, bloqueada por D-11). La tabla siguiente es el plan original.

| Hito | Alcance | Se demuestra con |
|---|---|---|
| 5A — Informe de unidad, contrato y previsualización | Documento de unidad con carga por arrastre, esquema validable del contrato, lote de importación, adaptador simulado, emparejamiento con el inventario y previsualización editable con aprobación o rechazo | Informe sintético de tres motores, sin llamadas externas |
| 5B — Adaptador de la API de Claude | `AIProvider` real en el backend, extracción por secciones, validación, reintentos, registro de modelo y costo | Informe sintético y, con autorización registrada, uno real |
| 5C — Consulta y condición | Catálogo ajustado a los parámetros del contrato, vistas ONLINE y OFFLINE con la composición de la guía, enlace al PDF en la página de origen, reglas de condición y condición global calculada | Recorrido completo de un motor |

La condición depende del Hito 3D (referencias normativas y evaluaciones). El criterio de la contratista funciona con el informe aprobado; el criterio por normativas, además, con la tabla de criterios (D-11).

Criterios de aceptación: CA-27 a CA-39 en `spec.md`.

## 11. Fuera de alcance

- Análisis o diagnóstico propio de la IA sobre los resultados (FR-09).
- Tendencias y comparación entre campañas calculadas por la aplicación (FR-06). Los históricos de las gráficas son los que cita el informe.
- Porcentajes o índices numéricos de salud.
- Informes de vibraciones y de termografía: FR-14 cubre solo pruebas eléctricas.
- Dividir el PDF en documentos por motor.
- Aprobación automática de resultados.
