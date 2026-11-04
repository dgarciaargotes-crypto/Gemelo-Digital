# Diseño integral del proyecto

## 1. Identificación
**Título:** Diseño de un gemelo digital inteligente para la gestión de condición de los motores de media tensión de la Central Termoguajira.

**Contexto:** práctica profesional en Servicios Técnicos Eléctricos de la central Termoguajira (GECELCA), unidades 1 y 2. Hay más de 30 motores en total. Las pruebas predictivas y los informes relacionados se almacenan en formatos heterogéneos y en documentos dispersos.

## 2. Propuesta de valor
Crear una aplicación web que permita encontrar en pocos pasos la ficha completa de un motor, consultar su información de placa y documentos, cargar o revisar resultados de pruebas, ver su evolución y encontrar las evidencias que justifican una evaluación de condición. El sistema debe reducir búsquedas manuales y hacer más consistente el historial, sin reemplazar el criterio del ingeniero ni presentar una inferencia de IA como dictamen definitivo.

## 3. Concepto del gemelo digital
Cada motor físico tendrá un registro digital individual y persistente. Este registro combinará:
- identidad del activo y ubicación;
- datos de placa y características del fabricante;
- documentos y sus versiones;
- pruebas realizadas y resultados validados;
- imágenes/gráficas y metadatos de adquisición;
- fallas, órdenes de trabajo/intervenciones y cambios de estado;
- tendencias e indicadores calculados;
- evaluaciones, reglas, evidencias y recomendaciones revisadas.

El primer alcance es un gemelo basado en historial, no un gemelo conectado a sensores en tiempo real. La conexión a redes OT/SCADA no forma parte del proyecto.

## 3.1 Inventario preliminar recibido

Se recibió un listado de **23 motores para Unidad 1**. Está transcrito en `docs/UNIT1_MOTOR_INVENTORY.md` y como semilla importable en `data/seeds/unidad_1_motores.csv`. No es un inventario maestro validado: faltan tags, placa, tensión nominal, fabricante, serial, ubicación detallada y confirmación de estado para cada equipo. El listado de Unidad 2 sigue pendiente. El total entre ambas unidades se informa como superior a 30.

## 4. Navegación propuesta
1. **Inicio:** nombre del sistema, resumen de unidades, estado del inventario, documentos pendientes de revisar y hallazgos por atender.
2. **Unidad 1 / Unidad 2:** lista de motores, buscador, filtros y acción “Agregar motor” o “Importar varios”.
3. **Ficha de motor:** tarjeta con identificación, ubicación y estado de verificación; botones/tabs DATA_MOTOR, PRUEBA_MOTOR, Tendencias, Historial y Análisis.
4. **DATA_MOTOR:** placa estructurada, fabricante/modelo/serie, especificaciones, manuales, datasheets, planos y documentos extra.
5. **PRUEBA_MOTOR:** lista cronológica de pruebas, carga de informe, resultados estructurados, anexos e imágenes.
6. **Revisión de extracción:** original en un panel y campos propuestos en el otro; corregir, aprobar o rechazar.
7. **Tendencias:** selección de parámetro, comparación de fechas, unidad, referencia, observaciones, estado de validación y advertencia de comparabilidad.
8. **Historial:** pruebas, hallazgos, fallas, reparaciones, cambios de motor y documentación.
9. **Análisis:** resumen, datos que lo sustentan, criterio/norma y edición, explicación, incertidumbre y acción propuesta a revisar.

La UX debe tener una dinámica familiar a OneDrive/SharePoint —búsqueda visible, navegación por unidad, lista de archivos, fecha, tipo, vista previa y botón de carga— sin copiar literalmente la interfaz de Microsoft.

## 5. DATA_MOTOR: campos base y extensibilidad

### Identidad
- ID interno estable (generado por sistema).
- Unidad, ubicación, área/proceso y estado de activo.
- Tag/código de planta, nombres alternativos y códigos encontrados en informes.
- Fabricante, modelo, número de serie y año, si se conocen.
- Motor predecesor/sucesor cuando exista un reemplazo.

