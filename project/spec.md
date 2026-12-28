# Especificación del producto (SPEC)

- **Proyecto:** Diseño de un gemelo digital inteligente para la gestión de condición de los motores de media tensión de la Central Termoguajira.
- **Versión:** 0.12 — Precisa FR-14 (borrador editable, condición calculada por reglas, parámetros del contrato, paleta GECELCA y guía visual) y amplía la Unidad 2 a 19 motores. La v0.11 añadió FR-14 y el inventario de la Unidad 2, sobre la navegación por unidad y motor (2B y 2D) y PRUEBA_MOTOR (3A a 3C). Identidad visual GECELCA Brand Spec 1.0.
- **Estado:** especificación base propuesta; requiere aprobación del tutor y validación técnica/corporativa cuando corresponda.
- **Entregable de grado:** prototipo web funcional con intención de uso futuro en GECELCA.
- **Plazo:** menos de dos meses; fecha exacta pendiente.
- **Activos:** inventario inicial de 42 motores, 23 en la Unidad 1 y 19 en la Unidad 2 (listados semilla del usuario, sin verificar contra planta). El sistema no tendrá un límite fijo.

## 1. Problema y oportunidad
La información de los motores está dispersa en PDF, Word, Excel, imágenes y posiblemente archivos JPEG radiométricos de cámaras termográficas. La falta de una identidad de activo uniforme y una base histórica estructurada dificulta consultar la ficha técnica, comparar pruebas en el tiempo, encontrar intervenciones y sustentar decisiones de mantenimiento.

El proyecto transformará esta información en un registro digital individual por motor, con documentos originales, resultados de pruebas aprobados, tendencias y una capa de análisis explicable. El gemelo digital inicial será basado en datos históricos y actualización manual; no presupone telemetría en tiempo real.

## 2. Objetivo general
Diseñar e implementar un prototipo web, extensible y sencillo de usar, que consolide los activos, documentos, pruebas predictivas y preventivas e intervenciones de los motores de media tensión de las unidades 1 y 2 de Termoguajira, y que demuestre tendencias y análisis asistido por IA con fuentes trazables, revisión humana y criterios técnicos verificables.

## 3. Objetivos específicos
1. Construir un inventario inicial de motores sin límite artificial de cantidad, asignando ID interno estable y conciliando alias/códigos de los informes.
2. Desarrollar DATA_MOTOR con datos de placa, ficha, manuales, planos, datasheets y campos extensibles.
3. Desarrollar PRUEBA_MOTOR para ejecuciones de pruebas, mediciones, adjuntos, parámetros variables y procedencia.
4. Preservar y visualizar documentos originales, usando PDF.js para PDF y tratamiento especial para JPEG/R-JPEG termográficos.
5. Mostrar historial cronológico de pruebas, fallas e intervenciones.
6. Calcular tendencias descriptivas y estadísticos útiles solo a partir de mediciones comparables y aprobadas.
7. Implementar un flujo piloto de extracción asistida por IA, con validación de estructura, unidades, procedencia y revisión humana.
8. Generar análisis que separe observaciones, cálculos, criterios aplicados, inferencias, incertidumbres y evidencia.
9. Validar el prototipo con pruebas funcionales, cálculos contrastados y una evaluación de usabilidad/documentación.

## 4. Usuarios y permisos
- **Lector técnico:** consulta motores, documentos, pruebas, tendencias e historial.
- **Editor técnico:** crea/actualiza motores, carga documentos y registra pruebas.
- **Revisor técnico:** corrige/aprueba/rechaza extracciones, mediciones y análisis.
- **Administrador:** gestiona roles, usuarios, catálogos y configuración autorizada.

En modo local de demostración se permite autenticación de desarrollo claramente identificada. En futuro piloto, la identidad debe integrarse con el mecanismo aprobado por GECELCA (por ejemplo, Microsoft Entra ID) y protegerse por servidor. La integración corporativa no se presume habilitada.

## 5. Alcance por prioridad

### P0 — Obligatorio para el prototipo

**FR-01. Unidades e inventario**
- Mostrar Unidad 1 y Unidad 2.
- Buscar/filtrar por ID interno, alias, código de planta, nombre, fabricante, ubicación y estado.
- Alta/edición individual y carga por plantilla CSV/XLSX con previsualización de errores, duplicados y filas válidas.
- Aceptar más de 30 motores sin modificar el esquema ni el código.
- Registrar retiro, cambio de ubicación, repotenciación cuando aplique y relación de reemplazo, sin transferir historial al nuevo activo.

**FR-02. DATA_MOTOR**
- Datos base: ID interno estable, unidad, nombre, tag/código de planta (si existe), ubicación, fabricante, modelo, serie, tensión, potencia, corriente nominal, velocidad, frecuencia, factor de potencia, eficiencia, aislamiento, carcasa/IP, tipo de servicio y fecha de instalación, cuando estén disponibles.
- No inventar campos desconocidos; admitir valores nulos y estados de verificación.
- Atributos adicionales configurables para futura ampliación, sin crear una tabla nueva por cada campo.
- Adjuntar placa, datasheet, manual, planos, esquemas, informes, fotografías y otros archivos permitidos.

