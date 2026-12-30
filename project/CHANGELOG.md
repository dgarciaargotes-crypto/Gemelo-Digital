# CHANGELOG

## Sin versión — 2026-12-30 — Placa de datos nueva, líneas entre pasos y tuerca en Configuración
- **Pruebas de vibraciones sin captura manual** (pedido del usuario): la página de vibraciones del motor muestra solo las lecturas del informe; se quitaron los filtros (tipo, modalidad, estado, fechas, responsable, orden), la lista de pruebas y «Registrar prueba». La tarjeta del menú del motor dice cuántos informes hay o «Sin informe de vibraciones». La base no tenía pruebas de vibraciones digitadas; el servidor no cambia. La prueba real que registraba vibraciones a mano queda omitida.
- **Placa de datos de los transformadores rediseñada** (pedido del usuario; `docs/modules/TRANSFORMER_HISTORY.md`): franja azul oscuro con el número de serie y la marca, potencia y tensiones en grande con el símbolo de los devanados según la conexión (Dy1: delta y estrella) y los demás datos en casillas. Sin pie de fuente ni notas del libro.
- **Se quitó el botón «Placa, criterios y notas»** del paso 2 de la hoja de vida: la placa está arriba y los criterios en la ventana de cada consulta. Las notas y avisos del libro ya no se muestran; siguen guardados con la importación.
- **Línea divisoria entre los pasos** 1, 2 y 3 de la hoja de vida, para leer mejor. Después, a pedido del usuario, la misma línea (clase global `section-divider`) en las demás pantallas con secciones seguidas: vibraciones del motor (antes de «Tendencia por punto» y del espectro), informe eléctrico (antes de las pestañas), menú del motor (entre pruebas y documentación), unidad (antes del transformador auxiliar y de los informes) y normativas (entre grupos). Configuración, Documentación y Modelo 3D no la llevan: cada sección ya va en su recuadro.
- **Estado del sistema solo en Configuración** (pedido del usuario): el recuadro «Operativo / Actualizar estado» con servicio, API, base de datos, entorno y versión ya no aparece en el inicio; sigue en Configuración → «Conexión con la API». Configuración lleva también la línea divisoria entre sus recuadros.
- **Ícono de Configuración:** una tuerca dentada en lugar del dibujo anterior, que parecía un timón.

## Sin versión — 2026-12-28 — Furanos ocultos y repositorio completo
- **Análisis de furanos oculto** (pedido del usuario; ADR-027 §11). Ya no aparece la sección «Análisis de furanos» de la hoja de vida, ni sus preguntas en «Añadir prueba», ni en las instrucciones de «Automático con IA», ni como grupo del informe del aceite. Un solo interruptor, `SHOW_FURANS` en `frontend/src/features/transformers/visibility.ts`, quita los parámetros de furanos del detalle del transformador. El servidor, el cálculo de Chendong y los datos se conservan; la base no tenía valores de furanos.
- **Repositorio completo en GitHub** (pedido del usuario): la raíz del repositorio es la carpeta que contiene a `project/`; se guardan también la base y los originales (`AGENTS.md`, regla 49).

## Sin versión — 2026-12-27 — Análisis de furanos, dibujos nuevos y asistente en Configuración
- **Informes de los motores más resumidos** (pedido del usuario; `docs/modules/GENERATED_REPORTS.md`). **Eléctricas:** primera parte OFF-LINE y segunda ON-LINE, con **una sola hoja por motor** en cada parte: la tabla de ensayos con todas sus columnas pero solo con lo señalado (Observación o peor según la contratista, o valor fuera del criterio del informe), debajo las gráficas de los históricos y, a la derecha, «Comentarios» y la condición global; U1 en Observación o peor queda en 30 diapositivas. **Vibraciones:** también **una hoja por motor**: la tabla solo con los puntos en alarma amarilla o peor, debajo hasta cuatro tendencias y, a la derecha, «Comentarios» y la alarma máxima; los espectros salen del informe y siguen en la vista del motor (DEMO: 7 diapositivas). En los dos, «Comentarios» es un recuadro en blanco por omisión, y al generar se puede elegir «Con los comentarios de la contratista» (el recuadro se titula «Comentarios de la contratista»). Se quitó la recomendación, la fuente va al pie y el informe termina con el resumen de la unidad en dos tablas. **Sin «No test» ni «No aplica»:** no se pueden elegir en el filtro (la API responde `422 invalid_levels`) y no salen en el resumen de la unidad. Los botones dicen **«Generar informe resumen»** (unidad, motor y transformador). No cambia ningún criterio ni condición.
- **«Añadir prueba» de los transformadores pregunta: «Manual» o «Automático con IA»** (pedido del usuario; ADR-027 §12; función en prueba). El modo automático no llama a ninguna IA desde la aplicación. Descarga (o copia) un `.txt` de instrucciones hecho para ese transformador: datos que se extraen con su clave y unidad, sinónimos, conversiones exactas permitidas, reglas (transcribir sin calcular ni inventar, fecha de toma, «< X» como texto, página de cada dato), formato `.md` «EXTRACCION-TRAFOS v1» y qué hacer si la IA no puede crear el `.md` (texto para pegar, recomendar ChatGPT, Claude o Gemini, o tabla para digitar con «Añadir prueba»). Luego se sube o se pega el `.md`: la aplicación muestra cada muestra con sus datos y lo que no se guarda (clave desconocida, dato que calcula la app, número inválido, unidad distinta, sin valor) y guarda solo las muestras marcadas, con comentario y nota de origen. La aplicación no llama a ninguna IA. La tarjeta «Documentación» del transformador usa el mismo dibujo de carpeta que la de los motores. «Importar hoja de vida (Excel)» pasó a Configuración → «Hoja de vida de los transformadores (Excel)», con un botón por transformador.
- **Análisis de furanos en los transformadores** (pedido del usuario; ADR-027 §11, regla 48). Nueva sección del paso 2 con los cinco compuestos de IEC 61198:1993 y ASTM D5837-15 (2-FAL, 5-HMF, 2-FOL, 2-ACF, 5-MEF), en ppb y digitados con «Añadir prueba». Al guardar se calculan los furanos totales y el **DP estimado del papel** con la ecuación de Chendong, DP = (1,51 − log₁₀ 2-FAL [mg/kg]) / 0,0035, comprobada con el dato publicado 5,315 mg/kg → DP 224. Es una estimación: sin color, sin umbrales y sin condición. La pantalla explica que vale para papel kraft común y no tras cambiar o regenerar el aceite. Los furanos entran al informe en PowerPoint como un grupo más. Sin migración.
- **Menú del motor sin página intermedia** (pedido del usuario): al elegir un motor se ven arriba las tres pruebas (eléctricas, vibraciones y termográficas) y, debajo y centrada, la documentación (y el modelo 3D si el motor tiene plano). Se quitaron la página «Pruebas realizadas», cuya dirección lleva ahora al motor, y la sección «Historial técnico». Sus páginas siguen accesibles por dirección. Se actualizaron la regla 32, CA-23 y `docs/modules/NAVEGACION_Y_DOCUMENTACION.md`.
- **Asistente con IA solo en Configuración** (pedido del usuario): se quitó de «Pruebas realizadas» y de la página de la unidad. El botón flotante aparece solo en Configuración (`docs/modules/AI_ASSISTANT.md`).
- **Criterios de aceptación de los transformadores:** «Ocultar»/«Mostrar» es un solo botón que no se mueve. Oculta, la ventana deja a la vista su título; se quitó la casilla del paso 2 (pedido del usuario).
- **Dibujos nuevos** (pedido del usuario):
  - motor y transformador del inicio en estilo de líneas gruesas, con detalle;
  - iconos de las categorías de pruebas: engranaje azul y aro verde con rayo, onda o termómetro;
  - tarjetas del motor: carpeta y cubo 3D.
  El verde reemplaza el dorado de la referencia del usuario, que está reservado para PRECAUCIÓN (regla 45).