### Características técnicas
- Potencia, tensión, corriente, frecuencia, velocidad, número de polos cuando esté disponible.
- Tipo de motor, número de fases, conexión, factor de potencia, eficiencia y clase de aislamiento si aplica.
- Grado IP, tipo de carcasa, régimen de servicio, método de refrigeración.
- Rodamientos, tipo de acoplamiento/carga accionada, lubricación, montaje y otras variables de contexto que se confirmen.
- Campos adicionales definidos a partir de datasheets/procedimientos reales.

Cada dato debe llevar opcionalmente fuente, fecha de verificación y estado (confirmado, pendiente, estimado/importado). No se deben inventar los valores ausentes.

## 6. PRUEBA_MOTOR: pruebas y resultados

Cada ejecución de una prueba se asocia a un solo motor confirmado y puede incluir uno o varios parámetros. Cada medición registra valor original, unidad, fase o punto, fecha, condiciones, instrumento, método, evidencia y estado de revisión.

### Pruebas eléctricas online
Catálogo configurable según procedimientos reales: variables eléctricas operativas, excentricidad/entrehierro cuando se mida mediante un método disponible, análisis de firma de corriente y descargas parciales online cuando el motor/sistema cumpla el alcance del método. No se asumirá que todas estas pruebas se ejecutan rutinariamente.

### Pruebas eléctricas offline
Resistencia de aislamiento, PI/DAR cuando aplique, resistencia de devanados, impedancia, inductancia, capacitancia, tan delta/factor de disipación, descargas parciales offline, prueba entre espiras u otros ensayos que el personal técnico confirme.

### Termografía
Conservar original JPEG/R-JPEG, fecha, cámara, condiciones de carga, emisividad, temperatura aparente reflejada, distancia, enfoque y otros datos cuando existan. Si la imagen es radiométrica y el formato se puede decodificar, registrar la matriz térmica o estadísticas identificadas; si no, conservar la imagen y los valores que reporte el informe, identificándolos como procedentes del informe y no de cálculo automático.

### Vibraciones
Conservar informe original, datos tabulares, imagen/curva/espectro, puntos de medición y dirección, unidades, tipo de sensor, frecuencia de muestreo y velocidad/carga de máquina cuando estén disponibles.

### Parámetros adicionales útiles
Horas de operación, arranques, carga, temperatura ambiente/de bobinado cuando se mida, lubricación, alineación, historial de rodamientos, tipo de acoplamiento, fallas y reparaciones. Su incorporación depende de disponibilidad y confiabilidad.

## 7. Pipeline de documentos y IA

1. **Ingreso:** validación de extensión, MIME, contenido, tamaño, duplicados y hash; el original pasa a almacenamiento privado.
2. **Detección:** reconocer tipo/estructura de archivo, idioma, texto embebido, posible escaneo y si el JPEG parece radiométrico.
3. **Extracción determinista:**
   - PDF: texto/tablas con ubicación por página, usando PyMuPDF u otro parser validado;
   - XLSX: hojas, celdas, tablas, fórmulas/valores disponibles con openpyxl;
   - DOCX: párrafos y tablas con python-docx;
   - imágenes: metadatos EXIF/XMP y segmentos de fabricante mediante ExifTool; extracción térmica por SDK cuando sea compatible;
   - OCR: solo para escaneos o texto incrustado en imagen que el parser normal no pueda recuperar.
4. **Interpretación de IA:** clasificar el informe y proponer campos estructurados bajo un esquema fijo. No usar IA generativa para leer mecánicamente un Excel sencillo si openpyxl basta.
5. **Validación:** tipos, unidad, rango plausible solo si hay reglas aprobadas, fase, fecha, consistencia de campos y motor candidato.
6. **Revisión humana:** mostrar original y propuesta lado a lado; el revisor puede editar, aprobar o rechazar.
7. **Persistencia:** solo la medición aprobada se considera válida para tendencia oficial; se conserva la asociación al original y el registro de aprobación.
8. **Análisis RAG:** recuperar mediciones validadas, fragmentos relevantes de informes y documentación técnica disponible/licenciada; generar respuesta con citas verificables a páginas/filas/valores y referencias normativas aprobadas.