**FR-03. Archivos y visor**
- Conservar nombre original, MIME, tamaño, hash SHA-256, fecha/usuario de carga, motor vinculado, categoría, versión y origen.
- Guardar originales de forma privada y separada de previews/OCR/derivados.
- Visualizar PDF con PDF.js: páginas, zoom, búsqueda de texto cuando esté disponible, rotación y navegación; el visor no debe degradar el archivo original.
- Para DOCX/XLSX y formatos que no se visualicen de forma segura, permitir vista de metadatos y descarga controlada o preview derivado claramente identificado.
- Admitir JPEG comunes y R-JPEG; no asumir que todo JPEG contiene datos radiométricos.

**FR-04. PRUEBA_MOTOR**
- Registrar fecha/hora, motor, categoría (online/offline/termografía/vibración/otra), procedimiento, instrumento, número de serie/calibración cuando aplique, condiciones operativas, temperatura, carga, responsable, observaciones y documentos adjuntos.
- Una ejecución puede contener varios parámetros/resultados y anexos, incluyendo imágenes y gráficas.
- Mantener valor, unidad y etiqueta de origen originales. Guardar valor/unidad normalizados solo si la conversión está definida y aprobada.
- Permitir parámetros nuevos por catálogo/configuración; no codificar un formulario independiente y rígido para cada prueba.
- Estados: borrador, pendiente de revisión, aprobado y rechazado.

**FR-05. Historia y órdenes/intervenciones**
- Mostrar línea de tiempo con pruebas, fallas conocidas, hallazgos, mantenimiento, cambios de motor y documentos.
- Distinguir una intervención histórica importada de una propuesta generada por el prototipo.
- Registrar fechas, síntoma, trabajo realizado, resultado y fuente, según disponibilidad.

**FR-06. Tendencias y estadística descriptiva**
- Graficar parámetros a lo largo del tiempo; mostrar unidades, fechas, datos aprobados/no aprobados y referencias de origen.
- Comparar solo resultados compatibles: mismo parámetro, unidad, procedimiento relevante, fase/punto de medición y condiciones que permitan comparación.
- Calcular, según proceda, cambio absoluto/porcentual, pendiente/velocidad de cambio y estadísticas descriptivas.
- Mostrar advertencia explícita cuando haya poca información, condiciones diferentes o parámetros no comparables.
- Indicadores de mantenimiento: última prueba, próxima prueba si el intervalo está autorizado/configurado, hallazgos abiertos y completitud de datos.
- MTBF/MTTR solo cuando registros de fallo, inicio/fin y tiempo de indisponibilidad sean suficientemente consistentes.

**FR-07. Catálogo de normas y reglas técnicas**
- Gestionar norma, edición/año, tema, prueba relacionada, alcance, estado de aplicabilidad, fuente/licencia, cláusula/tabla, unidad, regla/umbral, aprobador y vigencia.
- Nunca generar un umbral automático solo a partir del nombre de una norma.
- La configuración de una regla de condición requiere verificación del alcance del motor, método, instrumento, clase de máquina, condiciones de prueba y aprobación técnica.
- Para las pruebas eléctricas, las reglas aprobadas calculan la condición por ensayo y la condición global del motor (decisión del usuario del 2026-11-09, ADR-022). Una regla admite umbrales para cada nivel: normal, observación, precaución y severo.
- Conservar la norma/versión usada para que una evaluación histórica no cambie silenciosamente al actualizarse la norma.

**FR-12. Navegación por unidad y motor** (definido por el usuario el 2026-11-09)
1. **Pantalla de inicio: selección de unidad.** Al iniciar, la aplicación presenta la elección entre **Unidad 1** y **Unidad 2** de la Central Termoguajira, con los rótulos **«U1»** y **«U2»** en tamaño grande. Elegir una abre su inventario de motores eléctricos de media tensión.
2. **Inventario de la unidad:** cuadrícula de **tres columnas** y un número dinámico de filas, según la cantidad de motores registrados. Cada recuadro contiene **únicamente** el nombre o código del motor, en una interfaz sencilla, ordenada y fácil de navegar.
3. **Menú del motor:** al seleccionar un motor se muestran arriba las tres pruebas (**eléctricas**, **vibraciones** y **termográficas**) y, debajo y centrada, **Consultar documentación** (decisión del usuario del 2026-12-27, que quitó la página intermedia «Consultar pruebas realizadas»).
4. **Documentación técnica:**
   - visualización de documentos originales PDF y de imágenes, con zoom;
   - consulta de los **datos de placa**;
   - información técnica de los documentos organizada en **tablas**, con la opción de **alternar** entre el documento original y la tabla;
   - datos como fabricante, modelo, potencia, tensión, corriente, velocidad, factor de potencia, frecuencia y demás características, cuando estén disponibles.

   Cada dato conserva su fuente. La extracción automática pertenece a FR-08 y solo produce borradores.
