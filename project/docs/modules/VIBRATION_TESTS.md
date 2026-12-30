# Vibraciones (PRUEBA_MOTOR, Hito 3C)

**Estado:** implementado el 2026-11-08. Tipo `VIBRATION` (ONLINE) con validación técnica pendiente.
**Referencias propuestas:**
- ISO 20816-1:2026: guía general.
- ISO 20816-3:2026: cuando aplique según tipo de máquina, velocidad, potencia, montaje y acoplamiento.
- ISO 13373-1:2002: procedimientos.

**No se aplican límites genéricos.** La evaluación (Hito 3D) es del ingeniero, con el criterio aprobado.

**Desde el 2026-12-30 (pedido del usuario) la interfaz ya no registra vibraciones a mano:** la página de vibraciones del motor muestra solo las lecturas del informe, sin filtros, lista de pruebas ni «Registrar prueba». El tipo `VIBRATION` y su API siguen en el servidor, sin cambios; lo descrito abajo queda como referencia.

## 1. Parámetros

| Código | Magnitud y unidad sugerida | Contexto |
|---|---|---|
| `VELOCITY_RMS` | Velocidad (mm/s; también in/s) | Punto y dirección |
| `ACCELERATION` | Aceleración (m/s²; también g, mm/s²) | Punto y dirección |
| `DISPLACEMENT` | Desplazamiento (µm; también mm, mil) | Punto y dirección |
| `DOMINANT_FREQUENCY` | Frecuencia (Hz; también CPM) | Punto y dirección |
| `HARMONICS` | Texto | Punto y dirección |
| `SPECTRUM_VELOCITY`, `SPECTRUM_ACCELERATION` | Series frecuencia → amplitud | Punto y dirección |
| `RUNNING_SPEED` | rpm | — |
| `OPERATING_STATE` | Texto | — |
| `BEARING_TEMPERATURE` | °C | Punto |
| `SENSOR` | Texto | — |

La carga del motor y la temperatura ambiente van en los datos generales de la prueba.

## 2. Puntos y direcciones

- El punto de medición es texto libre con sugerencias: lado acople, lado libre, rodamiento lado acople, rodamiento lado libre. El ingeniero puede definir cualquier otra posición.
- La dirección es horizontal, vertical o axial.
- En una misma ejecución se registran varios puntos y direcciones. No se admite una segunda lectura activa del mismo parámetro en el mismo punto y dirección: se corrige o se anula.
- Las unidades se normalizan solo con factores exactos (1 in/s = 25,4 mm/s; 1 g = 9,80665 m/s²; 1 mil = 25,4 µm). Corrección del 2026-11-08: in/s y pC no se normalizaban porque su familia no tenía unidad base.

## 3. Espectros desde archivo

1. El CSV del analizador se carga en **Evidencias** como «Datos de resultados». Queda en la biblioteca del motor, sin alterarse.
2. En el panel de series, «Importar desde CSV» pide las columnas (por número o por cabecera), las unidades, el punto y la dirección.
3. La serie se crea con origen **«extraído de archivo»** y cita el documento, su versión y las columnas y filas usadas.
4. Detalles del formato:
   - Se detecta el separador (coma, punto y coma o tabulador).
   - Se admite coma decimal, y se conserva el texto original de cada punto.
   - Límite: 20 000 filas.
5. La gráfica representa **un solo espectro** de esta ejecución. La comparación entre pruebas corresponde a la Fase 4.

## Lecturas del «Informe básico» (2026-12-08)

Decisiones del usuario del 2026-12-08:

- El origen será el **PDF «Informe básico»** que exporta el software de vibraciones (base de medición, p. ej. «CALDERA UNIDAD 2 - SENSOR 1D»), leído sin digitar, igual que FR-14. El lector se escribirá cuando haya un PDF real de ejemplo.
- Puntos: 1 = lado libre del motor, 2 = lado acople del motor, 3 = lado acople del equipo accionado, 4 = lado libre del equipo accionado; direcciones H, V y A. Parámetro: velocidad RMS (mm/s).
- Presentación: tabla del informe y tendencias agrupadas en **Motor** (1 y 2) y **Equipo accionado** (3 y 4), una gráfica por punto con H, V y A.
- El **color de cada celda se transcribe** del informe como «alarma del software». La aplicación no calcula niveles de alarma ni los atribuye a ninguna norma.

Datos: `vibration_reports` (una base de medición por informe; `source` = `pdf` o `demo`) y `vibration_report_machines` (máquina, motor asignado solo con coincidencia única, fecha de la última lectura y `data.puntos`). Cada punto guarda `codigo`, `punto`, `direccion`, `descripcion`, `parametro`, `fecha_hora` (ISO con zona de Bogotá), `valores` (−2, −1, última), `alarmas`, `unidad` y `variacion_pct`.

La tendencia usa la **última lectura de cada informe**, con su fecha. Los valores −2 y −1 no traen fecha en el informe: se muestran en la tabla, pero no se ubican en el tiempo.

Mientras no haya informe real, `python -m app.database.seed --vibration-demo` carga datos **sintéticos** en la bomba de circulación A de U1, marcados DEMO en la página.