- **Resumen del informe eléctrico más fácil de leer** (pedido del usuario, para todos los motores): OFF-LINE lleva verde («Motor detenido») y ON-LINE azul («Motor en servicio») en la franja superior, el encabezado de la tabla y la etiqueta. Cada zona de falla (Aislamiento, Devanados, Circuito de potencia, etc.) es un bloque con su nombre centrado y líneas del color del modo que la separan de sus ensayos y de la zona siguiente; cada tabla queda enmarcada. Las dos tablas van lado a lado, con columnas que se acomodan en renglones para verse completas sin barra de desplazamiento (en pantallas angostas, una debajo de la otra). Los cuadros de condición OFF-LINE se agrupan en Aislamiento y Devanados. Se quitó el cuadro «Recomendaciones generales OFF/ON-LINE» (el dato sigue guardado). Los colores de estado no cambian. Las pestañas «Ensayos OFF-LINE» y «Ensayos ON-LINE» siguen el mismo lenguaje: cada anexo lleva el color del modo en la franja y el encabezado; sus tablas quedan enmarcadas, con la primera columna (fase, minuto, tiempo, kV) destacada y filas alternas; los valores sueltos (DAR, IP, temperaturas…) van en recuadros con la marca del modo.
- **Ensayos del informe eléctrico como botones** (pedido del usuario, igual que gases y aceite de los transformadores): las pestañas «Ensayos OFF-LINE» y «Ensayos ON-LINE» muestran un botón por ensayo (OFF-LINE agrupados en Aislamiento y Devanados; ON-LINE: rotor, excentricidad, demodulación, circuito de potencia, estator y calidad de potencia) con su nombre, qué trae el informe, su valor principal y su condición, leídos tal cual del informe. Al tocar uno se despliegan solo sus tablas y gráficas; los títulos son más grandes. Los rótulos «Anexo» quedan ocultos y se muestran con el nuevo interruptor de Configuración → «Informe eléctrico de los motores». La pestaña elegida del informe se resalta como una píldora ovalada azul.
- **Fila resaltada en todas las tablas** (pedido del usuario): al pasar el mouse, la fila se tiñe y lleva una línea arriba y abajo, en todas las tablas de la app (inventario, catálogos, normas, transformadores, informes, vistas previas). Azul en tema claro, celeste en oscuro; en el informe eléctrico, verde OFF-LINE y azul ON-LINE. No tapa colores de estado ni filas alternas; las celdas que abarcan varias filas no se tiñen. Regla única en `global.css` (`--row-hover-color`).
- **Normativas:** se adjuntó la vista previa oficial gratuita de la IEC 60034-1:2026 (iTeh Standards, edición 15.0). Para las demás normas no hay vista previa gratuita y legal.

## Sin versión — 2026-12-26 — Logo de la app y encendido sin ventanas
- **Logo propio de la app** (pedido del usuario): un motor en blanco con su «gemelo» en línea punteada celeste y una línea verde de monitoreo, sobre el azul GECELCA. Es un dibujo nuevo; no usa ni modifica el logo de GECELCA. Archivos en `frontend/public/assets/app/` (icono 256/512/1024, versión con texto clara y oscura, y el SVG fuente).
- **Dónde aparece:** cabecera de la pantalla de inicio (versión clara u oscura según el tema), pestaña del navegador (`favicon.png`) e icono de acceso directo (`apple-touch-icon.png`). El menú lateral conserva el isotipo «G» de GECELCA (decisión del usuario). El logo del inicio se agrandó a 150 px de alto (100 px en móvil).
- **`gemelo-digital.ico`** (16 a 256 px) para el acceso directo de Windows: un `.bat` no puede llevar icono propio, así que el icono va en un acceso directo «Gemelo Digital» que abre `iniciar-app.bat` minimizado. Los accesos directos (`*.lnk`) no se suben al repositorio porque llevan rutas del equipo.
- **`iniciar-app.bat` sin ventanas en la barra de tareas** (pedido del usuario): el servidor y la interfaz quedan ocultos y sus mensajes van a `data/runtime/logs/servidor.log` e `interfaz.log`. Para apagar la app, el nuevo **`apagar-app.bat`** cierra lo que use los puertos 8000 y 5173.

## Sin versión — 2026-12-25 — Transformadores: paso a paso sin nada preseleccionado
- **Historial del transformador** (pedido del usuario): al abrir solo se ven el paso 1 (años) y el paso 2 (qué consultar). Al elegir, por ejemplo, «Gases disueltos», aparece el paso 3 con las tarjetas de los datos, ninguno preseleccionado; la gráfica aparece al tocar un dato. La página baja sola hasta lo que aparece (`docs/modules/TRANSFORMER_HISTORY.md`).

## Sin versión — 2026-12-22 — Inicio con «Motores de media tensión» y logo en la pestaña
- **Inicio** (pedido del usuario): los recuadros de U1 y U2 se unifican en uno, **«Motores de media tensión»**, con un dibujo detallado del motor (carcasa con aletas, caja de bornes, cáncamo, ventilador, eje con chaveta y patas), al lado de «Transformadores auxiliares». Funciona como el de transformadores: lleva a la página nueva `/motores`, con U1 y U2 en recuadros grandes y su número de motores. Las migas de pan de la unidad y del motor incluyen «Motores de media tensión». Se actualizaron la regla 32 de AGENTS, CA-21 y ADR-020.
- **Menú lateral con un solo acceso «Motores»** (pedido del usuario): reemplaza «Unidad 1» y «Unidad 2»; lleva a `/motores` y queda marcado también en las unidades y en las páginas de cada motor.
- **Logo en la pestaña del navegador:** el isotipo «G» blanco del usuario sobre un cuadrado azul GECELCA (`frontend/public/favicon.png` y `apple-touch-icon.png`); el logo no se modifica.

## Sin versión — 2026-12-22 — Informe del aceite de los transformadores y nivel del libro en los últimos datos
- **Informe del aceite en PowerPoint** (pedido del usuario): botón «Generar informe» en la página del transformador; informe completo o de las variables elegidas, en los años elegidos. Placa; por grupo (aceite, gases, Rogers, Dornenburg), primero las gráficas de dos en dos con un recuadro «Comentarios» en blanco para escribir y luego su tabla de resumen (valores centrados, último valor resaltado, fechas como «11 ago **2025**», líneas entre filas); al final, lo que está dentro y fuera del primer nivel del libro, clasificado en aceite y gases. Sin extracto de comentarios ni hojas de diagnósticos (pedido del usuario). Los niveles abreviados del libro se escriben completos: «Alta descomposición», «Descomposición excesiva». `POST /api/v1/transformers/{id}/report` (`docs/modules/GENERATED_REPORTS.md` §10).
- **Nivel del libro con color en «Últimos 5 datos»** (pedido del usuario; cambia la regla 48, ADR-027 §9): verde el primer nivel, naranja los intermedios y rojo el último, con el nombre escrito y «según el libro». No es diagnóstico; un valor en un hueco entre rangos no recibe nivel.
- **Tabla de criterios reducida:** por omisión muestra solo el criterio de la variable elegida, con el botón «Ver la tabla completa» (pedido del usuario).