5. **Pruebas realizadas:** menú con tres categorías, **Pruebas eléctricas**, **Pruebas de vibraciones** y **Pruebas termográficas**. Cada una permite consultar los registros históricos con sus informes, mediciones, imágenes y resultados, para seguir la condición del motor en el tiempo.

**FR-13. Repositorio documental con arrastrar y soltar** (definido por el usuario el 2026-11-09)
- Carga de archivos **arrastrándolos y soltándolos** desde el escritorio o el explorador del sistema operativo, o seleccionándolos desde él.
- Los archivos se adjuntan, se almacenan y quedan disponibles, organizados por **unidad y motor**. **Desde el 2026-11-16 la documentación del motor funciona como una carpeta de Windows:** no se digita nada; se arrastran archivos o carpetas, se abren con doble clic en un visor con pestañas (PDF, imágenes, Word, Excel, CSV), se renombran y se envían a una Papelera restaurable. La categoría documental se asigna sola.
- La experiencia es similar a OneDrive o SharePoint: carga directa y múltiple, visualización en la aplicación, consulta posterior y gestión de PDF, imágenes y otros formatos técnicos compatibles.
- Los documentos se integran con los módulos de documentación técnica y de pruebas realizadas.
- Cada motor tiene su propia biblioteca. La aplicación funciona como repositorio centralizado y trazable.
- Se mantienen las reglas de FR-03: originales inmutables, SHA-256 y validación por contenido. **Límite: 1 GB por archivo** (decisión del usuario del 2026-11-16; antes 200 MB).

**FR-14. Informes consolidados de pruebas eléctricas: importación y distribución por motor** (definido el 2026-11-09; dirección cambiada e **implementado el 2026-11-16**)

Especificación completa en `docs/modules/ELECTRICAL_REPORT_IMPORT.md` y ADR-023. **Cambio del 2026-11-16:** el botón «Subir informe de pruebas eléctricas» de la página de la unidad sube el PDF consolidado; un **extractor determinista (PyMuPDF), sin IA**, lo divide por motor, lo asigna con coincidencia única al inventario y extrae ensayos, tablas e históricos. Los resultados son visibles en el motor al subir, con informe y páginas de origen, sin borrador ni aprobación previa. Las gráficas se dibujan desde los datos (Ampliar, rango, estadísticas, tabla). Un **candado** permite corregir cualquier dato; cada cambio se audita y «Restaurar datos del informe» vuelve al original. **No se permite capturar a mano pruebas eléctricas ni documentación del motor:** los datos vienen de los informes. La condición mostrada es la declarada por la contratista; la calculada (ADR-022) sigue bloqueada por D-11. **Rectificación del 2026-11-16 (ADR-024):** extractor corregido (`plantilla-gew/2`), contradicciones internas del PDF señaladas con sus dos valores y páginas, nombre de informe automático y editable («Informe año AAAA»), eliminación de informes cargados por error y resultados elegidos por **fecha de prueba** (cada motor muestra su prueba más reciente, aunque un informe anterior se suba después). Alcance actual: solo pruebas eléctricas. La IA queda como adaptador opcional futuro. Los puntos 2, 7 y 9 siguientes son la especificación original; desde el 2026-11-16 los reemplazan el extractor determinista, la visibilidad inmediata con auditoría y el candado.

1. **Carga por unidad.** Los informes llegan consolidados por unidad, con resultados de varios motores. El usuario selecciona la unidad, arrastra y suelta el PDF o lo adjunta desde el explorador, registra la fecha de las pruebas y los datos generales que no se identifiquen automáticamente, y ve el documento en la aplicación. El original se conserva íntegro.
2. **Procesamiento con la API de Claude.** El sistema lee el informe completo, identifica los motores, asocia cada conjunto de resultados con su motor, distingue ONLINE y OFFLINE, extrae parámetros, valores, unidades, observaciones y conclusiones, y genera un registro por motor, relacionado con el informe y con su ubicación en él.
3. **Contrato de salida.** La IA entrega los datos con la estructura de `docs/contracts/informe-pruebas-motor-v1.0.ejemplo-u1.json` (`gecelca.informe-pruebas-motor/1.0`). No crea una organización distinta por informe.
4. **Distribución por motor.** Un informe produce varios registros: los resultados se guardan en el historial de pruebas eléctricas de cada motor de la unidad, sin dividir el documento a mano.
5. **Consulta.** En Pruebas → Pruebas eléctricas hay dos categorías, **ONLINE** y **OFFLINE**, con el historial del motor en tablas que respetan la composición del contrato. Se muestran los datos generales del motor (nombre, tensión, potencia, RPM, frecuencia y corriente cuando sea relevante), los parámetros, valores, unidades, observaciones y conclusiones, y un acceso al PDF original.
6. **Trazabilidad.** Se conserva la relación entre informe, unidad, motor, modo, fecha, información extraída, página o sección de origen y estado de revisión.
7. **Validación.** Lo extraído por IA se valida antes de ser un registro aprobado. Si el motor o la asociación de un resultado no son seguros, se marca para revisión manual. La IA no inventa valores, unidades, especificaciones ni conclusiones.
8. **Historial independiente.** Cada campaña se agrega al historial del motor sin sobrescribir las anteriores.

