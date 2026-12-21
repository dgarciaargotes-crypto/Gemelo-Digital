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
  - **Cabecera:** nombre, unidad, placa (chips), «Añadir prueba» e «Importar hoja de vida (Excel)».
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
    - Placa, criterios y notas.
  - **Paso 3 (aceite y gases), «Elija el dato»:** una tarjeta por parámetro; el nombre va en grande, debajo el último valor y «Última muestra: fecha». Al elegirla, la página baja sola hasta la gráfica.
  - **Gráfica:**
    - letra grande y una línea vertical que sigue al cursor, o a las flechas ← → después de hacer clic;
    - el recuadro muestra el valor de todas las series en esa fecha, con nota y celda de origen;
    - cada serie tiene forma propia (círculo, cuadrado, triángulo, rombo) y su nombre al final de la línea; la leyenda oculta o muestra series;
    - la cifra de cada muestra se ve por omisión (pedido del usuario) en un recuadro azul GECELCA pequeño y redondeado, con texto blanco de 11 px; se coloca encima o debajo del punto sin pisar las demás y, si queda lejos, una línea fina la une a su punto;
    - el eje Y lleva la leyenda completa: nombre del dato y unidad («Contenido de agua (ppm)»), o «Relación CH₄/H₂» en Rogers y Dornenburg; si no cabe, se parte en dos renglones;
    - opciones «Mostrar los números» (marcada al abrir), «Escala logarítmica» y «Ver en pantalla completa»;
    - bajo cada gráfica, una franja larga «Últimos 5 datos» con valor, unidad y fecha de las cinco muestras más recientes de los años elegidos, de la más antigua a la más reciente («Más reciente» resaltada);
    - las cotas («<11,3») se dibujan con punto hueco.
  - **Rogers y Dornenburg** (pedido del usuario): una gráfica por relación, una debajo de otra, cada una con su propia escala.
  - **Debajo de la gráfica:** «Ver la tabla de datos» (origen Excel o Digitada, notas y «Eliminar» solo en las digitadas).
  - **Comentarios** (ADR-027 §8), como en YouTube: fecha del comentario (hoy por omisión), cuadro de texto, «Cancelar» y «Comentar». La lista va del más reciente al más antiguo, con autor, fecha y origen. Se eliminan con «Eliminar» (pide confirmación). Los comentarios del Excel se copian al importar el libro como comentarios normales, con la fecha de su muestra, y también se eliminan; las notas de una prueba digitada se muestran y se eliminan con su prueba. API: `GET/POST /transformers/{id}/comments` y `DELETE /transformer-comments/{id}`.
  - **Color propio por variable** (ADR-027 §7): la tarjeta del dato lleva una franja de su color y su gráfica usa el mismo color, en una tarjeta con franja superior. Lo que sigue aplica solo a las series sin color propio.
  - **Colores:** paleta GECELCA en orden fijo. En el tema oscuro se usa otro orden de la misma paleta (#91D9EA, #00A54E, #D9D9D9, #0050B6) porque #002F6D y #7F7F7F no se ven sobre el fondo oscuro. Se comprobó con el validador de paletas de la skill dataviz: la separación entre series pasa. La paleta de marca no cumple la banda de luminosidad, por eso se añaden las formas y los nombres al final de cada línea.

## 3. Parámetros (lista cerrada)

| Grupo | Parámetros | Entrada manual |
|---|---|---|
| Fisicoquímico | rigidez dieléctrica, contenido de agua, número de neutralización, gravedad específica, tensión interfacial, agua en papel, índice de calidad, fp 100 °C, fp 25 °C | sí |
| Gases | H₂, CO, CH₄, C₂H₄, C₂H₆, C₂H₂ | sí |
| Rogers | CH₄/H₂, C₂H₄/C₂H₆, C₂H₂/C₂H₄, diagnóstico | relaciones calculadas; diagnóstico solo transcrito |
| Dornenburg | CH₄/H₂, C₂H₂/C₂H₄, C₂H₆/C₂H₂, C₂H₂/CH₄, diagnóstico | igual que Rogers |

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

## 5. Reglas

- Los valores importados se transcriben con su celda, sin convertir ni corregir.
- No hay diagnóstico ni condición calculados; los criterios no se aplican (ADR-027 §5 y §6).
- Toda importación, captura y eliminación queda en la auditoría.
- Los libros reales están fuera del repositorio; las pruebas usan un libro sintético.

## 6. Pruebas

- **Backend:** `tests/test_transformers.py` (6), más la prueba de deriva de migraciones.
- **Frontend:** `tests/unit/transformers.test.tsx` (6): formato, asistente paso a paso, omitir datos, gráfica con escala logarítmica y leyenda.
- **Verificación en navegador (Chromium):**
  - importación de los dos libros reales: U1, 40 muestras de 1996 a 2025; U2, 33 muestras;
  - pestañas, filtros por año, gráficas y una prueba digitada de punta a punta, eliminada después.