## Sin versión — 2026-12-22 — Recuadros de la unidad: dibujo del equipo acoplado y orden por criticidad
- **Dibujo del equipo acoplado a cada motor** (pedido del usuario: «solo el acople», sin el motor y sin tanto detalle): bomba centrífuga, ventilador centrífugo y pulverizador como molino de bolas, en trazo sencillo y centrados en el círculo blanco, ahora de 72 px (`features/assets/CoupledEquipmentIllustration.tsx`). Solo en los recuadros de la unidad; las páginas del motor conservan el icono sencillo. Es decorativo, no un plano.
- **«Ordenar los motores»** en la página de la unidad: «Orden habitual» (el listado del informe eléctrico) o «Más críticos primero» (por la señal más grave del recuadro: roja, naranja, amarilla, observación, normal; a igual gravedad, el orden habitual; sin pruebas, al final). La elección se recuerda en el navegador (pedido del usuario).

## Sin versión — 2026-12-21 — Informes con «Fuera de rango» y «Observaciones y análisis»; gráficas suaves
- **Informes en PowerPoint rediseñados** (pedido del usuario, `docs/modules/GENERATED_REPORTS.md`): la hoja de cada motor reemplaza «Qué falla» y «Por qué» por:
  - **«Fuera de rango»**, con dos marcas que nunca se mezclan: «Condición de la contratista» (grupo distinto de Normal) y «Fuera del criterio del informe» (valor comparado con el criterio de aceptación que declara el propio informe). En vibraciones, los puntos en alarma amarilla o peor.
  - **«Observaciones y análisis»**: el texto de la contratista entre comillas, solo de los grupos señalados (conclusiones y análisis del anexo, sin remisiones). En vibraciones, la hoja dice que el informe no trae análisis escrito.
- La tabla de la hoja eléctrica tiene la columna «Criterio de aceptación (informe)» y marca en rojo con «▲» el resultado fuera de él; la condición va en su propia columna.
- **Gráficas con los datos a la vista:** las tendencias eléctricas del informe escriben el valor de cada punto; las de vibraciones, el de los puntos en alarma amarilla o peor.
- **Gráficas suaves en los informes y en la app:** la línea pasa exactamente por cada medición sin cambiar ni ocultar valores. En la app es una curva monótona que no inventa picos (`frontend/src/utils/smoothPath.ts`); dos muestras del mismo día se unen en recta.
- Correcciones: el corte de frases partía siglas como «D.C.» (un carácter invisible en la expresión regular); la estimación de alto del texto contaba el margen del cuadro en cada párrafo; la tabla de lecturas de vibraciones podía salirse por abajo de la hoja.

## Sin versión — 2026-12-21 — Criterio de aceptación en las tablas de pruebas eléctricas
- Las tablas «Modo OFF-LINE» y «Modo ON-LINE» del informe eléctrico de cada motor tienen una columna nueva, «Criterio de aceptación · según el informe», con el criterio que declara el informe de la contratista (antes iba entre paréntesis en el nombre del ensayo). No es una norma aprobada y no califica; si el informe no declara criterio, lo dice (pedido del usuario).
- Placa de datos de los transformadores con el logo de Mitsubishi entregado por el usuario (`assets/branding/`, sin modificar; sobre placa blanca en el tema oscuro).

## Sin versión — 2026-12-21 — Confirmación propia al eliminar comentarios y criterios a la vista
- **Más ancho en toda la aplicación** (pedido del usuario): el contenido de las páginas pasa de 1240 px a 1800 px (`--content-max`). Las gráficas de transformadores se dibujan al ancho real de su espacio, sin encoger la letra, y en pantalla completa usan el alto de la pantalla junto a los criterios.
- **Tablas de criterios ordenadas y completas sin deslizar:** rangos en lectura sencilla («≥ 25 y < 30», «101–700»; el texto del libro queda en el título de la celda), nombres cortos («Metano»), filas sin rango nombradas debajo y valores centrados por nivel.
- **Placa de datos del transformador** en un recuadro tipo placa, con los ocho datos transcritos de la hoja «Inicio».
- **Documentación de los transformadores:** la misma carpeta de los motores en `/transformadores/{id}/documentacion`. Un documento pertenece a un motor o a un transformador (columna `transformer_id`, migración 0015); rutas `GET/POST /api/v1/transformers/{id}/documents`.
- **Recuadros de motores de cada unidad:** el icono y el nombre van en una franja azul GECELCA con letra blanca (el icono en un círculo blanco), con el nombre más visible y el texto de las señales más grande (pedido del usuario). La franja toma el color del estado más grave del motor (letra negra sobre amarillo y naranja) y late a un ritmo según la gravedad: de 6 s en Normal a 1,1 s en Severo; sin animación si el equipo pide reducir el movimiento. El estado sigue escrito en cada señal.
- Tabla de criterios de aceptación a la vista de forma opcional (casilla recordada), en una ventana flotante al lado de la gráfica, también en pantalla completa: aceite o cromatografía según la consulta, con la fila del dato elegido resaltada; solo referencia, no califica (pedido del usuario).
- Al eliminar un comentario de un transformador, la confirmación es una ventana de la aplicación (no el aviso del navegador): cita el comentario y ofrece «No, conservarlo» y «Sí, eliminar» (pedido del usuario).

## Sin versión — 2026-12-20 — Hoja de vida de los transformadores auxiliares
- **Transformadores auxiliares U1 y U2** (ADR-027, `docs/modules/TRANSFORMER_HISTORY.md`).
  - Navegación: tarjeta en Inicio, entrada «Transformadores» en el menú y sección en la página de cada unidad.
  - Página `/transformadores/{id}`:
    - placa del transformador;
    - años seleccionables;
    - una pestaña por hoja del libro, con tendencia, tabla y comentarios desplegables;
    - pestañas «Resumen por año», «Criterios y placa» y «Notas y origen».
  - Gráficas: el puntero muestra la nota y la celda de origen; la leyenda oculta series; opciones de valores, escala logarítmica y pantalla completa.
- **Importación del libro `.xlsx`, transcrita:**
  - cada valor cita su hoja y celda;
  - se importan cotas («<0,02»), notas de celda, comentarios por hoja, criterios, placa y notas de actualización;
  - se guarda el original con SHA-256 y el mismo libro no se repite.
- **«Añadir prueba»:** asistente que pide la fecha y luego cada dato, uno por uno, con opción de omitirlo.
  - Calcula las relaciones de Rogers y Dornenburg sin emitir diagnóstico.
  - Las muestras digitadas se marcan y se pueden eliminar.
  - Captura manual autorizada por el usuario solo para transformadores; la regla 35 sigue para los motores.
- **Nombre nuevo de la aplicación** (decisión del usuario): «Central Termoguajira · Gemelo Digital para Motores de Media Tensión · Historial de Transformadores Auxiliares».
  - El nombre completo aparece en Inicio, en el pie de página, en la API, en el README y en `.env.example`.
  - El menú lateral usa una versión corta en tres líneas y muestra el nombre completo al pasar el puntero.
  - La pestaña del navegador dice «Gemelo Digital · Central Termoguajira».