Precisiones del usuario del 2026-11-09:

9. **Borrador modificable.** La distribución automática termina en una previsualización editable de los datos transcritos. El usuario corrige lo necesario y decide si aprueba o no cada sección; solo lo aprobado llega al historial del motor.
10. **Condición calculada.** La aplicación calcula la condición por ensayo y la condición global del motor de acuerdo con las normas y la documentación de referencia (FR-07, ADR-022). La condición global es el peor nivel entre los ensayos aplicables. Niveles: normal, observación, precaución y severo. Existen **dos criterios que se activan por separado:** el criterio por normativas y el criterio de la contratista.
11. **Parámetros.** Las pruebas eléctricas consideran solo los parámetros del JSON de referencia.
12. **Presentación.** La información se muestra con la composición de la guía `docs/reference/informe_motor_u1.guia-visual.html` y solo con colores de la paleta GECELCA.

Restricciones que se mantienen: una regla de condición no calcula sin fuente, edición, alcance y aprobador (CA-11), y ningún umbral se inventa; no se calculan porcentajes ni índices de salud; la condición que declara el informe se guarda aparte de la calculada; la clave de la API solo vive en el backend; los informes reales no se envían hasta registrar las condiciones del proveedor (§11).

### P1 — Demostración IA acotada, después de completar P0

**FR-08. Procesamiento documental**
- Aceptar una muestra representativa de PDF con texto, PDF escaneado, XLSX, DOCX y JPEG/R-JPEG, en función de lo que se consiga.
- Elegir parser determinista primero: PDF text/layout, hojas/celdas Excel, párrafos/tablas Word y metadatos de imagen. OCR solo cuando sea necesario.
- Usar el proveedor de IA por interfaz de backend, mediante respuestas estructuradas bajo esquema validado.
- Extraer como propuesta motor candidato, fecha, tipo de prueba, parámetro, valor, unidad, fase/punto, condiciones y ubicación en el origen cuando sea posible.
- Mostrar original y borrador de extracción lado a lado; aprobar/corregir/rechazar cada valor o grupo.
- Si la identificación del motor es ambigua, no autoasignar; solicitar selección manual.
- Registrar calidad por campo sobre los ejemplos etiquetados manualmente y reportar tamaño/limitaciones de la muestra.

**FR-09. Análisis de IA con evidencia (RAG)**
- Recuperar fragmentos de informes/manuales/procedimientos autorizados y mediciones validadas relacionados con el motor.
- Responder con evidencia: documento, página/sección o punto de datos y referencia normativa disponible/licenciada.
- Separar dato observado, resultado calculado, criterio aplicado, inferencia y limitación.
- Abstenerse cuando faltan datos, la norma es inaplicable/desconocida o existe contradicción.
- Las recomendaciones son sugerencias para revisión de un ingeniero; no crean órdenes de trabajo aprobadas.

**FR-10. Prueba de termografía radiométrica**
- Guardar la imagen original sin alteración y mostrar una vista previa independiente.
- Extraer metadatos básicos (fabricante/modelo/fecha/emisividad/temperaturas registradas, si existen) con ExifTool o adaptador compatible.
- Recuperar matriz térmica por píxel solo cuando se identifique un formato radiométrico compatible y se use decoder/SDK adecuado.
- Cuando el JPEG sea solo visual o no se pueda decodificar, mostrar la imagen y los metadatos disponibles, marcar el modo como “no radiométrico/no decodificado” y no fabricar estadísticas.

