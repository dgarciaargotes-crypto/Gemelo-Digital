# Pruebas eléctricas (PRUEBA_MOTOR, Hito 3B)

**Estado:** implementado el 2026-11-08. Catálogo con **validación técnica pendiente**.
**Origen del catálogo:** secciones 5.1 y 5.2 del prompt de la Fase 3 (usuario, 2026-11-08) y `docs/NORMAS_TECNICAS.md`.
**Código:** `backend/app/database/test_catalog_seed.py`; carga con `python -m app.database.seed --test-catalog`.

**Actualización 2026-11-16 (ADR-023):** las pruebas eléctricas **ya no se capturan a mano**: provienen solo del informe consolidado de la unidad (FR-14, extractor determinista). «Nueva prueba» eléctrica se retiró de la página del motor; los registros manuales anteriores siguen consultables en «Todas las pruebas». Este catálogo se conserva para esos registros y para vibraciones y termografía.

**Relacionado:** la carga de informes consolidados por unidad y su extracción con IA (FR-14) están en `ELECTRICAL_REPORT_IMPORT.md`. Por decisión del usuario del 2026-11-09, las pruebas eléctricas considerarán **solo los parámetros del JSON de referencia**: ese documento tiene la lista cerrada y el destino de cada tipo actual (§3). Hasta que se implemente, el catálogo descrito aquí sigue vigente en el código.

## 1. Reglas del catálogo

- Ningún parámetro tiene rango informativo, límite ni criterio de aceptación.
- Las unidades por defecto solo preseleccionan el formulario; cada medición conserva la unidad de la fuente (ADR-016).
- Cada tipo cita una referencia normativa **propuesta**, con aplicabilidad por validar. Los ensayos sin norma asignada indican registrar el procedimiento de planta, del fabricante del motor o del instrumento.
- El catálogo se amplía desde **Configuración → Catálogo de pruebas** sin cambiar el software (ADR-014).
- Servicios Técnicos Eléctricos debe confirmar cada tipo antes de marcarlo como «validado».

## 2. Pruebas OFFLINE

| Código | Prueba | Parámetros | Referencia propuesta |
|---|---|---|---|
| `IR` | Resistencia de aislamiento | IR (por fase y tiempo de lectura, varias lecturas), tensión de prueba, temperatura del devanado | IEC 60034-27-4:2018 |
| `PI` | Índice de polarización | IR, tensión, temperatura, **PI calculado** | IEC 60034-27-4:2018 |
| `DAR` | Relación de absorción dieléctrica | IR, tensión, temperatura, **DAR calculado** | Procedimiento aplicado |
| `STEP_VOLTAGE` | Escalón de tensión | **Serie** tensión → resistencia por fase, con tiempo por punto; temperatura | Procedimiento de planta |
| `WINDING_RESISTANCE` | Resistencia de devanados | Resistencia medida por fase, temperatura, tiempo de estabilización, método, **resistencia corregida** (separada) y temperatura de referencia | Procedimiento de planta |
| `IMPEDANCE_INDUCTANCE` | Impedancia e inductancia | Impedancia, inductancia (por fase), frecuencia, tensión, corriente de prueba, método | Procedimiento de planta |
| `TAN_DELTA_CAPACITANCE` | Factor de potencia, tan δ y capacitancia | Capacitancia, tan δ, factor de potencia (por fase), tensión, frecuencia, temperatura, **series** de tan δ y capacitancia por escalón de tensión, Tip-Up | IEC 60034-27-3:2015 (alcance: devanados de 6 kV o más con recubrimiento conductor de ranura) |
| `PD_OFFLINE` | Descargas parciales OFFLINE | Magnitud aparente (pC, nC, mV, V o dBm), tensión, frecuencia, cantidad de pulsos, descripción del patrón PRPD, configuración | IEC 60034-27-1:2017 |

## 3. Pruebas ONLINE

| Código | Prueba | Parámetros | Referencia propuesta |
|---|---|---|---|
| `ECCENTRICITY` | Excentricidad | Tipo de análisis y método (obligatorios, configurables), resultado reportado; espectros como evidencia | Método de planta no definido |
| `MCSA` | Análisis de firma de corriente | Corriente por fase, frecuencia de alimentación, condición de carga, **serie** del espectro (frecuencia → dB) | Procedimiento de planta |
| `PD_ONLINE` | Descargas parciales ONLINE | Magnitud por fase y punto (sensor), descripción del patrón, tensión de operación, condiciones del motor | IEC 60034-27-2:2023 (no alimentadas por convertidor, 3 kV o más) |

## 4. Cálculos del sistema

| Cálculo | Definición | Reglas |
|---|---|---|
| PI | IR(600 s) / IR(60 s) | Tiempos fijos por definición. Usa las lecturas de la misma fase; si falta una, responde `insufficient_data` y no calcula |
| DAR | IR(t2) / IR(t1) | **Sin tiempos por defecto:** el usuario indica t1 y t2 según el procedimiento; t2 debe ser mayor que t1 |

Para ambos cálculos se cumple lo siguiente:
- Se calcula con valores normalizados exactos, de modo que 3,1 GΩ / 1500 MΩ es válido. El resultado se redondea a 6 decimales.
- Se guarda la fórmula con los valores originales: «PI = IR(600 s) / IR(60 s) = 3.1 GΩ / 1500 MΩ = 2.066667».
- Las dos lecturas usadas quedan enlazadas como entradas (`numerator` y `denominator`).
- Mientras el cálculo esté vigente, sus entradas no se pueden corregir ni anular. Para cambiarlas se anula primero el cálculo.
- Un PI o DAR impreso en un informe se registra como valor transcrito, con su fuente.

No se calculan la corrección por temperatura de la resistencia de devanados ni el Tip-Up, porque dependen del procedimiento. Se registran transcritos y separados de la medición original.

## 5. Series de puntos

Step voltage, tip-up de tan δ y capacitancia, y el espectro MCSA se registran como tablas x-y:
- Se pegan desde Excel (tabulador) o se escriben con punto y coma. Admiten hasta 20 000 puntos y un tiempo opcional por punto.
- Las unidades de cada eje se validan contra su magnitud.
- Se conserva el texto original de cada punto.
- Una serie se corrige anulándola y registrando otra.
- La interfaz dibuja cada serie en una gráfica SVG con Arial en los ejes. No compara pruebas distintas: las tendencias corresponden a la Fase 4.

## 6. Evidencias

- Un archivo se carga desde la prueba y queda en la biblioteca del motor, en la categoría que corresponde: informe, datos, termograma, gráfica, fotografía u otro.
- También se puede citar un documento ya cargado del mismo motor, sin duplicarlo.
- Cada evidencia apunta a una versión exacta. Si después se carga otra versión del documento, la evidencia no cambia.
- La verificación de integridad recalcula el SHA-256 de cada original citado y distingue `ok`, `hash_mismatch` y `missing`.
- Cada medición o serie puede citar el documento del que proviene, junto con la página o ubicación.
- Una prueba no puede citar documentos de otro motor.