- **Rediseño para personas mayores** (pedido del usuario), en tres pasos numerados con botones grandes:
  - periodo con listas «desde / hasta el año» (abre con todo el historial; sin botones rápidos, a pedido del usuario);
  - comentarios por tema como en YouTube: fecha digitada, «Comentar» y «Eliminar»; los del Excel se copian al importar como comentarios normales con la fecha de su muestra (23 copiados de los libros ya cargados); tabla `transformer_comments`, migración 0014;
  - recuadro de Inicio de transformadores en verde con degradado, texto centrado y dibujo detallado del transformador;
  - lista de transformadores con recuadros grandes en verde (dibujo, unidad en grande, marca, potencia y tensiones de placa, muestras, años, última muestra y «Ver hoja de vida»);
  - franja «Últimos 5 datos» bajo cada gráfica; tarjetas de dato con el nombre más visible y «Última muestra: fecha»;
  - cifras de las gráficas en recuadros azules pequeños, visibles por omisión, con la casilla «Mostrar los números» para ocultarlas; leyenda completa (dato y unidad) en el eje Y;
  - «Tabla por año» como una sola tabla, ordenable por columna y filtrable por grupo de datos, origen y texto;
  - seis botones de consulta en lugar de 21 pestañas;
  - tarjetas por dato con su último valor.
  - **Color propio por variable** (decisión del usuario, excepción a la regla 45 registrada en ADR-027 §7): franja en la tarjeta del dato y en su gráfica; colores validados contra daltonismo en tema claro y oscuro.
  - **Rogers y Dornenburg:** una gráfica por relación, apiladas, cada una con su escala.
  - **Gráficas:** más grandes, con línea vertical que sigue al cursor o a las flechas del teclado y muestra todas las series de esa fecha; forma por serie, nombre al final de la línea y colores propios en el tema oscuro.
- **Migración `0013_transformers`.** Libros reales importados en la base local: U1 con 40 muestras (1996–2025) y U2 con 33.
- **Pruebas:** backend 6 nuevas (suite completa: 246); Vitest 6 nuevas (83 en total).

## Sin versión — 2026-12-20 — Modelo 3D del motor con parámetros simulados
- **Visor 3D** en el menú del motor («Ver modelo 3D», `/motores/{id}/modelo-3d`), solo para motores con plano.
  - Por ahora: los cinco pulverizadores de carbón de U1 (decisión del usuario), con el plano del motor SF-FH, carcasa 400LL.
  - Placa del plano: 190 kW, 6600 V, 24 A, 60 Hz, 8 polos, 900 rpm.
  - El modelo se arma con las cotas del plano: eje Ø100 con chaveta 28 × 18, altura del eje 400, largo 1736, patas 800 × 686, placa base y graseras.
  - Interior ilustrativo: rotor de jaula, estator con devanados, ventilador y rodamientos.
  - Interacción: girar, acercar, desplazar; cinco vistas; giro automático de la cámara; vista en corte; nombre de la pieza bajo el puntero.
  - El rotor gira según las RPM simuladas, con cámara lenta elegible.
- **Panel de parámetros SIMULADOS:**
  - Arrancar, Detener y carga de 0 a 110 %;
  - lecturas: RPM, potencia, tensión, corriente, factor de potencia, deslizamiento, par y carga;
  - gráficas en el tiempo (1, 2 o 5 minutos) con la línea de placa como referencia, no como límite.
- **Placa y supuestos, separados:** la placa sale del plano; el rendimiento, el deslizamiento, la corriente y el tiempo de arranque y el tiempo de parada son supuestos editables. Nada se guarda ni se conecta a la planta.
- **Dependencia nueva:** `three` 0.187.0, cargada en diferido; el visor solo se descarga al abrirlo.
- **Documentación:** `docs/modules/MOTOR_3D_MODEL.md` y ADR-026.
- **Pruebas:** 12 nuevas en Vitest (77 en total). El 3D se verificó en Chromium.
- **Archivo `iniciar-app.bat`:** enciende el servidor y la interfaz y abre el navegador con doble clic.

## Sin versión — 2026-12-11 — Lectura del informe eléctrico: transcripción y orden
- **Condiciones transcritas de la sección 8 del informe** (decisión del usuario).
  - **Corrección:** algunos ensayos se veían en Normal cuando el informe los declaraba en Observación. El encabezado del anexo reemplazaba la condición de la sección 8: aire de sello A (IP) y tiro inducido A y B (Step Voltage) en U1 2026, entre otros. Ahora se muestra la de la sección 8 y, si el anexo dice otra cosa, queda como contradicción con las dos.
  - **Condición global:** se compara con el listado 7.1, no con «la peor condición entre los ensayos». En U1 2026 se señalan dos contradicciones del propio informe: el pulverizador C y la bomba de circulación B.
- **Motores en el orden del listado del informe:**
  - en la página de la unidad;
  - en el diálogo «Generar informe»;
  - en los informes de PowerPoint, eléctricas y vibraciones.
- Extractor `plantilla-gew/3`; los dos informes cargados se volvieron a leer, y ningún motor tenía correcciones manuales.
- Pruebas: backend 2 nuevas o actualizadas; Vitest 65.


## Sin versión — 2026-12-11 — Informes en PowerPoint (pruebas eléctricas y vibraciones)
- **Generación de informes** por unidad o por motor, en PowerPoint horizontal 16:9 editable, al estilo del resumen de la contratista (una hoja por motor y modo: qué falla frente al límite del informe, por qué según la contratista, tabla, tendencia e imagen; en vibraciones, puntos en alarma, tabla, 4 tendencias y los 2 espectros más críticos), con Urbanist, Arial en gráficas, paleta GECELCA e isotipo «G». Botón «Generar informe» en la unidad y «Generar informe de este motor» en las pruebas eléctricas y de vibraciones del motor. Detalle en `docs/modules/GENERATED_REPORTS.md`.
- **Eléctricas:** filtro por condición global declarada (Normal, Observación, Precaución, Severo, No test); por motor, apartados OFF-LINE y ON-LINE con los parámetros que explican la condición, el análisis de la contratista, gráficas de tendencia nativas y recomendaciones. Campaña elegible o prueba más reciente de cada motor.
- **Contradicciones:** si el resumen del informe declara una condición global distinta de la de sus anexos, el motor entra por cualquiera de las dos y el informe muestra ambas (6 motores de U1 2026; la bomba de circulación B: Normal frente a Precaución).
- **Vibraciones:** filtro por alarma del software; tabla global de la unidad y una hoja por motor con los puntos en alarma, lecturas, tendencias de los cuatro puntos y los espectros de los dos puntos más críticos (los demás siguen en la vista del motor). Lee el modelo interno, así que el futuro CSV de ADASH DDS solo debe llenar ese modelo.
- **Corrección: las lecturas de vibraciones no se veían al navegar.** El recuadro del motor en la unidad decía «Vibraciones: Sin prueba» porque solo miraba las evaluaciones técnicas, y la tarjeta «Pruebas de vibraciones» decía «Sin pruebas registradas» porque solo contaba las pruebas digitadas a mano. Ahora el recuadro muestra la alarma del software en la lectura más reciente («Alarma roja», con su criterio, fecha y aviso DEMO), o la evaluación si es posterior, y la tarjeta cuenta los informes de vibraciones.
- **Icono del equipo que acciona cada motor** (bomba, ventilador, pulverizador de carbón dibujado como molino de bolas, o motor genérico), grande, junto al nombre en los recuadros de la unidad y en el título de las páginas del motor. Se deduce de la familia registrada o, si falta, del nombre; es decorativo y no se guarda como dato.
- **Menú lateral que se oculta:** el botón «Ocultar el menú», al pie de la navegación, lo reduce a iconos (76 px) y la preferencia se recuerda en el navegador; abierto sigue en 264 px. Cada opción tiene un símbolo propio: casa (Inicio), edificio con el número de la unidad (Unidad 1 y Unidad 2), caja (Inventario), carpeta (Documentación), libro (Normativas) y engranaje (Configuración). Reducido, cada icono muestra su nombre al pasar el cursor y lo conserva para lectores de pantalla.
- **Recuadro del motor con el color de su señal más alta:** en la unidad, el borde de cada motor toma el color de la peor señal entre eléctricas, vibraciones y termografía (rojo, naranja, amarillo, azul o verde), con texto oculto para lectores de pantalla.
- **Datos DEMO de vibraciones ampliados a tres motores** (bomba de circulación A, ventilador de aire primario A, pulverizador de carbón E de U1) con alarmas rojo, naranja y amarillo.
- **API:** `GET /units/{codigo}/generated-reports/candidates`, `POST /units/{codigo}/generated-reports/electrical` y `/vibration`. Dependencias `python-pptx==1.0.2` y `XlsxWriter==3.3.5`.
- **Revisión independiente** con un agente sin contexto. Se corrigieron:
  - explicaciones que culpaban a valores dentro del límite (ahora por grupo de ensayos, como los declara la contratista);
  - fallos con datos tipo CSV de ADASH;
  - títulos montados sobre el subtítulo y subtítulos huérfanos;
  - condiciones sin criterio escrito;
  - casos límite (NaN, No aplica, No test);
  - listas vacías en la API y nombre de archivo;
  - colores fuera de la paleta: la serie «Vertical» pasa a gris también en la app.
