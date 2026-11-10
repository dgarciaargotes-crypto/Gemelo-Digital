# Vibraciones (PRUEBA_MOTOR, Hito 3C)

**Estado:** implementado el 2026-11-08. Tipo `VIBRATION` (ONLINE) con validación técnica pendiente.
**Referencias propuestas:**
- ISO 20816-1:2026: guía general.
- ISO 20816-3:2026: cuando aplique según tipo de máquina, velocidad, potencia, montaje y acoplamiento.
- ISO 13373-1:2002: procedimientos.

**No se aplican límites genéricos.** La evaluación (Hito 3D) es del ingeniero, con el criterio aprobado.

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