## 8. Integración por proveedores intercambiables

Separar tres proveedores:

- `AIProvider`: API de prototipo hoy; adaptador empresarial en el futuro. La clave solo vive en backend/configuración segura.
- `StorageProvider`: carpeta privada local para demo; futuro conector Microsoft Graph/SharePoint u otro almacenamiento empresarial autorizado.
- `IdentityProvider`: autenticación simple de demo; futuro proveedor corporativo como Entra ID si TI lo aprueba.

Esta separación permite cambiar proveedor sin reescribir reglas, datos de prueba o pantallas. No garantiza que la migración sea automática: los permisos, formatos, autenticación, retención, costos y pruebas deben ajustarse en el entorno objetivo.

## 9. Estadísticas y analítica
- Línea de tiempo de cada parámetro.
- Comparación contra una referencia aprobada y diferencia absoluta/relativa cuando proceda.
- Pendiente/tasa de cambio con número de puntos y periodo visibles.
- Detección descriptiva de anomalías; no es equivalente a pronóstico de falla.
- Mapa de condición por unidad basado solo en reglas técnicas aprobadas.
- Estado de vigencia de pruebas e indicadores de datos faltantes.
- Pareto de tipos de hallazgos/fallas si la clasificación histórica tiene consistencia suficiente.
- MTBF/MTTR únicamente si se dispone de definiciones, datos de fallas, duraciones y exposición suficientemente confiables.
- Temperaturas máxima/mínima/promedio y deltas solo si la información radiométrica original se puede interpretar o el dato viene explícitamente documentado en el informe.

## 10. IA y límites de responsabilidad
La IA podrá ayudar a extraer, resumir, localizar evidencia y explicar tendencias. No debe:
- inventar límites o normas;
- afirmar que un parámetro está fuera de criterio sin especificar fuente y ámbito;
- ocultar falta de datos o comparabilidad;
- usar un resultado no aprobado como evidencia oficial;
- generar órdenes corporativas automáticamente;
- ordenar paro/arranque/intervención o interactuar con equipos de planta.

## 11. Despliegue y seguridad
La demo correrá en entorno local de desarrollo, con datos sintéticos/anonimizados o con muestras cuyo uso esté autorizado. Un despliegue posterior requiere análisis y aprobación de TI/ciberseguridad, identidad corporativa, almacenamiento privado, copias de seguridad, registro de auditoría, permisos por rol, TLS, estrategia de restauración y revisión del proveedor de IA.

## 12. Límites académicos
El producto de grado es el prototipo y su evaluación. La operación permanente en GECELCA, integración con Microsoft 365 o CMMS, procesamiento del archivo histórico completo, modelos ML de falla y decodificación universal de imágenes no son compromisos del MVP.


## 13. Dirección visual y preferencias

La aplicación adoptará GECELCA Brand Spec 1.0. La dirección visual es corporativa y energética: azul principal y verde predominantes, menú lateral azul oscuro con degradado institucional, tarjetas, cabeceras de tabla, componentes tipo píldora y grafismos oficiales de olas/arcos. Mantendrá la facilidad de navegación documental de OneDrive/SharePoint.

La paleta se define en `docs/UI_DESIGN_SYSTEM.md`: `#0050B6`, `#00A54E`, `#002F6D`, `#91D9EA`, `#7F7F7F`, `#D9D9D9`, `#000000` y `#FFFFFF`, además del rojo semántico `#C00000` exclusivamente para pérdidas, Tmax y valores críticos. Se aplicarán tokens semánticos y contraste WCAG AA en ambos temas.

Urbanist será la única fuente de interfaz; Arial se reserva para gráficas. El tema será automático según el sistema, con opciones Claro y Oscuro. Los logos y grafismos deberán ser recursos originales autorizados aportados por el usuario/empresa; no se deforman, rotan, recolorean ni recrean. Los originales documentales y PDF no se alteran al cambiar tema.