- **Pruebas:** backend 10 pruebas nuevas de informes; Vitest 5 nuevas. Comprobado en PowerPoint exportando a PDF: el informe completo de U1 (68 páginas) no tiene textos que se crucen.

## Sin versión — 2026-12-08 — Lecturas de vibraciones por motor (vista con datos DEMO)
- **Vista nueva en «Pruebas de vibraciones» del motor:** tabla del «Informe básico» (punto 1H…4A, descripción, fecha y hora, valor −2, valor −1, última, unidad, % último/previo) agrupada en **Motor** (puntos 1 y 2) y **Equipo accionado** (puntos 3 y 4), con selector del informe. Cada celda lleva el **color de alarma del software** (verde, amarillo, naranja, rojo) y su nombre escrito; la aplicación no calcula niveles.
- **Tendencias por punto:** una gráfica por punto con las líneas H, V y A (última lectura de cada informe); el relleno de cada punto es el color de alarma. Se pueden ampliar como las eléctricas.
- **Modelo y API:** migración `0012_vibration_reports` (`vibration_reports`, `vibration_report_machines`); `GET /assets/{id}/vibration-results`, `GET /units/{codigo}/vibration-reports`, `DELETE /vibration-reports/{id}`. Es la forma que llenará el lector del PDF cuando haya un informe real.
- **Datos DEMO:** `python -m app.database.seed --vibration-demo` carga 8 campañas mensuales **sintéticas** en la bomba de circulación A de U1 (`source = 'demo'`, aviso visible en la página). Se recargan con el mismo comando y se borran con `DELETE /vibration-reports/{id}`. Base local migrada con respaldo `gemelo.backup-pre-0012-vibraciones.db`.
- **Color naranja:** la paleta GECELCA no lo tiene; se usa la mezcla del amarillo `#FFC20E` y el rojo `#D62828` (`#EB751B`). Pendiente de confirmar por el usuario.
- **Espectro de frecuencia por punto:** selector de los 12 puntos (Motor / Equipo accionado), espectro de velocidad con las frecuencias de referencia marcadas (1X, 2X, 3X de la velocidad de placa y 2× la frecuencia de línea), lectura al pasar el cursor y lista de picos principales con la referencia cercana. `GET /vibration-results/{id}` trae los espectros; la lista no los lleva.
- **Correlación con las pruebas eléctricas** (`GET /assets/{id}/vibration-context`): placa del informe eléctrico más reciente (potencia, rpm, polos, frecuencia) con su fuente, frecuencias de referencia calculadas con ella y condiciones afines declaradas por la contratista (rotor, air gap, barras, excentricidad, demodulación) junto al espectro.
- **Criterio ISO 20816-3:2022 (la que reemplazó a la ISO 10816-3; no la ISO 28000): sin criterio aprobado.** La vista previa en Normativas termina en el apartado 4.3 y no incluye la clasificación (5.2, 5.3) ni los límites del Anexo A; por la regla 43 no se cargan límites sin leerlos. El usuario subirá la norma completa. La cimentación (rígida o flexible) queda «sin definir» hasta que el usuario la consiga.
- **Datos DEMO:** ahora con espectros sintéticos calculados con la velocidad de la placa (394 rpm) y coherentes con el valor global; los colores imitan la coloración del informe real del usuario (cortes en 2,3 / 4,5 / 7,1 mm/s), sin atribuirlos a la norma.
- **Pruebas:** backend 231 (6 nuevas); Vitest 54 (2 nuevas); axe sin fallos en claro y oscuro; sin desborde horizontal en móvil.

## Sin versión — 2026-12-08 — Pantalla completa en el visor de PDF
- **Visor de PDF:** botón «Pantalla completa» al final de la barra flotante, en todos los lugares donde se abre un PDF (carpeta del motor, normativas, visor de documentos). Usa la pantalla completa del navegador; donde no existe o se rechaza (Safari en iPhone), el visor ocupa toda la ventana. Esc o el mismo botón salen. El ajuste al ancho o a la página se recalcula solo.
- **Pruebas:** Vitest con 3 nuevas (API del navegador, respaldo sin API con Esc, respaldo si el navegador la rechaza); comprobado en Chromium con una norma real.

## Sin versión — 2026-12-08 — Señal por tipo de prueba en los recuadros de la unidad
- **Recuadros de motores:** la píldora de condición ahora dice a qué prueba corresponde. Cada recuadro muestra una señal por tipo de prueba: **Eléctricas** (condición declarada por la contratista en el informe más reciente, FR-14), **Vibraciones** y **Termografía** (clasificación de la evaluación técnica de la prueba más reciente; «Sin prueba» si no hay). Al pasar el cursor se ve el criterio, el informe o la evaluación y la fecha de prueba (AGENTS, regla 40). Las señales aparecen cuando la unidad tiene algún resultado cargado.
- **API:** `GET /units/{codigo}/test-conditions`. Repite la clasificación registrada; no calcula ni deduce. Toma la prueba más reciente por fecha de ejecución, sin evaluaciones anuladas ni ejecuciones reemplazadas.
- **Contraste en modo oscuro:** el panel «Informes de pruebas eléctricas» de la unidad y los títulos y enlaces de la vista del informe usaban azules de marca fijos (`#002F6D`, `#0050B6`) sobre fondo oscuro (contraste 1,3 y 2,2). Ahora usan el token nuevo `--color-heading` y `--color-link`, que cambian con el tema; en modo claro los colores no cambian.
- **Pruebas:** backend 225/225 (1 nueva); Vitest 49/49 (1 nueva); E2E simulada 29/29; axe sin fallos en la página de la unidad y en la del informe del motor, en claro y en oscuro.

