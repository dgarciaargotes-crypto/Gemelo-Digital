# ADR-016 — Registro de magnitudes y unidades con conversiones exactas

- **Estado:** Aceptada por el usuario (2026-11-08)
- **Fecha:** 2026-11-08
- **Relacionada con:** Fase 3, Hito 3A; FR-04 («mantener valor, unidad y etiqueta de origen originales»)

## Contexto

Los informes expresan una misma magnitud en unidades distintas (MΩ y GΩ, mm/s e in/s). Comparar valores exige unidades conocidas, pero una conversión inventada o aproximada falsearía las mediciones.

## Decisión

1. `backend/app/core/units.py` define magnitudes (resistencia, tensión, tiempo, frecuencia, capacitancia, velocidad de vibración, etc.) y sus unidades. Cada parámetro numérico declara una magnitud, y una medición solo se acepta en una unidad de esa magnitud.
2. La normalización usa solo factores **exactos por definición**: prefijos SI, 1 min = 60 s, 1 in = 25,4 mm, 1 g = 9,80665 m/s², 1 CPM = 1/60 Hz. Se calcula con fracciones, sin redondeo binario.
3. No se convierten unidades afines (°C, K, °F) ni familias distintas (pC frente a mV en descargas parciales, dB). En esos casos el valor normalizado queda vacío.
4. Se aceptan alias de escritura inequívocos (`GOhm`, `uF`, `ºC`, `r/min`). Se rechazan los ambiguos: `mohm` (no distingue mili de mega) y `C` (no es °C).
5. Siempre se guardan el texto y la unidad tal como se escribieron. Un número con coma y punto a la vez («1,500.5») se rechaza por ambiguo.

## Consecuencias

- Las unidades se validan igual en todas las técnicas, sin dependencias nuevas.
- Agregar una unidad es una línea de código revisable; no se hace desde la interfaz para evitar factores incorrectos.
