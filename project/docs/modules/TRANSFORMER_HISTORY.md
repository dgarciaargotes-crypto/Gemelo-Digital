# Módulo: hoja de vida de los transformadores auxiliares

Decisión: ADR-027. Estado: implementado el 2026-12-20, pendiente de aprobación del usuario.

## 1. Alcance

Este módulo cubre el historial del análisis del aceite de los transformadores auxiliares de U1 (`TX-AUX-U1`) y U2 (`TX-AUX-U2`):

- importación de la hoja de vida en Excel;
- consulta por año y por hoja;
- captura manual de pruebas nuevas.

## 2. Navegación

- **Inicio:** tarjeta «Transformadores auxiliares».
- **Menú lateral:** Operación → «Transformadores».
- **Página de la unidad:** sección «Transformador auxiliar».
- **`/transformadores`:** un recuadro por transformador.
- **`/transformadores/{id}`** (rediseño del 2026-12-20: lo usarán personas mayores, así que todo se hace en tres pasos numerados, con botones grandes y textos explícitos):
  - **Cabecera:** nombre, unidad, «Añadir prueba» (pregunta «Manual» o «Automático con IA», 2026-12-27) y «Generar informe resumen». «Importar hoja de vida (Excel)» está en Configuración → «Hoja de vida de los transformadores (Excel)» desde el 2026-12-27 (informe del aceite en PowerPoint, 2026-12-22; `docs/modules/GENERATED_REPORTS.md`).
  - **Placa de datos** (pedido del usuario del 2026-12-21): recuadro con marco azul oscuro como una placa metálica; la marca arriba a la derecha (con el logo del fabricante si el usuario lo entregó: Mitsubishi, en `frontend/public/assets/branding/`, sin modificar y sobre placa blanca en el tema oscuro; otra marca va escrita) y cada dato con su rótulo pequeño y la cifra grande. Todo se transcribe de la hoja «Inicio»: la unidad del rótulo entre paréntesis pasa al lado de la cifra («Potencia (MVA)» → «17 MVA», «KV» se escribe «kV»), las cifras con unidad llevan coma decimal y el número de serie va tal cual. «Nº serie» se muestra como «Número de serie» porque la letra de la aplicación confunde «º» con «o».
  - **Rediseño de la placa (2026-12-30, pedido del usuario):** franja azul oscuro con «Placa de datos», el número de serie y la marca sobre una pastilla blanca (logo y nombre); debajo, la potencia en grande y las tensiones primaria y secundaria a los lados del símbolo de dos devanados, dibujado según la conexión de la placa (primera letra alta, segunda baja: D delta, Y estrella, Z zigzag; «Dy1» → delta y estrella); los demás datos (conexión, volumen de aceite, «Tipo de Ref.» mostrado como «Refrigeración») en una franja de casillas. Sin pie de fuente ni notas del libro (pedido del usuario). Componente: `frontend/src/features/transformers/Nameplate.tsx`.
  - **Documentación** (pedido del usuario del 2026-12-21): tarjeta al lado de la placa con el número de archivos y «Abrir la carpeta», que lleva a `/transformadores/{id}/documentacion`. Es la **misma carpeta de los motores** (FR-13, regla 33): se arrastran archivos o carpetas completas y se guardan tal cual, doble clic abre el visor con pestañas, se renombran y «Eliminar» los lleva a la Papelera. «Detalles y versiones» abre `/transformadores/{id}/documentacion/{documento}`, sin la vista «Datos en tabla», que solo aplica a la ficha de un motor.
  - **Paso 1, «¿Qué años quiere ver?»:**
    - la página abre con todo el historial (el usuario pidió quitar los botones «Último año», «Últimos 5 años» y «Últimos 10 años»);
    - dos listas, «Desde el año» y «hasta el año»; si quedan al revés, se intercambian solas;
    - «Ver todo el historial» vuelve al periodo completo;
    - una frase confirma cuántas muestras hay y entre qué fechas.
    - El periodo aplica a todo lo de abajo.
  - **Paso 2, «¿Qué quiere consultar?»:** seis botones grandes que reemplazan las 21 pestañas:
    - Análisis del aceite;
    - Gases disueltos;
    - Relaciones de Rogers;
    - Relaciones de Dornenburg;
    - Tabla por año: **una sola tabla** con una fila por muestra y una columna por dato, incluidas las relaciones y su diagnóstico transcrito.
      - El año va en su columna, con franjas alternas y una línea azul donde cambia; año y fecha quedan fijos al desplazar la tabla hacia los lados.
      - Un clic en el título de una columna la ordena y otro invierte el orden; las celdas vacías van siempre al final.
      - Filtros: grupos de datos que se muestran, origen (Excel o digitada) y búsqueda por fecha, laboratorio, informe o comentario.
    - Desde el 2026-12-30 (pedido del usuario) ya no está «Placa, criterios y notas»: la placa está arriba, los criterios en la ventana de cada consulta, y las notas y avisos del libro no se muestran (siguen guardados con la importación). Cada paso empieza con una línea divisoria.
  - **Criterios de aceptación a la vista (opcional, pedido del usuario):** ventana flotante al lado derecho de la gráfica con la tabla del libro (hoja «Inicio»), que se queda fija al bajar por la página. Su botón «Ocultar»/«Mostrar» es uno solo y no se mueve: oculta, la ventana se recoge y deja a la vista el título «Criterios de aceptación» con «Mostrar» (pedido del usuario del 2026-12-26, que quitó la casilla «Mostrar la tabla de criterios de aceptación» del paso 2). Empieza recogida y la elección se recuerda en el navegador; en pantallas de menos de 1200 px va encima de la consulta. En pantalla completa la ventana acompaña a la gráfica, con «Ocultar los criterios» y «Ver los criterios». Las tablas se leen completas sin deslizar: rangos en lectura sencilla («≥ 25 y < 30» en vez de «[ 25 , 30 )», «101–700»; el texto del libro queda en el título de cada celda), nombres sin el «Contenido de» repetido, y las filas sin ningún rango se nombran debajo («Sin rangos en el libro: …»). Con las dos tablas, la ventana deja de flotar para leerse entera bajando por la página. Tablas según la consulta: la del análisis dieléctrico y fisicoquímico en «Análisis del aceite», la de cromatografía de gases en gases, Rogers y Dornenburg, y las dos en la tabla por año. La fila del dato elegido se resalta. **Desde el 2026-12-22 (pedido del usuario)**, cuando hay un dato elegido (aceite y gases) la ventana muestra por omisión solo la fila de ese dato, con el botón «Ver la tabla completa» (y «Ver solo el dato elegido» para volver); en Rogers, Dornenburg y la tabla por año, que no tienen un dato elegido, se ve completa. Si el libro no declara rangos para el dato, la ventana lo dice.
  - **Paso 3 (aceite y gases), «Elija el dato»:** una tarjeta por parámetro; el nombre va en grande, debajo el último valor y «Última muestra: fecha». Al elegirla, la página baja sola hasta la gráfica. Desde el 2026-12-25 (pedido del usuario), al abrir la página solo se ven los pasos 1 y 2: el paso 3 (o el contenido elegido) aparece al escoger qué consultar, sin ningún dato preseleccionado, y la gráfica aparece al tocar una tarjeta.
  - **Gráfica:**
    - letra grande y una línea vertical que sigue al cursor, o a las flechas ← → después de hacer clic;
    - el recuadro muestra el valor de todas las series en esa fecha, con nota y celda de origen;
    - cada serie tiene forma propia (círculo, cuadrado, triángulo, rombo) y su nombre al final de la línea; la leyenda oculta o muestra series;
    - la cifra de cada muestra se ve por omisión (pedido del usuario) en un recuadro azul GECELCA pequeño y redondeado, con texto blanco de 11 px; se coloca encima o debajo del punto sin pisar las demás y, si queda lejos, una línea fina la une a su punto;
    - el eje Y lleva la leyenda completa: nombre del dato y unidad («Contenido de agua (ppm)»), o «Relación CH₄/H₂» en Rogers y Dornenburg; si no cabe, se parte en dos renglones;
    - opciones «Mostrar los números» (marcada al abrir), «Escala logarítmica» y «Ver en pantalla completa»;
    - el dibujo toma el ancho real de su espacio (un punto del dibujo es un píxel), así la letra conserva su tamaño; en pantalla completa usa además el alto disponible de la pantalla;
    - bajo cada gráfica, una franja larga «Últimos 5 datos» con valor, unidad y fecha de las cinco muestras más recientes de los años elegidos, de la más antigua a la más reciente («Más reciente» resaltada). Desde el 2026-12-22 (pedido del usuario, ADR-027 §9) cada valor lleva el **nivel del criterio del libro** en una píldora de color: verde el primer nivel, naranja los intermedios y rojo el último, con el nombre escrito; sin criterio o en un hueco entre rangos, el texto lo dice sin color;
    - las cotas («<11,3») se dibujan con punto hueco.
  - **Rogers y Dornenburg** (pedido del usuario): una gráfica por relación, una debajo de otra, cada una con su propia escala.
  - **Debajo de la gráfica:** «Ver la tabla de datos» (origen Excel o Digitada, notas y «Eliminar» solo en las digitadas).
  - **Comentarios** (ADR-027 §8), como en YouTube: fecha del comentario (hoy por omisión), cuadro de texto, «Cancelar» y «Comentar». La lista va del más reciente al más antiguo, con autor, fecha y origen. Se eliminan con «Eliminar», que abre una ventana de confirmación propia de la aplicación (no la del navegador) con el comentario citado y los botones «No, conservarlo» y «Sí, eliminar». Los comentarios del Excel se copian al importar el libro como comentarios normales, con la fecha de su muestra, y también se eliminan; las notas de una prueba digitada se muestran y se eliminan con su prueba. API: `GET/POST /transformers/{id}/comments` y `DELETE /transformer-comments/{id}`.
  - **Color propio por variable** (ADR-027 §7): la tarjeta del dato lleva una franja de su color y su gráfica usa el mismo color, en una tarjeta con franja superior. Lo que sigue aplica solo a las series sin color propio.
  - **Colores:** paleta GECELCA en orden fijo. En el tema oscuro se usa otro orden de la misma paleta (#91D9EA, #00A54E, #D9D9D9, #0050B6) porque #002F6D y #7F7F7F no se ven sobre el fondo oscuro. Se comprobó con el validador de paletas de la skill dataviz: la separación entre series pasa. La paleta de marca no cumple la banda de luminosidad, por eso se añaden las formas y los nombres al final de cada línea.

## 3. Parámetros (lista cerrada)

| Grupo | Parámetros | Entrada manual |
|---|---|---|
| Fisicoquímico | rigidez dieléctrica, contenido de agua, número de neutralización, gravedad específica, tensión interfacial, agua en papel, índice de calidad, fp 100 °C, fp 25 °C | sí |
| Gases | H₂, CO, CH₄, C₂H₄, C₂H₆, C₂H₂ | sí |
| Rogers | CH₄/H₂, C₂H₄/C₂H₆, C₂H₂/C₂H₄, diagnóstico | relaciones calculadas; diagnóstico solo transcrito |
| Dornenburg | CH₄/H₂, C₂H₂/C₂H₄, C₂H₆/C₂H₂, C₂H₂/CH₄, diagnóstico | igual que Rogers |
| Furanos (2026-12-27, ADR-027 §11; no están en el libro) | 2-FAL, 5-HMF, 2-FOL, 2-ACF, 5-MEF en ppb; furanos totales y DP estimado del papel (Chendong) | compuestos sí, todos opcionales; total y DP calculados |

## 4. API

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/v1/transformers` | lista con conteo y rango de fechas |
| GET | `/api/v1/transformers/{id}` | detalle: placa, criterios, parámetros e importación activa |
| GET | `/api/v1/transformers/{id}/samples` | muestras con sus valores |
| POST | `/api/v1/transformers/{id}/samples` | prueba digitada |
| DELETE | `/api/v1/transformer-samples/{id}` | solo digitadas (409 si viene del libro) |
| POST | `/api/v1/transformers/{id}/imports` | libro `.xlsx` (máximo 60 MB; 409 si se repite; 415 si es `.xls`; 422 si es de otra unidad o no tiene muestras) |
| GET | `/api/v1/transformer-imports/{id}/file` | descarga del original |
| GET | `/api/v1/transformers/{id}/documents` | carpeta de documentación (mismos filtros que la de un motor) |
| POST | `/api/v1/transformers/{id}/report` | informe del aceite en PowerPoint: `parameters` (vacío = completo), `year_from`, `year_to`; 422 si una variable no existe, el periodo está al revés o no tiene muestras |
| POST | `/api/v1/transformers/{id}/documents` | cargar un original a la carpeta; versiones, nombre, Papelera y descarga usan las rutas `/api/v1/documents/{id}` de siempre |

## 5. Reglas

- Los valores importados se transcriben con su celda, sin convertir ni corregir.
- No hay diagnóstico ni condición calculados (ADR-027 §5). Los criterios del libro señalan el nivel de cada dato con color, siempre «según el libro» (ADR-027 §9).
- **Furanos (ADR-027 §11):** **Oculto desde el 2026-12-28 (decisión del usuario):** el análisis de furanos no se muestra en la hoja de vida, en «Añadir prueba», en «Automático con IA» ni en el informe del aceite. Se oculta con `SHOW_FURANS = false` en `frontend/src/features/transformers/visibility.ts`; el servidor, el cálculo de Chendong y los datos se conservan, y basta poner `true` para volver a mostrarlo. Lo que sigue describe la función cuando está visible: la sección «Análisis de furanos» del paso 2 explica qué son y cómo se estima el DP, y muestra una tarjeta por compuesto, el total y el DP. El DP es una estimación con la ecuación de Chendong, DP = (1,51 − log₁₀ 2-FAL [mg/kg]) / 0,0035: no se colorea, no tiene umbrales y no es condición. No hay ventana de criterios, porque el libro no trae criterios de furanos. «Añadir prueba» pregunta los cinco compuestos al final (se pueden omitir) y la revisión muestra el DP que se calculará.
- **Automático con IA (ADR-027 §12, en prueba):** «Añadir prueba» → «Automático con IA» → `.txt` de instrucciones (`frontend/src/features/transformers/aiExtraction.ts`) → la IA del usuario devuelve un `.md` «EXTRACCION-TRAFOS v1» → revisión en la aplicación y guardado solo de las muestras marcadas. Nada se guarda sin revisión; las unidades distintas no se convierten.
- Toda importación, captura y eliminación queda en la auditoría.
- Los libros reales están fuera del repositorio; las pruebas usan un libro sintético.

## 6. Pruebas

- **Backend:** `tests/test_transformers.py` (6), más la prueba de deriva de migraciones.
- **Frontend:** `tests/unit/transformers.test.tsx` (6): formato, asistente paso a paso, omitir datos, gráfica con escala logarítmica y leyenda. `tests/unit/transformerReport.test.tsx` (5, 2026-12-22): lectura de rangos, colores por nivel, huecos y cotas, píldoras de los últimos datos y ventana del informe.
- **Backend del informe:** `tests/test_transformer_report.py` (9, 2026-12-22).
- **Verificación en navegador (Chromium):**
  - importación de los dos libros reales: U1, 40 muestras de 1996 a 2025; U2, 33 muestras;
  - pestañas, filtros por año, gráficas y una prueba digitada de punta a punta, eliminada después.