**FR-11. Sistema visual, marca y preferencias**
- Aplicar la identidad visual GECELCA Brand Spec 1.0 según `docs/UI_DESIGN_SYSTEM.md` y `docs/brand/gecelca-brand-spec-v1.0.json`.
- Usar Urbanist como única fuente de interfaz; reservar Arial para ejes, valores y leyendas de gráficas. Mantener fallbacks legibles. No ofrecer selector Aptos.
- Aplicar la paleta completa: `#0050B6`, `#00A54E`, `#002F6D`, `#91D9EA`, `#7F7F7F`, `#D9D9D9`, `#000000` y `#FFFFFF`; utilizar `#C00000` únicamente para pérdidas, Tmax y valores críticos.
- Implementar tema Automático según `prefers-color-scheme`, con opciones explícitas Claro y Oscuro y persistencia de la preferencia seleccionada.
- Usar los fondos neutrales, radios, sombras, botones, pestañas, tablas y layout responsive documentados en el sistema visual.
- En escritorio utilizar menú lateral fijo de 264px con degradado azul oscuro institucional; en móvil/tablet usar barra superior azul e interacción de menú deslizable.
- Usar los PNG corporativos originales y sus variantes para fondos claros/oscuros cuando el usuario los incorpore. No deformar, rotar, recolorear, sombrear ni recrear logotipos.
- Reservar los grafismos oficiales de olas/arcos y la G repetida para portada, bienvenida, vacíos y separadores; no colocarlos sobre datos, tablas, gráficas ni textos largos.
- Mantener contraste WCAG AA, navegación por teclado, foco visible, áreas táctiles mínimas de 44px, texto mínimo 12px y respeto a `prefers-reduced-motion`.
- Mantener navegación familiar a OneDrive/SharePoint: buscador visible, navegación por unidades, listas documentales, metadatos y previsualización.
- El JSON de marca es una guía visual. No importar los módulos funcionales de la aplicación distinta "Medidas de Generación" ni datos de transformadores. La arquitectura React/TypeScript/Vite + FastAPI del producto permanece vigente.

### P2 — Fuera del compromiso principal de grado
- Despliegue corporativo permanente, Entra ID, integración directa SharePoint/OneDrive mediante Microsoft Graph y aprobación de permisos de TI.
- Integración con SAP/CMMS para crear órdenes reales.
- Automatización de alertas por correo/Teams y tareas programadas.
- Procesamiento de todos los archivos históricos de planta.
- Entrenamiento de modelo propio, ML supervisado de fallas y predicción de vida útil remanente.
- Telemetría en tiempo real o conectividad con OT.
- Decodificación radiométrica universal para todas las marcas/modelos de cámara.

## 6. Catálogo inicial de pruebas

La lista definitiva se debe levantar a partir de los procedimientos y equipos reales de Servicios Técnicos Eléctricos. Los candidatos no significan que se realicen todos a cada motor.

**Pruebas eléctricas online:** mediciones eléctricas de operación; análisis de firma de corriente cuando aplique; evaluación de excentricidad/entrehierro si ese método se realiza; descargas parciales online cuando el motor y sistema cumplen el alcance del método; otros parámetros que defina la planta.

**Pruebas eléctricas offline:** resistencia de aislamiento, índice de polarización (PI), DAR si aplica, resistencia de devanados, impedancia, inductancia, tan delta/factor de disipación, capacitancia, descargas parciales offline y prueba de aislamiento entre espiras cuando el diseño/método sea aplicable.

**Termografía:** temperatura máxima/mínima/promedio y región de interés si el archivo es radiométrico decodificable; delta respecto al ambiente y condiciones de carga cuando se hayan medido; hallazgo, ubicación y severidad según criterio aprobado.

**Vibración:** RMS global, velocidad/aceleración/desplazamiento según sensor y método, espectro, frecuencias, puntos de medición, dirección, velocidad de máquina, carga, tendencia y clasificación según criterio aplicable.

**Contexto adicional:** horas de operación, número de arranques, carga, temperatura, lubricación, alineación, tipo de acoplamiento, tipo de rodamiento, velocidad, condiciones ambientales e historial de fallas, cuando estén disponibles.

## 7. Estándares y normas de referencia

Se incorpora `docs/NORMAS_TECNICAS.md` con ediciones verificadas en fuentes oficiales a la fecha de revisión. Son referencias propuestas para modelar el catálogo técnico; **no significan que GECELCA haya adoptado formalmente cada norma ni que cada una aplique a cada motor**. Antes de activar límites deben validarse las ediciones, alcance técnico, licencias y procedimiento interno.

## 8. Arquitectura tecnológica recomendada

- Frontend: React + TypeScript + Vite.
- Visor PDF: PDF.js, integrado mediante una envoltura React compatible o la API oficial directamente.
- Visualización de tendencias: Recharts u otra biblioteca de gráficas mantenida, con datos trazables.
- Backend: Python + FastAPI, con validación Pydantic.
- Persistencia: SQLAlchemy y migraciones Alembic; SQLite en demo local ligera y PostgreSQL para un entorno multiusuario corporativo aprobado.
- Lectura: PyMuPDF (PDF), openpyxl (Excel), python-docx (Word), ExifTool (metadatos de imágenes); OCR como módulo opcional.
- Documentos: adaptador `StorageProvider`; almacenamiento local privado en demo; adaptador Microsoft Graph/SharePoint como futura implementación.
- IA: adaptador `AIProvider` ejecutado solo en backend; proveedor/proyecto concreto se configura por entorno y no se codifica en la lógica del producto.
- Seguridad: roles y autorización en backend, secretos en entorno, auditoría de eventos. La identidad corporativa se integrará solo tras aprobación de TI.
- Pruebas: pytest para backend; Vitest/Testing Library para frontend; pruebas de flujo críticas con Playwright si el tiempo/equipo lo permite.