### Criterio de la norma, espectros y correlación con las pruebas eléctricas (2026-12-08)

- **Norma:** el usuario indicó que los colores del informe siguen la norma de vibraciones; es la **ISO 20816-3:2022**, que reemplazó a la ISO 10816-3 (no la ISO 28000, que es de seguridad en la cadena de suministro). Clasifica por tipo de máquina y potencia o altura de eje (5.2) y por cimentación rígida o flexible (5.3), con límites de zona A/B/C/D en el Anexo A.
- **Sin criterio aprobado** hasta tener el texto completo: la vista previa cargada en Normativas termina en el apartado 4.3. El usuario subirá la norma completa; con ella se cargará la tabla del Anexo A, con su cláusula, para su aprobación (regla 43). Mientras tanto la tabla muestra el color que pinta el software y la página lo dice.
- El informe real del usuario es coherente con cortes en 2,3 / 4,5 / 7,1 mm/s. Es una observación de su software, no un criterio de la aplicación.
- **Cimentación:** no sale de los informes eléctricos; el usuario la conseguirá. Se muestra «sin definir».
- **Correlación con las pruebas eléctricas:** del informe eléctrico más reciente del motor se toman la placa (potencia, rpm, polos, frecuencia de línea), que servirá para elegir el grupo de la norma, y las condiciones afines (rotor, air gap, barras, excentricidad, demodulación), que se muestran junto al espectro con el nombre de su criterio («condición declarada por la contratista»). Con la placa se calculan las frecuencias de referencia 1X, 2X, 3X (rpm/60) y 2FL (2 × frecuencia de línea). La aplicación no diagnostica.
- **Espectros:** uno por punto y dirección, en velocidad RMS, guardados como amplitudes con inicio y paso en Hz (`data.espectros[codigo]`). El origen real todavía no está definido; los datos DEMO son sintéticos.

### Origen de los datos: ADASH VA5 Pro y software DDS (investigado el 2026-12-09)

Instrumento de GECELCA: analizador **ADASH VA5 Pro**; software **ADASH DDS**. Fuentes: manual de usuario DDS v2.2.7 (2014) y manual del VA5 Pro, ambos de adash.com. Conviene confirmar contra la versión de DDS instalada en planta.

- **Base de datos de DDS:** un «árbol» (planta → máquina → punto de medición → celdas de datos) guardado en un archivo **SQLite `.ndb`** (por defecto en `C:\ProgramData\DDS\DB\`) o en MS SQL Server (DDS, p. 7-9). El esquema no está documentado.
- **Celdas estáticas y dinámicas:** las estáticas guardan un valor por lectura (valor global, velocidad); las dinámicas, arreglos (espectro, forma de onda) (DDS, p. 8).
- **Colores de alarma:** cada celda estática tiene límites de uno de tres tipos: **ISO 10816** (solo velocidad 10-1000 Hz; exige definir *Machine Group* y *Machine Foundation* en la pestaña ISO 10816), **Adash** (reglas propias que dependen de la velocidad) o **User** (límites que escribe el usuario, con el color de cada nivel) (DDS, p. 19). El color del «Informe básico» depende de cuál esté configurado en cada punto.
- **«Informe básico»:** es el reporte predefinido *Basic* de DDS: todas las lecturas estáticas de un intervalo, las últimas o las de los últimos N días (DDS, p. 45-46). No incluye espectros.
- **Exportación desde DDS:** clic derecho en una celda estática → *Export* → lecturas, unidad y formato de archivo (DDS, p. 32). Versiones más recientes documentan CSV de lecturas estáticas y dinámicas (espectro, forma de onda).
- **Exportación desde el VA5 Pro** (a `VA5_DISC`, memoria visible por USB; manual VA5 Pro, p. 12, 65-66):
  - **CSV por medición** (carpeta `csv`): primera línea de encabezado `signo: valor;` con `u` (n.º de serie), `ch` (canal), `n` (muestras o líneas), `d` (delta en el eje x), `eu` (unidad), `t` (fecha), `s` (velocidad), `sensor` y `note`; luego una línea por punto. Espectro: `frecuencia; amplitud`. Forma de onda: `tiempo; amplitud; disparo`. Orden: `orden; amplitud; fase`. *Export to csv (all)* exporta todas las mediciones de un set.
  - **UFF** (carpeta `uff`, formato universal, no para todas las mediciones) y **WAV** (solo forma de onda y órbita).
  - Las rutas se cargan desde DDS al `VA5_DISC`, se miden y se exportan de vuelta para que DDS las guarde.
- No hay API documentada para terceros ni en DDS ni en el instrumento.

**Acople (dato del usuario, 2026-12-09): todos los motores tienen acople rígido.** Según el alcance de la ISO 20816-3:2022 (vista previa, p. 7-8), la parte 3 cubre los motores «si el acople es flexible»; un motor acoplado rígidamente a una máquina cubierta por otra parte de la ISO 20816 puede evaluarse con esa otra parte o con la parte 3, y las bombas rotodinámicas con motor acoplado rígidamente al rodete se remiten a la ISO 10816-7. La cimentación (rígida o flexible) es otro dato distinto del acople.
