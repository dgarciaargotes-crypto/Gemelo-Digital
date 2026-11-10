# Termografías (PRUEBA_MOTOR, Hito 3C)

**Estado:** implementado el 2026-11-08. Tipo `THERMOGRAPHY` con validación técnica pendiente.
**Decisión:** ADR-019. **Reglas generales:** `docs/THERMOGRAPHY_RJPEG.md`.
**Código:** `backend/app/thermal/reader.py`, `backend/app/services/test_thermal.py` y `frontend/src/features/tests/ThermalPanel.tsx`.

## 1. Flujo

1. Se registra una prueba del tipo «Inspección termográfica».
   - Los datos de cámara, responsable, temperatura ambiente, humedad y carga van en los datos generales.
   - Todos admiten quedar vacíos.
2. En **Evidencias** se carga la imagen con el tipo «Termograma». El original se guarda intacto, con SHA-256, en la biblioteca del motor, y **se lee al cargarlo**. Las fotografías u otras imágenes se leen con el botón «Leer metadatos».
3. El lector identifica el formato y analiza EXIF, XMP, IPTC y los bloques de fabricante. Clasifica la imagen así:

   | Estado | Significado |
   |---|---|
   | `common_image` | Sin datos térmicos reconocibles. Solo se muestra como imagen |
   | `radiometric_detected_not_decoded` | Hay datos radiométricos, pero sin decodificador validado. **No se calculan temperaturas** |
   | `radiometric_decoded` | Reservado para un decodificador validado contra el software oficial. Hoy no se produce |
   | `unknown_format` | No es un JPEG o PNG reconocible |

4. Se crea un **borrador de extracción**. Cada valor propuesto indica su origen (bloque y desplazamiento, o etiqueta EXIF) y su nivel de confianza.
5. Una persona **acepta o rechaza** cada valor; rechazar exige motivo. Lo aceptado se registra así:
   - **Medición:** origen «extraído de metadatos», con la imagen como punto y la versión exacta del archivo como fuente.
   - **Datos de la cámara:** modelo, serie o fabricante pasan a los datos generales de la prueba.
6. Sobre la imagen se marcan puntos T1…Tn con un clic, o con Enter en el centro. Son una **capa de la vista**, guardada como coordenadas relativas: el archivo no se modifica.
7. Las temperaturas que muestra la pantalla de la cámara o que figuran en el informe se registran como mediciones **transcritas**, con su procedencia:
   - **Tmáx, Tmín y Tprom:** usan el punto «Imagen N».
   - **Temperatura en punto:** usa el punto «T1», «T2»…

## 2. Parámetros del tipo `THERMOGRAPHY`

| Código | Magnitud | Contexto |
|---|---|---|
| `EMISSIVITY` | Adimensional | Por imagen o punto |
| `REFLECTED_TEMPERATURE` | Temperatura (°C) | Por imagen o punto |
| `DISTANCE` | Longitud (m) | Por imagen o punto |
| `TMAX`, `TMIN`, `TAVG` | Temperatura (°C) | Por imagen o región |
| `POINT_TEMPERATURE` | Temperatura (°C) | Por punto (T1, T2…) |

Ninguno tiene límites. La severidad de un hallazgo es una evaluación del ingeniero (Hito 3D), con el criterio aprobado (ISO 18434-1, ASTM E1934).

## 3. HIKMICRO M30 (cámara declarada por el usuario)

El 2026-11-08 el usuario entregó una imagen real de una HIKMICRO M30. Se analizó **solo en local**, sin incorporarla al repositorio ni a la base del usuario:

| Hallazgo | Detalle |
|---|---|
| Estructura | JPEG visible de 640 × 480, segundo JPEG concatenado y bloques propietarios tras el último fin de imagen, con la marca final «RADIOMETRICIMAGE» |
| Bloques | `HDRI` (matriz de 384 × 288 de 16 bits), `HIDR`, `HIPT`, `HMID`, `HMIE`, `HMRF`, `HMPG`, `HEPE`, `HMIP` y tablas de calibración (`tvfParam.dat`, AGC, DDE, DNR) |
| Modelo y serie | `HMID`: «HM-TP23-10VF/W-M30» y el identificador «20230602AAWRL06187813» |
| EXIF | Solo fechas (2026-09-20 05:42:55) y miniatura; sin fabricante ni modelo |
| Emisividad | `HIPT`, f32 en +40 = 0,97. Coincide con «ε:0.97» en pantalla |
| Escala de colores | `HIPT`, f32 en +132 y +128 = 30 y 150 °C. Coincide con la escala en pantalla; **no es una medición** |
| Otros valores de `HIPT` | 35, 50, 25, 2, 550 y 100: significado desconocido. **No se proponen** |
| Temperaturas | Los valores en bruto de `HDRI` (2525 a 2810) **no son temperaturas directas**: ninguna conversión simple reproduce Máx 81,3 / Mín 48,8 / Centro 66,1 °C de la pantalla. La conversión depende de la calibración del fabricante. **No se decodifica** |
| Puntos | Un punto en (0,5; 0,5) cae sobre la cruz «Cen» de la cámara: la capa está alineada |
| Integridad | El SHA-256 del original no cambia tras la lectura |

Para obtener temperaturas por píxel se necesita HIKMICRO Analyzer o un SDK oficial, y contrastar el resultado con la cámara (`docs/THERMOGRAPHY_RJPEG.md` §6). Mientras tanto, el estado es «radiométrica detectada, no decodificada».

### 3.1. HIKMICRO Analyzer disponible (2026-11-09)

El usuario confirmó que GECELCA dispone de **HIKMICRO Analyzer**. No se dispone del SDK. Esto no cambia el código actual, pero define la vía para tener temperaturas trazables. **Nada de lo siguiente está implementado; requiere plan y autorización.**

1. **Importar lo que exporta Analyzer.** El analista abre la imagen en Analyzer y exporta el informe o la matriz de temperaturas. Ese archivo se carga como evidencia de la prueba y los valores (máxima, mínima, promedio, puntos y regiones) entran como «extraídos de archivo», con cita del documento.
2. **La imagen no cambia de estado.** Sigue como «radiométrica detectada, no decodificada»: la aplicación no decodifica, registra lo que calculó el software oficial.
3. **Validación posible de un decodificador propio.** Con una matriz exportada por Analyzer y su imagen original se puede comprobar si una conversión de los valores en bruto de `HDRI` reproduce las temperaturas. Solo si coincide en varias imágenes, dentro de una tolerancia aprobada, se podría marcar `radiometric_decoded` (ADR-019).

Falta por conocer: qué formatos exporta la versión instalada de Analyzer (CSV de matriz, informe PDF o Word) y una exportación de ejemplo.

Las posiciones de `HIPT` se corroboraron con **una sola muestra** (firmware V5.5.87). Por eso el borrador las marca como «posición corroborada en una muestra» y pide confirmarlas.

## 4. Otros fabricantes

- **FLIR:** se detecta el segmento APP1 «FLIR» y la imagen se marca como radiométrica no decodificada. Decodificarla requiere FLIR Science File SDK.
- **Cualquier cámara con EXIF o XMP:** se proponen fabricante, modelo, serie, fecha y, si existe en XMP, la emisividad.
- **JPEG sin datos térmicos:** se trata solo como imagen. Los colores no son temperaturas.
