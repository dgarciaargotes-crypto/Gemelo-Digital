# Manejo de termografías JPEG y JPEG radiométrico (R-JPEG)

## 1. Distinción esencial

- **JPEG convencional:** contiene una imagen visible/termográfica coloreada y puede contener metadatos EXIF/XMP, pero no necesariamente almacena la temperatura real de cada píxel.
- **JPEG radiométrico (R-JPEG/RJPEG):** ciertos fabricantes integran datos térmicos y metadatos propietarios en segmentos del archivo. Por ejemplo, FLIR documenta que sus R-JPEG pueden contener temperatura por píxel. Esta característica no es universal a todos los fabricantes, modelos ni configuraciones.

Por lo tanto, un archivo con extensión `.jpg` no basta para afirmar que es radiométrico. Deben analizarse contenido, fabricante/modelo, metadatos y compatibilidad del decodificador.

## 2. Requisitos funcionales
1. Guardar el archivo original byte por byte en almacenamiento privado.
2. Calcular SHA-256 para verificar integridad y facilitar detección de duplicados.
3. Guardar nombre original, tipo MIME, extensión, tamaño, usuario/fecha de carga y motor asociado.
4. Crear thumbnails/previews como archivos derivados separados, nunca reemplazar el original.
5. Extraer EXIF/XMP y metadatos específicos del fabricante cuando existan.
6. Mostrar estado de análisis: `imagen_comun`, `radiometrica_detectada_no_decodificada`, `radiometrica_decodificada` o `formato_desconocido`.
7. Registrar el fabricante, modelo y herramienta/SDK/versión utilizados para decodificar.
8. Si hay matriz térmica válida, registrar vínculo a la matriz o a un derivado de análisis y documentar unidad, calibración disponible y parámetros de medición.
9. No extraer valores radiométricos de una captura/exportación visual si no hay dato térmico válido.
10. No recalcular o modificar una imagen original al hacer rotación, escala, anotaciones o cambio de paleta; aplicar esas acciones sobre la vista o copia derivada.

## 3. Tecnologías candidatas
- **ExifTool:** lectura de EXIF/XMP y segmentos de fabricantes conocidos; úsese como lector de metadatos, no como garantía de decodificar todas las matrices térmicas.
- **SDK del fabricante:** para matrices por píxel y formatos propietarios. Si la cámara resulta ser FLIR y el archivo está soportado, evaluar FLIR Science File SDK (Python/C++/.NET) o Atlas SDK según el tipo de archivo y la necesidad.
- **Adaptador por formato:** `ThermalImageDecoder` con capacidades declaradas por fabricante/modelo/formato. El sistema debe poder almacenar/mostrar la imagen aunque no pueda decodificarla.
- **Validación:** contrastar resultados extraídos con el software oficial de la cámara o con un informe de referencia. No asumir que el color de la paleta es una escala lineal de temperatura.

## 4. Datos que conviene almacenar

### Metadatos del archivo
- fabricante/modelo/serial de cámara, fecha y hora;
- dimensiones, formato, hash, software de origen;
- parámetros EXIF/XMP y tags del fabricante disponibles.

### Parámetros de medición, si están disponibles
- emisividad;
- temperatura aparente reflejada;
- temperatura ambiente;
- distancia al objetivo;
- humedad/transmisión atmosférica si la cámara/software lo proporciona;
- rango térmico, enfoque y lente;
- carga/condición de operación del motor;
- máximo, mínimo, promedio y regiones de interés, junto con unidad y método de cálculo.

No todos los formatos contienen todos estos campos. Cada valor debe incluir origen y calidad: `extraido_metadato`, `extraido_radiometria`, `transcrito_informe` o `ingresado_usuario`.

## 5. Flujo para el prototipo
1. Cargar archivo y conservar original.
2. Validar tipo/tamaño y generar hash.
3. Ejecutar extracción de metadatos sin alterar el archivo.
4. Identificar si existe formato radiométrico compatible.
5. Si el parser soporta el formato, extraer mediciones y mostrar al usuario el método/fuente.
6. Si no es compatible, presentar la imagen y cualquier metadata disponible; marcar que no hay análisis por píxel.
7. Permitir añadir observaciones revisadas por el ingeniero y enlazar el informe de termografía.
8. Antes de usar temperaturas en tendencias, revisar unidad, metadatos ambientales y comparabilidad.

## 6. Criterios de aceptación
- El hash del original permanece igual después de generar vista previa/rotación/anotación.
- Un JPEG común no provoca creación de valores térmicos ficticios.
- Un R-JPEG incompatible se muestra sin perder el original y con una indicación explícita de no decodificado.
- Para una imagen compatible, los parámetros se contrastan contra software/fuente del fabricante y se conserva la procedencia.
- Las tendencias de temperatura no mezclan imágenes sin datos comparables ni confunden la temperatura de paleta con temperatura medida.

## 6 bis. Implementación (2026-11-08)

Lector propio y adaptadores HIKMICRO y FLIR no decodificantes: `docs/modules/THERMOGRAPHY_TESTS.md` y ADR-019. La HIKMICRO M30 de planta produce JPEG radiométricos propietarios; sus temperaturas requieren HIKMICRO Analyzer o un SDK oficial.

## 7. Referencias
- FLIR, “Radiometric JPEG images”: https://flir.custhelp.com/app/answers/detail/a_id/1729
- FLIR Science File SDK: https://flir.custhelp.com/app/answers/detail/a_id/6622/related/1
- ExifTool, JPEG metadata support: https://exiftool.org/index.html
- ISO 18434-1:2008: https://www.iso.org/standard/41648.html
- ASTM E1934: https://store.astm.org/e1934-99ar24.html