## 9. Requisitos no funcionales
- Interfaz en español, usable para personal con poca familiaridad con software especializado.
- Navegación clara: unidades, inventario, buscador, ficha, pestañas DATA_MOTOR/PRUEBA_MOTOR/tendencias/historial.
- Importación con previsualización y errores comprensibles; no exigir editar JSON o código al usuario final.
- Archivo original privado, hash y procedencia; descarga controlada desde backend.
- Extensibilidad de parámetros, documentos, normas y proveedores.
- No depender de contenedores o servicios pesados para la demo en un equipo limitado.
- Respaldo/exportación de datos de demo y documentación de restauración.
- Evitar afirmaciones de diagnóstico si no hay evidencia suficiente.

## 10. Criterios de aceptación del MVP
- **CA-01:** se pueden crear/listar/buscar más de 30 motores sin límite artificial.
- **CA-02:** la importación por plantilla identifica filas válidas, errores y posibles duplicados antes de guardar.
- **CA-03:** cada motor conserva documentos, alias y estado; un reemplazo no cambia su historial.
- **CA-04:** PDF se puede abrir con PDF.js, cambiar zoom, páginas y rotación, conservando el original.
- **CA-05:** se registra una ejecución de prueba con múltiples resultados, unidades originales, fuente y estado de aprobación.
- **CA-06:** el historial muestra pruebas e intervenciones ordenadas cronológicamente.
- **CA-07:** al menos un parámetro de ejemplo produce una tendencia contrastada manualmente y muestra procedencia y comparabilidad.
- **CA-08:** resultados importados por IA/parsers no alimentan tendencias oficiales sin aprobación.
- **CA-09:** el análisis enlaza a su evidencia y sabe abstenerse si no hay respaldo suficiente.
- **CA-10:** los archivos JPEG originales no se reescriben; la aplicación distingue imagen común de R-JPEG no decodificado/decodificado.
- **CA-11:** una regla técnica no puede activarse sin fuente, edición, alcance y aprobador registrados.
- **CA-12:** se ejecutan pruebas mínimas, se documentan fallos conocidos y se entrega guía de ejecución.
- **CA-13:** el inventario semilla de Unidad 1 permite previsualizar e importar 23 posiciones, conservando sus claves temporales y marcando los tags oficiales como pendientes.
- **CA-14:** la interfaz usa Urbanist como fuente principal y Arial exclusivamente para gráficas, con fallbacks legibles.
- **CA-15:** los temas Automático/Claro/Oscuro funcionan y persisten; los fondos y superficies siguen los valores oficiales de GECELCA Brand Spec 1.0.
- **CA-16:** la paleta corporativa y semántica usa los HEX definidos en `docs/UI_DESIGN_SYSTEM.md`, incluido `#002F6D`; `#C00000` queda restringido a pérdidas, Tmax y valores críticos.
- **CA-17:** los logos PNG se muestran con la variante apropiada sin deformación, recoloración, rotación ni sombras cuando se incorporen.
- **CA-18:** los grafismos oficiales se usan dentro de sus restricciones y no invaden tablas, gráficas ni textos largos.
- **CA-19:** layout responsive: sidebar 264px desde 901px; barra móvil y menú off-canvas hasta 900px; no hay overflow horizontal de página.
- **CA-20:** no se importa contenido ajeno de "Medidas de Generación"; la app conserva el alcance de motores de media tensión.
- **CA-21:** el inicio muestra «Motores de media tensión» en grande; lleva a `/motores`, donde U1 y U2 aparecen en grande, cada una con la cantidad real de motores, y llevan a su unidad (cambio pedido por el usuario el 2026-12-22).
- **CA-22:** la unidad muestra sus motores en una cuadrícula de tres columnas en escritorio, solo con su nombre, con filas según la cantidad y sin desbordamiento en móvil.
- **CA-23:** el motor ofrece directamente las tres categorías de pruebas y «Consultar documentación» (desde el 2026-12-27; antes, «Consultar pruebas realizadas» como paso intermedio).
- **CA-24:** la documentación muestra los datos de placa y la ficha técnica en tablas con su fuente, y en cada documento se alterna entre el original (PDF o imagen con zoom) y sus datos en tabla.
- **CA-25:** las pruebas se consultan por categoría (eléctricas, vibraciones, termográficas), con su historial.
- **CA-26:** un archivo soltado sobre la biblioteca de un motor o sobre las evidencias de una prueba queda guardado sin modificarse, con su categoría, en la biblioteca de ese motor, y visible en la aplicación.
- **CA-27:** un informe consolidado se carga una sola vez, asociado a una unidad, por arrastre o por selección; su SHA-256 no cambia y se puede ver en la aplicación.
- **CA-28:** la salida de la extracción cumple el esquema `gecelca.informe-pruebas-motor/1.0`; una respuesta que no lo cumple se rechaza completa, queda registrada y no crea registros.
- **CA-29:** con un informe sintético de varios motores, cada sección queda propuesta para su motor del inventario; una sección con nombre ambiguo o desconocido queda sin asignar y en revisión manual.
- **CA-30:** cada valor extraído conserva el texto de la fuente y su página, y desde el registro se abre el PDF en esa página.
- **CA-31:** la extracción produce una previsualización editable por motor; ningún registro aparece en el historial de un motor antes de que el usuario apruebe su sección, y una sección no aprobada no crea registros.
- **CA-32:** en Pruebas eléctricas de un motor se consultan por separado los resultados ONLINE y OFFLINE, en tablas con la composición del contrato, junto a los datos generales del motor.
- **CA-33:** cargar el informe de una campaña nueva agrega registros al historial; reprocesar un informe ya cargado no duplica ni modifica registros aprobados.
- **CA-34:** las pruebas automáticas del módulo se ejecutan con el adaptador simulado, sin red y sin clave; la clave de la API no aparece en el frontend, en los registros ni en el repositorio.
- **CA-35:** un campo corregido en la previsualización conserva el valor transcrito por la IA, el valor corregido, quién lo cambió y cuándo; el registro aprobado indica qué campos se corrigieron.
- **CA-36:** con reglas aprobadas, la condición global de una campaña es el peor nivel de sus ensayos aplicables, y la pantalla muestra qué ensayo, valor y regla la determinaron. La condición declarada por el informe se muestra aparte.
- **CA-37:** un ensayo cuya regla no está aprobada aparece como «sin criterio aprobado» y no participa en la condición global; cambiar una regla no altera las condiciones de campañas ya aprobadas.
- **CA-38:** las vistas de pruebas eléctricas ofrecen solo los parámetros del contrato y usan solo colores de la paleta GECELCA; cada estado muestra su nombre además del color.
- **CA-39:** el criterio por normativas y el criterio de la contratista se activan y desactivan por separado; con los dos activos, la pantalla muestra las dos condiciones lado a lado con el nombre de cada criterio, y cambiar la opción no altera los datos guardados.