## v0.15 — 2026-12-08 — Asistente técnico con IA (ADR-025)
- **Animaciones de espera y alerta** (paleta GECELCA; se desactivan con «reducir movimiento»): componente `LoadingState` (rotor girando en el estátor, puntos y brillo en el texto) en lugar de los 21 «Cargando…» de texto; `Alert` entra deslizándose, la de error se sacude y su icono late, la de éxito hace «pop»; las píldoras PRECAUCION y SEVERO tienen un halo pulsante; el asistente muestra un orbe con anillo giratorio y etapas («Leyendo los informes…», «Consultando las normas…»), cursor de escritura, entrada de mensajes, apertura con escala, aviso de respuesta nueva en el botón flotante y error que se sacude.
- **Accesibilidad:** la leyenda «Condición global del motor» atenuaba los niveles inactivos con `opacity`, lo que bajaba el contraste de la píldora «Normal» por debajo de WCAG AA (lo detectó la suite E2E real). Ahora solo se atenúa el texto.
- **Formato:** Prettier aplicado a los archivos de documentos, informes eléctricos y marca que no estaban formateados (sin cambios de comportamiento).
- **E2E:** simulada 29/29 y real 15/15. En este equipo (3,8 GB de RAM) la suite real necesita detener antes los servidores de desarrollo; con ellos activos falla por tiempo de espera.
- **OpenRouter gratuito, proveedor por defecto:** `OpenRouterProvider` con `openrouter/free` (elige un modelo gratuito), privacidad `data_collection=deny`, cupo diario visible en el estado y mensajes para límite (50 al día), política de datos, contexto y errores a mitad de respuesta. Motivo: el modo gratuito de Mistral no incluye la API (402, código 2314), verificado con la clave real del usuario.
- **Mistral** (`MistralProvider`; requiere créditos) queda como alternativa; fue el primer proveedor elegido (`MistralProvider`, `MISTRAL_API_KEY`, `mistral-medium-latest`, el mejor del plan gratuito), con verificación del modelo al comprobar el estado. Hay que desactivar el entrenamiento con los datos en la consola de Mistral. Claude queda como alternativa de pago.
- **Contexto enfocado** para planes gratuitos: resumen de toda la flota, detalle del motor o la unidad en pantalla y páginas de normas afines a la pregunta (unos 50 000 tokens frente a 228 000). `AI_CONTEXT=completo` envía todo.
- **Asistente en la aplicación:** cuadro «Asistente técnico con IA» con interruptor en la página de pruebas de cada motor y en la de la unidad; botón flotante y ventana emergente en toda la aplicación con consultas sugeridas (análisis general, equipos en precaución, resultados atípicos, este motor, esta unidad), respuesta progresiva, detener, ampliar y nueva conversación.
- **Contexto completo:** el asistente recibe todos los informes y resultados por motor (condiciones, valores, anexos con análisis e históricos, conclusiones, recomendaciones y contradicciones), las pruebas y evaluaciones registradas, el catálogo normativo y el texto de los PDF de normas con su página. Texto determinista con caché del proveedor.
- **Reglas del asistente:** cita fuente; separa dato, condición de la contratista, norma y opinión; no inventa umbrales ni cláusulas; no reemplaza la condición declarada ni la evaluación del ingeniero; no guarda conversaciones ni cambia datos.
- **Proveedor:** `AIProvider` con Claude (por defecto `claude-opus-5-5`), Ollama local y desactivado. La clave va en `.env` (`ANTHROPIC_API_KEY`), solo en el backend. Dependencia `anthropic==2.18.0`.
- **API:** `GET /assistant/status` y `POST /assistant/chat` (NDJSON).
- **Pruebas:** backend 224/224 (13 nuevas, proveedor y red simulados); Vitest 48/48 (4 nuevas); lint y tipos sin errores.
- **Pendiente:** la clave gratuita de OpenRouter (la aporta el usuario) y registrar D-7. Con la clave, los datos reales de informes y normas se envían a OpenRouter y al proveedor del modelo gratuito, solo a los que no guardan ni entrenan con ellos.

## v0.14 — 2026-11-16 — Rectificación de FR-14 y documentación como carpeta
- **Extractor de informes corregido** (`plantilla-gew/2`, ADR-024) tras los errores que encontró el usuario en el informe U1 de 2025: separador decimal por informe (capacitancias vacías, 0.057 leído como 57, corrientes de fuga ×1000), columnas de condición de la sección 8 por encabezado (condiciones corridas una columna), etiquetas de fecha en dos renglones, marcas de eje tomadas como datos, textos duplicados en los picos de excentricidad, fechas mal digitadas y mediciones en casillas «Fecha n». Auditoría de coherencia sobre los tres informes reales.
- **Conciliación de fuentes:** se muestra la medición de cada anexo y cada contradicción del PDF queda señalada con sus dos valores y sus páginas (282 en los tres informes; recuadro «El informe se contradice en N datos» en el motor).
- **Nombre del informe** automático («Informe año 2026») y editable al cargar o después. **Eliminar** informes subidos por error y **Volver a leer** con el extractor actual desde la lista de informes de la unidad.
- **Orden por fecha de prueba:** cada motor muestra el resultado de su prueba más reciente, aunque un informe anterior se suba después. Migración `0010_report_name_test_date`; API `PATCH /electrical-reports/{id}` y `POST /electrical-reports/{id}/reprocess`.
- **Documentación del motor como carpeta de Windows:** sin formularios ni datos digitados; arrastrar archivos o carpetas, iconos o detalles, doble clic para abrir en un visor con pestañas (PDF, imágenes, Word, Excel, CSV), cambiar nombre (F2), Papelera restaurable. Se retiran de esa página la tabla de datos de placa y la ficha DATA_MOTOR. Límite por archivo: **1 GB**.
- **Visor de PDF tipo OneDrive:** páginas continuas con la rueda del ratón, Ctrl + rueda para zoom y barra flotante solo con iconos (página anterior/siguiente, número de página, zoom, ajustar, rotar, buscar). El visor de imágenes usa la misma barra.
- **Backend:** `PATCH /documents/{id}` para renombrar (la descarga usa el nombre nuevo; el original no cambia). **Frontend:** dependencias `mammoth`, `read-excel-file` y `dompurify` (solo se cargan al abrir un Word o un Excel).


## v0.13 — 2026-11-16 — FR-14 implementado con extractor determinista (ADR-023)
- **Cambio de dirección del usuario:** ningún dato de documentación del motor ni de pruebas eléctricas se captura a mano; todo sale de los informes. Se retira «Nueva prueba» eléctrica (los registros manuales antiguos siguen en «Todas las pruebas»).
- **Carga por unidad:** botón «Subir informe de pruebas eléctricas» en la página U1/U2; el PDF consolidado se guarda una vez (SHA-256, 409 si se repite) y se puede eliminar.
- **Extractor determinista, sin IA (D-15):** PyMuPDF, lectura por posición de la plantilla de GEW; parte por motor, asigna por clave `familia:letra:unidad` y extrae placa, condiciones, tablas, conclusiones y Anexos 1 y 2 con históricos. Verificado: U1 23/23 y U2 17/17 motores. Espectros como PNG con zoom.
- **Visualización y edición:** gráficas SVG dinámicas (Ampliar, rango, criterios, estadísticas, tabla). Candado para editar todo; cada cambio queda auditado (ruta, antes, después, motivo, actor, fecha) y «Restaurar datos del informe» recupera el original.
- **Reemplazada** la regla de borrador y aprobación previa (P-1, AGENTS 8/38) para FR-14: resultados visibles al subir, con informe y páginas, e insignia «dato corregido».
- **Backend:** `electrical_report_parser.py`, `electrical_reports.py`, modelo, migración `0009_electrical_reports`, rutas `/electrical-reports` y `/electrical-report-results`, dependencia `pymupdf`, pruebas `test_electrical_reports.py`. **Frontend:** `features/electricalReports/`.
- **Semilla U2 cargada:** 19 motores (`--assets-u2`, incluida en `--all`).
- **Sin cambios:** la condición calculada (ADR-022) sigue bloqueada por D-11; se muestra la declarada por la contratista. La IA queda como adaptador opcional futuro (D-7 abierta).
- **SDD:** ADR-023 nuevo, nota en ADR-021, `spec.md`, AGENTS 35 a 38 y 41, ROADMAP y módulos actualizados.

