# ADR-019 — Lector de imágenes termográficas propio, borrador revisable y adaptador HIKMICRO no decodificante

- **Estado:** Aceptada por el usuario («Autorizo todo», 2026-11-08)
- **Fecha:** 2026-11-08
- **Relacionada con:** Fase 3, Hito 3C; FR-10; CA-08, CA-10

## Contexto

La planta usa una HIKMICRO M30. El usuario entregó una imagen real. Su análisis mostró que es un JPEG radiométrico propietario: hay una matriz de 384 × 288, pero la conversión a temperatura depende de tablas de calibración del fabricante que no están documentadas. ExifTool no está instalado y exigiría un binario externo. Las normas del proyecto prohíben inventar temperaturas y presentar como radiométrica una imagen no decodificada.

## Decisión

1. **Lector propio, solo de lectura, sin dependencias** (`backend/app/thermal/reader.py`):
   - Recorre los segmentos JPEG y lee EXIF (fabricante, modelo, serie y fechas) y XMP, y detecta IPTC y datos tras el fin de imagen.
   - Nunca modifica, recomprime ni reescribe el original. Antes de leer, verifica el SHA-256.
2. **Adaptadores por fabricante:**
   - **HIKMICRO:** detecta los bloques y la marca «RADIOMETRICIMAGE». Extrae modelo, serie, firmware y tamaño de la matriz.
   - **Campos de `HIPT` propuestos:** solo los **corroborados** con la pantalla de la cámara, que son la emisividad y la escala de colores.
   - **FLIR:** detecta el segmento APP1 «FLIR».
   - **Estado:** ninguno decodifica temperaturas, así que la imagen queda como `radiometric_detected_not_decoded`.
3. **Borrador revisable** (`thermal_image_analyses`, `thermal_extraction_items`):
   - Cada valor propuesto declara su origen y su nivel de confianza.
   - Aceptarlo crea una medición con origen `extracted_metadata`, que cita la versión del archivo, o actualiza los datos de la cámara en la prueba.
   - Rechazarlo exige motivo.
   - Solo se revisa en borrador.
4. **Puntos T1…Tn** (`thermal_image_points`): coordenadas relativas (0 a 1) de una capa SVG. El archivo no cambia.
5. **Temperaturas de la pantalla o del informe:** se registran **transcritas**, con su procedencia. El sistema no hace OCR de la superposición.
6. **Espectros desde CSV:** el parser crea series con origen `extracted_parser`, que citan el documento y las columnas.
7. **Uso de la imagen real:** solo se usó para validar el lector en local. No entra al repositorio, a las pruebas ni a la base del usuario. Las pruebas automáticas usan archivos sintéticos con la misma estructura y modelos marcados como DEMO.
8. **Decodificación futura:** un adaptador decodificante solo podrá marcar `radiometric_decoded` si se valida contra HIKMICRO Analyzer o un SDK oficial (`THERMOGRAPHY_RJPEG.md` §6).

## Consecuencias

- La M30 se identifica y documenta sin afirmar temperaturas que no se pueden respaldar.
- Las posiciones de `HIPT` provienen de una sola muestra. El borrador lo advierte, y otra versión de firmware podría moverlas.
- Para tener temperaturas por píxel hace falta el SDK o el software oficial de HIKMICRO.