### Estado de implementación (2026-11-02)
- **Hito 2A — Inventario (FR-01):** implementado y validado; pendiente de aprobación del usuario. Cubre CA-01, CA-02, CA-13 y la parte de alias, estado y reemplazo de CA-03. Evidencia en `docs/validation/PHASE_2_VALIDATION.md`.
- **Hito 2B — DATA_MOTOR (FR-02):** especificado en `docs/modules/DATA_MOTOR.md`; no implementado.
- **Hito 2C — Documentos y PDF.js (FR-03, CA-04, CA-10):** especificado en `docs/modules/DOCUMENT_MANAGEMENT.md`; no implementado.

### Estado de implementación (2026-11-08)
- La Fase 3 anterior (estabilización, 2B y 2C) se deshizo por decisión del usuario; está respaldada en la rama `respaldo/fase3-expediente`. 2B y 2C vuelven a estar **no implementados**.
- **Fase 3 — PRUEBA_MOTOR (FR-04):** hitos 3A (núcleo) y 3B (pruebas eléctricas, evidencias e interfaz) implementados y validados; 3C y 3D pendientes de autorización. Evidencia en `docs/validation/PHASE_3_VALIDATION.md`.
- **FR-03 (documentos y PDF.js):** recuperado e implementado en 3B; CA-04 cumplido. **FR-02 (DATA_MOTOR extensible):** no implementado.
- **Hito 3C (2026-11-08):** vibraciones y termografía.
  - **CA-10 cumplido:** el original no se reescribe, y la aplicación distingue imagen común, radiométrica detectada no decodificada y formato desconocido.
  - **FR-10 parcial:** se extraen metadatos, pero no hay matriz decodificada, porque falta el SDK o software oficial de HIKMICRO.
- CA-05: cumplido para pruebas eléctricas, en la API y la interfaz: múltiples resultados, unidades originales, fuente documental y estado de aprobación.
- CA-08: preparado (`is_official` solo en pruebas aprobadas); se verificará cuando existan tendencias.

### Estado de implementación (2026-11-09)
- **Hito 2D — Navegación por unidad y motor y carga por arrastre (FR-12, FR-13):** implementado. Cumple CA-21 a CA-26. Detalle en `docs/modules/NAVEGACION_Y_DOCUMENTACION.md`, ADR-020 y `docs/validation/PHASE_2_VALIDATION.md` §Hito 2D.
- **Hito 2B — DATA_MOTOR (FR-02):** recuperado de la rama de respaldo e integrado en la documentación técnica (migración `0007_attributes`). FR-02 queda implementado, aunque los datos base del registro no tienen fuente por campo.
- La extracción automática de tablas desde los documentos sigue en FR-08 (Fase 5).