## v0.12 — 2026-11-09 — Precisiones del usuario sobre FR-14 (solo documentación)
- **Borrador modificable:** la distribución automática termina en una previsualización editable; el usuario aprueba o no cada sección. Las correcciones conservan el valor transcrito.
- **Condición calculada (ADR-022):** la aplicación calcula la condición por ensayo y la global con reglas basadas en las normas y la documentación. Cambia el principio anterior de no clasificar. Sigue sin porcentajes de salud. **Bloqueada** hasta recibir los umbrales por nivel (D-11).
- **Dos criterios activables:** por normativas y de la contratista, que se muestran lado a lado cuando ambos están activos (CA-39). El de la contratista no depende de la tabla de umbrales.
- **Confirmado por el usuario:** la bomba de circulación C de la Unidad 2 existe; «Precaución» usa azul oscuro; el Hito 3D va primero.
- **Referencias técnicas del usuario** registradas en `docs/NORMAS_TECNICAS.md` §F, sin edición ni cláusulas.
- **Contrato JSON:** gráfica 2 corregida a 1,05 % y colores del tema llevados a la paleta GECELCA.
- **Parámetros eléctricos:** lista cerrada, la del JSON. Descargas parciales salen del catálogo activo cuando se implemente.
- **Guía visual** del usuario en `docs/reference/informe_motor_u1.guia-visual.html`; se toma la composición, no los colores.
- **Unidad 2:** 19 motores, con las bombas de circulación A y B. Total inicial: 42.
- **Marca:** isotipo «G» en blanco guardado en `frontend/public/assets/branding/`.
- **SDD:** `spec.md` v0.12 (CA-35 a CA-39), AGENTS reglas 38, 40 y 43 a 46, ADR-021 actualizado y ADR-022 nuevo.

## v0.11 — 2026-11-09 — Especificación de FR-14 e inventario de la Unidad 2 (solo documentación)
- **FR-14 (nuevo):** informes consolidados de pruebas eléctricas por unidad, interpretados con la API de Claude y distribuidos por motor en ONLINE y OFFLINE. Especificado en `docs/modules/ELECTRICAL_REPORT_IMPORT.md` y ADR-021 (propuesta). **Sin código.**
- **Contrato de salida:** `docs/contracts/informe-pruebas-motor-v1.0.ejemplo-u1.json`, entregado por el usuario.
- **Criterios de aceptación** CA-27 a CA-34 y reglas 35 a 42 de AGENTS.
- **Inventario de la Unidad 2:** 17 motores en `docs/UNIT2_MOTOR_INVENTORY.md` y `data/seeds/unidad_2_motores.csv`. No se cargó en la base. Total inicial: 40 motores (ampliado en la v0.12).
- **ROADMAP:** hitos 5A a 5C; Hito 3D autorizado; orden 3D → 5A → 5B → 5C → Fase 4 propuesto.
- **Termografía:** el usuario confirmó que dispone de HIKMICRO Analyzer; se documenta la vía de importación de su exportación.
- **AGENTS.md:** sección «Por dónde empezar» para cualquier agente de IA.
- **Commit** del Hito 3C con 2B y 2D (`ed15d6b`), autorizado por el usuario.

## v0.10 — 2026-11-09 — Hitos 2B y 2D: navegación por unidad y motor, DATA_MOTOR y carga por arrastre
- **Inicio:** selección de unidad con **U1** y **U2** en grande y la cantidad real de motores.
- **Unidad:** cuadrícula de **tres columnas** con solo el nombre de cada motor; adaptable a móvil; retirados opcionales.
- **Menú del motor:** «Consultar documentación» y «Consultar pruebas realizadas».
- **Documentación técnica:**
  - tabla de datos de placa;
  - ficha técnica DATA_MOTOR con fuente por dato (recuperada del respaldo, migración `0007_attributes`, ADR-020);
  - biblioteca con **arrastrar y soltar** varios archivos y categoría sugerida que el usuario confirma;
  - visor con zoom para imágenes;
  - pestañas **Documento original | Datos en tabla**, con los datos de la ficha y los resultados de pruebas que citan ese documento.
- **Pruebas realizadas:** menú con tres categorías e historial por categoría. El registro de pruebas solo ofrece tipos de esa categoría. Arrastrar y soltar también en las evidencias de cada prueba.
- **API:** DATA_MOTOR recuperado y `GET /documents/{id}/test-usages`.
- **Corrección:** la ficha técnica recarga la lista de documentos al abrir el editor, para que un documento recién cargado pueda citarse como fuente.
- **Documentación SDD:** FR-12, FR-13, CA-21 a CA-26, Hito 2D en el ROADMAP, `docs/modules/NAVEGACION_Y_DOCUMENTACION.md`, ADR-020 y AGENTS 32 a 34.

## v0.9 — 2026-11-08 — Fase 3, Hito 3C: vibraciones y termografía
- **Vibraciones:** tipo `VIBRATION` con velocidad RMS, aceleración, desplazamiento, frecuencia dominante, armónicos, espectros, velocidad de giro, estado operacional, temperatura del punto y sensor. Admite varios puntos y direcciones por ejecución, sin límites genéricos.
- **Espectros desde CSV:** importación desde un CSV citado como evidencia, con origen «extraído de archivo» y cita del documento y de las columnas usadas.
- **Termografía:** tipo `THERMOGRAPHY`. El termograma se lee al cargarlo con un lector propio de solo lectura (EXIF, XMP, IPTC y bloques de fabricante), sin dependencias nuevas.
  - **HIKMICRO M30:** se detectan modelo, serie, firmware y la matriz de 384 × 288, que queda **sin decodificar**. Se proponen la emisividad y la escala de colores, ambas corroboradas en la muestra del usuario.
  - **FLIR:** se detecta su segmento propio.
  - **Revisión:** un borrador de extracción que se acepta o se rechaza con motivo, y puntos T1…Tn como capa sobre la imagen (ADR-019).
  - **Original:** nunca se modifica.
- **Correcciones:** EXIF en UTF-8; normalización de in/s y pC, que no tenían unidad base.
- **Migración** `0006_thermal`; base local migrada con respaldo `gemelo.backup-pre-0006-thermal.db` y catálogo ampliado a 13 tipos.
- **Pruebas:** backend 154/154 (17 nuevas), Vitest 30/30, E2E simuladas 31/31, E2E reales 13/13 y 0 vulnerabilidades. La imagen real se usó solo en validación local; no está en el repositorio.

## v0.8 — 2026-11-08 — Fase 3, Hito 3B: pruebas eléctricas
- **Recuperado del respaldo**, con autorización del usuario:
  - correcciones D1 a D5: un motor retirado ya no se reactiva, un tag no repite alias ajenos, las horas salen en UTC con zona, los alias rechazados salen de la búsqueda y `%` y `_` dejan de funcionar como comodines;
  - gestión documental con PDF.js y límite de 200 MB;
  - suite E2E contra el backend real (D6).

  No se recuperó DATA_MOTOR.
- **Catálogo eléctrico inicial:** 8 tipos OFFLINE y 3 ONLINE con 51 parámetros, sin límites y con validación técnica pendiente (`docs/modules/ELECTRICAL_TESTS.md`).
- **Cálculo de PI y DAR** con fórmula, valores originales y entradas protegidas. El DAR exige los tiempos del procedimiento.
- **Series de puntos** (step voltage, tip-up, espectro MCSA) con gráfica SVG.
- **Evidencias:** carga o cita de originales del mismo motor por versión exacta, verificación de SHA-256 y fuente documental por medición (ADR-018).
- **Interfaz:**
  - pestaña PRUEBA_MOTOR en la ficha del motor;
  - página de la prueba con mediciones, cálculo, series, evidencias, revisión y trazabilidad;
  - catálogo en Configuración.

  Los estados se distinguen sin usar el rojo crítico, y la autorrevisión se muestra como etiqueta.
- **Migración** `0005_documents_evidence`; base local migrada con respaldo `gemelo.backup-pre-0005-evidence.db` y catálogo cargado.
- **Pruebas:** backend 137/137, Vitest 30/30, E2E simuladas 31/31, E2E reales 11/11 y 0 vulnerabilidades de producción.

## v0.7 — 2026-11-08 — Fase 3, Hito 3A: núcleo de PRUEBA_MOTOR
- **Fase 3 anterior deshecha por decisión del usuario (opción B).** La estabilización, DATA_MOTOR y los documentos con PDF.js quedaron respaldados en la rama `respaldo/fase3-expediente` (commit `341a169`). El código volvió a la línea base `24f842c` y la base local a su respaldo previo a `0004`, sin perder datos. Vuelven a estar presentes los defectos D1 a D6 de la auditoría (ver `docs/validation/PHASE_3_VALIDATION.md` §0).
- **Catálogo configurable** de tipos de prueba y parámetros: categoría, modalidad ONLINE/OFFLINE/no aplica, validación técnica, versión de configuración, magnitud, unidad, obligatoriedad y contexto (fase, punto, dirección, tiempo). Una técnica nueva no requiere migraciones (ADR-014).
- **Ejecuciones y mediciones tipadas** con valor y unidad originales, unidad canónica, normalización exacta (ADR-016), procedencia (digitado, transcrito con informe y ubicación), medido frente a calculado y rango solo informativo.
- **Revisión y trazabilidad:** borrador → pendiente → aprobada o rechazada; correcciones con motivo, responsable y valor anterior; anulación sin borrado; revisiones que sustituyen a una prueba aprobada sin modificarla; nombre del revisor obligatorio y autorrevisión marcada (ADR-015).
- **Fechas con zona en UTC** en las tablas nuevas (ADR-017). Un motor retirado solo admite pruebas anteriores a su retiro.
- **API:** 17 rutas nuevas para el catálogo, las unidades, las ejecuciones, las mediciones, la revisión y el historial. Aún sin interfaz gráfica.
- **Migración** `0004_test_core`; base local migrada con respaldo `gemelo.backup-pre-0004-test-core.db`.
- **Pruebas:** `test_prueba_motor_core.py` (33) y una comparación de modelos frente a migraciones. Backend 66/66, frontend 26/26.
- **Documentación:** `docs/modules/PRUEBA_MOTOR.md`, `docs/architecture/TEST_DATA_MODEL.md`, ADR-014 a ADR-017, `docs/validation/PHASE_3_VALIDATION.md`. Reparado `DECISIONS.md` (byte nulo y caracteres de control en ADR-011 a ADR-013).

## v0.6 — 2026-11-02 — Fase 2, Hito 2A: Inventario de motores
- **Interfaz del inventario:** `/inventario` con indicadores calculados desde la base, buscador, pestañas por unidad, filtros combinables (estado, verificación, tag, fabricante, ubicación), ordenamiento, paginación y tabla adaptable con «No registrado» explícito.
- **Ficha del motor:** UUID, tag oficial y clave de importación rotulados por separado; alias con verificación; ciclo de vida con predecesor y sucesor; historial de auditoría; retiro con motivo y confirmación.
- **Alta, edición y reemplazo:** formulario por secciones con campos técnicos opcionales, validación local y del backend, control de versión.
- **Importación CSV/XLSX:** asistente de 3 pasos con previsualización, corrección y exclusión de filas, confirmación transaccional e informe final; plantillas descargables.
- **Vistas de Unidad 1 y Unidad 2** con su inventario real. Buscador global de la barra superior activo.
- **Correcciones del backend:** claves normalizadas sin tildes con la migración `0003_normalize_keys` (ADR-011); error 500 al importar valores numéricos; confirmación que ya no importa parcialmente en silencio (ADR-012); aviso de `estado_verificacion`; año máximo de fabricación dinámico.
- **Pruebas:** nuevas `test_imports.py`, `test_seed_assets.py`, `test_persistence.py`, `inventory.test.tsx` e `inventory.spec.ts`. Las E2E usan siempre la API simulada (ADR-013). Resultado: 32 + 26 + 31 pruebas aprobadas.
- **Documentación:** `docs/development/IMPORT_TEMPLATE.md`, `docs/validation/PHASE_2_VALIDATION.md`; especificaciones de 2B (`DATA_MOTOR.md`) y 2C (`DOCUMENT_MANAGEMENT.md`) como hitos futuros, no implementados.
- La base local se migró a `0003` (respaldo en `data/runtime/gemelo.backup-pre-0003.db`) y se cargó la semilla de U1 (23 motores, idempotente). U2 sigue sin motores.

## v0.5 — 2026-10-30
- Adoptada GECELCA Brand Spec 1.0 como fuente de verdad visual, reemplazando el diseño minimalista anterior.
- Actualizada la paleta con `#002F6D`, `#91D9EA`, grises corporativos y rojo semántico restringido `#C00000`.
- Establecido Urbanist como única fuente de interfaz y Arial para gráficas; eliminado el selector Aptos.
- Definidos temas Automático/Claro/Oscuro, menú lateral 264px, layout móvil, grafismos, logos por variante, componentes y criterios AA.
- Registrada la decisión ADR-005 y añadidos `docs/brand/gecelca-brand-spec-v1.0.json` y tokens CSS.
- Aclarado que solo se adopta la identidad visual del JSON: no se importan los módulos de la aplicación "Medidas de Generación". Se conserva la arquitectura modular React/TypeScript/Vite + FastAPI.

## v0.4 — 2026-10-29
- Incorporado listado preliminar de 23 motores de Unidad 1 y CSV semilla importable; las claves U1-SEED son temporales, no tags oficiales.
- Reflejado que Unidad 2 está pendiente y que el total informado supera 30 motores.
- Añadida la propuesta visual inicial con modo claro/oscuro, tipografías Urbanist/Aptos y logotipos PNG; esta propuesta fue posteriormente reemplazada por GECELCA Brand Spec 1.0 en v0.5.
- Añadidos criterios de aceptación y pruebas de UI, importación idempotente y preservación de documentos.

## v0.3 — 2026-10-29
- Corregido el inventario: son más de 30 motores entre las unidades; se elimina el supuesto de menos de 30 y cualquier límite fijo.
- Especificado stack de prototipo: React/TypeScript/Vite, FastAPI/Pydantic, SQLAlchemy/Alembic, SQLite local/PostgreSQL futuro, PDF.js y Recharts.
- Añadido catálogo técnico con normas de referencia para IR/PI, tan delta, PD online/offline, vibración y termografía.
- Añadido tratamiento específico de JPEG/R-JPEG radiométrico, preservación de originales y restricciones para extraer temperatura por píxel.
- Ampliado modelo de datos con alias, campos extensibles, extracción documental, análisis termográfico y reglas normativas versionadas.
- Actualizados roadmap, riesgos, validación y decisiones ADR.
- Separados proveedores de IA, almacenamiento e identidad para facilitar una futura integración empresarial y Microsoft Graph/SharePoint.

## v0.2 — 2026-10-29
- Actualizado alcance a prototipo académico con intención de uso posterior.
- Añadidos riesgos de acceso TI, disponibilidad documental y requisitos de IA.
- Plan acelerado de seis semanas.

## v0.1
- Estructura inicial de requisitos y documentos SDD.