### Estado de implementación (2026-11-09, segunda actualización)
- **Hito 3C** confirmado en el repositorio junto con 2B y 2D (commit `ed15d6b`).
- **Hito 3D** autorizado por el usuario; sin empezar.
- **FR-14** especificado; sin implementar ni autorizar. CA-27 a CA-39 pendientes. Decisiones resueltas y abiertas en `docs/modules/ELECTRICAL_REPORT_IMPORT.md` §9. *(Actualizado el 2026-11-16: ver abajo.)*
- **Condición calculada (ADR-022):** aceptada en su principio. Bloqueada hasta recibir los umbrales por nivel de cada parámetro con su referencia, edición y cláusula (D-11).
- **Inventario de la Unidad 2:** 19 motores (17 recibidos más las bombas de circulación A y B); semilla en `data/seeds/unidad_2_motores.csv` (cargada el 2026-11-16).
- **Marca:** recibido el isotipo «G» en blanco; guardado sin usar todavía en la interfaz.
- **FR-10:** el usuario confirmó que dispone de HIKMICRO Analyzer. Sigue sin haber decodificación propia; la vía prevista es importar la exportación de Analyzer como evidencia.

### Estado de implementación (2026-11-16)
- **FR-14 implementado («FR-14 determinista», Hito 5A-bis)**, ADR-023: carga del PDF por unidad, extractor determinista sin IA, asignación por motor (U1 23/23, U2 17/17 en los informes reales), vistas «Resumen y condición», «Ensayos OFF-LINE (Anexo 1)» y «Ensayos ON-LINE (Anexo 2)», gráficas dinámicas con «Ampliar», espectros como imagen con zoom, y edición con candado auditada y reversible. Migración `0009_electrical_reports`.
- Los resultados son visibles al subir el informe (se reemplaza la regla de borrador y aprobación previa para FR-14). Estado de los criterios: CA-27 cumplido (carga única por unidad, SHA-256, duplicado rechazado con 409). CA-29 cumplido con los dos informes reales (40/40 motores asignados por clave única; sin coincidencia queda sin asignar). CA-30 parcial: cada motor cita sus páginas y abre el PDF en la primera, no cada valor. CA-31 reemplazado por ADR-023 (visible al cargar, correcciones con candado auditadas y reversibles). CA-32 cumplido (vistas Resumen, OFF-LINE y ON-LINE). CA-33 cumplido (un informe nuevo agrega una campaña; el mismo PDF no se reprocesa). CA-28 y CA-34 no aplican mientras no se use IA (extractor determinista). CA-35 a CA-39 siguen pendientes (condición calculada, bloqueada por D-11). Detalle en `docs/modules/ELECTRICAL_REPORT_IMPORT.md`.
- **No hay captura manual** de pruebas eléctricas ni de documentación del motor; «Nueva prueba» eléctrica se retiró.
- **Inventario U2 cargado** (19 motores): `python -m app.database.seed --assets-u2`.

## 11. Supuestos y decisiones pendientes
- Unidad 1: listado semilla de 23 motores recibido; falta validar tag, tensión, placa y demás datos. Unidad 2: listado semilla de 19 motores (2026-11-09), cargado el 2026-11-16. Total inicial: 42.
- Proveedor de IA declarado por el usuario: API de Claude. FR-14 ya no la usa (ADR-023); si se adopta para otros documentos u otras plantillas, antes de procesar informes reales faltan el producto, el modelo, la retención, la región y el alcance autorizado.
- Decisiones abiertas de FR-14: orden de ejecución (D-1), envoltura de salida (D-3), históricos citados (D-4), datos de placa (D-5), condiciones de la API (D-7), permanencia del JSON y la guía en el repositorio (D-8), **tabla de criterios por nivel (D-11)**, discrepancias restantes del ejemplo (D-12), y quién aprueba reglas (D-14).
- Ediciones y cláusulas de las referencias técnicas entregadas por el usuario (`docs/NORMAS_TECNICAS.md` §F).
- El mapa de alias/códigos se construirá inspeccionando informes.
- La muestra documental y los permisos para datos reales se seleccionarán con autorización.
- Validar con Servicios Técnicos Eléctricos las normas, los criterios y las reglas que podrán configurarse.
- Validar con el tutor el alcance del prototipo y la evidencia necesaria para sustentar.
- Incorporar los PNG de marca y verificar las variantes autorizadas para fondos claros/oscuros.
- Recibir los grafismos oficiales (olas/arcos e isotipo G) del PPTX o como PNG/SVG autorizados; no reconstruirlos sin los originales.
